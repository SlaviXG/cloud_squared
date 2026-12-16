# Cloud² roadmap: from today's version to the full vision

Cloud² should make atmospheric transport questions quick to ask, honest to answer and cheap to scale. Each stage below adds scientific evidence first and spectacle second. Every item says why it matters. Targets are goals, not achievements.

![Where we are today: 450 ERA5 parcels arriving over central Europe](images/easter-2024-arrival.jpg)

## Now: done on 16 December 2026

- **A real historical replay.** We downloaded global ERA5 winds at 850 and 700 hPa for 75 hours. The solver sent 225 parcels per level from western Algeria toward central Europe, and all of them completed. *Why:* the core question of the Easter 2024 case now has a computed and reproducible answer instead of a sketch.
- **Validated solver.** The solver supports Euler and RK2, runs forward and backward, and checks wind coverage. It has analytical tests and bounded local workers. *Why:* the trajectories need to be correct before anyone interprets them.
- **Shared contract.** One `ExperimentSpec` and `ExperimentResult` schema serves the UI, the solver, Modal and Claude. *Why:* every component can be swapped or scaled without changing what an experiment means.
- **Globe.** The globe has smooth trails, a blended ERA5 wind speed layer, wind streaks, relief, scrubbing and deep links. *Why:* it makes the result readable in two minutes on a big screen.
- **Ask Claude.** Claude turns a question into validated specs. A person presses **Run**, and Claude then explains the computed summary. *Why:* models plan and interpret, and the solver computes.
- **Modal by default.** Experiments run on Modal, one container per pressure level, with the global and regional datasets in the image. If the global run fails, the batch retries on the regional crop on Modal, then on the local solver, and the record says which ran. Modal results match local ones to about 3e-14°. A global cold start takes about 20 s, mostly loading 630 MB of wind per container. *Why:* remote runs are faithful and visible. They are not yet shown to be faster.
- **Big-screen globe.** Drag, zoom and playback hold 60 fps in Chrome on an M5 up to 3840 × 2160, with 450 parcels and the wind layers on. Press F to present in fullscreen. *Why:* the demo runs on a projector.

## Next: days

1. **Score source-to-receptor hits for the matched Easter pair.** Define receptor boxes and UTC windows in advance, then count completed hits separately from paths that end early. *Why:* this turns "the parcels end up near Germany" into a number we can test and compare.
2. **Run backward from German stations.** Start with the UBA eastern Brandenburg reference: arrival 2024-03-30 17:00 UTC, traced 72 hours back. *Why:* this asks the analyst's real question, "where did this air come from?". It is also the closest comparison to the published HYSPLIT analysis. That analysis started 500 m above ground, which does not match a fixed pressure surface, so the comparison is qualitative.
3. **Check terrain clearance against surface pressure.** Flag or stop parcels whose pressure surface lies below the ground, which affects 850 hPa over the Alps and possibly other high ground along the path. *Why:* this is the largest known physical gap in today's result.
4. **Run ensembles on Modal and measure a scaling curve.** Fan out over release times, levels and regions. Plot workers against wall time, and report the cold-start overhead and the batch size where Modal starts to beat local. *Why:* a speedup is a result to measure. Today's tiny batch was slower on Modal, and the honest crossover is part of the story.
5. **Test the live workflow end to end.** Submit a draft, reload saved results, trigger a failed request, try a narrow screen and send area draws into the saved-run library. *Why:* the demo must survive real use, not just the happy path.

## Later: weeks

- **Stochastic diffusion, forward runs only.** Add random displacements calibrated to a stated diffusivity, kept separate from ensemble spread and numerical diffusion. *Why:* real plumes spread. Backward runs never reverse diffusion.
- **Vertical motion and 3D trajectories.** Use ERA5 vertical velocity (omega) to move parcels between levels. *Why:* fixed pressure surfaces are the main simplification. Dust is lifted and descends along its path.
- **Independent evidence.** Compare parcel arrival with CAMS dust analyses and satellite aerosol optical depth. *Why:* this checks whether the pathway is consistent with observed dust. It does not validate concentrations, because the model has none.
- **Parcel-density plume rendering.** Show a heatmap of parcel density and a big-screen hero view inspired by dust-forecast maps. Label it *parcel density*, never concentration. *Why:* thousands of trails turn into a readable plume without overstating the physics.
- **Stream partial results from Modal.** Show real job status and completed specs as they finish. *Why:* large batches should feel live, and the progress should be real progress.
- **The lab talks back.** Optional spoken narration of the agent's explanations, using browser speech or a voice API such as ElevenLabs. Off by default, credit-capped, and silent on failure. *Why:* a lab assistant you can listen to while watching the globe. Skipped for the hackathon to keep the live demo low-risk.
- **Claude research loop.** Claude reads the computed summaries and proposes the next experiment within a fixed credit budget and hard run limits. A person approves each dispatch. *Why:* an investigation needs several rounds, and the agent should choose what to test next, not what the answer is.

## Full vision

- **More events.** Cover wildfire smoke, volcanic ash pathways and other dust outbreaks, each with its own data provenance and stated limits.
- **Global transport.** Support any source and receptor on Earth, with robust date-line and polar handling, staged data and managed output.
- **Performance targets.** Aim for a million parcels in one batch, ensemble fan-outs that finish in seconds on credit-only CPU workers, and a 60 FPS globe with far larger parcel counts. Each part gets its own benchmark (solver, transfer, rendering). None of these is demonstrated yet; today's 60 FPS holds for 450 parcels.
- **An instrument for analysts.** One globe-centred screen to ask, plan, run, compare and conclude, where every claim traces back to a spec, a dataset and a computed result.

The boundaries stay fixed throughout. Models propose and interpret, and the solver computes. Synthetic runs carry a label. Owner-confirmed credits pay for remote compute, with nothing out of pocket. See the [project brief](../Cloud2-project-brief.md) and [research notes](../RESEARCH.md).
