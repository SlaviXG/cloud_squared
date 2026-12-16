"""Planner tests with a canned client. No network or API call is made."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

import planner
from planner import core
from planner.fake import FakeClient

ROOT = Path(__file__).resolve().parents[1]
QUESTION = [
    {
        "role": "user",
        "content": "Could dust from western Algeria reach Germany around 30 March 2024? "
        "200 parcels, 72 h, both levels, 30-minute steps",
    }
]


def experiment(level, **overrides):
    base = {
        "experiment_id": f"dust-fwd-{level}",
        "pressure_hpa": level,
        "direction": "forward",
        "dataset_id": "era5-easter-2024-regional",
        "release_time_utc": "2024-03-27T15:00:00Z",
        "duration_hours": 72,
        "step_minutes": 30,
        "release_area": {"west": -6, "south": 26, "east": 2, "north": 32, "parcel_count": 200},
    }
    return {**base, **overrides}


def tool_response(experiments, text="Forward runs from western Algeria.", receptor=None, tool_id="tu_1"):
    tool_input = {"experiments": experiments}
    if receptor:
        tool_input["receptor_box"] = receptor
    return {
        "stop_reason": "tool_use",
        "content": [
            {"type": "thinking", "thinking": "", "signature": "x"},
            {"type": "text", "text": text},
            {"type": "tool_use", "id": tool_id, "name": "propose_experiments", "input": tool_input},
        ],
    }


@pytest.fixture(autouse=True)
def no_wind_files(monkeypatch):
    # The static window and domain checks still run; skip loading NetCDF files.
    monkeypatch.setattr(core, "_check_winds", lambda spec: None)
    monkeypatch.delenv("CLOUD2_PLANNER_FAKE", raising=False)


def test_valid_spec_passes_through():
    germany = {"west": 6, "south": 47, "east": 15, "north": 55, "name": "Germany"}
    client = FakeClient([tool_response([experiment(850), experiment(700)], receptor=germany)])
    result = planner.plan(QUESTION, client=client)
    assert len(client.calls) == 1
    assert result["reply"] == "Forward runs from western Algeria."
    assert result["receptor_box"] == germany
    specs = result["specs"]
    assert [s["pressure_hpa"] for s in specs] == [850, 700]
    for spec in specs:
        core.validator.validate(spec)
        assert len(spec["initial_particles"]) == 200
        assert spec["duration_hours"] == 72 and spec["step_minutes"] == 30
        assert spec["integrator"] == "rk2" and spec["seed"] == 0
        assert "release_area" not in spec
        lons = [p["lon_deg"] for p in spec["initial_particles"]]
        assert -6 < min(lons) and max(lons) < 2
    call = client.calls[0]
    assert call["model"] == "claude-sonnet-5-5"
    assert call["tools"][0]["name"] == "propose_experiments"
    assert call["max_tokens"] <= 4096
    assert "tool_choice" not in call


def test_invalid_spec_retries_once_then_succeeds():
    bad = [experiment(850, duration_hours=200), experiment(700, duration_hours=200)]
    client = FakeClient([tool_response(bad, tool_id="tu_bad"), tool_response([experiment(850)])])
    result = planner.plan(QUESTION, client=client)
    assert len(client.calls) == 2
    retry = client.calls[1]["messages"]
    assert retry[-2]["role"] == "assistant"
    feedback = retry[-1]["content"][0]
    assert feedback["type"] == "tool_result" and feedback["is_error"] is True
    assert feedback["tool_use_id"] == "tu_bad"
    assert "duration_hours" in feedback["content"]
    assert len(result["specs"]) == 1


def test_invalid_twice_gives_up_clearly():
    outside = experiment(850, release_time_utc="2024-03-30T00:00:00Z")
    client = FakeClient([tool_response([outside])])
    result = planner.plan(QUESTION, client=client)
    assert len(client.calls) == 2
    assert result["specs"] == []
    assert "coverage" in result["validation_error"]
    assert "could not produce" in result["reply"]


@pytest.mark.parametrize(
    "experiments,needle",
    [
        ([experiment(850, pressure_hpa=500)], "pressure_hpa"),
        ([experiment(850, step_minutes=90)], "step_minutes"),
        ([experiment(850), experiment(700, step_minutes=10)], "share step_minutes"),
        ([experiment(850), experiment(700, experiment_id="dust-fwd-850")], "distinct"),
        ([experiment(850, release_area={"west": 50, "south": 26, "east": 52, "north": 30, "parcel_count": 4})], "domain"),
        ([experiment(850, step_minutes=1, release_area={"west": -6, "south": 26, "east": 2, "north": 32, "parcel_count": 225})], "samples"),
    ],
)
def test_batch_limits(experiments, needle):
    with pytest.raises(ValueError, match=needle):
        core.validate_batch([core.to_spec(e) for e in experiments])


def test_locked_field_is_enforced():
    with pytest.raises(ValueError, match="locked"):
        core.validate_batch([core.to_spec(experiment(850))], locked={"step_minutes": 10})


def test_clarifying_question_returns_no_specs():
    client = FakeClient([{"stop_reason": "end_turn", "content": [{"type": "text", "text": "Which dates?"}]}])
    assert planner.plan(QUESTION, client=client) == {"reply": "Which dates?", "specs": []}


def test_no_key_is_a_clear_error(monkeypatch, tmp_path):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(core, "ROOT", tmp_path)
    monkeypatch.setattr(core.load_dotenv, "__defaults__", (tmp_path / ".env",))
    with pytest.raises(planner.PlannerError, match="ANTHROPIC_API_KEY"):
        planner.plan(QUESTION)


def test_grid_has_exact_count():
    for count in (1, 7, 200, 225):
        particles = core.grid_particles({"west": 0, "south": 0, "east": 10, "north": 5, "parcel_count": count})
        assert len(particles) == count
        assert len({p["id"] for p in particles}) == count


def _result(level, direction="forward"):
    points = lambda lon, lat: [
        {"lon_deg": 0, "lat_deg": 30, "time_utc": "2024-03-28T12:00:00Z"},
        {"lon_deg": lon, "lat_deg": lat, "time_utc": "2024-03-29T12:00:00Z"},
    ]
    return {
        "experiment_id": f"run-{level}",
        "pressure_hpa": level,
        "direction": direction,
        "dataset_id": "synthetic-playback",
        "data_kind": "synthetic",
        "status": "complete",
        "trajectories": [
            {"particle_id": "p0", "status": "complete", "points": points(8, 50)},
            {"particle_id": "p1", "status": "complete", "points": points(2, 40)},
            {"particle_id": "p2", "status": "out_of_domain", "points": []},
        ],
        "timing": {"load_s": None, "compute_s": None},
        "warnings": ["Fixed pressure surface. Terrain clearance was not checked."],
    }


def test_summarize_is_deterministic():
    box = {"west": 6, "south": 47, "east": 15, "north": 55}
    results = [_result(850), _result(700)]
    first = planner.summarize(results, box)
    assert first == planner.summarize(list(reversed(results)), box)
    entry = first["experiments"]["run-850"]
    assert entry["counts_by_status"] == {"complete": 2, "out_of_domain": 1}
    assert entry["mean_final"] == {"lon_deg": 5.0, "lat_deg": 45.0}
    assert entry["final_bbox"] == {"west": 2, "south": 40, "east": 8, "north": 50}
    assert entry["receptor_final_fraction"] == round(1 / 3, 3)
    assert entry["start_utc"] == "2024-03-28T12:00:00Z"
    assert json.dumps(first, sort_keys=True) == json.dumps(planner.summarize(results, box), sort_keys=True)


def test_explain_sends_summary_without_tools():
    client = FakeClient([{"stop_reason": "end_turn", "content": [{"type": "text", "text": "One of three parcels."}]}])
    summary = planner.summarize([_result(850)])
    assert planner.explain("Did it reach Germany?", summary, client=client) == {"reply": "One of three parcels."}
    call = client.calls[0]
    assert "tools" not in call
    assert "run-850" in call["messages"][0]["content"]


def _cli(payload, env):
    out = subprocess.run(
        [sys.executable, "-m", "planner"],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        cwd=ROOT,
        env={**os.environ, **env},
        timeout=60,
    )
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


def test_cli_round_trip_with_fake(tmp_path):
    synthetic = experiment(
        850, dataset_id="synthetic-playback", release_time_utc="2024-03-28T12:00:00Z", duration_hours=24
    )
    canned = tmp_path / "canned.json"
    canned.write_text(json.dumps({"responses": [tool_response([synthetic])]}))
    result = _cli({"mode": "plan", "messages": QUESTION}, {"CLOUD2_PLANNER_FAKE": str(canned)})
    assert len(result["specs"]) == 1 and result["specs"][0]["dataset_id"] == "synthetic-playback"

    canned.write_text(json.dumps({"responses": [{"stop_reason": "end_turn", "content": [{"type": "text", "text": "ok"}]}]}))
    explained = _cli(
        {"mode": "explain", "question": "?", "results": [_result(850)]}, {"CLOUD2_PLANNER_FAKE": str(canned)}
    )
    assert explained["reply"] == "ok" and "run-850" in explained["summary"]["experiments"]


def test_cli_errors_are_json():
    assert "mode" in _cli({"mode": "nope"}, {})["error"]
    assert "error" in _cli({"mode": "explain", "results": []}, {})
