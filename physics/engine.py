"""Horizontal parcel advection on a fixed pressure surface."""

import json
import time
from collections import Counter
from pathlib import Path

import numpy as np
from jsonschema import Draft202012Validator, FormatChecker

from .wind import WindField, utc64

RADIUS_M = 6_371_000.0
SCHEMA = (
    Path(__file__).resolve().parents[1] / "contracts" / "ExperimentSpec.schema.json"
)
validator = Draft202012Validator(
    json.loads(SCHEMA.read_text()), format_checker=FormatChecker()
)


def _rates(uv, latitude):
    """Convert east/north m/s to longitude/latitude degrees per second."""
    rates = np.rad2deg(uv / RADIUS_M)
    rates[:, 0] /= np.cos(np.deg2rad(latitude))
    return rates


def _advance(start, rates, seconds):
    xy = start + rates * seconds
    outside = (xy[:, 0] < -180) | (xy[:, 0] > 180)
    xy[outside, 0] = (xy[outside, 0] + 180) % 360 - 180
    return xy


def simulate(experiment: dict, wind_field: WindField) -> dict:
    """Run one validated ExperimentSpec. Input errors raise, path errors stay local."""
    validator.validate(experiment)
    spec = experiment
    if (
        spec["dataset_id"] != wind_field.dataset_id
        or spec["pressure_hpa"] != wind_field.pressure_hpa
    ):
        raise ValueError("Experiment and wind dataset/pressure must match")
    particles = spec["initial_particles"]
    if len({p["id"] for p in particles}) != len(particles):
        raise ValueError("Particle IDs must be unique")
    forward = spec["direction"] == "forward"
    anchor = "release_time_utc" if forward else "arrival_time_utc"
    start = utc64(spec[anchor])
    sign = 1 if forward else -1
    duration = round(spec["duration_hours"] * 3_600_000_000)
    step = round(spec["step_minutes"] * 60_000_000)
    if min(duration, step) < 1:
        raise ValueError("Duration and step must be at least one microsecond")
    paths = [
        {"particle_id": p["id"], "status": "complete", "points": []} for p in particles
    ]
    active = np.arange(len(paths))
    xy = np.array([[p["lon_deg"], p["lat_deg"]] for p in particles], float)

    def sample(ids, positions, when):
        uv, inside = wind_field.sample(when, positions[:, 0], positions[:, 1])
        keep = inside & np.isfinite(uv).all(axis=1)
        for idx in np.flatnonzero(~keep):
            paths[ids[idx]]["status"] = (
                "missing_wind" if inside[idx] else "out_of_domain"
            )
        return keep, _rates(uv[keep], positions[keep, 1])

    started = time.perf_counter()
    elapsed = 0
    while active.size:
        when = start + np.timedelta64(sign * elapsed, "us")
        keep, rates = sample(active, xy, when)
        active, xy = active[keep], xy[keep]
        stamp = when.item().isoformat() + "Z"
        for idx, (lon, lat) in zip(active, xy):
            paths[idx]["points"].append(
                {"lon_deg": float(lon), "lat_deg": float(lat), "time_utc": stamp}
            )
        if elapsed == duration or not active.size:
            break
        dt = min(step, duration - elapsed)
        seconds = sign * dt / 1e6
        if spec["integrator"] == "rk2":
            midpoint = _advance(xy, rates, seconds / 2)
            keep, rates = sample(
                active, midpoint, when + np.timedelta64(sign * (dt // 2), "us")
            )
            active, xy = active[keep], xy[keep]
        xy = _advance(xy, rates, seconds)
        elapsed += dt
    compute_s = time.perf_counter() - started
    counts = Counter(p["status"] for p in paths)
    warnings = ["Fixed pressure surface. Terrain clearance was not checked."]
    if wind_field.data_kind == "synthetic":
        warnings.append("Synthetic wind field. These paths are for demonstration only.")
    status = "complete"
    for reason in ("out_of_domain", "missing_wind"):
        if counts[reason]:
            status = reason
            warnings.append(f"{counts[reason]} trajectories stopped: {reason}.")
    return {
        "experiment_id": spec["experiment_id"],
        "pressure_hpa": spec["pressure_hpa"],
        "direction": spec["direction"],
        "dataset_id": wind_field.dataset_id,
        "status": status,
        "data_kind": wind_field.data_kind,
        "trajectories": paths,
        "timing": {"load_s": None, "compute_s": compute_s},
        "warnings": warnings,
        "counts": dict(counts),
        "parameters": {
            k: spec[k]
            for k in (anchor, "duration_hours", "step_minutes", "integrator", "seed")
        },
        "model": "spherical-advection-v1",
    }
