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
