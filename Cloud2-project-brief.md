# Cloud² — Atmospheric modelling, in the cloud.

> **One atmosphere. Many possible trajectories. Why simulate just one?**
>
> An interactive atmospheric research laboratory: validated particle transport, cinematic geographical visualisation, and scalable scientific experimentation on Modal.

> **Historical document.** This is the planning brief written during the 16 December 2026 hackathon. Its budget rules and owner approvals applied to that event only. For running Cloud² yourself, see the [README](README.md): costs from Modal or model APIs fall on your own accounts.

**Updated master project brief · 16 December 2026 · Imperial AI Agents Buildathon · credits-only execution policy**

This document consolidates the original `ride-home.txt` idea and the subsequent conversation, using the most recent decisions where the direction changed. It is intended as the shared brief for the project lead, coding agents, and eventual demo. This revision merges the supplied project brief, `RESEARCH.md`, and the latest conversation. It separates reported implementation progress from proposed features. The dashboard reported $130 of credits and Starter; the actual saved billing limits, credit validity, track, full historical data coverage and remote performance are not independently confirmed. Billing documentation and the Clean Energy Wire energy report were checked for this revision; other earlier scientific claims retain their stated verification caveats.

## NON-NEGOTIABLE — financial safety (read before running anything)

**The owner authorises exactly $0.00 out-of-pocket, across all services. Sponsored or included credits only. No agent may spend personal money, increase limits, buy credits, upgrade plans, add payment methods, enable paid services or accept financial commitments. This rule overrides every technical, benchmark, demo and timeline goal in this document and the research notes.**

| Control | Required state |
|---|---|
| Workspace | Existing Starter, $0 subscription/month |
| Credits | $130 shown in owner's dashboard; check actual remaining eligible credits and expiry before execution |
| Usage limit | $60 maximum initial workspace usage (credit consumption, NOT a spending allowance); owner alone may set or lower it, never an agent |
| Spend limit | Explicit $0.00 out-of-pocket; verify saved setting after refresh. If only Default $0 is shown, obtain provider confirmation that it cannot become positive without owner action. |
| Buffer | At least $70 of the initially reported $130 remains outside the $60 usage ceiling, assuming no prior consumption; re-evaluate remaining credit and outstanding usage. |
| Cloud permission | **BLOCKED until the owner verifies controls and Modal confirms zero-charge coverage for the intended workload.** Default to local-only mode. |
| Dashboard resource quota | User reported 100 containers, 10 concurrent GPUs; treat as upper limits, not authorisation to consume them. |

### Billing preflight — owner only

1. Open Workspace Settings → Usage & billing → Usage limit / Overview. Confirm Starter, $60 or lower usage cap, $0 spend cap, correct billing cycle, remaining credit type/expiry, current usage and no outstanding charges. Save and refresh. If the settings cannot be made explicit, do not assume a grey Save button means a permanent zero cap.
2. Ask Modal staff or `billing@modal.com`: **Does this workspace configuration guarantee no personal charges, including credit expiry, in-flight work, storage, egress, tax, incremental billing or enforcement delays? Which resources are excluded and what happens when limits are reached?** Obtain confirmation of the intended CPU compute and any storage/egress used. If any intended charge category is uncertain, exclude it; if compute itself cannot be confirmed, stay local. Do not weaken the zero-spend requirement to get a demo running.
3. Record owner verification and provider confirmation in a local billing checklist (no card details, credentials or sensitive invoices in Git). No agent or API may modify the settings. Recheck before later sessions, billing-cycle changes and larger batches. Existing credit balance alone is not a guarantee.

