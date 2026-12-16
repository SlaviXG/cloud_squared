"""Validate and execute one local playback batch from standard input."""

import json
import math
import sys

from jsonschema import ValidationError

from . import load_winds, run_experiments
from .coverage import check_coverage
from .engine import validator


def run_batch(specs):
    """Use one dataset and timeline, with one request per pressure surface."""
    if not 1 <= len(specs) <= 2:
        raise ValueError("Choose one or two pressure levels.")
    samples = 0
    for spec in specs:
        validator.validate(spec)
        if spec["dataset_id"] not in (
            "synthetic-playback",
            "arco-smoke",
            "era5-easter-2024-regional",
            "era5-easter-2024-global",
        ):
            raise ValueError("Choose a bundled wind dataset.")
        if (
            spec["pressure_hpa"] not in (850, 700)
            or not 1 <= spec["step_minutes"] <= 60
            or spec["duration_hours"] > 75
            or len(spec["initial_particles"]) > 225
        ):
            raise ValueError(
                "Local runs support 850 and 700 hPa, 1–60 minute steps, "
                "75 hours and up to 225 parcels per level."
            )
        steps = math.ceil(60 * spec["duration_hours"] / spec["step_minutes"])
        samples += (steps + 1) * len(spec["initial_particles"])
    if samples > 250_000:
        raise ValueError("Reduce grid size or duration, or increase the time step.")
    first = specs[0]
    anchor = (
        "release_time_utc" if first["direction"] == "forward" else "arrival_time_utc"
    )
    shared = ("dataset_id", "direction", "duration_hours", "step_minutes", anchor)
    if any(any(spec.get(key) != first[key] for key in shared) for spec in specs[1:]):
        raise ValueError("The pressure levels must share a dataset and timeline.")
    for key in ("pressure_hpa", "experiment_id"):
        if len({spec[key] for spec in specs}) != len(specs):
            raise ValueError("Use distinct pressure levels and experiment IDs.")
    fields = {}
    for spec in specs:
        key = spec["dataset_id"], spec["pressure_hpa"]
        field = load_winds(*key)
        check_coverage(spec, field)
        fields[key] = field

    results = list(
        run_experiments(specs, loader=lambda dataset, level: fields[dataset, level])
    )
    if not any(path["points"] for result in results for path in result["trajectories"]):
        raise ValueError("No valid trajectories to replay.")
    return results


if __name__ == "__main__":
    try:
        print(json.dumps(run_batch(json.load(sys.stdin)), allow_nan=False))
    except ValidationError as error:
        field = ".".join(map(str, error.absolute_path)) or "experiment"
        print(json.dumps({"error": f"Invalid {field}."}))
    except (ValueError, OSError) as error:
        print(json.dumps({"error": str(error)}))
