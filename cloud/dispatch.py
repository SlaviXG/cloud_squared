"""Dispatch one experiment batch to Modal by default, with a local fallback.

    echo '[spec, ...]' | .venv/bin/python -m cloud.dispatch

Progress events go to stderr as JSON lines; the final
``{"backend": ..., "results": [...]}`` (or ``{"error": ...}``) goes to stdout.
Results keep the input spec order. ``CLOUD2_CLOUD_EXECUTION=0`` forces local.
"""

import json
import math
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

from jsonschema import ValidationError

from physics.engine import validator
from physics.experiments import run_batch

APP_NAME, FUNCTION_NAME = "cloud-squared", "simulate"
MAX_CONTAINERS = 8
REMOTE_TIMEOUT_S = 130
BUNDLED = ("synthetic-playback", "arco-smoke", "era5-easter-2024-regional", "era5-easter-2024-global")
GLOBAL, REGIONAL = "era5-easter-2024-global", "era5-easter-2024-regional"
# The regional crop covers the same 75 hours over 20°W–25°E and 20–55°N.
REGIONAL_BOX = (-20.0, 25.0, 20.0, 55.0)


class Fallback(Exception):
    """Modal is unavailable for this batch; run locally instead."""


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def stderr_emit(event):
    sys.stderr.write(json.dumps(event) + "\n")
    sys.stderr.flush()


def validate(specs):
    """Same rules as physics.experiments.run_batch (copied: physics/ is not ours to
    refactor during the event). Coverage is checked by the solver on whichever
    backend runs the batch."""
    if not isinstance(specs, list) or not 1 <= len(specs) <= 2:
        raise ValueError("Choose one or two pressure levels.")
    samples = 0
    for spec in specs:
        validator.validate(spec)
        if spec["dataset_id"] not in BUNDLED:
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
    anchor = "release_time_utc" if first["direction"] == "forward" else "arrival_time_utc"
    shared = ("dataset_id", "direction", "duration_hours", "step_minutes", anchor)
    if any(any(spec.get(key) != first[key] for key in shared) for spec in specs[1:]):
        raise ValueError("The pressure levels must share a dataset and timeline.")
    for key in ("pressure_hpa", "experiment_id"):
        if len({spec[key] for spec in specs}) != len(specs):
            raise ValueError("Use distinct pressure levels and experiment IDs.")


def modal_datasets():
    from cloud.modal_app import MODAL_DATASETS

    return MODAL_DATASETS


def lookup_function():
    try:
        import modal
    except ImportError as error:
        raise Fallback("modal is not installed") from error
    try:
        function = modal.Function.from_name(APP_NAME, FUNCTION_NAME)
        function.hydrate()
    except Exception as error:  # auth, network, app not deployed
        raise Fallback(f"Modal lookup failed: {type(error).__name__}: {error}") from error
    return function


def run_modal(specs, emit, function=None, datasets=None):
    if os.environ.get("CLOUD2_CLOUD_EXECUTION") == "0":
        raise Fallback("cloud execution disabled (CLOUD2_CLOUD_EXECUTION=0)")
    if datasets is None:
        try:
            datasets = modal_datasets()
        except ImportError as error:
            raise Fallback("modal is not installed") from error
    if any(spec["dataset_id"] not in datasets for spec in specs):
        raise Fallback("dataset not on Modal yet")
    if function is None:
        function = lookup_function()
    workers = min(len(specs), MAX_CONTAINERS)
    emit({"event": "backend", "backend": "modal", "workers": workers})
    results = [None] * len(specs)
    try:
        calls = []
        for spec in specs:
            calls.append(function.spawn(spec))
            emit({"event": "experiment", "experiment_id": spec["experiment_id"], "status": "running", "at": now()})
        with ThreadPoolExecutor(max_workers=len(calls)) as pool:
            futures = {pool.submit(call.get, timeout=REMOTE_TIMEOUT_S): i for i, call in enumerate(calls)}
            for future in as_completed(futures):
                index = futures[future]
                result = future.result()
                results[index] = result
                timing = result.get("timing", {})
                emit({
                    "event": "experiment", "experiment_id": specs[index]["experiment_id"], "status": "complete",
                    "at": now(), "compute_s": timing.get("compute_s"), "container_s": timing.get("container_s"),
                })
    except Exception as error:
        raise Fallback(f"Modal run failed: {type(error).__name__}: {error}") from error
    return results


def run_local(specs, emit):
    emit({"event": "backend", "backend": "local", "workers": 1})
    for spec in specs:
        emit({"event": "experiment", "experiment_id": spec["experiment_id"], "status": "running", "at": now()})
    try:
        results = run_batch(specs)
    except Exception as error:
        for spec in specs:
            emit({"event": "experiment", "experiment_id": spec["experiment_id"], "status": "failed",
                  "at": now(), "error": str(error)})
        raise
    for spec, result in zip(specs, results):
        emit({"event": "experiment", "experiment_id": spec["experiment_id"], "status": "complete",
              "at": now(), "compute_s": result.get("timing", {}).get("compute_s")})
    return results


def regional_twin(specs):
    """The same specs on the regional crop, if every release point lies inside it."""
    west, east, south, north = REGIONAL_BOX
    if any(spec["dataset_id"] != GLOBAL for spec in specs):
        return None
    inside = all(
        west <= p["lon_deg"] <= east and south <= p["lat_deg"] <= north
        for spec in specs for p in spec["initial_particles"]
    )
    return [dict(spec, dataset_id=REGIONAL) for spec in specs] if inside else None


def replayable(results):
    if not any(path["points"] for result in results for path in result["trajectories"]):
        raise ValueError("No valid trajectories to replay.")
    return results


def dispatch(specs, emit=stderr_emit, function=None, datasets=None):
    """Try Modal, then the regional crop on Modal, then the local solver.

    Return {"backend", "results"[, "fallback_reason", "dataset_id"]}; raise on invalid input.
    A regional retry keeps the regional dataset_id in its results, so provenance stays true.
    """
    validate(specs)
    try:
        return {"backend": "modal", "results": replayable(run_modal(specs, emit, function=function, datasets=datasets))}
    except Fallback as first:
        reason = str(first)
    twin = regional_twin(specs)
    if twin:
        emit({"event": "fallback", "reason": f"{reason}; retrying on the regional crop"})
        try:
            results = replayable(run_modal(twin, emit, function=function, datasets=datasets))
            note = f"Global run unavailable ({reason}); ran the regional crop on Modal."
            emit({"event": "dataset", "dataset_id": REGIONAL, "note": note})
            return {"backend": "modal", "dataset_id": REGIONAL, "fallback_reason": note, "results": results}
        except Fallback as second:
            reason = f"{reason}; regional crop: {second}"
    emit({"event": "fallback", "reason": reason})
    return {"backend": "local", "fallback_reason": reason, "results": run_local(specs, emit)}


def main():
    try:
        out = dispatch(json.load(sys.stdin))
    except ValidationError as error:
        field = ".".join(map(str, error.absolute_path)) or "experiment"
        out = {"error": f"Invalid {field}."}
    except (ValueError, OSError) as error:
        out = {"error": str(error)}
    print(json.dumps(out, allow_nan=False))


if __name__ == "__main__":
    main()
