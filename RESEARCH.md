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
