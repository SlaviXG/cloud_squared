# Cloud²

**A laboratory for atmospheric transport experiments. Experiments about clouds, run in the cloud: cloud squared.**

> One atmosphere. Many possible trajectories. Why simulate just one?

![Air parcels released over western Algeria arrive over central Europe after 75 hours](docs/images/easter-2024-arrival.jpg)

*The end of the 75-hour Easter 2024 run, 30 March 17:00 UTC. Our solver computed 450 air-parcel paths from ERA5 reanalysis winds at 850 hPa and 700 hPa. The parcels were released over western Algeria and now lie over Germany and its neighbours.*

## What it is

Cloud² is an interactive lab for atmospheric transport. You ask a question, such as "could air from this region have reached that one?". Cloud² turns the question into explicit, reproducible experiments and solves them with a deterministic particle solver on historical winds. The globe then replays every computed parcel path. Experiments run on Modal CPU workers by default, one container per pressure level, and fall back to your laptop when the cloud is unavailable. The Cloud² agent, built on Claude, drafts experiments from plain questions and explains the computed results. **Models propose experiments and interpret the results. The solver computes every trajectory.**

The first case study is the **Easter 2024 Saharan dust episode**. In late March 2024, Saharan dust reached Germany, where particulate pollution rose sharply from about 29 to 31 March. Our question was: *could air from western Algeria have reached Germany within the event window?*

Built for the Imperial AI Agents Buildathon (Anthropic × Modal), 16 December 2026.

## Result so far

**What we computed**

- **Winds.** ERA5 reanalysis from the public ARCO-ERA5 archive. Hourly u and v cover the whole globe at 0.25° on the 850 hPa and 700 hPa surfaces, from 2024-03-27 14:00 UTC to 2024-03-30 17:00 UTC (75 hours, 76 snapshots).
- **Release.** 225 parcels per level on a 15 × 15 grid over western Algeria (27–33°N, 3°W–3°E) at 2024-03-27 14:00 UTC. We fixed the release region before inspecting any results.
- **Run.** The parcels advect forward for 75 hours with midpoint RK2 and 20-minute steps. All 450 parcels complete inside the domain.
- **Arrival.** By 30 March 17:00 UTC, parcels at both levels lie over Germany, Czechia, Poland and southern Denmark.
- **Cost.** Solving both levels locally takes about 1.9 s on an Apple M5 MacBook.

**What it does not show.** Read these limits together with the result.

- The parcels are passive air parcels on fixed pressure surfaces. They show a plausible transport pathway. They give no dust concentration, deposition, health effect or solar-power impact.
- The 850 hPa surface (about 1.5 km) intersects the Alps, and the solver does not yet check terrain clearance.
- There is no diffusion and no ensemble, so the run has no uncertainty estimate.
- The run covers one release time and one release region. We have not yet scored it against observations or the UBA reference trajectory.

| 50 hours in | A live run on Modal |
|---|---|
| ![Parcels crossing the Mediterranean 50 hours after release](docs/images/easter-2024-50h.jpg) | ![The Experiment panel shows a live run on Modal: two workers, 100 parcels at each pressure level, with the Easter run and saved runs listed above](docs/images/easter-2024-panel.jpg) |

![The whole lab in one frame. The Cloud² agent proposes two experiments from a plain question, Modal runs them in two containers in about 2 s each, and the new run replays on the globe](docs/images/easter-2024-agent.jpg)

*A real session: asked "Could air from western Algeria reach Germany around 30 March 2024? Use 100 parcels, both levels, 75 hours.", the agent proposed one experiment per pressure level. After Run, Modal solved them in two containers (2.2 s and 2.5 s, 10 s end to end) and the globe replays the result.*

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

