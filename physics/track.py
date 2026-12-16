"""Small bounded forward runs for the local map selector."""

import json
import math
import sys
from uuid import uuid4

from . import run_experiments


def track(request):
    lon, lat = request["center"]
    radius = request["radius"]
    hours = request["hours"]
    levels = request["levels"]
    if levels not in ([850], [700], [850, 700]) or hours not in (6, 12, 24, 36, 48):
        raise ValueError("Choose 850 or 700 hPa and 6, 12, 24, 36 or 48 hours.")
    if not (0 <= radius <= 500 and -30 <= lon <= 35 and 15 <= lat <= 60):
        raise ValueError(
            "Start inside 30°W–35°E and 15–60°N, with a radius up to 500 km."
        )
    particles = []
    # One point for clicks, otherwise a centre plus two concentric rings.
    rings = [(0, 1)] + ([(0.5, 6), (1, 12)] if radius else [])
    phi = math.radians(lat)
    for fraction, count in rings:
        d = radius * fraction / 6371
        for i in range(count):
            a = 2 * math.pi * i / count
            y = math.asin(
                math.sin(phi) * math.cos(d) + math.cos(phi) * math.sin(d) * math.cos(a)
            )
            x = lon + math.degrees(
                math.atan2(
                    math.sin(a) * math.sin(d) * math.cos(phi),
                    math.cos(d) - math.sin(phi) * math.sin(y),
                )
            )
            particles.append(
                {
                    "id": f"p{len(particles)}",
                    "lat_deg": math.degrees(y) if d else lat,
                    "lon_deg": x,
                }
            )
    if any(
        not (-30 <= p["lon_deg"] <= 35 and 15 <= p["lat_deg"] <= 60) for p in particles
    ):
        raise ValueError("Move the release circle inside the wind grid.")
    group = uuid4().hex
    specs = [
        {
            "experiment_id": f"{group}-{level}",
            "pressure_hpa": level,
            "dataset_id": "synthetic-playback",
            "direction": "forward",
            "duration_hours": hours,
            "release_time_utc": "2024-03-28T12:00:00Z",
            "integrator": "rk2",
            "step_minutes": 10,
            "seed": 42,
            "initial_particles": particles,
        }
        for level in levels
    ]
    return list(run_experiments(specs))


if __name__ == "__main__":
    try:
        print(json.dumps(track(json.load(sys.stdin)), allow_nan=False))
    except (TypeError, KeyError, ValueError) as error:
        print(json.dumps({"error": str(error)}))
