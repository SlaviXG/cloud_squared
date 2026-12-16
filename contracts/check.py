"""Validate the shared schemas and the four complete playback examples."""
import json
from datetime import datetime, timedelta
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).parent


def read(name):
    return json.loads((ROOT / name).read_text())


def validator(title):
    schema = read(f"Experiment{title}.schema.json")
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema, format_checker=FormatChecker())


def utc(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def check(level, direction):
    forward = direction == "forward"
    prefix = f"{level}.forward" if forward else str(level)
    spec = read(f"fixtures/{prefix}.spec.json")
    result = read(f"fixtures/{prefix}.result.json")
    validator("Spec").validate(spec)
    validator("Result").validate(result)
    for key in ("experiment_id", "pressure_hpa", "direction"):
        assert spec[key] == result[key]
    assert spec["pressure_hpa"] == level and spec["direction"] == direction
    assert result["data_kind"] == "synthetic" and result["status"] == "complete"
    starts = {p["id"]: p for p in spec["initial_particles"]}
    assert len(starts) == len(spec["initial_particles"]) == len(result["trajectories"])
    start = utc(spec["release_time_utc" if forward else "arrival_time_utc"])
    step = timedelta(minutes=spec["step_minutes"])
    for path in result["trajectories"]:
        initial = starts.pop(path["particle_id"])
        assert path["status"] == "complete"
        points = path["points"]
        assert (len(points) - 1) * step == timedelta(hours=spec["duration_hours"])
        for key in ("lon_deg", "lat_deg"):
            assert points[0][key] == initial[key]
        for i, point in enumerate(points):
            assert utc(point["time_utc"]) == start + (i if forward else -i) * step
    print(f"{level} hPa {direction} passed with {len(result['trajectories'])} paths")


if __name__ == "__main__":
    for pressure in (850, 700):
        for direction in ("forward", "backward"):
            check(pressure, direction)
