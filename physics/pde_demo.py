"""Optional fixed-weight PDE experiment on a periodic Cartesian grid."""

import json
import math

import numpy as np
import torch
import torch.nn.functional as F

from . import WindField, simulate


def stencil(u, v, diffusivity, spacing, seconds):
    """Explicit upwind advection and five-point diffusion. Rows increase north."""
    if not all(math.isfinite(x) for x in (u, v, diffusivity, spacing, seconds)):
        raise ValueError("All coefficients must be finite")
    if spacing <= 0 or seconds <= 0 or diffusivity < 0:
        raise ValueError("Require dx, dt > 0 and diffusivity >= 0")
    x, y = u * seconds / spacing, v * seconds / spacing
    d = diffusivity * seconds / spacing**2
    center = 1 - abs(x) - abs(y) - 4 * d
    if center < 0:
        raise ValueError("Unstable explicit step. Reduce dt or increase grid spacing.")
    # PyTorch conv2d uses cross-correlation: eastward flow reads the west neighbour.
    return torch.tensor(
        [
            [0, d + max(y, 0), 0],
            [d + max(x, 0), center, d + max(-x, 0)],
            [0, d + max(-y, 0), 0],
        ],
        dtype=torch.float64,
    )[None, None]


def evolve(field, kernel, steps):
    """Apply the same fixed numerical operator to a 2-D tracer for each step."""
    state = field[None, None]
    for _ in range(steps):
        state = F.conv2d(F.pad(state, (1, 1, 1, 1), mode="circular"), kernel)
    return state[0, 0]


def compare():
    # With 60 steps the compact pulse cannot reach either periodic boundary.
    dx = 2000.0
    pulse = torch.zeros((129, 129), dtype=torch.float64)
    pulse[64, 64] = 1.0
    result = evolve(pulse, stencil(10, 0, 50, dx, 60), 60)
    axis = (torch.arange(129) - 64) * dx
    centroid = float((result * axis).sum() / result.sum())
    spec = {
        "experiment_id": "uniform-flow",
        "dataset_id": "test",
        "pressure_hpa": 850,
        "direction": "forward",
        "release_time_utc": "2024-03-28T12:00:00Z",
        "step_minutes": 1,
        "duration_hours": 1,
        "integrator": "rk2",
        "seed": 0,
        "initial_particles": [{"id": "p0", "lon_deg": 0.0, "lat_deg": 0.0}],
    }
    winds = WindField(
        dataset_id="test",
        pressure_hpa=850,
        data_kind="synthetic",
        times=["2024-03-28T12", "2024-03-28T13"],
        latitude=[-1, 1],
        longitude=[-1, 1],
        u=np.full((2, 2, 2), 10.0),
        v=np.zeros((2, 2, 2)),
    )
    end = simulate(spec, winds)["trajectories"][0]["points"][-1]
    return {
        "centroid_east_m": centroid,
        "parcel_east_m": math.radians(end["lon_deg"]) * 6_371_000,
        "mass_ratio": float(result.sum() / pulse.sum()),
        "expected_east_m": 36000,
    }


if __name__ == "__main__":
    torch.set_num_threads(1)
    print(json.dumps(compare(), indent=2))
