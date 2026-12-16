"""Wind adapters and local execution. No network or cloud dependency."""

import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from .engine import simulate
from .wind import WindField


def _synthetic(pressure_hpa):
    """Smooth, time-varying test winds on an hourly grid. No observations."""
    if pressure_hpa not in (850, 700):
        raise ValueError("Synthetic demo supports 850 and 700 hPa")
    times = np.datetime64("2024-03-28T12") + np.arange(49).astype("timedelta64[h]")
    lat = np.arange(15.0, 61.0)
    lon = np.arange(-30.0, 36.0)
    t, y, x = np.ogrid[:49, 15:61, -30:36]
    phase = 2 * np.pi * t / 48
    # Zonal shear and a travelling wave give different paths from nearby origins.
    u = 3 + 6 * np.cos(phase) + 3 * np.sin((y - 36) / 3) + 2 * np.sin(x / 5)
    v = (7 if pressure_hpa == 850 else 11) + 1.6 * np.sin(phase + x / 4) + np.cos(y / 3)
    return WindField(
        dataset_id="synthetic-playback",
        pressure_hpa=pressure_hpa,
        data_kind="synthetic",
        times=times,
        latitude=lat,
        longitude=lon,
        u=u,
        v=v,
    )


def from_xarray(ds, dataset_id, pressure_hpa, *, data_kind):
    """Read one level from an already cropped ERA5-style xarray Dataset."""

    def key(options):
        for name in options:
            if name in ds:
                return name
        raise ValueError(f"Expected one of {options}")

    level = key(("level", "pressure_level", "isobaricInhPa"))
    t = key(("time", "valid_time"))
    y = key(("latitude", "lat"))
    x = key(("longitude", "lon"))
    if not np.issubdtype(ds[t].dtype, np.datetime64):
        raise ValueError("Decode time into UTC datetimes before loading")
    unit = ds[level].attrs.get("units", "hPa").lower()
    if unit not in (
        "pa",
        "hpa",
        "hectopascal(hpa)",
        "hectopascal",
        "millibars",
        "millibar",
        "mbar",
        "mb",
    ):
        raise ValueError(f"Unexpected pressure unit {unit}")
    target = pressure_hpa * (100 if unit == "pa" else 1)
    if ds[level].ndim:
        if target not in ds[level].values:
            raise ValueError(f"Missing {pressure_hpa} hPa level")
        ds = ds.sel({level: target})
    elif ds[level].item() != target:
        raise ValueError("Wrong pressure level")

    def component(options):
        var = ds[key(options)]
        units = var.attrs.get("units", "").lower().replace(" ", "")
        if units not in ("ms**-1", "ms^-1", "ms-1", "m/s"):
            raise ValueError(f"{var.name} must specify m/s units")
        return var.transpose(t, y, x).values

    return WindField(
        dataset_id=dataset_id,
        pressure_hpa=pressure_hpa,
        data_kind=data_kind,
        times=ds[t].values,
        latitude=ds[y].values,
        longitude=ds[x].values,
        u=component(("u", "u_component_of_wind")),
        v=component(("v", "v_component_of_wind")),
    )


def load_winds(dataset_id, pressure_hpa, *, directory="data"):
    """Resolve the synthetic demo or a named local NetCDF file."""
    if dataset_id == "synthetic-playback":
        return _synthetic(pressure_hpa)
    if not dataset_id or Path(dataset_id).name != dataset_id:
        raise ValueError("Use a dataset ID, not a path")
    import xarray as xr

    with xr.open_dataset(Path(directory) / f"{dataset_id}.nc") as ds:
        if ds.attrs.get("dataset_id", dataset_id) != dataset_id:
            raise ValueError("File dataset_id does not match request")
        return from_xarray(
            ds, dataset_id, pressure_hpa, data_kind=ds.attrs.get("data_kind")
        )


def run_experiments(experiments, *, loader=load_winds, workers=1):
    """Yield results in request order, with up to eight local simulations in flight.

    One worker runs lazily on the caller's thread. With more workers, keep
    the input specs immutable until their results arrive.
    """
    if type(workers) is not int or not 1 <= workers <= 8:
        raise ValueError("workers must be an integer from 1 to 8")

    fields = {}

    def prepare(spec):
        # Keep NetCDF access and cache updates on the caller's thread.
        key = (spec["dataset_id"], spec["pressure_hpa"])
        started = time.perf_counter()
        cached = key in fields
        if not cached:
            fields[key] = loader(*key)
        load_s = time.perf_counter() - started
        return spec, fields[key], load_s, cached

    def run(spec, winds, load_s, cached):
        result = simulate(spec, winds)
        result["timing"].update(load_s=load_s, cache_hit=cached)
        return result

    if workers == 1:
        for spec in experiments:
            yield run(*prepare(spec))
        return

    pending = deque()
    pool = ThreadPoolExecutor(max_workers=workers)
    try:
        for spec in experiments:
            pending.append(pool.submit(run, *prepare(spec)))
            if len(pending) == workers:
                yield pending.popleft().result()
        while pending:
            yield pending.popleft().result()
    finally:
        pool.shutdown(wait=True, cancel_futures=True)
