# Cloud² particle engine

Run these from the repository root with Python 3.11+ and uv. The first command needs no weather download.

```sh
uv run python -m physics contracts/fixtures/850.forward.spec.json > /tmp/forward.json
uv run python -m contracts.generate_fixtures
uv run python contracts/check.py
uv run --all-extras python -m pytest -q
node --test tests/playback.test.mjs
```

The generator reads the four existing specs and writes their results for `frontend/preview.html`. Its wind field is synthetic. To see the globe locally, start `npm run dev` in `frontend/` and visit [/preview.html](http://127.0.0.1:5173/preview.html). The globe reads saved JSON, so changing the numerical method requires regenerating the results. Committed examples omit machine-specific timings.

## Python interface

```python
from pathlib import Path
import json
from physics import load_winds, simulate, run_experiments

spec = json.loads(Path("contracts/fixtures/700.spec.json").read_text())
winds = load_winds(spec["dataset_id"], spec["pressure_hpa"])
result = simulate(spec, winds)
print(result["counts"], result["trajectories"][0]["points"][-1])

# Same starting grid and time, different numerical integrator
baseline = dict(spec, experiment_id="700-euler", integrator="euler")
for run in run_experiments([spec, baseline]):
    print(run["experiment_id"], run["timing"])
```

The [request](../contracts/ExperimentSpec.schema.json) supplies explicit initial positions. The seed is recorded for reproducibility of upstream grid generation. Advection itself is deterministic. The local batch iterator reuses winds by dataset and pressure. A future Modal worker can call the same function. Include the `contracts/` directory alongside `physics/` for validation.

## How a parcel moves

1. Start at release UTC for forward runs or arrival UTC for backward runs. Use positive or negative seconds accordingly. Each pressure level has its own independent wind field.
2. At each active position, interpolate eastward and northward wind in m/s between four grid corners and then between bracketing snapshots. Masked or nonfinite data at a corner with positive weight stops the affected path.
3. With latitude φ in radians and R = 6,371,000 m, the angular rates are u / (R cos φ) east and v / R north. Convert to degrees per second. Euler uses those rates immediately. Midpoint RK2 takes a half step, samples again there at the intermediate UTC, then uses the midpoint rates for the full step from the original position.
4. Wrap longitude into [−180°, 180°]. Stop at the poles or outside the spatial or temporal domain. Check the endpoint before recording it. A shorter final step lands exactly on the requested duration to microsecond precision.

The [output](../contracts/ExperimentResult.schema.json) contains every valid point in integration order, including the start and endpoint for complete paths. Each parcel retains its ID and status. A path can be empty if its start is invalid. The run reports missing wind before domain exits when both occur. See `counts` and `warnings` for details. Invalid requests and incompatible wind inputs raise exceptions before integration. Compute time includes building trajectories and excludes JSON encoding. A direct call to `simulate` has no load timing.

## Bringing your own winds

A small [ERA5 sample and request](../data/README.md) are included for an offline one-hour check. Run `uv run --extra netcdf python -m physics data/arco-smoke.spec.json`.

Use `WindField` for arrays of shape (time, latitude, longitude), with separate u and v, or `from_xarray(cropped_dataset, dataset_id, pressure_hpa, data_kind="historical")`. Supply a single contiguous region or a full regular longitude circle without a duplicated meridian. The largest uncovered longitude gap defines the outside of a regional grid. Provide at least two coordinates on each axis. Time samples must be regularly spaced UTC datetimes. Crop in space and time before materializing large datasets.

For NetCDF, set the spec's dataset ID to the file basename without `.nc` and run:

```sh
uv run --extra netcdf python -m physics --data-dir data my-request.json > /tmp/result.json
```

The dataset needs a global `data_kind` attribute of `historical` or `synthetic`. Set it explicitly when exporting the subset. If present, `dataset_id` must match. Use `time` or `valid_time`, `latitude` and `longitude` (or `lat`, `lon`), and `level`, `pressure_level` or `isobaricInhPa` (hPa by default, Pa when declared). Supply `u` and `v` or the ARCO variable names `u_component_of_wind` and `v_component_of_wind` with m/s units. Pre-mask below-ground cells as missing values where possible. There is no vertical motion, terrain test, dust emission, deposition or concentration model.

## Independent PDE check

```sh
uv run --extra pde python -m physics.pde_demo
```

This small experiment evolves a passive scalar on a periodic Cartesian grid with constant wind. Each 3×3 PyTorch convolution applies upwind advection and a five-point diffusion stencil with fixed coefficients. No optimization or training occurs. The nonnegative weights sum to one when `(|u|+|v|) dt/dx + 4 D dt/dx² <= 1`. The example rejects steps outside that limit.

For 10 m/s east over an hour, compare the tracer centroid with the equatorial parcel and the analytical 36 km displacement. The pulse stays away from the periodic seam. First-order upwinding introduces numerical spreading, so the check concerns centroid and conserved mass only. Backward particle runs never reverse diffusion.

Conceptual references include [Claire Heaney's training example](https://github.com/ClaireHeaney/NVIDIA-ICL-training-event-advection-diffusion-example) and [Imperial's AI4PDEs](https://github.com/ImperialCollegeLondon/AI4PDEs). The stencil here is a standalone implementation.
