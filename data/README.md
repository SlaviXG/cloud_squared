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
