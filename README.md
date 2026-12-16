# Cloud²

**An interactive laboratory for atmospheric transport experiments.**

Experiments about clouds, run in the cloud: cloud squared.

![Air parcels released over western Algeria arrive over central Europe after 75 hours](docs/images/easter-2024-arrival.jpg)

*At the end of the 75-hour Easter 2024 run (30 March 17:00 UTC), air parcels released over western Algeria are over Germany and its neighbours. The solver computed 450 paths using ERA5 reanalysis winds at 850 hPa and 700 hPa.*

## What it is

Cloud² lets you explore where air could have travelled during a past event. You can set up an experiment or ask the Cloud² agent, built on Claude, to draft one from a question in plain language. Each experiment records its inputs so you can reproduce it. A deterministic solver computes the trajectories from historical winds, and the globe replays every parcel path. The Cloud² agent can then explain the computed results. **The agent proposes experiments and interprets results. The solver computes every trajectory.**

The first case study is the **Easter 2024 Saharan dust episode**. Saharan dust reached Germany in late March 2024, and particulate pollution there rose sharply from about 29 to 31 March. Could air from western Algeria have reached Germany during that window?

The project was built for the Imperial AI Agents Buildathon (Anthropic × Modal) on 16 December 2026.

## Result so far

**What we computed**

- **Winds.** The public ARCO-ERA5 archive provides hourly eastward (u) and northward (v) winds on a global 0.25° grid. The run uses 850 hPa and 700 hPa winds from 2024-03-27 14:00 UTC to 2024-03-30 17:00 UTC (75 hours, 76 snapshots).
- **Release.** The run starts at 2024-03-27 14:00 UTC with 225 parcels per level on a 15 × 15 grid over western Algeria (27–33°N, 3°W–3°E). We fixed the release region before inspecting any results.
- **Run.** The solver follows the parcels forward for 75 hours using midpoint RK2 with 20-minute steps. All 450 parcels complete their paths within the domain.
- **Arrival.** By 30 March 17:00 UTC, parcels at both levels lie over Germany, Czechia, Poland and southern Denmark.
- **Local runtime.** Solving both levels takes about 1.9 s on an Apple M5 MacBook.

**What it does not show**

- Passive air parcels on fixed pressure surfaces show a plausible transport pathway. They give no estimate of dust concentration, deposition, health effects or solar-power impact. The run cannot establish whether dust caused any solar-power shortfall.
- The run replays historical winds and provides no forecast.
- The 850 hPa surface (about 1.5 km) intersects the Alps. The solver does not yet check terrain clearance.
- The run has no diffusion or ensemble and provides no uncertainty estimate.
- The run covers one release time and one release region. We have yet to score it against observations or the UBA reference trajectory.

| 50 hours in | A live run on Modal |
|---|---|
| ![Parcels crossing the Mediterranean 50 hours after release](docs/images/easter-2024-50h.jpg) | ![The Experiment panel shows a live run on Modal: two workers, 100 parcels at each pressure level, with the Easter run and saved runs listed above](docs/images/easter-2024-panel.jpg) |

![The whole lab in one frame. The Cloud² agent proposes two experiments from a plain question, Modal runs them in two containers in about 2 s each, and the new run replays on the globe](docs/images/easter-2024-agent.jpg)

*The user asked, “Could air from western Algeria reach Germany around 30 March 2024? Use 100 parcels, both levels, 75 hours.” The Cloud² agent proposed one experiment per pressure level. After the user pressed **Run**, Modal solved the experiments in two containers (2.2 s and 2.5 s, 10 s end to end). The globe then replayed the result.*

## How it works

