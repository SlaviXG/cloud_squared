"""Dispatcher tests with a fake Modal function: no network, no credits."""

import json
from pathlib import Path

import pytest

from cloud import dispatch

ROOT = Path(__file__).resolve().parents[1]


def specs():
    base = json.loads((ROOT / "data" / "era5-easter-2024-regional.spec.json").read_text())
    base["initial_particles"] = base["initial_particles"][:3]
    return [dict(base, pressure_hpa=level, experiment_id=f"t-{level}") for level in (850, 700)]


class Call:
    def __init__(self, spec, fail):
        self.spec, self.fail = spec, fail

    def get(self, timeout=None):
        if self.fail:
            raise TimeoutError("remote timed out")
        return {"experiment_id": self.spec["experiment_id"], "timing": {"compute_s": 0.1, "container_s": 1.0},
                "trajectories": [{"points": [{"lon_deg": 0, "lat_deg": 0}]}]}


class FakeFunction:
    def __init__(self, fail=False):
        self.fail, self.spawned = fail, []

    def spawn(self, spec):
        self.spawned.append(spec["experiment_id"])
        return Call(spec, self.fail)


@pytest.fixture(autouse=True)
def cloud_on(monkeypatch):
    monkeypatch.delenv("CLOUD2_CLOUD_EXECUTION", raising=False)


def test_modal_path_keeps_order_and_reports_progress():
    events, fake = [], FakeFunction()
    out = dispatch.dispatch(specs(), events.append, function=fake, datasets=("era5-easter-2024-regional",))
    assert out["backend"] == "modal"
    assert [r["experiment_id"] for r in out["results"]] == ["t-850", "t-700"]
    assert events[0] == {"event": "backend", "backend": "modal", "workers": 2}
    done = [e for e in events if e.get("status") == "complete"]
    assert {e["experiment_id"] for e in done} == {"t-850", "t-700"}
    assert all(e["container_s"] == 1.0 for e in done)


def test_remote_error_falls_back_to_local_with_reason():
    events = []
    out = dispatch.dispatch(specs(), events.append, function=FakeFunction(fail=True),
                            datasets=("era5-easter-2024-regional",))
    assert out["backend"] == "local"
    assert "TimeoutError" in out["fallback_reason"]
    assert any(e["event"] == "fallback" for e in events)
    assert [r["experiment_id"] for r in out["results"]] == ["t-850", "t-700"]
    assert events[-1]["status"] == "complete"


def test_dataset_not_on_modal_falls_back():
    fake = FakeFunction()
    out = dispatch.dispatch(specs(), lambda e: None, function=fake, datasets=())
    assert out["fallback_reason"] == "dataset not on Modal yet"
    assert fake.spawned == []


def test_kill_switch_forces_local(monkeypatch):
    monkeypatch.setenv("CLOUD2_CLOUD_EXECUTION", "0")
    fake = FakeFunction()
    out = dispatch.dispatch(specs(), lambda e: None, function=fake, datasets=("era5-easter-2024-regional",))
    assert out["backend"] == "local" and "CLOUD2_CLOUD_EXECUTION=0" in out["fallback_reason"]
    assert fake.spawned == []


def test_invalid_batch_is_rejected_before_dispatch():
    fake = FakeFunction()
    bad = specs()
    bad[1]["experiment_id"] = bad[0]["experiment_id"]
    with pytest.raises(ValueError):
        dispatch.dispatch(bad, lambda e: None, function=fake, datasets=("era5-easter-2024-regional",))
    assert fake.spawned == []


class GlobalFails(FakeFunction):
    """Fails global specs, as if the global container ran out of time; serves the regional crop."""

    def spawn(self, spec):
        self.spawned.append((spec["experiment_id"], spec["dataset_id"]))
        return Call(spec, spec["dataset_id"] == dispatch.GLOBAL)


def global_specs(lon=0.0):
    out = specs()
    for spec in out:
        spec["dataset_id"] = dispatch.GLOBAL
        spec["initial_particles"] = [dict(p, lon_deg=lon) for p in spec["initial_particles"]]
    return out


BOTH = (dispatch.REGIONAL, dispatch.GLOBAL)


def test_global_failure_retries_on_the_regional_crop_and_says_so():
    events, fake = [], GlobalFails()
    out = dispatch.dispatch(global_specs(), events.append, function=fake, datasets=BOTH)
    assert out["backend"] == "modal" and out["dataset_id"] == dispatch.REGIONAL
    assert "regional crop" in out["fallback_reason"]
    assert [d for _, d in fake.spawned] == [dispatch.GLOBAL] * 2 + [dispatch.REGIONAL] * 2
    assert {"event": "dataset", "dataset_id": dispatch.REGIONAL, "note": out["fallback_reason"]} in events


def test_release_outside_the_crop_goes_straight_to_local(monkeypatch):
    monkeypatch.setattr(dispatch, "run_local", lambda specs, emit: ["local"])
    fake = GlobalFails()
    out = dispatch.dispatch(global_specs(lon=60.0), [].append, function=fake, datasets=BOTH)
    assert out == {"backend": "local", "fallback_reason": out["fallback_reason"], "results": ["local"]}
    assert all(d == dispatch.GLOBAL for _, d in fake.spawned)


def test_regional_failure_too_falls_back_locally_with_both_reasons(monkeypatch):
    monkeypatch.setattr(dispatch, "run_local", lambda specs, emit: ["local"])
    out = dispatch.dispatch(global_specs(), [].append, function=FakeFunction(fail=True), datasets=BOTH)
    assert out["backend"] == "local"
    assert "regional crop:" in out["fallback_reason"]


def test_global_on_modal_runs_directly():
    out = dispatch.dispatch(global_specs(), [].append, function=FakeFunction(), datasets=BOTH)
    assert out["backend"] == "modal" and "dataset_id" not in out
