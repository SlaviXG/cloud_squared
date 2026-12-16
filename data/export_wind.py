"""Pack a regional ERA5 NetCDF into a compact wind grid for the globe's wind layer.

Display only: the solver reads the NetCDF itself. The browser gets u and v as signed
bytes at a coarser step, with the scale and bounds in a JSON header.
"""

import json
from argparse import ArgumentParser
from pathlib import Path

import numpy as np
import xarray as xr

LEVELS = [850, 700]


def pack(dataset, stride, scale):
    lon = (dataset.longitude.values + 180) % 360 - 180
    order = np.argsort(lon)
    ds = dataset.isel(longitude=order).assign_coords(longitude=lon[order])
    ds = ds.sortby("latitude", ascending=False)
    ds = ds.isel(latitude=slice(None, None, stride), longitude=slice(None, None, stride))
    # A full circle of longitudes gets its first column repeated at +360 so the
    # browser can sample across the date line without a gap.
    step = float(ds.longitude[1] - ds.longitude[0])
    if abs(float(ds.longitude[-1] - ds.longitude[0]) + step - 360) < 1e-6:
        wrap = ds.isel(longitude=[0]).assign_coords(longitude=ds.longitude[:1] + 360)
        ds = xr.concat([ds, wrap], dim="longitude")
    u = ds["u_component_of_wind"].sel(level=LEVELS).transpose("level", "time", "latitude", "longitude")
    v = ds["v_component_of_wind"].sel(level=LEVELS).transpose("level", "time", "latitude", "longitude")
    if not (np.isfinite(u.values).all() and np.isfinite(v.values).all()):
        raise ValueError("The wind grid has missing values.")
    grid = np.stack([u.values, v.values], axis=-1)
    packed = np.clip(np.round(grid / scale), -127, 127).astype(np.int8)
    lats, lons = ds.latitude.values, ds.longitude.values
    header = {
        "dataset_id": dataset.attrs.get("dataset_id"),
        "data_kind": "historical",
        "attribution": dataset.attrs.get("attribution"),
        "display_only": True,
        "levels_hpa": LEVELS,
        "times_utc": [str(t)[:19] + "Z" for t in ds.time.values.astype("datetime64[s]")],
        "west": float(lons[0]),
        "east": float(lons[-1]),
        "north": float(lats[0]),
        "south": float(lats[-1]),
        "nx": int(len(lons)),
        "ny": int(len(lats)),
        "scale_ms": scale,
        "max_speed_ms": float(np.hypot(grid[..., 0], grid[..., 1]).max()),
        "layout": "int8[level][time][row from north][column from west][u,v]",
    }
    return header, packed


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    parser.add_argument("--stride", type=int, default=2, help="Keep every nth grid point.")
    parser.add_argument("--scale", type=float, default=0.5, help="Metres per second per step.")
    args = parser.parse_args()
    with xr.open_dataset(args.dataset) as ds:
        header, packed = pack(ds.load(), args.stride, args.scale)
    base = args.dataset.with_suffix("")
    Path(f"{base}.wind.bin").write_bytes(packed.tobytes())
    Path(f"{base}.wind.json").write_text(json.dumps(header, indent=1) + "\n")
    print(f"{base}.wind.bin: {packed.nbytes} bytes, max {header['max_speed_ms']:.1f} m/s")


if __name__ == "__main__":
    main()