- **Shared contract.** Every experiment is an `ExperimentSpec`, and every output is an `ExperimentResult`. The JSON schemas live in [contracts/](contracts/). The UI, the solver, the Modal worker and the planner all validate against these schemas. Each result records its provenance, and synthetic runs carry a clear label.
- **Solver** ([physics/](physics/README.md)). The solver advects passive parcels on a fixed pressure surface. It interpolates winds bilinearly in space and linearly in time, and steps with Euler or midpoint RK2, forward or backward. Tests cover constant winds forward and backward, the date line, time-dependent flow and convergence as the time step shrinks.
- **Cloud² agent** ([planner/](planner/README.md)). One Anthropic Messages API tool call (`propose_experiments`, default model `claude-sonnet-5-5`) turns a question into specs. The question can give exact numbers of parcels, hours, levels or steps. Each proposed spec must pass the shared schema and the local run limits before you see it. Nothing runs until you press **Run**. After the run, Claude explains the computed summary. Claude never produces trajectories. A typical request returns valid specs in about 7 s.
- **Modal** ([cloud/](cloud/modal_app.py)). Runs go to Modal by default: one CPU container per pressure level (1 CPU, 4 GiB, 120 s timeout, no retries, at most 8 containers), with the global and regional ERA5 files baked into the image. The dispatcher falls back in order: global on Modal, then the regional crop on Modal when every release point lies inside it, then the local solver. Every record says which ran and why, and the Experiment panel shows the workers live. `CLOUD2_CLOUD_EXECUTION=0` keeps everything local. Modal results match local ones to about 3e-14°. Solving takes about 0.15 s per level. A global cold start takes about 20 s end to end, mostly loading 630 MB of wind per container, and a regional one about 10 s. **For batches this small, Modal is slower than local.** We have not yet measured the speedup on a large fan-out.
- **Globe** ([frontend/](frontend/)). The globe is a D3 orthographic projection with shaded relief. It draws parcel trails as smooth Catmull-Rom curves through the stored solver points, a smoothing used only for display. WebGL renders the ERA5 wind speed from a packed int8 global grid at 0.5° (44 MB gzipped) and blends it between hours. Animated streaks show wind direction. Playback supports scrubbing. Drag, zoom and playback hold 60 fps up to 3840 × 2160, and F enters fullscreen for presenting.

## Quick start

Requires Python 3.11+, [uv](https://docs.astral.sh/uv/) and Node.js.

```sh
uv sync --extra netcdf                  # Python solver, planner and NetCDF readers in .venv
npm --prefix frontend install
npm --prefix frontend run dev           # then open http://127.0.0.1:5173/preview.html
```

The page opens on the 75-hour Easter 2024 run. URL options:

- `?t=<minutes>` jumps to a playback time, for example `?t=3000` for 50 hours.
- `?era5=smoke` shows the one-hour ERA5 smoke check.
- `?synthetic` shows synthetic winds, for development only. Synthetic runs carry a label.

**Optional: the Cloud² agent.** Put `ANTHROPIC_API_KEY=...` in the environment or in a repository-root `.env`, which Git ignores. Without a key, the planner sends nothing and returns an error. See [planner/README.md](planner/README.md).

**Optional: Modal.** If `.venv` lacks the Modal client, install it with `uv pip install --python .venv/bin/python modal` (it is not in `pyproject.toml`). Authenticate once with `.venv/bin/python -m modal setup`. The image bakes in `data/era5-easter-2024-global.nc` (1.3 GB, git-ignored; the **Wind data** note below gives the download command). Then deploy once; the dev server sends runs to it from then on:

```sh
.venv/bin/python -m modal deploy cloud/modal_app.py   # scales to zero when idle
.venv/bin/python -m modal run cloud/modal_app.py      # optional: compare Modal with local
```

Modal runs are billed to your Modal account; see the costs note below.

**Wind data.** The repository includes the regional crop `data/era5-easter-2024-regional.nc` (20°W–25°E, 20–55°N, 31 MB) and a one-hour smoke sample. The global NetCDF is about 1.3 GB, so it stays local and Git ignores it. The browser wind layer and the saved results are in the repository, so playback works without the NetCDF. Each hourly chunk in the archive holds all 37 levels for the whole globe (about 118 MB), so the 75-hour global pull transfers about 18 GB to keep 1.3 GB. To download or prepare wind data again, see [data/README.md](data/README.md). The global file used here came from:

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

**Costs.** Everything runs locally for free. Modal and the Anthropic API are optional and are billed to whoever runs them, under their own accounts and limits. The dev server sends experiments to Modal when the `cloud-squared` app is deployed under your Modal account, and falls back to the local solver otherwise. Set `CLOUD2_CLOUD_EXECUTION=0` to keep every run local. The Modal function has fixed guardrails: 1 CPU, 4 GiB, a 120 s timeout, no retries and at most 8 containers. Keep keys in a git-ignored `.env`. The hackathon build ran on sponsored credits.

**Licence.** [Apache License 2.0](LICENSE).

Contains modified Copernicus Climate Change Service information (2024). The winds come from [ERA5](https://doi.org/10.24381/cds.bd0915c6) via [Google Research ARCO-ERA5](https://github.com/google-research/arco-era5). Neither the European Commission nor ECMWF is responsible for any use of this information.

## Further reading

- [docs/ROADMAP.md](docs/ROADMAP.md): plans from today's version to the full vision
- [RESEARCH.md](RESEARCH.md): scientific decisions and sources
- [Cloud2-project-brief.md](Cloud2-project-brief.md): the hackathon planning brief, including architecture, benchmarks and the pitch
- [HANDOFF.md](HANDOFF.md) and [AGENTS.md](AGENTS.md): instructions for contributors and coding agents
