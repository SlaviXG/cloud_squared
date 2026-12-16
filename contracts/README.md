# Cloud² playback handoff

These draft JSON schemas implement [section 4.2](../Cloud2-project-brief.md#42-proposed-shared-contract-freeze-this-early). The [particle engine](../physics/README.md) integrates the four preview requests using synthetic gridded winds. These runs test the interface and provide no evidence about the historical dust event.

## For Astra

Import `../../contracts/fixtures/850.forward.result.json` and `../../contracts/fixtures/700.forward.result.json` for the default forward view, or omit `.forward` for backward runs, from a module directly in `frontend/src/`. Pass each object as an ExperimentResult to the same renderer. Keep file loading separate so the backend can replace these imports. Match requests and results by experiment_id. Particle IDs are local to each experiment.

- Keep **Synthetic winds** visible for synthetic results and show pressure in hPa. Display warnings and leave null timings unavailable.
- Use [lon_deg, lat_deg] for map positions. For backward paths, calculate elapsed seconds as (Date.parse(first.time_utc) - Date.parse(point.time_utc)) / 1000. Keep point order. The UTC clock counts down while elapsed seconds increase.
- Forward examples start over Algeria at 12 UTC on 28 March 2024 (`release_time_utc`) and advance 48 hours. Backward examples start over Germany at 12 UTC on 30 March 2024 (`arrival_time_utc`) and run back 48 hours. These are independent illustrations. Use the timestamps for playback so shorter paths can stop at their last valid position. Skip empty paths.
- The paired spec files describe starting positions. Playback should work from results alone.

## Draft choices for integration

The brief leaves some names open. These schemas use historical for data derived from historical winds, rk2 for midpoint integration, and out_of_domain and missing_wind for interrupted paths. Additional fields are allowed for provenance and metrics. The schemas cover structure. The checks below additionally enforce IDs, initial coordinates and timing for the complete synthetic examples.

From the project root, run `uv run --no-project --no-cache --with 'jsonschema[format]' python contracts/check.py`. To regenerate the four result files from the existing requests, run `uv run python -m contracts.generate_fixtures`.
