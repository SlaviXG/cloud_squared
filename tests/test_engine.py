import json
import math
from pathlib import Path
from threading import Barrier, Event, current_thread
from unittest.mock import Mock

import numpy as np
import pytest
from jsonschema import ValidationError

from contracts.check import validator
from physics import WindField, load_winds, run_experiments, simulate

ROOT = Path(__file__).parents[1]
T0 = "2024-03-28T12:00:00Z"
T1 = "2024-03-28T13:00:00Z"
DEGREE = math.pi * 6_371_000 / 180


def field(u=0.0, v=0.0, times=(T0, T1), lat=(-70.0, 70.0), lon=(-10.0, 10.0)):
    shape = (len(times), len(lat), len(lon))
    return WindField(
        dataset_id="test",
        pressure_hpa=850,
        data_kind="synthetic",
        times=times,
        latitude=lat,
        longitude=lon,
        u=np.broadcast_to(u, shape),
        v=np.broadcast_to(v, shape),
    )


def request(*coords, **kwargs):
    spec = {
        "experiment_id": "test-run",
        "dataset_id": "test",
        "pressure_hpa": 850,
        "direction": "forward",
        "release_time_utc": T0,
        "duration_hours": 1,
        "step_minutes": 10,
        "seed": 0,
        "integrator": "euler",
        "initial_particles": [
            {"id": str(i), "lon_deg": x, "lat_deg": y}
            for i, (x, y) in enumerate(coords or [(0, 0)])
        ],
    }
    spec.update(kwargs)
    return spec


def run(spec, winds):
    result = simulate(spec, winds)
    validator("Result").validate(result)
    json.dumps(result, allow_nan=False)
    return result["trajectories"]


@pytest.mark.parametrize("integrator", ["euler", "rk2"])
def test_constant_east_latitude_and_backward(integrator):
    winds = field(10)
    spec = request((0, 0), (0, 60), integrator=integrator)
    paths = run(spec, winds)
    for p, particle in zip(paths, spec["initial_particles"]):
        last = p["points"][-1]
        assert last["time_utc"] == T1
        assert last["lat_deg"] == particle["lat_deg"]
        assert last["lon_deg"] * DEGREE * math.cos(
            math.radians(last["lat_deg"])
        ) == pytest.approx(36000, abs=1e-6)
        particle["lon_deg"] = last["lon_deg"]
    del spec["release_time_utc"]
    spec.update(direction="backward", arrival_time_utc=T1)
    for path in run(spec, winds):
        last = path["points"][-1]
        assert last["time_utc"] == T0
        assert last["lon_deg"] == pytest.approx(0, abs=1e-10)


@pytest.mark.parametrize("u,v", [(0, 0), (0, 10), (5, -2)])
def test_one_euler_step(u, v):
    p = run(request(), field(u, v))[0]["points"][1]
    assert p["lat_deg"] * DEGREE == pytest.approx(v * 600, abs=1e-7)
    assert p["lon_deg"] * DEGREE == pytest.approx(u * 600, abs=1e-7)


def test_interpolation_reversed_axes_and_greenwich():
    t, y, x = np.ogrid[1:-1:-1, 2:-2:-2, -1:2]
    u = 2 * x + 3 * y + 5 * t
    w = field(u, -u, times=(T1, T0), lat=[2, 0], lon=[359, 0, 1])
    uv, domain = w.sample("2024-03-28T12:15:00Z", [-0.5, 0.75], [0.25, 1.5])
    assert domain.all()
    np.testing.assert_allclose(uv, [[1, -1], [7.25, -7.25]], atol=1e-6)
    np.testing.assert_allclose(w.sample(T0, 1, 2)[0], [8, -8])


def test_missing_corner_and_independent_termination():
    u = np.ones((2, 2, 3)) * 10
    u[:, :, 2] = np.nan
    w = field(u, lon=[-1, 0, 1])
    assert w.sample(T0, 0, 0)[0][0] == 10
    paths = run(request((-0.5, 0), (0, 0), (1, 0), (5, 0)), w)
    assert [p["status"] for p in paths] == [
        "complete",
        "missing_wind",
        "missing_wind",
        "out_of_domain",
    ]
    assert [len(p["points"]) for p in paths] == [7, 1, 0, 0]


