import pytest

from physics.track import track


@pytest.mark.parametrize("radius,count", [(0, 1), (70, 19)])
def test_selected_region(radius, count):
    results = track(
        {"center": [1.5, 30.5], "radius": radius, "levels": [850, 700], "hours": 6}
    )
    assert [run["pressure_hpa"] for run in results] == [850, 700]
    for run in results:
        assert run["counts"] == {"complete": count}
        assert run["direction"] == "forward" and run["data_kind"] == "synthetic"
        assert run["parameters"]["integrator"] == "rk2"
        assert len(run["trajectories"][0]["points"]) == 37


def test_invalid_circle():
    with pytest.raises(ValueError):
        track({"center": [35, 30], "radius": 70, "levels": [700], "hours": 6})