```mermaid
flowchart LR
    Q["Question<br/>in plain language"] --> P["Cloud² agent<br/>Claude · propose_experiments"]
    P --> S["ExperimentSpec<br/>shared JSON schema"]
    S -->|you press Run| D{"Dispatcher<br/>cloud/dispatch.py"}
    D -->|1 · default| MG["Modal · global ERA5<br/>one container per level"]
    D -.->|2 · global fails,<br/>release inside the crop| MR["Modal · regional ERA5<br/>same 75 hours"]
    D -.->|3 · cloud unavailable| L["Local solver<br/>physics/ · RK2"]
    MG --> R["ExperimentResult<br/>with provenance"]
    MR --> R
    L --> R
    R --> G["Globe replay<br/>D3 + WebGL · 60 fps"]
    R --> E["Agent explains<br/>the computed summary"]
    D -.->|live progress| A["Experiment panel<br/>Modal · N workers"]
```

- **Shared contract.** Each request is an `ExperimentSpec` and each output is an `ExperimentResult`. The UI, solver, Modal worker and planner all validate against the same JSON schemas. Each result records where it came from, and synthetic runs are clearly labelled. [contracts/](contracts/)
- **Solver.** The solver moves passive parcels along a fixed pressure surface. It interpolates winds bilinearly in space and linearly in time, then steps forward or backward using Euler or midpoint RK2. Tests cover constant winds in both directions, the date line, time-dependent flow and convergence as the time step shrinks. [physics/](physics/README.md)
- **Cloud² agent.** One Anthropic Messages API tool call (`propose_experiments`, default model `claude-sonnet-5-5`) turns a question into experiment specs. You can specify exact numbers of parcels, hours, levels or steps. A typical request returns valid specs in about 7 s. Each proposal must pass the shared schema and local run limits before you see it. The solver starts only after you press **Run** and computes every trajectory. The Cloud² agent explains the computed summary. [planner/](planner/README.md)
- **Modal.** By default, Modal runs one CPU container per pressure level. Each container has 1 CPU, 4 GiB of memory and a 120 s timeout. Runs have no retries and use at most 8 containers. The container image includes both global and regional ERA5 files. If the global run fails, the dispatcher tries the regional crop on Modal when every release point lies inside it. The final fallback is the local solver. Each run records which of these ran and why, and the Experiment panel shows the workers live. `CLOUD2_CLOUD_EXECUTION=0` keeps every run local. Each run record says where it ran and why. The Experiment panel shows the workers as they run. [cloud/](cloud/modal_app.py)

  Modal results match local results to about 3e-14°. The solve itself takes about 0.15 s per level. From a cold start, a global run takes about 20 s end to end, most of it spent loading 630 MB of wind per container. A regional cold start takes about 10 s. The local solver is faster for batches this small. We have yet to measure speedup for a large batch of parallel runs.

- **Globe.** The globe uses a D3 orthographic projection with shaded relief. It draws smooth Catmull-Rom curves through stored solver points for display only. WebGL draws ERA5 wind speed from a packed int8 global grid at 0.5° (44 MB gzipped) and blends it between hours. Animated streaks show wind direction. You can drag the globe, zoom or scrub through playback. Dragging, zooming and playback hold 60 fps up to 3840 × 2160. Press F to enter fullscreen. [frontend/](frontend/)

## Quick start

