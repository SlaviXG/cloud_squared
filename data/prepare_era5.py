"""Download a bounded regional wind subset from the public ARCO-ERA5 store."""

from argparse import ArgumentParser
from pathlib import Path
from tempfile import NamedTemporaryFile

import numpy as np
import xarray as xr

SOURCE = "gs://gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3"
COMPONENTS = ["u_component_of_wind", "v_component_of_wind"]


def select_winds(dataset, start, end, bounds):
    west, south, east, north = bounds
    # Integer indices let xarray read the spatial subset across Greenwich.
    lon = (dataset.longitude.values + 180) % 360 - 180
    lat = dataset.latitude.values
    winds = dataset[COMPONENTS].sel(time=slice(start, end), level=[700, 850])
    winds = winds.isel(
        longitude=np.flatnonzero((lon >= west) & (lon <= east)),
        latitude=np.flatnonzero((lat >= south) & (lat <= north)),
    )
    expected = np.arange(start, end + np.timedelta64(1, "h"), dtype="datetime64[h]")
    if not np.array_equal(winds.time.values, expected):
        raise ValueError("The archive does not cover every requested hourly timestamp.")
    if min(winds.sizes["latitude"], winds.sizes["longitude"]) < 2:
        raise ValueError("The region needs at least two grid cells on each axis.")
    return winds


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--start", default="2024-03-28T12:00")
    parser.add_argument("--end", default="2024-03-30T12:00")
    parser.add_argument(
        "--bounds",
        nargs=4,
        type=float,
        default=(-20, 20, 25, 55),
        metavar=("WEST", "SOUTH", "EAST", "NORTH"),
    )
    parser.add_argument(
        "--output", type=Path, default=Path("data/era5-easter-2024-regional.nc")
    )
    args = parser.parse_args()
    start, end = np.datetime64(args.start), np.datetime64(args.end)
    west, south, east, north = args.bounds
    if (
        np.isnat(start)
        or np.isnat(end)
        or start != start.astype("datetime64[h]")
        or end != end.astype("datetime64[h]")
        or not np.timedelta64(0, "h") < end - start <= np.timedelta64(75, "h")
    ):
        parser.error(
            "Provide an increasing, hour-aligned UTC interval of at most 75 hours."
        )
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        parser.error(
            "Use an increasing west, south, east, north box in signed degrees."
        )
    if args.output.suffix != ".nc" or args.output.exists():
        parser.error("Choose a new .nc output file.")

    with xr.open_zarr(
        SOURCE,
        chunks=None,
        storage_options={"token": "anon"},
        zarr_format=2,
        consolidated=True,
    ) as source:
        crop = select_winds(source, start, end, args.bounds).load()
    crop.attrs = {
        "dataset_id": args.output.stem,
        "data_kind": "historical",
        "source": SOURCE,
        "requested_bounds_wsen": ",".join(map(str, args.bounds)),
        "terrain_mask": "not applied",
        "attribution": "Contains modified Copernicus Climate Change Service information (2024).",
    }
    with NamedTemporaryFile(
        dir=args.output.parent, suffix=".nc.part", delete=False
    ) as stage:
        temporary = Path(stage.name)
    try:
        crop.to_netcdf(temporary, engine="scipy")
        temporary.rename(args.output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f"{args.output}: {dict(crop.sizes)}")


if __name__ == "__main__":
    main()