Official [Modal budgets](https://modal.com/docs/guide/budgets) describe a workspace-wide cap; [billing](https://modal.com/docs/guide/billing) describes automatic monthly/incremental charges and possible reporting delays. [Pricing](https://modal.com/pricing) distinguishes compute credits from token-billed Model APIs, and lists separate free storage and network allowances (Starter: 1 TiB/month each, subject to current terms). Those pages do not independently establish an unconditional zero-dollar guarantee for this specific workspace or its saved settings. Modal's billing guide also says a payment method is required to use the service; removing or replacing a card is not a substitute for resolving billing liability. No billing settings have been changed by this document.

### Mandatory runtime safeguards — implement before enabling remote execution

- Default `CLOUD_EXECUTION_ENABLED=false`. Reject remote runs, deploys, image builds on Modal, storage creation, and agent-triggered cloud calls until owner preflight is recorded. A UI or LLM cannot override this gate. Local fixtures, saved playback and Mac M5 CPU execution remain available.
- No Modal Model APIs, paid proxies, paid map services, paid external APIs (including OpenAI and Anthropic unless each is separately confirmed credit-only with zero personal charges), auto top-ups, subscriptions, paid region pinning, reservations or non-preemptible premium resources. No upgrades or limit increases. No unrestricted autonomous cloud tool access.
- Initial proposed runtime envelope after confirmation: CPU only; 1 worker for smoke test, then 2–8 workers; 1 CPU and 2 GiB requested memory per worker initially, 120-second function timeout, short scaledown, zero minimum warm containers, bounded or disabled retries. Measure and adjust resource requests only within owner-approved credit-only policy. These are operational guardrails, not financial guarantees.
- Use one central admission controller for all manual and agent submissions. Estimate a conservative worst-case incremental credit cost including startup, data preparation, retries, outstanding/in-flight jobs, idle container time, storage and transfer. Reserve that estimate atomically before dispatch so simultaneous requests cannot oversubscribe the budget. Refuse unknown/uncovered costs, missing or stale billing data, insufficient confirmed headroom, and oversized plans. Enforce hard task count, particle count, horizon, concurrency and wall-time limits. Never let a research agent repeatedly retry or expand a failed job unchecked.
- Start with an owner-approved small batch; proposed internal initial ceiling $5 of eligible credit usage before review (within the $60 workspace usage cap). Treat $60 as a maximum, not a target. Increase experiment size or concurrency only after review of actual consumption and remaining eligible credits, without increasing billing limits. Use current verified rates; include a conservative buffer for unreported usage. Application-side estimates are supplementary, not provider-side financial guarantees.
- Cache locally by default. Only use persistent Modal Volumes after confirming free allowance/headroom and billing treatment; never auto-create a Volume as a side effect of an unapproved run. Avoid unnecessary egress; return compact previews and summaries. Keep local artifacts for replay.
- Implement stop/cancel controls, log submissions and budget reservations, fail closed on uncertainty, and stop all project-owned jobs/apps at the end. Do not leave public endpoints, schedules, warm containers or unneeded persistent storage behind. Check final usage/invoices after reporting catches up. Do not delete unrelated resources.
- Tests: remote submission is refused with no verification, unknown cost, stale balance, exceeded ceiling, unsupported service or unapproved workload; concurrent requests cannot double-spend reserved credit; cancellation prevents additional dispatch. No real billable test before preflight.

**Instruction for every coding agent:** Work locally by default. You may write and test dry-run Modal integration code, but may not invoke any potentially billable service until the owner has verified zero out-of-pocket operation and enabled the approved execution path. If it is not possible to establish that a proposed action is fully covered, do not execute it. Report the blocker and continue locally.


## 0. The decisions that supersede earlier proposals

- **Name:** Cloud². GitHub repository, local directory and Python package: `cloud_squared`. Modal app: `cloud-squared`. Tagline: *Atmospheric modelling, in the cloud. Literally.*
- **Real problem:** investigate plausible transport pathways behind an observed air-pollution episode, using the Easter 2024 Saharan dust outbreak as the first case.
- **Direction:** Default to forward transport from a candidate source. Offer backward tracing from an observation site. See the [research decisions and proposed 400-run Modal matrix](#modal-experiment-matrix).
- **Physics:** Lagrangian particle advection in horizontal coordinates on fixed pressure surfaces. Start with 850 and 700 hPa; compare results. No full atmospheric dynamics or dust concentration prediction in the MVP.
- **Visualisation:** a cinematic **2.5D map** displaying particle motion, trails, pressure-level layers and the evolution of the experiments. The underlying physics remains 2D per pressure level. Camera depth and perspective do not make the solver three-dimensional.
- **Development:** use parallel coding subagents to implement the scientific engine, data ingestion, Modal infrastructure, visualisation, and independent tests. The project lead coordinates and understands/validates the science rather than personally typing every implementation.
- **Scientific parallelism:** after a single complete workflow works, dispatch independent experiments on Modal. Particle batches are a possible second level of parallelism. Do not distribute sequential time steps or implement a communicating domain-decomposition solver initially.
- **AI research agent:** one is enough. Add a bounded experiment-planning and refinement loop only after the numerical workflow is functional. No collection of scientific subagents in the initial version.
- **Benchmarking:** analytical correctness, historical pathway plausibility, and measured computational performance are distinct goals. A speedup is a result to measure, not a promise.
- **Time budget:** four hours of dedicated build time, with a credible two-hour fallback. Preserve time for the two-minute demo and submission.
- **Stretch goals:** streaming partial trajectories, forward advection-diffusion, GPU experiments, adaptive scientific investigation and global transport. Stream actual job status first. Collisions, neural rendering, RL and full PDE/domain-decomposition are deliberately deferred. Passive tracers overlap without interaction.
- **Product:** one globe-centred UI with manual and agent-assisted experiment creation, experiment management, saved playback and real progress. Use local Mac M5 development, remote credit-only CPU scaling after financial clearance.

### 0.1 Current implementation — local prototype 0.1.0

| Component | Available locally | Planned |
|---|---|---|
| Python engine | Euler and midpoint RK2, forward/backward fixed-pressure particle advection, JSON contracts | Full-window historical replay |
| ERA5 | Checked-in one-hour wind subset at 700 and 850 hPa | Full regional wind window for the Easter case |
| Globe | Vite and D3 globe, four synthetic playback fixtures, a saved one-hour ERA5 pair, pressure toggles, experiment drafts and a local saved-run library | Full-window historical runs and deployed submissions |
| Modal | Scaling matrix and integration plan | Credits-only worker, real workloads and measured performance |
| Models | Local preset experiment proposals | One bounded research agent with OpenAI or Anthropic adapters |

The browser can replay saved results from the JSON contract. During local development, Vite also exposes `/api/track`, which invokes `physics.track` against synthetic winds. The production build serves the playback assets. The globe reads the [two saved ERA5 results](data/arco-smoke.results.json). The Python suite recomputes them against the bundled NetCDF and checks every point. Observation overlays and parcel tracks come from independent inputs.

Reported one-hour real ERA5 test: start 35°N, 0°E at 00 UTC on 30 March 2024, six ten-minute RK2 steps. 850 hPa endpoint 0.32450°E, 35.04594°N; 700 hPa endpoint 0.59648°E, 35.30731°N. This is a data/engine smoke test, not evidence of the full Saharan route.


## 1. Event context and constraints

**Pre-Christmas Hack & Founders Meetup — AI Agents Buildathon at Imperial (Anthropic × Modal Edition)**

- Wednesday, 16 December 2026, 10:00–18:00, Blackett Laboratory, Imperial College London.
- Title sponsor: Modal. Credits/track sponsors: Anthropic, Cognition, 1soul AI. Community hosts: Imperial FinTech Society and AI Agent Lab.
- Hackathon tracks were TBA in the supplied Luma listing. Do not assume a specific judging rubric or mandatory integration until the reveal.

| Time (London) | Event |
|---|---|
| 10:00–10:25 | Registration and team formation |
| 10:25–10:30 | Opening and track reveal |
| 10:30–10:45 | Cognition speaker |
| 10:45–11:00 | OneSoul speaker |
| 11:00–13:00 | Credits distributed at 11:00; first build sprint |
| 13:00–14:00 | Lunch and networking |
| 14:00–16:00 | Second build sprint |
| 16:00–16:30 | Target code freeze; GitHub repository and two-minute demo submission |
| 16:30–17:00 | Founders network registration |
| 17:00 onward | Founders networking |
| 17–22 December | Post-event judging and winner announcement |

Ask sponsors early about the mandatory zero-charge confirmation, credit scope/expiry, CPU/GPU availability, concurrency limits, account setup, credit-only Anthropic API access, and any track requirements. Adapt the presentation to the actual brief: environmental investigation, AI for science, agent tooling, or elastic computing, depending on the revealed tracks. Do not add AI just for its own sake.

## 2. Problem, user and value proposition

An environmental analyst sees an unexpected particulate pollution episode. Where might the arriving air have originated? Could historical winds have transported dust from North Africa? How much does the answer depend on the arrival time, pressure level and numerical method?

A scientific investigation involves obtaining data, choosing assumptions, running models, validating outputs, comparing scenarios and deciding what to investigate next. A single trajectory provides limited evidence. Cloud² aims to make this workflow easier to launch, inspect, compare and scale, without requiring users to manage a computing cluster.

**Primary user:** environmental analyst or atmospheric researcher investigating a historical transport event. Secondary users could include educators, air-quality teams and renewable-energy analysts. Future case studies might examine wildfire smoke or other transported pollutants, provided the appropriate data and physical models are available.

Cloud² is not a replacement for operational atmospheric dispersion models. It is an accessible investigation and experimentation layer. The initial model can identify plausible air-transport pathways, not establish the origin, concentration, exposure, deposition or health burden of dust.

### 2.1 Easter 2024 case study

The original question was whether winds around Easter 2024 could have carried air from North Africa toward southwest Germany. The earlier discussion identified a German Environment Agency (UBA) investigation of the same event using NOAA HYSPLIT ensemble backward trajectories in eastern Brandenburg.

Reported details from that discussion (verify against the primary report before displaying exact figures in the demo):

| Item | Previously reported information |
|---|---|
| Event | Late March to early April 2024; dust transported across the Mediterranean into central Europe |
| Source activity | Western Algeria, 26–28 March, as discussed |
| Germany | Elevated particulate pollution in southern Germany from 29 March; widespread episode around 30–31 March |
| PM₁₀ | Daily concentrations approaching 180 µg/m³ in Germany; nearly half of monitoring stations above 50 µg/m³ on 30 March |
| PM₂.₅ | Daily concentrations above 100 µg/m³ were mentioned earlier; confirm the precise station/period and source before quoting |
| Other European evidence | A Czech study reportedly found PM₁₀ around 6–8 times typical values at studied sites; verify the paper before quoting |
| Reference trajectory | 30 March 2024, 18:00 CET (17:00 UTC as previously reported), eastern Brandenburg, 500 m above ground, 72 hours backwards |
| Broad pathway | Central Europe and the Mediterranean toward North Africa |

Primary case-study reference: [UBA — Saharastaubereignis Ostern 2024](https://www.umweltbundesamt.de/themen/luft/luftqualitaet/natuerliche-quellen-von-luftschadstoffen/saharastaubereignis-ostern-2024). Confirm the exact receptor coordinates, reported time convention, levels and figure metadata from the report. A 500 m above-ground HYSPLIT run is **not** directly equivalent to our 850/700 hPa fixed-pressure runs.

**Why the event matters:** elevated particulate exposure is a public-health concern, with respiratory and cardiovascular implications; dust can create haze and reduced visibility and alter incoming solar radiation. Such episodes matter for monitoring, attribution of natural versus locally produced pollution, and potentially photovoltaic generation and weather forecasts. No event-specific mortality, hospital admissions or electricity-loss figure was established in our discussion; do not invent one. The 50 µg/m³ figure is the daily PM₁₀ threshold referenced in the event investigation, not a universal safe-exposure threshold.

Use southwest Germany as the original hero scenario and optionally add the Brandenburg reference case as a scientific comparison. Neither scenario should be forced to produce a Saharan path. A negative or inconclusive result is a valid scientific outcome.

### 2.2 Energy and health motivation — evidence, not solver output

[Clean Energy Wire, 8 April 2024](https://www.cleanenergywire.org/news/saharan-dust-cuts-solar-power-output-germany) reported that TransnetBW expected 3,500 MW peak solar output on 30 March, compared with actual peak output of 1,600 MW (a 1,900 MW gap, about 54% of forecast). The report explicitly says ordinary forecast errors unrelated to dust may explain some of the difference. Other generation was called on to cover the shortfall; grid-management costs and solar-panel cleaning are relevant economic mechanisms. This is regional grid context, **not** nationwide loss, dust-attributable loss, energy in MWh or a monetary estimate. Keep the figure off the main demo slide as the research notes recommend; use it as qualified background if needed. To estimate energy, integrate a time-aligned power difference against a documented baseline; apply prices separately and do not attribute the entire gap to dust without evidence.

Health motivation: particulate exposure and respiratory/cardiovascular risks. No verified event-specific illness, mortality or cost estimate is established here. Further reading: [WHO sand and dust storms](https://www.who.int/news-room/fact-sheets/detail/sand-and-dust-storms), [German Environment Agency event report](https://www.umweltbundesamt.de/themen/luft/luftqualitaet/natuerliche-quellen-von-luftschadstoffen/saharastaubereignis-ostern-2024). The forward transport model cannot predict these impacts directly. A future integration with aerosol, radiation and exposure models could address them.


## 3. Scientific model — from first principles

### 3.1 Advection, diffusion and the two viewpoints

- **Advection:** transport by a moving fluid. A parcel moves according to the local wind. Nonuniform advection alone can stretch or spread a cloud; spread is not automatically evidence of diffusion.
- **Diffusion:** mixing/spreading due to unresolved or molecular motion, represented in a simplified model by a diffusion coefficient or stochastic displacement. Keep separate from ensemble variability and numerical diffusion.
- **Lagrangian approach:** follow moving parcels. This is the chosen MVP.
- **Eulerian approach:** calculate changes to a field on a fixed grid. Claire Heaney's convolution-based advection-diffusion work is relevant here, but not the same solver as our parcel model.

The particles are imaginary air parcels, not measured individual dust grains. For the initial demo they have no independent settling velocity, mass, chemical reactions, deposition or interaction with one another.

### 3.2 One step

Wind components: `u` is eastward velocity, `v` is northward velocity, in m/s. Positive `u` means east; positive `v` means north.

For a locally flat coordinate system, displacement is velocity times elapsed time:

```text
Δx = u Δt
Δy = v Δt
```

At 10 m/s east for one hour, displacement is 36,000 m = 36 km east. At `u=5`, `v=-2` for ten minutes, displacement is 3 km east and 1.2 km south.

For a spherical-Earth approximation with latitude φ and longitude λ in radians and Earth radius R ≈ 6,371 km:

```text
dφ/dt = v / R
dλ/dt = u / (R cos φ)
```

A first-order Euler implementation uses the current position and interpolated wind to update both coordinates. Use a signed timestep: positive for forward integration, negative for backward integration. Explicitly convert between radians and degrees. Do not add metres directly to geographical degrees. Longitude conventions and polar limits require care (the regional domain avoids poles).

For a 48-hour backward run with ten-minute integration steps, there are 288 updates per particle; for 72 hours there are 432. Each next step depends on the preceding position. Use midpoint RK2 by default. It samples the wind at the current position and at the estimated half-step position and time, then uses the midpoint rate for the full step. Keep Euler as a baseline.

### 3.3 ERA5 data and interpolation

ERA5 is historical atmospheric reanalysis combining observations with a weather model. The target data are hourly eastward/northward wind fields on a 0.25° latitude/longitude grid at selected pressure levels. That is roughly 28 km north–south, and east–west spacing varies with latitude (approximately 18–23 km over much of the area discussed).

A particle can be between grid points and between hourly snapshots. Use bilinear spatial interpolation and linear temporal interpolation. A ten-minute integration step does **not** create ten-minute weather observations or increase the underlying spatial resolution. Validate the interpolation independently of trajectory integration.

Pressure surfaces: 850 hPa is roughly 1.5 km above sea level, 700 hPa roughly 3 km; their actual heights vary geographically and in time. Hold each particle on one pressure surface throughout a run. There is no vertical transport or switching between levels. Be aware that pressure surfaces can intersect terrain: mask or flag below-ground values where suitable data are available, or disclose this limitation. Do not silently extrapolate beyond available winds.

### 3.4 Proposed dataset and workload

| Parameter | Initial design |
|---|---|
| Domain | 15°N–60°N, 30°W–35°E (proposed regional crop; check actual coverage) |
| Grid | 0.25°, hourly |
| Variables | u, v |
| Pressure | 850, 700 hPa |
| Duration | 48 h baseline; 72 h reference/extension; shorter fallback if necessary |
| Integration step | 10 min initially; 5/20 min sensitivity runs |
| Forward release / backward arrival | Choose source region and UTC window from dated evidence before seeing paths; proposed 28 March 12 UTC release and 30 March 12 UTC arrival are interface examples, not confirmed event metadata |
| Particles | Start with one, then a small ensemble (100–1,000); scale only after validation |

For inclusive grid bounds and 73 hourly samples, 181 × 261 × 73 × 2 levels × 2 components × 4 bytes ≈ 55 MB of raw float32 wind arrays (excluding coordinates, metadata, masks and intermediates). This is an estimate, not a download or memory benchmark. A 48-hour window needs at least 49 hourly samples when endpoints align; multiple arrival times require the union of their full backward windows and interpolation endpoints.

The original work had already read real wind values locally at both levels for two hours; that took about 27 seconds. Full-window access, caching and Modal execution still require verification. Use [Google ARCO-ERA5](https://github.com/google-research/arco-era5), public anonymous Zarr access. Its global-hour/all-level chunk layout can make a small regional crop expensive to retrieve. Stage winds once in small batches, trim immediately, and time ingestion separately. Do not redownload in every worker. Data ingestion is the first critical dependency; use local data while billing preflight is pending.

### 3.5 Diffusion as an extension, not a visual trick

If forward diffusion is added, for constant isotropic horizontal diffusivity D (m²/s), independent random displacements in each local Cartesian coordinate can be modelled as `sqrt(2 D Δt) × Normal(0,1)` for positive Δt. Use reproducible seeds and a statistically justified validation tolerance; expected variance per coordinate is `2Dt`.

Do not simply run physical diffusion backwards using a negative timestep. The backward source-reconstruction problem is more subtle. For the MVP, show ensemble spread across start locations, times or pressure assumptions, explicitly labelled as **ensemble spread** rather than diffusion, probability of dust origin, or dust concentration. An optional illustrative forward diffusion mode must be labelled separately from the historical advection result.

### 3.6 Claire's training and why convolution matters

- [Claire Heaney — NVIDIA–ICL advection-diffusion example](https://github.com/ClaireHeaney/NVIDIA-ICL-training-event-advection-diffusion-example)
- [Imperial Neural Physics Training Event](https://github.com/ImperialCollegeLondon/Neural_Physics_Training_Event)
- [Imperial AI4PDEs](https://github.com/ImperialCollegeLondon/AI4PDEs)

The recalled insight: the convolution operation used in CNNs is also useful for numerical discretisation of PDEs. For example, a fixed kernel `[1, -2, 1] / Δx²` approximates a second spatial derivative. At grid values 15, 30, 20, the numerator is `15 - 60 + 20 = -25`. Unlike learned CNN weights, numerical stencil weights can be derived mathematically; no training data is required for fixed operators. GPU-optimised tensor operations may accelerate grid-based solvers.

Earlier discussion found indexed source associated with Claire's example, but full repository contents and access status were not established. The Imperial training repository's visibility was unconfirmed. The coding agent should inspect the actual repositories and licence before reusing code. Use them as conceptual references, not a dependency that blocks the particle MVP. A future Eulerian GPU solver could be a separate model type with equivalent-condition comparisons.

## 4. Development architecture — parallel coding and integration

**Local milestone.** The Experiment draft submits a batch to the local solver. Saved runs show status and reopen completed results after reload. Draw area still runs through the synthetic-only `/api/track` route. The ERA5 sample has a direct saved replay. The next milestone is to stage the regional wind window and connect drawn selections to the saved-run library.

```mermaid
flowchart LR
    UI[Globe draft] -->|specs| API[Local experiment API]
    AI[Optional OpenAI or Anthropic planner] -.->|reviewed edits| UI
    API --> V[Schema and data coverage checks]
    V --> L[Local batch runner]
    V -.-> G[Credit and workload checks]
    G -.-> M[Modal workers]
    D[Versioned wind subset] --> L
    D -.-> M
    L --> R[Results and run metadata]
    M -.-> R
    R --> P[Globe replay and comparison]
    R --> S[Region and time-window scoring]
```

Solid arrows show the target local workflow. Dashed arrows show optional integrations. The following tasks can start together once the integrator publishes a sample request, response and error.

| Priority and owner | Work left | Acceptance check |
|---|---|---|
| First · Integration | Local submit, status, list and result routes in section 6.3a are implemented. Add a dataset version or checksum to each saved run when staging regional winds. | Reload an experiment by ID. A repeated submission with the same ID and inputs reuses the run. Reject conflicting IDs and keep failures visible. |
| First · Execution and data | Stage a regional ERA5 subset for both levels. Check spatial and UTC coverage, missing values, terrain assumptions and provenance. | Run one matched historical pair with a declared window. Reject uncovered requests before launch. The one-hour Algeria sample supports only its own small window. |
| First · Globe | Draft submission and reopening are implemented. Connect drawn selections to the same saved-run flow and add comparison. | Match IDs, pressure, direction and UTC across submission and playback. Show actual progress, stopped paths and the data source. |
| First · Verification | Test the routes against fixtures. Define target regions and time windows before inspecting trajectories. Implement the section 7 scoring and repeatable timing comparison. | Count each completed hit once, show incomplete paths separately and reproduce the results after reload. |
| Conditional · Execution | Add the shared admission controller, cancellation and Modal adapter after local replay works. | Test refusal, reservation and cancellation locally. Run a small remote parity check only after the owner and provider confirm coverage. |
| Optional · Integration | Add one planner behind interchangeable OpenAI and Anthropic adapters. | A reviewed proposal respects locked fields and calls the same API. Keep manual operation available. |

### 4.1 One integrator and three coding agents

The integrator assigns each task to one worktree at the same base commit. Codex and Claude contributors read [AGENTS.md](AGENTS.md) and this brief. Each can work from the same saved requests and results without waiting for another model's chat history. One person or agent owns each file during a round.

| Owner | First round | Next handoff |
|---|---|---|
| Integration | Own `contracts/`, the shared ERA5 result pair, this brief and merges | Publish the base commit, fixture paths, allowed files and acceptance checks to each contributor |
| Execution | Own `physics/`. Run independent experiments concurrently and preserve request order | Check regional wind coverage in `data/` with the integrator before computing a longer run |
| Globe | Own `frontend/`. Replay the same pair on a single UTC clock and label its source | Capture the experiment panel, playback and pressure toggles at desktop and phone widths |
| Verification | Own `tests/` and benchmark code. Check concurrency, serial parity and each saved ERA5 point | Reproduce UI issues independently, compare fixed workloads and report incomplete trajectories |

**Synchronization.** Start from a known passing revision. Create one branch per worktree, for example `git worktree add -b parallel/globe ../cloud2-globe main` with a fresh branch name for each round. The integrator publishes schema changes and matching fixtures first. If a field or unit needs changing, stop the affected work and agree the contract before resuming. Each contributor returns a Conventional Commit hash, changed files, checks run, failures and any assumptions. The integrator reviews the diffs, brings in execution and data before their consumers, then runs the checks on the combined revision. Share the tested commit as the next base. A local commit and a GitHub push are separate checkpoints.

**London time, 16 December.** By 13:00 integrate the one-hour pair and record any visual issues. Lunch runs 13:00–14:00. At 14:00 work in parallel on regional coverage, globe QA and serial versus parallel measurements. At 14:40 decide whether a longer historical replay and one optional research agent fit the remaining time. At 15:20 select the best validated build for rehearsal. Freeze at 16:00 and submit the GitHub repo and two-minute demo by 16:30. Use the saved one-hour check and clearly labelled synthetic example if the full case is still pending.

### 4.2 Shared experiment contract

The existing [request](contracts/ExperimentSpec.schema.json) and [result](contracts/ExperimentResult.schema.json) schemas define the handoff. The [local Python API](physics/io.py) supports the following calls.

```python
load_winds(dataset_id, pressure_hpa)
simulate(experiment, wind_field)
run_experiments(experiments, workers=2)
```

**Runtime parallelism.** Start with a matched 850 and 700 hPa pair. Keep all RK2 steps for a trajectory sequential. A single caller loads and caches each dataset and pressure level. With 2–8 workers, threads can simulate independent requests concurrently. The iterator returns results in request order, so a slow first run can delay later results. The default is one worker. Keep submitted inputs immutable, correlate by experiment ID and compare numerical outputs before measuring time. Only claim a speedup after measuring identical workloads. The browser replays the saved pair without launching workers.

**Future scaling.** After the credits-only preflight, a Modal coordinator could distribute whole experiments using the same specs and solver. Start with one approved task and compare it to local output before increasing concurrency. Keep the proposed 400-run matrix behind the gates in section 7. One optional research agent can propose the same typed requests through either an OpenAI or Anthropic adapter. All submissions share the admission controller in this brief. Check each provider's coverage separately.

**Local timing check, 16 December.** On the included two-parcel ERA5 pair, median wall time was 3.85 ms with one worker and 4.03 ms with two. Each mode had one warm-up and ten measured batches, alternating order. This included local wind loading and simulation, excluded JSON encoding and rendering, and produced identical outputs after removing timings. Keep serial execution as the default for small requests. Re-measure on the regional workload.

### 4.3 Integration and visual checks

Run these from the project root with the Python extras and frontend dependencies installed.

```sh
.venv/bin/python -m pytest -q
.venv/bin/python contracts/check.py
node --test tests/*.test.mjs
npm --prefix frontend run build
npm --prefix frontend run offline
```

For interactive runs start `npm --prefix frontend run dev` and open [the globe](http://127.0.0.1:5173/preview.html) or [the ERA5 sample](http://127.0.0.1:5173/preview.html?era5). If the server is unavailable, open `frontend/dist/cloud2.html` directly in Chrome. It embeds the map and saved results. Draw area requires the local server. Rebuild the offline file after changes or a normal production build.

1. Run `npm --prefix frontend run screenshots` with Chrome installed to rebuild the offline globe and capture the initial forward, experiment and ERA5 screens in `frontend/dist/screenshots/`. The command requests 1920 × 1080 and 390 × 844 windows. Set `CHROME_BIN` for a custom Chrome path. When headless Chrome is unavailable, use desktop window capture. Record the actual viewport, revision, scenario and UTC frame. Keep review images local.
2. Check synthetic Forward and Backward at the start, midpoint and end. Toggle each pressure, scrub backwards and verify the UTC direction. Open, drag and close Experiment. Check labels, layer colours, clipped controls and keyboard access.
3. Select **View ERA5 sample**. Step from 00:00 to 01:00 UTC in six ten-minute intervals on 30 March 2024. Check both paths, pressure toggles, the sample label and the return to the previous synthetic direction. For the live server also draw an area and submit a local run.
4. Send the owning agent the failing state, expected behaviour and screenshot. Reproduce, fix, recapture at the same frame and size, then repeat the interaction on the merged build. Report any untested states explicitly.

### 4.4 Wind fields and JSON examples

Wind field: sorted/normalised time, latitude and longitude axes; explicit `u` and `v` in m/s; pressure level in hPa; UTC timestamps; named dimensions; explicit missing-data handling. Prefer an agreed xarray/NetCDF representation at the data boundary, then efficient NumPy arrays inside the solver.

Forward requests use `release_time_utc` and increasing timestamps. Backward requests use `arrival_time_utc` and decreasing timestamps. See the [shared examples](contracts/README.md).

Example backward experiment request (illustrative receptor coordinate and time, not verified event metadata):

```json
{
  "experiment_id": "sahara-850-001",
  "dataset_id": "era5-easter-2024-regional",
  "arrival_time_utc": "2024-03-30T12:00:00Z",
  "pressure_hpa": 850,
  "direction": "backward",
  "duration_hours": 48,
  "step_minutes": 10,
  "integrator": "rk2",
  "seed": 42,
  "initial_particles": [{"id": "p0", "lon_deg": 7.85, "lat_deg": 48.0}]
}
```

Example result structure (schema illustration, **not** scientific output):

```json
{
  "experiment_id": "sahara-850-001",
  "status": "complete",
  "pressure_hpa": 850,
  "direction": "backward",
  "data_kind": "synthetic",
  "trajectories": [{
    "particle_id": "p0",
    "status": "complete",
    "points": [
      {"lon_deg": 7.85, "lat_deg": 48.0, "time_utc": "2024-03-30T12:00:00Z"}
    ]
  }],
  "timing": {"load_s": null, "compute_s": null},
  "warnings": []
}
```

In real results use actual data provenance, code version, parameter settings and valid/invalid trajectory counts. Status categories should distinguish complete, out-of-domain, missing wind and failed runs. Keep timestamps decreasing for backward integration; rendering can use elapsed lookback seconds as a monotonically increasing animation coordinate. GeoJSON/deck.gl positions are `[longitude, latitude]`, not the reverse.

Use small JSON fixtures first. Full-scale trajectories may need binary arrays, chunking, decimation or storage references rather than enormous JSON payloads. A result ID, summary and URI can be returned before fetching full paths. Decimation is a rendering decision, not a change to numerical computation.

## 5. Modal — scalable execution, not atmospheric physics

Modal provides remote execution, container environments, resource allocation, storage and distributed execution. The scientific model remains our own code. Modal is well suited to AI workloads and to other Python computational workloads with independent tasks.

### 5.1 Most important features

| Feature | Cloud² use | Priority |
|---|---|---|
| Functions / App | Execute the same simulation function remotely | Essential |
| Images | Reproducible Python environment with pinned dependencies | Essential |
| Volumes | Optional shared cache only after billing confirmation; local cache first | Conditional |
| `.map()` / `.starmap()` | Dispatch independent parameter sets or batches | Essential |
| Autoscaling | Create/retire containers as demand changes | Essential |
| CPU/RAM/GPU configuration | Match resource allocation to workload | Essential for fair benchmark |
| Logs / metrics | Observe runs, actual failures, resource use and timings | Essential |
| Web endpoints / streaming | Serve frontend or progressively return results | Optional demo enhancement |
| Secrets | Secure credentials if data/API access requires them | As needed |

Other capabilities discussed: remote classes and lifecycle hooks, concurrent inputs and dynamic batching, multi-GPU/multi-node execution and cluster networking, Queues, Dicts, cloud bucket mounts, HTTP servers, asynchronous jobs, schedules, retries/timeouts, snapshots, Sandboxes, deployment controls, regions, monitoring, billing and budgets. These are a reference list, not a checklist of features to implement.

A worker is an isolated container execution environment with allocated compute and memory, not necessarily a whole physical computer. A shared Volume is persistent file storage, not shared RAM: each worker may load the necessary arrays independently. Prepare and commit/upload the data before fan-out; read-only access is simpler than coordinating concurrent writes. Confirm current storage semantics in the SDK docs.

### 5.2 Types of scientific parallelism

| Type | Example | Decision |
|---|---|---|
| Experiment-level | 850 vs 700 hPa; multiple arrival times; 5/10/20 min steps | First choice; independent runs |
| Particle-level | Each task advances a batch of independent particles through its entire trajectory | Later, if measured workload merits it |
| Time-step partitioning | Different workers take successive parts of one particle journey | Avoid: later steps need earlier positions |
| Spatial domain decomposition | Different workers own tiles of a PDE grid or particle domain | Defer: boundary communication and migration/synchronisation |

Within a worker, vectorise particle updates using NumPy before distributing tiny tasks. One remote call per particle may cost more in overhead than it saves. A CPU is a sensible initial choice. A GPU does not automatically speed up normal Python/NumPy; GPU-compatible code (PyTorch, CuPy, JAX, etc.) and a meaningful workload are required. Claire's convolution approach may be a more natural GPU workload later.

### 5.3 Fan-out / fan-in and result streaming

A coordinator creates experiment specs, sends them to Modal, and collects results. Workers do not need to communicate while running independent experiments. They share immutable input files and return independent results. The coordinator joins them for analysis.

```python
# Illustrative Modal usage; validate against installed SDK.
import modal

app = modal.App("cloud-squared")
image = modal.Image.debian_slim().pip_install("numpy", "scipy", "xarray", "netcdf4")

# No persistent Volume by default. This is illustrative only; do not run
# or build remotely until the mandatory financial gate is satisfied.
@app.function(image=image, cpu=1, memory=2048, max_containers=2, timeout=120, scaledown_window=10, min_containers=0, retries=0)
def run_one(spec):
    # Import/package the real scientific engine and call it here.
    # The function below is an interface placeholder, not working physics.
    return {"experiment_id": spec["experiment_id"], "status": "placeholder"}

@app.local_entrypoint()
def main():
    # Production entrypoint must call the shared owner-verified admission
    # controller before any Modal command (including image build). This
    # illustrative snippet is not executable approval or a cost cap.
    raise RuntimeError("Remote execution blocked: implement financial preflight first")
    specs = [{"experiment_id": "a"}, {"experiment_id": "b"}]
    for result in run_one.map(specs, order_outputs=False):
        print(result)
```

`modal run app.py` invokes the local entrypoint; `.remote()` invokes a remote function and waits; `.map()` maps inputs; `.starmap()` accepts argument tuples; `.spawn()` submits asynchronous work; `.local()` executes locally (with local dependencies/data configured). `order_outputs=False` allows results to be consumed in completion order, rather than waiting for an earlier input. No guarantee of one container per task or a particular speedup. All remote commands require the mandatory financial gate above. Cap concurrency and total work to the approved credit-only envelope. Use the same engine for local, cloud sequential and cloud parallel modes.

An optional endpoint can stream completed results using SSE, or a simpler frontend can poll job status. Distinguish queued/running/completed/failed from scientific animation playback. Do not fake live worker progress or claim that precomputed playback is live solver output.

Useful references: [Modal developer guide](https://modal.com/docs/guide), [Functions](https://modal.com/docs/sdk/py/latest/Function), [Scaling](https://modal.com/docs/guide/scale), [Volumes](https://modal.com/docs/guide/volumes), [Images](https://modal.com/docs/guide/images), [GPU](https://modal.com/docs/guide/gpu), [Web endpoints](https://modal.com/docs/guide/webhooks), [Pricing](https://modal.com/pricing). The earlier conversation mentioned Starter credits of $30/month; confirm current pricing, credits and account limits rather than assuming sponsor credits or any advertised amount are available.

## 6. Visual product — 2.5D atmospheric research instrument

**Art direction:** a dark, cinematic, simulation-first scientific interface, loosely inspired by the user's `SlaviXG/marbles` reference. The exact reference repository/style could not be verified in the conversation; do not imply it was inspected or copied. The intended feeling is a scientific instrument plus a responsive graphics engine, not a generic analytics dashboard.

### 6.1 One hero screen

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ CLOUD²     ATMOSPHERIC RESEARCH LAB       EASTER 2024      FULLSCREEN     │
├─────────────────┬───────────────────────────────────────┬────────────────┤
│ INVESTIGATION   │                                       │ EXPERIMENTS    │
│ Where did the   │       2.5D GEOGRAPHICAL MAP            │ 850 hPa   ✓    │
│ arriving air    │                                       │ 700 hPa   …    │
│ come from?      │     glowing particles & trails        │ 5 min     …    │
│                 │     pressure-level comparison         │                │
│ Arrival / date  │     Germany ↔ Mediterranean ↔ Sahara │ RUNTIME        │
│ Pressure levels │                                       │ Sequential     │
│ Launch          │     camera pitch / pan / zoom         │ Parallel       │
│                 │                                       │ Speedup        │
├─────────────────┴───────────────────────────────────────┴────────────────┤
│  FORWARD / BACKWARD    UTC / ELAPSED     ▷ PLAY     850 / 700 hPa LEGEND   │
└──────────────────────────────────────────────────────────────────────────┘
```

The map is the dominant visual. Keep the controls and status secondary. The same screen can shift between preparation, execution, playback, comparison and conclusion; avoid spending time building multiple elaborate pages. Fullscreen presentation mode hides secondary controls and enlarges the headline, legend, progress and timing metrics.

### 6.2 How to make a 2.5D map honestly

Use a real geographical base map with an oblique camera and interactive zoom, pitch, pan and reset. Place trajectories on the map using true longitude and latitude. Render different pressure-level trajectories at distinct **display heights** if desired (e.g. visually separated layers), using approximate nominal heights or deliberately exaggerated offsets clearly labelled as such. The rendered z coordinate is not a solved vertical trajectory. A particle must not appear to climb or descend as if the solver modelled vertical velocity. Provide a top-down mode for geographical comparison and a legend that describes the fixed pressure surfaces. Avoid using the same altitude metaphor for both true topography and arbitrary display offsets without explanation.

The map must support the regional Sahara–Europe view and zooming into a receptor or path segment. Choose bounds from the loaded data and valid trajectories rather than showing unsupported coverage. Show the data domain edge when useful. Do not present suggested source areas as confirmed emission locations.

### 6.3 Visual primitives and scientific meaning

| Visual | Meaning / implementation |
|---|---|
| Glowing particle dots | Current air-parcel positions, with small luminous cores and restrained glow |
| Fading trajectory trails | Previous positions, revealing direction and history |
| Pressure layers | Amber for 850 hPa, cyan for 700 hPa, matching the reported existing preview; consistent legend and labels |
| Wind cues | Optional sparse arrows or streamlines based on actual wind data; distinguish decorative effects from scientific vectors |
| Start marker | Release site and UTC for forward runs, arrival site and UTC for backward runs |
| Ensemble spread | Multiple paths or translucent spread region; not measured dust concentration or diffusion |
| Density layer | Optional particle-count density with defined aggregation, not physical PM mass concentration |
| Diffusion mode | Optional separate forward demonstration with real stochastic spread; never apply misleading backward diffusion effects |
| Experiment overlays | Toggle runs, compare levels and arrival times, isolate or highlight selected trajectories |
| Time controls | Play/pause, speed, scrub and reset; label UTC timestamp, direction and lookback duration |
| Boundary/failure markers | Flag incomplete paths or missing data instead of drawing fictitious continuation |
| Live experiment status | Actual queued/running/completed/failed events and elapsed time; completed runs become available for playback |
| Benchmark panel | Actual measured wall time, speedup, throughput and time to first result; hide unmeasured metrics |

Animation is interpolation of **calculated trajectory positions for display**, separate from the solver's interpolation of atmospheric winds. Animate multiple results at a common physical time or clearly marked common lookback time. No fake atmospheric motion should be used as evidence. Synthetic data is suitable for frontend development if prominently labelled; replace it with real ERA5 outputs for the scientific demo.

### 6.3a Current globe/player direction and experiment API

Preserve the existing single-globe design from the research notes. One Experiment launcher, draggable controls, reset, pressure toggles, zoom, play/pause and arrow-key time navigation. Forward is default. Draw a release area or choose a receptor in backward mode; show editable fields, locks, proposed changes, UTC and JSON export. A small results drawer can list saved experiments, compare counts and timing, and load them into the player without leaving the map. The reported residence overlay (amber 850, cyan 700) shows relative parcel residence, not dust mass or ground-level PM. Show source provenance and actual wind cues only where supported.

The local Vite dev server accepts `POST /api/experiments` with `{id, specs}`, where the ID is a UUID and specs contains one or two matched `ExperimentSpec` objects. It writes request and status records to the Git-ignored `.cloud2-runs/` directory. The solver validates the timeline, parcel count and wind coverage before simulation. An identical submission reuses the saved batch. A conflicting submission returns an error. Use one dev server per workspace.

`GET /api/experiments` lists summaries, `GET /api/experiments/{id}` reads status and inputs, and `GET /api/experiments/{id}/result` returns the completed result array. A restarted server marks interrupted runs as failed. The library supports the bundled synthetic and one-hour ERA5 data. The draft editor currently submits synthetic requests. Cancellation and remote admission are future work. Agent proposals will use the same validation path after user review, with credentials held outside the browser.

Separate job time from simulated UTC and playback clock. Make each finished experiment immediately playable while others run; persist genuine results locally for replay. Polling is enough for MVP; SSE can stream actual status/compact completed-batch previews later. Binary coordinate arrays, representative visual samples, density aggregation and viewport level-of-detail prevent massive transfers. GPU rendering interpolates between computed snapshots locally; the solver does not need to emit 60 FPS. Procedural WebGL rendering (glow, trails, map tilt, camera transitions) is preferred to neural rendering. No training/NeRF/Gaussian splatting during this build. Existing globe stack should be preserved if it works, rather than imposing a rewrite.

Future ambition: regional-to-global passive transport with existing external forecast winds (ERA5 is historical reanalysis, not future prediction). Global runs need dateline wrapping, robust polar handling, data staging and output management. Million-particle/60 FPS goals are stretch engineering targets, not demonstrated capability; no stress test unless covered and approved. A million particles with 433 stored lat/lon float32 samples is about 3.46 GB before overhead, so do not ship full histories to the browser by default. Benchmark FPS at 1920×1080 separately from solver and API timings.


### 6.4 Implementation choices

Suggested stack: React + Vite, MapLibre GL for the basemap, deck.gl for GPU-accelerated geographical layers, with Tailwind and optional Framer Motion for the interface. Use only as much as the coding agent can integrate quickly. These are architectural recommendations from the conversation, not confirmed installed dependencies.

Potential deck.gl layers: TripsLayer for time-dependent paths, PathLayer for static comparison, ScatterplotLayer for current positions and markers, and an optional HeatmapLayer for labelled particle density. Use a common clock for animation and appropriate longitude/latitude coordinates. A pitched map and path display elevations may suffice for the 2.5D look. Custom shaders, PixiJS or Three.js are optional only if the core screen is already working. Verify library versions, map tile licensing, attribution and network access. A cached/local regional basemap or a simple Natural Earth boundary rendering is a useful fallback if internet map tiles fail.

Big-screen requirements: design at 1920×1080, check fullscreen/browser scaling, keep text readable at a distance, use high contrast and larger labels, reduce decorative motion, and avoid dense tables. Use the same colour scheme throughout. A few hundred visible trajectories may tell the story better than tens of thousands of overlapping lines; decimate for display while preserving the actual numerical dataset and metrics. Have a precomputed, clearly labelled playback fallback for demo reliability.

## 7. Benchmark protocol — how we know it works

### 7.1 Scientific correctness (analytical tests)

Before using the historical event, independently test the numerical core against cases with known answers. The testing agent prepares expected results without deriving them from the production solver itself.

| Test | Expected result / criterion |
|---|---|
| Zero wind | No position change; numerical tolerance specified |
| Constant eastward wind | 10 m/s × 1 hour = 36 km east in the local tangent-plane/constant-latitude formulation; latitude unchanged |
| Constant northward wind | Correct latitude change; longitude unchanged |
| Combined wind | 5 m/s east and −2 m/s north for 10 minutes gives 3 km east, 1.2 km south locally |
| Spatial interpolation | Known value on a synthetic linear field; test corners and interior |
| Temporal interpolation | Known interpolated value between hourly snapshots |
| Backward step | Constant-wind case moves in opposite direction; forward/backward recovery within appropriate numerical tolerance |
| Coordinate conversion | Longitude increment varies with latitude; verify degree/radian conventions |
| Bounds / missing wind | Flag invalid paths; no silent extrapolation or fabricated values |
| Timestep convergence | Compare 20, 10, 5 min against a finer-step reference on a smooth synthetic field; expect error to reduce in an appropriate convergence regime |
| Local vs Modal | Same input and algorithm give matching positions/statuses within declared tolerances |
| Optional forward diffusion | Expected per-coordinate variance 2Dt over sufficiently many samples with reproducible seed |

Proposed initial acceptance tolerances (engineering defaults to agree with the testing agent, not measured results): analytical local constant-wind displacement within 1 m over the simple test; linear interpolation within 1e-6 m/s for float64 fixture calculations; identical trajectory statuses and maximum local/cloud pointwise separation ≤ 1 m for matching inputs. Document dtype, coordinate metric and exceptions. For convergence, record errors and verify the expected trend on the controlled field rather than demanding identical historical paths. Actual scientific accuracy is limited by the weather data and model assumptions even if these software tests pass.

### 7.2 Historical pathway benchmark

Run a real historical event with fixed, recorded inputs. Compare geographical paths to the published UBA/HYSPLIT figure qualitatively, without treating differences as solely solver errors. A fixed-pressure model cannot reproduce HYSPLIT's vertical dynamics, meteorological inputs and ensemble perturbations exactly.

Record: arrival point and time, levels, duration, step, start-particle perturbation scheme and seed, grid coverage, valid vs incomplete trajectories, minimum latitude, final positions and pathway differences between experiments. Optionally define a North African region **before** running and report how many valid trajectories enter it, alongside total valid/invalid counts. This is the fraction of sampled air paths crossing a region under our assumptions, not a calibrated probability of dust origin. Never tune the model merely to make the result look like the reference.

### 7.3 Computational benchmark — isolate Modal's contribution

Compare the **same workload** in three modes:

1. Local sequential: the laptop runs the full ensemble of experiments one after another.
2. Modal sequential: the same experiment tasks and resource settings, one active computation at a time.
3. Modal parallel: the same tasks with concurrent worker capacity enabled.

Baseline 2 matters because local versus cloud differences can reflect hardware rather than parallelism. Define whether data is loaded per task or reused in a worker and preserve that policy where possible. Report any differences. Measure both end-to-end wall time and inner compute time. Compare cold starts and warm runs separately. Use actual timestamps and actual container concurrency when available, not assumed worker counts.

| Metric | Measurement |
|---|---|
| Wall-clock time | Start of submission to receipt of final result, seconds |
| Speedup | Modal sequential wall time / Modal parallel wall time |
| Throughput | Completed experiments / wall time |
| Time to first result | Submission to first valid result |
| Data loading | Per-run load time and/or separately measured staging time |
| Compute time | Solver execution time inside worker |
| Startup / overhead | Record measurable startup, queueing and transfer overhead; do not infer a precise component from unsupported data |
| Parallel efficiency | Speedup / measured or explicitly configured concurrency (state which) |
| Numerical agreement | Same trajectories/statuses within declared tolerance |
| Cost | Actual billed resource usage if available, otherwise clearly labelled estimate from verified rates |
| Reliability | Completed, incomplete, failed, and retried tasks |

Repeat each configuration at least three times if time permits; report median and range or individual runs. If only one run fits, label it as a single observation. Use a monotonic timer such as `time.perf_counter()` for elapsed duration. Separate one-time dataset preparation from recurring simulation costs. Include serialisation and return transfer in end-to-end metrics. Ensure no duplicate work is being compared against a cached result unless that cache behaviour is intentionally part of the benchmark.

### 7.4 Scaling experiment

Start with two levels and a handful of independent experiments. For meaningful scaling use the same number of particles per task and increase workload, e.g. 8, 32, then 128 distinct parameter/batch tasks if credits and time permit. Also compare fixed total workload at configured concurrency 1, 2, 4, 8 (subject to availability) for a strong-scaling curve. Do not manufacture workloads solely to waste credits. Use parameter combinations that are scientifically meaningful or explicitly identify synthetic stress tests. Report the point at which startup, I/O and result transfer overwhelm useful compute, if that is what the measurements show.

Example workload: 1,000 particles × 12 experiments × 432 time steps (72 hours at 10 min) = 5.184 million updates. Full positions including initial state occupy about 41.6 MB for two float32 coordinates per point, before metadata. This is not a measured runtime. A vectorised CPU implementation may already be fast enough, so cloud speedup may be modest for small tasks. The larger performance question is ensemble throughput and time-to-result, not making one parcel move faster.

Cost model: sum each task's billed CPU, memory and optional GPU usage multiplied by current resource rates, plus applicable storage/network/other charges. Verify sponsor limits and billing before ANY remote run; all runs are subject to the financial gate. Set an experiment cap, concurrency cap and timeout. The earlier interactive cost estimator was illustrative and its rates are not a verified quote for this event.

### Modal experiment matrix

From the supplied research decisions: **2 directions × 4 levels × 10 UTC anchor times × 5 starting sites = 400 independent runs**, 200 forward and 200 backward. This is a proposed maximum science sweep, NOT an approved job submission or measured benchmark. Start with 850 and 700 hPa; choose additional levels only after terrain/data checks. Forward sites are candidate North African release locations; backward sites are German observation locations. Ten anchors spaced three hours apart span 27 hours; paired 48-hour runs need a combined 75-hour window (76 aligned hourly samples). Define locations and observation/release windows before examining outcomes. A 400-run matrix is not equivalent to every possible source–receptor pair.

Staged progression: one local → one remote (only after financial gate) → two levels → six forward runs (three times per level) → twelve including backward → 400 only if scientifically useful, data-ready, measured cost/headroom and owner approval allow. There is no need to consume the $60 ceiling. On a fixed workload compare strong scaling at 1, 2, 4, 8 workers and beyond only if justified; weak scaling holds batch size per worker constant. Use actual quota from dashboard, not public marketing capacity.

Evidence: count each complete parcel entering the predefined receptor during the observation window (forward), or candidate source during active window (backward), once. Report hits, completed and total seeded, plus separately flagged incomplete paths; if zero completed, fraction unavailable. Separate directions, compare levels with other inputs fixed, record seed, input provenance and time. Forward/backward use the same winds and are not independent proof of dust origin. Report actual time to first result, end-to-end time, compute time, cost/credit consumption and output transfer. No fabricated speedup or forced route.


### 7.5 Suggested benchmark output

```csv
workload_id,mode,run_index,configured_concurrency,actual_peak_concurrency,n_experiments,n_particles_per_experiment,dt_minutes,duration_hours,cold_or_warm,wall_s,first_result_s,completed,failed,max_position_error_m,cost_usd
```

Store raw per-task metrics and summary CSV/JSON in `benchmarks/results/`. The UI should use those recorded numbers rather than hard-coded promotional metrics. Include dataset identifier/hash, commit hash, hardware/resource requests and dependency versions in the benchmark manifest.

## 8. One research agent — only after a complete workflow

Cloud² can become agentic without a complicated multi-agent framework. The LLM chooses experiments, the deterministic scientific code calculates them, and Modal provides execution. The LLM must not invent trajectories, invent benchmark results or silently reinterpret the physical model.

Minimal tool set:

- `inspect_data()` — expose available dates, domain, levels and supported simulation settings.
- `run_experiments(specs)` — validate bounded structured requests and execute them through the existing solver/Modal coordinator.
- `compare_results(ids)` — return computed numerical summaries and validation status.
- Optional report generation — explain the evidence, limitations and next steps.

Example workflow: ask whether air reaching southwest Germany on 30 March 2024 could have arrived from North Africa. The agent proposes two levels and several arrival times, the backend validates that data is available, Modal runs the tasks, and the agent reads numerical summaries. If the paths differ by pressure level, the agent may request one additional experiment (e.g. a different arrival time or smaller step); it may request a new level only if the data exists. Return an evidence-grounded assessment with explicit limits. Use bounded iterations, task counts, allowed levels/time windows, credit-only cost caps and human visibility of the plan. The LLM proposes typed requests; only the deterministic admission controller can permit dispatch after owner review. Never expose billing mutations to the agent. Either OpenAI or Anthropic can power the same bounded research agent. Select the provider and model explicitly and translate provider-specific tool calls at the adapter boundary. Keep experiment schemas, validation and numerical results shared. The owner reports having Anthropic credits; verify eligibility and zero out-of-pocket operation for each provider before making API calls. A deterministic preset investigation remains available locally.

No multi-agent research swarm is necessary. Reinforcement learning is deferred: passive dust has no decisions/reward policy to learn. A future simplified balloon navigation problem, where an agent chooses altitude to reach a destination, could justify RL and parallel rollouts, but only with a validated environment and sufficient time.

## 9. Build sprint plan and integration gates

| Time | Project lead | Parallel coding workstreams |
|---|---|---|
| 11:00–11:15 | Read track; confirm credentials/data/credits; agree contracts and scope | Receive scoped tasks and branches |
| 11:15–12:15 | Review equations, fixtures and data assumptions; integrate early | Physics, data, dummy Modal tasks, synthetic UI, tests proceed independently |
| 12:15–13:00 | Integrate one real historical trajectory workflow | Fix interface errors; get two levels running; save baseline output |
| 13:00–14:00 | Lunch/networking; ask sponsor engineers for targeted guidance if useful | No required build work scheduled |
| 14:00–14:40 | Scientific experiments and performance measurement | Parallel execution, benchmark harness, real UI animation |
| 14:40–15:20 | Decide whether single-agent orchestration fits | Add bounded research agent or streaming only if baseline stable |
| 15:20–16:00 | Validation, demo story, rehearsal | Fix bugs, improve fullscreen layout, document reproducibility |
| 16:00–16:30 | Freeze, submit repository and record two-minute demo | No risky last-minute features |

**Gate 1:** synthetic analytical tests pass and the frontend animates the fixture. **Gate 2:** historical data is available and one complete numerical workflow produces visible paths. **Gate 3:** two or more real Modal experiments run, results are compared, and runtime is measured. **Gate 4:** add a research agent and progressive results if feasible. Do not block the whole product on optional features.

If the build window shrinks to two hours, target one complete workflow, two fixed pressure runs, a basic animated map and a fair timing comparison. If ERA5 data is limited, use the available shorter time window and clearly state the limitation; a synthetic demonstration cannot establish a historical Sahara pathway. If Modal or API access fails, preserve local results and honestly disclose untested cloud/AI integration. If UI hosting fails, use local fullscreen playback and saved real output. If no measurable speedup appears, present the measured overhead/scale crossover rather than misrepresenting results.

### Definition of done

- [ ] Track fit and account/data permissions confirmed.
- [ ] Owner verifies $0 spend, $60 or lower usage and eligible credits; provider confirms intended resources cannot charge the owner. If not, local-only fallback.
- [ ] Admission controller and budget refusal tests pass before any remote invocation.
- [x] Engine and assumptions documented; independent analytical tests pass.
- [x] One-hour ERA5 subset prepared with provenance and coverage checks.
- [x] One-hour historical trajectory pair recomputed and replayed in Chrome.
- [ ] Full regional historical case with predefined release and receptor windows.
- [ ] Two comparable pressure-level experiments dispatched through Modal.
- [x] Map renders the paired sample trajectories in Chrome.
- [x] Local sequential and parallel execution measured on the same one-hour sample.
- [ ] Historical findings and limitations clearly stated, with reference comparison if feasible.
- [ ] GitHub repo has setup instructions, dependencies, licence/provenance, tests, and demo steps; no secrets committed.
- [ ] Two-minute demo ready, including a reliable saved-output fallback.
- [ ] Optional: one bounded agent selects/runs/refines experiments from natural language.
- [ ] Optional: progressive streaming, larger ensemble, GPU or forward diffusion comparison.

## 10. Pitch and demo

### 10.1 Target two-minute pitch (revise to match implementation)

> During Easter 2024, Saharan dust travelled thousands of kilometres across Europe, causing widespread particulate pollution. But when air quality changes unexpectedly, how do we investigate where the arriving air came from?
>
> Atmospheric research involves more than running one simulation. We have to choose assumptions, compare possible pathways and understand how sensitive the results are.
>
> Introducing Cloud²: an interactive atmospheric research laboratory, in the cloud. Literally.
>
> Using historical ERA5 winds, our numerical engine follows air parcels forward from a candidate release or backward from an observation site. On this interactive map, we can compare trajectories at different pressure levels and arrival times.
>
> Instead of manually running each experiment, Modal distributes independent simulations across cloud workers using shared weather data. We benchmark the same workload sequentially and in parallel so that the performance claims are measurable.
>
> [Only if implemented: Our research agent can design experiments, examine numerical results and choose a follow-up investigation. The AI doesn't invent the paths; the physics engine calculates them.]
>
> Our first case study investigates the Easter 2024 Saharan dust outbreak. We are looking for plausible atmospheric transport pathways, not claiming to predict dust concentrations or prove their source.
>
> Cloud² brings together scientific computation, elastic cloud infrastructure and a visual research experience.
>
> One atmosphere. Many possible trajectories. Why simulate just one?

Use a verified event statistic if it helps the opening. Show actual measured runtimes and actual scientific findings; never replace the bracketed conditional with a claim about an unimplemented agent. If the track specifically requires an agent, make the bounded tool-calling flow a priority after the baseline.

### 10.2 Big-screen demo sequence (120 seconds)

| Time | What the audience sees |
|---|---|
| 0–20 s | Cloud² title, historical pollution problem, receptor on map |
| 20–40 s | Question and two pressure-level experiment plans; explain 2D physics in 2.5D view |
| 40–75 s | Real Modal dispatch/results; animated trajectories over Europe/Mediterranean/North Africa as available |
| 75–95 s | Compare levels, arrival times or timestep sensitivity; show observed findings and invalid counts |
| 95–110 s | Measured sequential/parallel timings, workload size and speedup (or overhead result) |
| 110–120 s | Limitations and broader vision; closing tagline |

If live execution is unpredictable, clearly distinguish live submission from previously computed playback. Judges should be able to tell what happened in the cloud and what is simply animation.

## 11. Learning notes and recall prompts

The project began with two equally important learning goals: understand atmospheric modelling from first principles and understand why parallel computing helps. The project lead can delegate implementation while still learning and defending the method. Use these as oral recall questions, one at a time, without needing to memorise a full PDE solver.

1. What is the difference between transport and diffusion? Can advection alone cause a cloud to spread?
2. A river scientist measures flow at one fixed location; another follows a floating tracker. Which is Eulerian, which Lagrangian, and why?
3. Wind is 5 m/s east and 2 m/s south. What displacement occurs in ten minutes? What changes when stepping backwards?
4. Why do longitude increments depend on latitude? Why do we interpolate in both space and time?
5. Why doesn't ten-minute integration imply ten-minute ERA5 observations?
6. How is a numerical convolution stencil different from learned CNN weights? Why can GPU convolution acceleration benefit a numerical solver?
7. Why can independent parcel trajectories be distributed, but successive time steps of a single parcel cannot simply run concurrently?
8. Why is shared storage preferable to repeatedly downloading the same ERA5 dataset? Why is it not the same as shared RAM?
9. Why is Modal sequential a necessary benchmark baseline alongside local sequential and Modal parallel?
10. What does a path crossing North Africa establish, and what does it not establish about the observed dust event?
11. Why does a 2.5D map not imply a 3D atmospheric model?
12. Which decisions belong to a research agent, and which must come from deterministic scientific tools?

## 12. Outstanding decisions and reference links

Resolve these first: zero-charge provider confirmation and saved billing settings; actual event track and required sponsor integrations; coding-agent access/worktree workflow; ERA5 access and full temporal coverage; exact receptor coordinates and arrival time(s); Modal and Anthropic credentials/credits/limits; Python and frontend versions; basemap availability and licence; benchmark tolerance and task size; whether agent orchestration is required for submission. The supplied research notes report local synthetic solver outputs, a real one-hour test and interactive globe progress; no full historical dataset/replay, verified deployed UI, external research agent, remote benchmark or actual cloud cost is established by this document.

**Data and scientific reference:** [Copernicus Climate Data Store](https://cds.climate.copernicus.eu/), [UBA Easter 2024 report](https://www.umweltbundesamt.de/themen/luft/luftqualitaet/natuerliche-quellen-von-luftschadstoffen/saharastaubereignis-ostern-2024), [NOAA HYSPLIT](https://www.arl.noaa.gov/hysplit/).

**Training:** [Claire's advection-diffusion example](https://github.com/ClaireHeaney/NVIDIA-ICL-training-event-advection-diffusion-example), [Imperial Neural Physics Training Event](https://github.com/ImperialCollegeLondon/Neural_Physics_Training_Event), [AI4PDEs](https://github.com/ImperialCollegeLondon/AI4PDEs). Repository access and licensing require checking.

**Compute:** [Modal documentation](https://modal.com/docs/guide), [Modal pricing](https://modal.com/pricing), [Modal Python SDK](https://modal.com/docs/sdk/py/latest/intro).

**Visualisation:** [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/), [deck.gl](https://deck.gl/), [SlaviXG GitHub profile](https://github.com/SlaviXG) (the exact marbles project was not verified).

---

**Guiding principle:** build one real scientific workflow first. Make it correct, make it visible, then scale it and, if time permits, give it research intelligence.

**Claude decides what to investigate. Modal provides the computational power. Physics determines the numerical answer. Cloud² makes the evidence visible.**


---

## Appendix A — supplied RESEARCH.md (source snapshot)

The following is preserved verbatim for provenance, including earlier schedule and implementation proposals and repository-relative links. **The master brief above supersedes conflicting earlier advice, especially the financial gate, coding-agent ownership and cloud execution.** The repository-relative paths refer to the user’s project repository, not files included with this standalone brief. The matrix in the main brief is the current execution plan.

# Pre-Christmas Hack: solo prep

Wednesday 16 December 2026. [Event page](https://luma.com/ukai-4vid). The exact address is shown to registered attendees; check the registration email before travelling. Tracks are **TBA** until 10:25. Sponsor prizes described elsewhere are guesses.

## Two equal goals

1. **Learn particle-based atmosphere modelling hands-on.** Implement the advection step yourself: seed a cloud of air parcels, interpolate ERA5 eastward/northward wind to each parcel, move each parcel on a latitude/longitude grid, and inspect the paths. Start with a fixed pressure surface; this is a 2D air-parcel model, not a full 3D dust model.
2. **Make Modal essential to the result.** Run independent particle ensembles on Modal CPU workers, then compare their outputs across assumptions. Show the remote calls and their distinct results in the demo. The experiment should produce a conclusion you could not get from a single path.

The minimum successful project has both: one correct, inspectable particle engine and two completed Modal runs. Claude and a polished briefing follow those milestones.

## Idea

**Question:** “Could the winds during Easter 2024 have carried Saharan air toward southwest Germany?”

Build a small research agent that runs an air-parcel trajectory replay using ERA5 winds on Modal, plots the paths, and compares the result with [CAMS' account of the late-March to early-April 2024 dust intrusion](https://atmosphere.copernicus.eu/sites/default/files/2025-07/CAMS-ExecutiveSummary-2024.pdf#page=3). Claude chooses the experiment inputs and explains where the evidence agrees, where it does not, and what the replay cannot establish. This is useful practice with ERA5, particles, and data pipelines for Friday.

**Sponsor pitch:** “One trajectory depends on its assumptions. Modal runs a small batch of replays so the agent can test whether its conclusion survives a change in wind layer.” Build one Modal CPU run first, then compare **850 versus 700 hPa** for the same seed and release time. If both work, try three release times at each level (six runs) with [Modal `Function.map()`](https://modal.com/docs/guide/function-invocation-methods). The useful result is the comparison, including disagreement. Treat “Best Use of Modal” as a plausible but unconfirmed track until the reveal.

**Particle implementation checkpoints:** first move one parcel through a known constant wind and verify the distance; then interpolate winds at many parcel positions; then plot a seeded cloud at successive times. For an eastward 10 m/s wind lasting one hour at 35°N, longitude should change by about 0.39° while latitude stays fixed. Label particle count, release box, time step, wind level, and integration window. Handle longitude wrapping and parcels that leave the loaded data region explicitly.

**Modal implementation checkpoints:** make one particle replay run remotely and return compact positions/summary; then dispatch the same function for 850 and 700 hPa with `Function.map()`. If loading ERA5 dominates runtime, fetch or cache the wind slice once rather than making each worker download the same large chunks. Keep an input/result record for each run so Claude can compare actual outputs.

**Scientific boundary:** a single 850 hPa wind layer gives illustrative air trajectories. It does not establish dust concentration, dust deposition, live forecast skill, or lost solar output. The reported TransnetBW forecast of 3,500 MW versus 1,600 MW actual on 30 March is background context, not validation; [the report itself says other forecast errors may have contributed](https://www.cleanenergywire.org/news/saharan-dust-cuts-solar-power-output-germany). Keep it off the main demo slide. A mismatch with CAMS is a result to explain, not hide.

## Research decisions · 16 December 2026

**Use midpoint RK2 at 10-minute steps** for both directions and both pressure levels. Keep Euler for baseline comparisons. Each request explicitly specifies its integrator.

**Forward is the default.** Start from a candidate North African release and follow air toward possible destinations. Switch to **Backward** to ask where air arriving over Germany may have travelled. Seed the two runs independently. Reversing the frames of one run would only replay that same path.

The [preview](frontend/preview.html) illustrates both directions with synthetic curves. Its forward grid is centred at 1.5°E, 30.5°N on 28 March at 12 UTC. Its backward grid is centred at 7.85°E, 48°N on 30 March at 12 UTC. Each layer has nine parcels, 48 hours and 289 samples including the start. These are interface examples. Choose historical sites and times from dated evidence before inspecting model results.

### Modal experiment matrix

**2 directions × 4 pressure levels × 10 start times × 5 starting locations = 400 independent experiments.** This is a proposed scale target. No full historical run, Modal speedup or cost has been measured.

| Axis | Forward · 200 runs | Backward · 200 runs |
|---|---|---|
| Question | Where could air from a candidate source travel? | Where could air at a receptor have come from? |
| Pressure | Start with 850 and 700 hPa. Select two more after checking data coverage and terrain. | Use the same four levels. |
| Time | 10 release times in UTC | 10 arrival times in UTC |
| Location | 5 candidate release sites in North Africa | 5 observation sites in Germany |

For a paired 48-hour design, set each arrival time 48 hours after its corresponding release. For example, ten starts spaced three hours apart span 27 hours. With aligned endpoints, the combined 75-hour window needs 76 hourly ERA5 samples. Verify the dates against observations first. A separate sweep over all source–destination pairs would change the run count. Here each experiment starts at one location and can be scored against several regions afterwards.

**Scale in stages.** Validate one local run, repeat it remotely, compare two pressure levels, then try three times per level (six runs). Add the other direction (12 runs). Estimate cost and check quotas before expanding to 400. Cache the regional winds once, dispatch independent specifications with bounded concurrency, and keep successive particle updates within a run sequential. Return summaries first and load detailed paths on demand.

### What counts as evidence?

1. Define the source and receptor regions and time windows before the run. Use dated dust imagery and monitoring data to choose them. Keep a record of the evidence and any assumptions.
2. For forward runs count complete paths entering the receptor region during its observation window. For backward runs count complete paths entering the candidate source region during its active window. Count each parcel once. Report hits, complete paths and total seeded together. If none completed, report unavailable. Show missing wind, terrain, domain exits and failures separately.
3. Compare levels with all other inputs fixed. Then vary time or site. Keep directional results separate. Agreement supports a plausible connection, but the same winds drive both runs. Agreement cannot independently establish dust origin or concentration.
4. Save the run ID, direction, UTC anchor, initial grid, seed, pressure, wind dataset/version, time step, integrator and code version. Measure preparation, loading, computation and end-to-end wall time. Compare the same workload serially and in parallel, counting retries and separating cold and warm runs.

### Player and map

- The globe is the only app view. Cloud², wind provenance and pressure toggles sit at the top left. One Experiment launcher sits beside Globe and Reset. Drag the panel by its title bar and double-click the title bar to reset its position. Forward and Backward live inside Experiment.
- Drag to rotate the globe. Zoom smoothly with the wheel, trackpad pinch or keyboard shortcuts. Country labels adapt to scale and available space. Space plays or pauses. Left and right move one hour along the timeline. In backward mode the right arrow moves UTC earlier. Paths ease in around the white Release or Arrival marker.
- The heat overlay follows the simulated parcel paths over land. Amber is 850 hPa and cyan is 700 hPa. Local patches build gradually where parcels pass and fade with simulation time. Scrubbing back restores the earlier footprint. The overlay shows relative parcel residence. Surface PM₁₀ requires separate measurements. Historical German station and solar data are kept in [data](data/) for research.
- Pressure in hPa identifies the wind layer. The displayed heights, roughly 1.5 km and 3 km, are orientation aids. Actual heights vary with atmospheric conditions, and pressure surfaces can intersect terrain.
- Next, inspect local wind speed and direction on demand. Add wind streamlines only when a wind field is available. Show comparison counts and timing in a results view so the map stays legible.
- Start with horizontal advection on fixed pressure surfaces. Validate constant winds in both directions, interpolation, longitude wrapping and step-size sensitivity. Leave vertical transport, mixing, settling and rain removal for later.

### Experiment controls and agent ideas

- **Working now.** Use Draw area in the forward configuration, then click a point or drag a circle and request a local run. The release panel shows coordinates, radius and UTC. Its command field accepts a limited set of level and duration requests. The Experiment draft supports visible edits, field locks, a sample proposal and JSON export.
- **Explore next.** Let an agent use a selected area and a request such as “follow this air forward at both levels for 24 hours.” Have it propose a structured experiment, show which fields it changed and why, and keep locked settings intact. Save the submitted inputs and compare run results on the same globe. The [request and result fixtures](contracts/fixtures/) provide examples.
- **Energy question.** Estimate the solar shortfall against a documented baseline, then integrate the power difference over time to report energy in MWh. Keep any price-based estimate separate and record the price series and assumptions. Attributing a share to dust requires evidence that isolates its effect from other forecast errors. Preserve the station and solar snapshots as context for that investigation.

### PDE and numerical methods

- Keep midpoint RK2 as the trajectory default. Compare smaller time steps first and measure endpoint changes against runtime. RK4 takes four wind evaluations per step versus two for midpoint RK2. Revisit it if step convergence and wind interpolation support the extra work.
- Explore a separate gridded advection–diffusion model for a scalar field. A finite-difference stencil for a spatial derivative can be expressed as a convolution with weights derived from the discretisation. Optimised operations from deep learning libraries can apply those weights without training a model. Compare the stencil against analytical cases and check stability, mass conservation and boundary conditions before comparing performance. [Claire Heaney’s advection–diffusion training example](https://github.com/ClaireHeaney/NVIDIA-ICL-training-event-advection-diffusion-example)

### Historical inputs still to decide


- [ ] **Release.** Pick a candidate North African release region and UTC window from dated dust observations. Check that both pressure surfaces are above ground.
- [ ] **Arrival.** Try 30 March 2024 at 12:00 UTC, with a 10 × 10 grid of 100 parcels across 47.5–49.5°N, 7.5–10°E. This is a proposed sample of southwest Germany. Check the timing against a dated [CAMS episode image](https://atmosphere.copernicus.eu/climate-atmosphere-podcast-understanding-impact-saharan-dust-storms) before locking it in. If the image lacks hourly detail, label noon as an assumption.
- [ ] **Backward comparison.** Use identical arrival points and times at 850 and 700 hPa. For each level, report how many complete paths crossed the North African coast onto land and the median southernmost latitude. Show incomplete paths separately. If a coastline check takes too long, report just the latitude statistic and show the paths on a map.
- [ ] **Stretch goal.** Repeat at 06:00 and 18:00 UTC. Compare levels at each arrival time. Does the same layer consistently reach farther south?

A coastal crossing alone cannot identify a Saharan source. Compare the paths with the dated dust imagery, and describe any overlap as consistent with transport. Fixed pressure surfaces can intersect terrain, particularly near the Alps. Flag below-ground samples if surface pressure is available, otherwise state that terrain was unchecked.

### Engine check · 16 December

The [local engine](physics/README.md) now generates the 48-hour demonstration paths from synthetic winds. Its four results cover forward and backward at both levels. The [ERA5 sample](data/README.md) separately checks real data loading and one hour of forward midpoint RK2 with six ten-minute steps from 35°N, 0°E on 30 March 2024 at 00 UTC.

| Pressure | Longitude at 01 UTC | Latitude at 01 UTC |
|---|---:|---:|
| 850 hPa | 0.32450°E | 35.04594°N |
| 700 hPa | 0.59648°E | 35.30731°N |

These are calculated air parcel endpoints. The full historical window, terrain clearance and Modal execution remain open. In a separate constant-wind check, the fixed convolution stencil and equatorial parcel both gave 36 km east after an hour at 10 m/s.

### What we verified on 15 December

The disposable local test loaded **32 finite values in 27.1 seconds** from `gs://gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3` using anonymous access. That timing covers opening the store and loading the slice. Modal access and a full replay remain untested.

- Variables: `u_component_of_wind` and `v_component_of_wind`.
- Coordinates: `time` 00:00 and 01:00 UTC on 30 March 2024, `level` 700 and 850 hPa, `latitude` 35 and 35.25°, `longitude` 0 and 0.25°.
- At 35°N, 0°E at midnight, northward wind was 9.85 m/s at 700 hPa and 1.81 m/s at 850 hPa. That single point motivates comparing layers. It tells us little about the whole route.

### How to keep the experiment manageable

1. **Measure the expensive part first.** On Modal, time a two-hour read of both levels. [Google ARCO-ERA5](https://github.com/google-research/arco-era5) stores a global hour across all levels per variable. A 48-hour replay needs 49 hourly timestamps including both endpoints. Load in small batches, trim each to the region and two levels immediately, and share the result across workers. Record data preparation time separately from simulation time.
2. **Validate the step yourself.** Check constant wind forward, then backward. The two steps should return the parcel to its start. For real winds, step backwards through timestamps as well as reversing displacement. Check that a path can cross 0° longitude without jumping off the map.
3. **Make the comparison visible.** Give each Modal worker the same parcel grid and one pressure level. Return paths, completed counts, and elapsed time. Show the two calls overlapping in the Modal dashboard if they actually overlap. Plot both layers on the same map extent and mark the arrival box. Label the direction of time.
4. **Protect the demo.** If data loading is slow, use a 12-hour run at both levels to demonstrate sensitivity and label the shorter window. A short run cannot rule out longer-range transport. If Modal fails, keep the local validation and disclose which runs completed locally. Drop extra arrival times, animation, and prose polish first.

The [ECMWF ARCO pressure-level guide](https://confluence.ecmwf.int/pages/viewpage.action?pageId=704953828) describes a regional alternative with six-hourly data and a CDS API key. Use it only if credentials are ready and the coarser timing is acceptable.

## Wednesday 16 December · solo schedule

Before travelling, check registration approval and the venue address. Keep pre-event work to research notes until the organisers clarify reuse rules.

- **10:00–10:25:** Arrive, confirm code-reuse rules with an organiser, and check submission requirements. Plan to work solo.
- **10:25:** Hear the actual tracks and choose one. Prepare for a Modal track but adapt to the announced criteria. A GPU is unnecessary for this job.
- **11:00–11:20:** Test the small read on Modal, choose the window, and start preparing the winds.
- **11:20–12:00:** Write and validate the particle step. Inspect one path before scaling up.
- **12:00–13:00:** Run the 850 hPa cloud on Modal and make one static map with the start box, timestamp and duration.
- **Noon fallback:** If neither local nor remote ERA5 access works, switch to an agent that compares dated CAMS episode maps and cited text. Drop the simulation rather than invent trajectories.
- **Lunch:** Ask one fresh pair of eyes whether the map and its claim make sense without narration.
- **14:00–15:15:** Add a 700 hPa replay and dispatch both runs through Modal. Only after the particle and Modal pieces work, let Claude request the experiment and write a short cited comparison. If both are reliable, extend to three release times per level. Keep the remote execution and agent interaction visible in the demo.
- **15:15:** Record the two-minute demo. Submit the GitHub repo and demo before the 16:00–16:30 code-freeze/submission window. Animate only if the video is already done.

## Two-minute demo

1. **0:00–0:15** — Could winds have carried Saharan air to southwest Germany during Easter 2024?
2. **0:15–0:45** — Show the starting grid, clock direction, constant-wind check and two Modal calls.
3. **0:45–1:30** — Show 850 and 700 hPa paths beside the CAMS account of a late-March to early-April intrusion over central Europe. [CAMS also has an image of dust optical depth analyses spanning 17 March–28 April](https://atmosphere.copernicus.eu/climate-atmosphere-podcast-understanding-impact-saharan-dust-storms).
4. **1:30–2:00** — Compare the two numbers. Explain what changes with altitude and what remains uncertain about the dust itself.

## Sources

- [Event schedule and team rules](https://luma.com/ukai-4vid)
- [Google Research ARCO-ERA5](https://github.com/google-research/arco-era5)
- [ECMWF ARCO pressure-level guide](https://confluence.ecmwf.int/pages/viewpage.action?pageId=704953828)
- [CAMS 2024 executive summary](https://atmosphere.copernicus.eu/sites/default/files/2025-07/CAMS-ExecutiveSummary-2024.pdf#page=3)
- [Clean Energy Wire on Easter 2024 solar output](https://www.cleanenergywire.org/news/saharan-dust-cuts-solar-power-output-germany)
- [Modal function invocation methods](https://modal.com/docs/guide/function-invocation-methods)
