"""Validate a run's starting conditions against a loaded wind field."""

import numpy as np

from .wind import WindField, utc64


def check_coverage(spec: dict, field: WindField) -> None:
    """Check a schema-validated request's time span and initial wind samples."""
    if (spec["dataset_id"], spec["pressure_hpa"]) != (
        field.dataset_id,
        field.pressure_hpa,
    ):
        raise ValueError("Experiment and wind dataset/pressure must match")

    forward = spec["direction"] == "forward"
    anchor = "release_time_utc" if forward else "arrival_time_utc"
    start = utc64(spec[anchor])
    duration = round(spec["duration_hours"] * 3_600_000_000)
    start_us = int(start.astype(np.int64))
    end_us = start_us + (duration if forward else -duration)
    earliest_us, latest_us = field.times[[0, -1]].astype(np.int64).tolist()
    if min(start_us, end_us) < earliest_us or max(start_us, end_us) > latest_us:
        earliest, latest = (
            time.item().isoformat() + "Z" for time in field.times[[0, -1]]
        )
        raise ValueError(
            f"Requested time interval is outside wind coverage ({earliest} to {latest})"
        )

    particles = spec["initial_particles"]
    velocity, inside = field.sample(
        start,
        [particle["lon_deg"] for particle in particles],
        [particle["lat_deg"] for particle in particles],
    )
    if not inside.all():
        raise ValueError("A starting parcel is outside wind grid coverage")
    if not np.isfinite(velocity).all():
        raise ValueError("Wind is missing at a starting parcel")