def test_no_extrapolation_or_invalid_midpoints():
    path = run(request(duration_hours=2), field())[0]
    assert path["status"] == "out_of_domain"
    assert path["points"][-1]["time_utc"] == T1
    paths = run(
        request((0.99, 0), (0, 90), integrator="rk2"),
        field(10, lon=[0, 1], lat=[-90, 90]),
    )
    assert [p["status"] for p in paths] == ["out_of_domain"] * 2
    assert [len(p["points"]) for p in paths] == [1, 0]


@pytest.mark.parametrize("lon", [[179, -180, -179], [0, 90, 180, 270]])
def test_date_line(lon):
    path = run(request((179.9, 0)), field(10, lon=lon))[0]
    assert path["status"] == "complete"
    assert path["points"][-1]["lon_deg"] == pytest.approx(-180.1 + 36000 / DEGREE)


def test_time_dependent_flow_rk2_and_last_short_step():
    winds = field(u=np.array([0.0, 20.0])[:, None, None])
    for kwargs in [{}, {"direction": "backward", "arrival_time_utc": T1}]:
        path = run(request(integrator="rk2", step_minutes=17, **kwargs), winds)[0]
        assert len(path["points"]) == 5
        sign = -1 if kwargs else 1
        assert path["points"][-1]["lon_deg"] * DEGREE == pytest.approx(sign * 36000)


@pytest.mark.parametrize("method", ["euler", "rk2"])
def test_timestep_convergence(method):
    # v(y) = k*y in local metres, so latitude(t) = latitude(0) exp(k*t).
    k = 1 / 7200
    w = field(v=np.array([-70, 70])[None, :, None] * DEGREE * k)
    errors = []
    for minutes in [20, 10, 5]:
        path = run(request((0, 1), integrator=method, step_minutes=minutes), w)[0]
        errors.append(abs(path["points"][-1]["lat_deg"] - math.exp(0.5)))
    assert errors[2] < errors[1] < errors[0]
    assert errors[1] / errors[2] > (3.5 if method == "rk2" else 1.8)


def test_bad_inputs():
    with pytest.raises(ValidationError):
        simulate(request(direction="backward"), field())
    for kwargs in (
        {"pressure_hpa": 700},
        {"dataset_id": "other"},
        {"initial_particles": request()["initial_particles"] * 2},
    ):
        with pytest.raises(ValueError):
            simulate(request(**kwargs), field())
    with pytest.raises(ValueError):
        field(lon=[0, 360])
    with pytest.raises(ValueError):
        field(times=[T0, T1, "2024-03-28T15:00:00Z"])


def test_preview_matches_engine_and_shares_winds():
    files = sorted((ROOT / "contracts" / "fixtures").glob("*.spec.json"))
    assert len(files) == 4
    specs = [json.loads(p.read_text()) for p in files]
    results = list(run_experiments(specs))
    assert sum(r["timing"]["cache_hit"] for r in results) == 2
    for spec, result, path in zip(specs, results, files):
        validator("Result").validate(result)
        assert result["counts"] == {"complete": 9}
        fixture = json.loads(
            path.with_name(path.name.replace(".spec.", ".result.")).read_text()
        )
        assert spec["integrator"] == fixture["parameters"]["integrator"] == "rk2"
        for ref, actual in zip(
            fixture["trajectories"], result["trajectories"], strict=True
        ):
            assert len(actual["points"]) == 289
            for p, q in zip(ref["points"], actual["points"], strict=True):
                assert p["time_utc"] == q["time_utc"]
                assert p["lon_deg"] == pytest.approx(q["lon_deg"], abs=1e-9)
                assert p["lat_deg"] == pytest.approx(q["lat_deg"], abs=1e-9)


def test_netcdf_loader(tmp_path):
    xr = pytest.importorskip("xarray")
    ds = xr.Dataset(
        coords={
            "valid_time": np.array(
                ["2024-03-28T12", "2024-03-28T13"], dtype="datetime64[s]"
            ),
            "pressure_level": ("pressure_level", [70000, 85000], {"units": "Pa"}),
            "longitude": [359.0, 1.0],
            "latitude": [1.0, -1.0],
        },
        attrs={"data_kind": "synthetic"},
    )
    dims = ("pressure_level", "latitude", "longitude", "valid_time")
    data = np.zeros((2, 2, 2, 2))
    data[1] = 10
    ds["u_component_of_wind"] = (dims, data, {"units": "m s**-1"})
    ds["v_component_of_wind"] = (dims, data * 0, {"units": "m/s"})
    ds.to_netcdf(tmp_path / "test.nc", engine="scipy")
    w = load_winds("test", 850, directory=tmp_path)
    assert run(request(), w)[0]["points"][-1]["lon_deg"] * DEGREE == pytest.approx(
        36000
    )
    with pytest.raises(ValueError):
        load_winds("test", 500, directory=tmp_path)


