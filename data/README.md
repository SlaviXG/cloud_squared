# One-hour ERA5 integration check

```sh
uv run --extra netcdf python -m physics data/arco-smoke.spec.json
```

Contains modified Copernicus Climate Change Service information (2024). This subset of [ERA5 pressure-level reanalysis](https://doi.org/10.24381/cds.bd0915c6) was obtained via [Google Research ARCO-ERA5](https://github.com/google-research/arco-era5). The crop and derived parcel positions are our own. Neither the European Commission nor ECMWF is responsible for any use of the information.

The local file `arco-smoke.nc` contains hourly u and v in m/s at 00 and 01 UTC on 30 March 2024. The grid spans 33–37°N and 0–3°E at 0.25° resolution on 700 and 850 hPa. Only the region and times were selected. The pressure coordinates and winds retain their source units. The global attributes describe the local subset. This small check cannot support the full two-day trajectory experiment.

To reproduce the selection, open `gs://gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3` anonymously with xarray, consolidated Zarr format 2 and chunks=None. Select `u_component_of_wind` and `v_component_of_wind` before loading. The source chunks cover whole global snapshots, so prefer the included sample for tests.

```python
winds = ds[["u_component_of_wind", "v_component_of_wind"]].sel(
    time=slice("2024-03-30T00", "2024-03-30T01"), level=[700, 850],
    latitude=slice(37, 33), longitude=slice(0, 3)
).load()
winds.attrs = dict(dataset_id="arco-smoke", data_kind="historical", source=uri)
winds.to_netcdf("data/arco-smoke.nc", engine="scipy")
```

## Preparing a regional historical run

Run the regional download from the repository root with network access. It reads the public Google Research archive anonymously and saves the 49 hourly snapshots from 28 March 12:00 UTC to 30 March 12:00 UTC, 2024. The crop covers 20°W–25°E and 20–55°N at both pressure levels. The archive may transfer full global chunks while extracting this smaller region.

```sh
uv run --extra netcdf --with 'zarr>=3' --with gcsfs python -m data.prepare_era5
```

The default output is `data/era5-easter-2024-regional.nc`. The preparation command preserves the hourly data, records the bounds and provenance, and checks for missing timestamps. Review the wind coverage and study anchors before interpreting a regional replay.

The bundled sample supports starts inside its Algeria grid and trajectories whose
requested interval stays within 00:00–01:00 UTC. Forward starts anchor the
earliest time and backward arrivals anchor the latest time. The coverage check
also requires finite wind at each starting parcel. The solver reports domain
exits and missing winds encountered later along a path.

For a 48-hour Easter case, choose release and arrival anchors from the observation
timeline, then include hourly snapshots at or before the earliest run time and
at or after the latest. An hour-aligned 48-hour pair needs 49 snapshots. A
75-hour interval spanning ten anchors spaced three hours apart needs 76
snapshots when the endpoints are hour-aligned.

Crop both 850 and 700 hPa over the North African source, the connecting
Mediterranean and European corridor, and the German receptor. Include space
around the candidate paths for lateral transport and interpolation. Check the
resulting spatial and temporal bounds before expanding the ensemble.

Use the selection above with the chosen bounds, times, and both pressure levels.
Save the crop locally as `data/<dataset_id>.nc` and set its global attributes as
in the example. Record the source dataset version, bounding box, UTC interval,
grid spacing, levels, missing values, and any terrain mask alongside it. Use
that dataset ID in both pressure-level requests. The pressure surfaces can lie
below terrain, so check surface pressure before drawing scientific conclusions
from those paths.
