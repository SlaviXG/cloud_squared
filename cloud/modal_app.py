"""Run independent Cloud² experiments on Modal CPU workers.

Each ExperimentSpec runs in its own container with the same Python solver used
locally. Modal adds parallel workers, not physics. The deployed app is used by
`python -m cloud.dispatch` (Modal by default, local fallback; set
CLOUD2_CLOUD_EXECUTION=0 to force local).

    .venv/bin/python -m modal deploy cloud/modal_app.py      # deploy (scales to zero)
    .venv/bin/python -m modal run cloud/modal_app.py         # remote vs local comparison
"""

import json
import os
import time
from pathlib import Path

import modal

ROOT = Path(__file__).resolve().parents[1]
DATASET = "era5-easter-2024-regional"

# Datasets baked into the image. Start small: only the 31 MB regional file.
# To add the global dataset later (1.26 GB upload, ~631 MB per level in memory),
# uncomment the next line and redeploy:
MODAL_DATASETS = ("era5-easter-2024-regional",)
# MODAL_DATASETS = ("era5-easter-2024-regional", "era5-easter-2024-global")

image = modal.Image.debian_slim(python_version="3.12").uv_pip_install(
    "numpy>=1.26", "jsonschema[format-nongpl]>=4.20", "xarray>=2024.1", "scipy>=1.12"
)
for _name in MODAL_DATASETS:
    # copy=True bakes the file into a cached image layer, so it uploads once.
    image = image.add_local_file(ROOT / "data" / f"{_name}.nc", remote_path=f"/root/data/{_name}.nc", copy=True)
image = image.add_local_dir(ROOT / "contracts", remote_path="/root/contracts").add_local_python_source("physics")
app = modal.App("cloud-squared", image=image)


# Guardrails from the brief: CPU only, short timeout, no retries, bounded fan-out, scale to zero.
@app.function(
    cpu=1.0, memory=3072, timeout=120, retries=0, max_containers=8, min_containers=0, scaledown_window=10
)
def simulate(spec: dict) -> dict:
    from physics import load_winds, run_experiments
    from physics.coverage import check_coverage

    started = time.perf_counter()
    if spec["dataset_id"] not in MODAL_DATASETS and spec["dataset_id"] != "synthetic-playback":
        raise ValueError("dataset not on Modal yet")
    field = load_winds(spec["dataset_id"], spec["pressure_hpa"], directory="/root/data")
    check_coverage(spec, field)
    result = next(run_experiments([spec], loader=lambda d, p: field))
    result["timing"]["container_s"] = time.perf_counter() - started
    return result


def specs_for(levels=(850, 700)):
    base = json.loads((ROOT / "data" / f"{DATASET}.spec.json").read_text())
    return [dict(base, pressure_hpa=level, experiment_id=f"modal-{DATASET}-{level}") for level in levels]


def max_difference(a, b):
    worst = 0.0
    for left, right in zip(a["trajectories"], b["trajectories"]):
        for p, q in zip(left["points"], right["points"]):
            worst = max(worst, abs(p["lon_deg"] - q["lon_deg"]), abs(p["lat_deg"] - q["lat_deg"]))
    return worst


@app.local_entrypoint()
def main():
    if os.environ.get("CLOUD2_CLOUD_EXECUTION") == "0":
        raise SystemExit("Cloud execution is disabled (CLOUD2_CLOUD_EXECUTION=0).")
    specs = specs_for()
    started = time.perf_counter()
    remote = list(simulate.map(specs))
    wall = time.perf_counter() - started
    local = json.loads((ROOT / "data" / f"{DATASET}.results.json").read_text())
    for spec, result in zip(specs, remote):
        twin = next(r for r in local if r["pressure_hpa"] == spec["pressure_hpa"])
        print(
            f"{spec['pressure_hpa']} hPa: {result['status']} {result['counts']}, "
            f"compute {result['timing']['compute_s']:.3f} s, container {result['timing']['container_s']:.3f} s, "
            f"max |Δ| vs local {max_difference(result, twin):.2e}°"
        )
    print(f"{len(specs)} Modal workers, wall {wall:.2f} s including dispatch and cold start")
