import pytest

torch = pytest.importorskip("torch")
from physics.pde_demo import compare, evolve, stencil


def test_centroid_matches_parcel():
    torch.set_num_threads(1)
    r = compare()
    assert r["centroid_east_m"] == pytest.approx(r["expected_east_m"], abs=1e-6)
    assert r["parcel_east_m"] == pytest.approx(r["expected_east_m"], abs=1e-6)
    assert r["mass_ratio"] == pytest.approx(1, abs=1e-12)


def test_diffusion_and_periodic_edge():
    pulse = torch.zeros((5, 5), dtype=torch.float64)
    pulse[0, 0] = 1
    result = evolve(pulse, stencil(0, 0, 0.1, 1, 1), 1)
    assert result[0, 0].item() == pytest.approx(0.6)
    assert result[-1, 0].item() == pytest.approx(0.1)
    assert result.sum().item() == pytest.approx(1)
    with pytest.raises(ValueError):
        stencil(10, 0, 0, 1, 1)
