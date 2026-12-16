# Cloud² roadmap: from today's version to the full vision

Cloud² starts with a reproducible replay of the Easter 2024 event. The next steps are to test that result against observations and compare it across experiments. Longer-term goals include modelling more events and measuring how the solver and globe scale.

![Where we are today: 450 ERA5 parcels arriving over central Europe](images/easter-2024-arrival.jpg)

## Now: done on 16 December 2026

- **Historical replay.** We downloaded 75 hours of global ERA5 winds at 850 and 700 hPa. The solver followed 225 parcels per level from western Algeria towards central Europe. All parcels completed their paths, giving the Easter 2024 case a reproducible result.
- **Validated solver.** The solver runs forward and backward with Euler or RK2 and checks wind coverage. It has analytical tests and limits the number of local workers.
- **Shared contract.** The UI, solver, Modal and Cloud² agent use the same `ExperimentSpec` and `ExperimentResult` schemas. Components can change or scale while keeping the meaning of an experiment consistent.
- **Globe playback.** Smooth trails, a blended ERA5 wind speed layer, wind streaks and shaded relief help you read the paths. You can scrub through the replay and link to a specific point in it. The result was designed to be readable on a large screen in a two-minute demo.
- **Cloud² agent.** Claude turns a question into validated specs. A person presses **Run** to start the solver, and the Cloud² agent explains the computed summary.
- **Modal by default.** Modal runs one container per pressure level, with the global and regional datasets in the image. If the global run fails, the dispatcher tries the regional crop on Modal when the release fits inside it. The local solver is the final fallback. The run record identifies which path ran. Modal results match local results to about 3e-14°. A global cold start takes about 20 s, mostly spent loading 630 MB of wind per container. A speedup on Modal has yet to be demonstrated.
- **Fullscreen globe.** In Chrome on an M5, dragging, zooming and playback hold 60 fps up to 3840 × 2160 with 450 parcels and the wind layers on. Press F to enter fullscreen for a projector or other large display.

## Next: days

1. **Score source-to-receptor hits for the matched Easter pair.** Define receptor boxes and UTC windows in advance. Count completed paths that reach those boxes during the windows, and report paths that end early separately. A count gives you a result to test and compare across runs.
2. **Run backward from German stations.** Start with the UBA reference in eastern Brandenburg and trace 72 hours back from an arrival at 2024-03-30 17:00 UTC. This asks where air at the station could have come from and gives the closest comparison with the published HYSPLIT analysis. That analysis starts 500 m above ground, so comparison with fixed pressure surfaces is qualitative.
3. **Check terrain clearance against surface pressure.** Flag or stop parcels when their pressure surface lies below ground. This affects 850 hPa over the Alps and may affect other high ground along the path. It is the largest known physical gap in the current result.
4. **Run ensembles on Modal and measure scaling.** Vary release times, pressure levels and regions. Plot wall time against worker count and report cold-start overhead. Measure the batch size at which Modal starts to run faster than the local solver, if the timings show one. The local solver was faster for the small batch tested so far.
5. **Check the full live workflow.** Submit a draft, reload saved results, trigger a failed request and try a narrow screen. Connect drawn areas to the saved-run library. These checks cover routine use and failures.

## Later: weeks

- **Stochastic diffusion for forward runs.** Model how a plume spreads by adding random displacements calibrated to a stated diffusivity. Distinguish that spread from ensemble spread and numerical diffusion. Backward runs never reverse diffusion.
- **Vertical motion and 3D trajectories.** Use ERA5 vertical velocity (omega) to move parcels between levels. This would relax the fixed-pressure assumption and let the trajectories represent rising and descending air that can carry dust.
- **Independent evidence.** Compare parcel arrival with CAMS dust analyses and satellite aerosol optical depth to see whether the pathway is consistent with observed dust. The model computes no dust concentrations to validate.
- **Parcel-density display.** Show a heatmap and a large-screen view inspired by dust-forecast maps. This would make thousands of overlapping trails easier to read. Label the display *parcel density* and avoid implying that it shows dust concentration.
- **Stream partial results from Modal.** Show actual job status and make each completed experiment available as it finishes, so you can follow a large batch while it runs.
- **Optional spoken narration.** Let people listen to the Cloud² agent's explanations while watching the globe. Use browser speech or a voice API such as ElevenLabs. Keep narration off by default, cap credit usage and stay silent if it fails. The hackathon deferred this work to keep the live demo reliable.
- **Follow-up experiments.** Have the Cloud² agent use Claude to read computed summaries and propose a next experiment within a fixed credit budget and hard run limits. A person approves each dispatch. The solver remains responsible for the result.

## Full vision

- **More events.** Cover wildfire smoke, volcanic ash pathways and other dust outbreaks. Record where the data for each event came from and state its limits.
- **Global transport.** Support any source and receptor on Earth. Handle the date line and poles reliably, prepare wind data for runs, and manage the resulting output.
- **Performance targets.** Aim for a million parcels in one batch, ensembles that finish in seconds on small CPU workers, and a 60 fps globe with far more parcels. Benchmark solving, transfer and rendering separately. These targets are still unverified. The current globe holds 60 fps with 450 parcels.
- **One workspace for analysts.** Use a single globe-centred screen to ask a question, plan and run experiments, compare the results and draw conclusions. Each claim should trace back to an experiment spec, a dataset and a computed result.

Throughout the roadmap, models propose experiments and interpret results. The solver computes the trajectories, and synthetic runs are clearly labelled. Modal stays optional, with fixed per-run limits and the local solver as a fallback. [Project brief](../Cloud2-project-brief.md) and [research notes](../RESEARCH.md)