Requires Python 3.11+, [uv](https://docs.astral.sh/uv/) and Node.js.

```sh
uv sync --extra netcdf                  # Python solver, planner and NetCDF readers in .venv
npm --prefix frontend install
npm --prefix frontend run dev           # then open http://127.0.0.1:5173/preview.html
```

The page opens on the 75-hour Easter 2024 run. Add a query parameter to the URL to change what you see.

- `?t=<minutes>` jumps to a playback time. For example, `?t=3000` opens the replay at 50 hours.
- `?era5=smoke` opens the one-hour ERA5 smoke check.
- `?synthetic` shows synthetic winds for development. Synthetic runs are clearly labelled.

**The Cloud² agent (optional).** Set `ANTHROPIC_API_KEY=...` in the environment or in a `.env` file at the repository root. Git ignores that file. Without a key, the planner returns an error before making a request. [planner/README.md](planner/README.md)

**Modal (optional).** The Modal client is outside the dependencies in `pyproject.toml`. If `.venv` lacks the client, install it with `uv pip install --python .venv/bin/python modal`. Authenticate once with `.venv/bin/python -m modal setup`. The image includes `data/era5-easter-2024-global.nc` (1.3 GB, ignored by Git). Use the download command under **Wind data** to prepare that file. After deployment, the dev server sends runs to the deployed app. Check the costs note below before running these commands.

```sh
.venv/bin/python -m modal deploy cloud/modal_app.py   # scales to zero when idle
.venv/bin/python -m modal run cloud/modal_app.py      # optional: compare Modal with local
```

**Wind data.** The repository includes the regional crop `data/era5-easter-2024-regional.nc` (20°W–25°E, 20–55°N, 31 MB) and a one-hour smoke sample. The bundled browser wind layer and saved results let you replay the run without the global NetCDF. Each hourly chunk in the archive holds all 37 levels for the whole globe (about 118 MB). Preparing the 75-hour global file transfers about 18 GB and produces a 1.3 GB file. See [data/README.md](data/README.md) for details on downloading and preparing winds. These commands produced the global file and browser wind layer used here.

```sh
uv run --extra netcdf --with 'zarr>=3' --with gcsfs python -m data.prepare_era5 \
  --start 2024-03-27T14:00 --end 2024-03-30T17:00 --bounds -180 -90 180 90 \
  --output data/era5-easter-2024-global.nc
uv run --extra netcdf python data/export_wind.py data/era5-easter-2024-global.nc
```

## Checks

```sh
.venv/bin/python -m pytest -q
.venv/bin/python contracts/check.py
node --test tests/*.test.mjs
npm --prefix frontend run build
npm --prefix frontend run offline        # standalone frontend/dist/cloud2.html
```

At the time of writing, 47 Python tests and 33 JavaScript tests pass.

## Repository map

| Path | Contents |
|---|---|
| [physics/](physics/README.md) | Particle solver: interpolation, Euler and RK2, coverage checks, CLI, local batch workers |
| [contracts/](contracts/README.md) | Shared `ExperimentSpec` and `ExperimentResult` JSON schemas, fixtures and checks |
| [data/](data/README.md) | ERA5 preparation and wind export scripts, the regional crop, the smoke sample and saved results |
| [planner/](planner/README.md) | Claude planner: plain-language question → validated specs → explanation of computed results |
| [cloud/](cloud/modal_app.py) | Modal app that runs one CPU worker per spec |
| [frontend/](frontend/) | Vite globe: playback, wind layers, experiment panel, Cloud² agent chat, run API with Modal dispatch |
| [tests/](tests/) | Python and Node test suites |
| [docs/](docs/ROADMAP.md) | Roadmap and screenshots |

## Costs, licence and data attribution

**Costs.** You can run Cloud² locally for free. Modal and the Anthropic API are optional and bill your own accounts, subject to their limits. The dev server uses Modal when `cloud-squared` is deployed under your Modal account and uses the local solver otherwise. Set `CLOUD2_CLOUD_EXECUTION=0` to keep every run local. Keep credentials outside Git, for example in a Git-ignored `.env` file. The hackathon build used sponsored credits.

**Licence.** [Apache License 2.0](LICENSE).

Contains modified Copernicus Climate Change Service information (2024). The winds come from [ERA5](https://doi.org/10.24381/cds.bd0915c6) via [Google Research ARCO-ERA5](https://github.com/google-research/arco-era5). Neither the European Commission nor ECMWF is responsible for any use of this information.

## Further reading

- Plans for future releases and research. [Roadmap](docs/ROADMAP.md)
- Scientific decisions and sources. [Research notes](RESEARCH.md)
- The historical hackathon plan, including the architecture, benchmarks and pitch. [Project brief](Cloud2-project-brief.md)
- The hackathon handoff and guidance for contributors and coding agents. [HANDOFF.md](HANDOFF.md) and [AGENTS.md](AGENTS.md)