@pytest.mark.parametrize("level,expected", [(850, [8.59, 1.81]), (700, [16.00, 9.85])])
def test_arco_slice(level, expected):
    pytest.importorskip("xarray")
    folder = ROOT / "data"
    spec = json.loads((folder / "arco-smoke.spec.json").read_text())
    spec.update(pressure_hpa=level, experiment_id=f"arco-smoke-{level}")
    winds = load_winds("arco-smoke", level, directory=folder)
    assert winds.data_kind == "historical"
    uv, inside = winds.sample("2024-03-30T00:00:00Z", 0, 35)
    assert inside
    np.testing.assert_allclose(uv, expected, atol=0.005)
    path = run(spec, winds)[0]
    assert path["status"] == "complete" and len(path["points"]) == 7
    end = path["points"][-1]
    assert end["time_utc"] == "2024-03-30T01:00:00Z"
    assert end["lon_deg"] > 0 and end["lat_deg"] > 35


def test_parallel_runs_overlap_preserve_order_and_share_winds(monkeypatch):
    specs = [request(experiment_id="first"), request((0, 60), experiment_id="second")]
    loader = Mock(return_value=field(10))
    serial = list(run_experiments(specs, loader=loader))
    loader.reset_mock()
    together = Barrier(2, timeout=5)
    second_done = Event()

    def finish_second_first(spec, winds):
        together.wait()
        if spec["experiment_id"] == "first":
            assert second_done.wait(timeout=5)
        result = simulate(spec, winds)
        if spec["experiment_id"] == "second":
            second_done.set()
        return result

    monkeypatch.setattr("physics.io.simulate", finish_second_first)
    parallel = list(run_experiments(iter(specs), loader=loader, workers=2))
    loader.assert_called_once_with("test", 850)
    assert [r["timing"]["cache_hit"] for r in parallel] == [False, True]
    for result, expected in zip(parallel, serial, strict=True):
        assert dict(result, timing=None) == dict(expected, timing=None)


@pytest.mark.parametrize("workers", [0, 9, True, 1.5])
def test_invalid_worker_count(workers):
    with pytest.raises(ValueError):
        list(run_experiments([], workers=workers))


def test_worker_error_stops_bounded_batch():
    def specs():
        yield request(initial_particles=request()["initial_particles"] * 2)
        yield request(experiment_id="second")
        pytest.fail("Read past the worker limit before yielding the first result")

    with pytest.raises(ValueError, match="Particle IDs must be unique"):
        list(run_experiments(specs(), loader=Mock(return_value=field()), workers=2))


def test_parallel_arco_playback_matches_saved_results():
    pytest.importorskip("xarray")
    folder = ROOT / "data"
    base = json.loads((folder / "arco-smoke.spec.json").read_text())
    specs = [base, dict(base, pressure_hpa=700, experiment_id="arco-smoke-700")]
    saved = json.loads((folder / "arco-smoke.results.json").read_text())
    caller = current_thread()

    def load_on_caller(dataset, level):
        assert current_thread() is caller
        return load_winds(dataset, level, directory=folder)

    results = run_experiments(specs, loader=load_on_caller, workers=2)
    for result, expected in zip(results, saved, strict=True):
        validator("Result").validate(expected)
        assert expected["data_kind"] == "historical"
        assert expected["timing"] == {"load_s": None, "compute_s": None}
        assert dict(result, trajectories=None, timing=None) == dict(
            expected, trajectories=None, timing=None
        )
        (path,) = result["trajectories"]
        (reference,) = expected["trajectories"]
        assert len(path["points"]) == 7
        assert path["particle_id"] == reference["particle_id"]
        assert path["status"] == reference["status"] == "complete"
        for point, target in zip(path["points"], reference["points"], strict=True):
            assert point == pytest.approx(target, abs=1e-9)
