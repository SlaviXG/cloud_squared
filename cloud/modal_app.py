"""Run independent Cloud² experiments on Modal CPU workers and compare with local.

Each ExperimentSpec runs in its own container with the same Python solver used
locally. Modal adds parallel workers, not physics. Nothing runs unless
CLOUD2_CLOUD_EXECUTION=1 is set, per the brief's credits-only policy.

    CLOUD2_CLOUD_EXECUTION=1 .venv/bin/python -m modal run cloud/modal_app.py
"""

import json
import os
import time
from pathlib import Path

import modal

ROOT = Path(__file__).resolve().parents[1]
DATASET = "era5-easter-2024-regional"

image = (
    modal.Image.debian_slim(python_version="3.12")
    .uv_pip_install("numpy>=1.26", "jsonschema[format-nongpl]>=4.20", "xarray>=2024.1", "scipy>=1.12")
    .add_local_python_source("physics")
    .add_local_dir(ROOT / "contracts", remote_path="/root/contracts")
    .add_local_file(ROOT / "data" / f"{DATASET}.nc", remote_path=f"/root/data/{DATASET}.nc")
)
app = modal.App("cloud-squared", image=image)


# Guardrails from the brief: CPU only, small memory, short timeout, no retries, bounded fan-out.
@app.function(cpu=1.0, memory=2048, timeout=120, retries=0, max_containers=8, scaledown_window=10)
def simulate(spec: dict) -> dict:
    from physics import load_winds, run_experiments

    started = time.perf_counter()
    result = next(run_experiments([spec], loader=lambda d, p: load_winds(d, p, directory="/root/data")))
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
    if os.environ.get("CLOUD2_CLOUD_EXECUTION") != "1":
        raise SystemExit("Cloud execution is disabled. Set CLOUD2_CLOUD_EXECUTION=1 after the billing preflight.")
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
