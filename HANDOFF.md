# Cloud² handoff for Claude and Codex

## Start here

This handoff records an earlier stage of the 16 December 2026 hackathon. Use the [README](README.md) for the current setup and results, and the [roadmap](docs/ROADMAP.md) for what comes next.

Continue from the current workspace and check the Git state before editing. Section 4 of the project brief describes the architecture and acceptance checks. The research notes record the scientific decisions and sources. AGENTS.md has the contributor instructions. [Cloud2-project-brief.md](Cloud2-project-brief.md), [RESEARCH.md](RESEARCH.md), [AGENTS.md](AGENTS.md)

- **Costs.** Local work is free. Modal and the Anthropic API bill the account that runs them. The hackathon build used sponsored credits. Store credentials outside Git.
- **Git.** At this point in the hackathon, the project had its own `.git` metadata, tracked `origin/main` and could push from the build session. The former external metadata at `/tmp/cloud-squared-git.04h73K` was a stale backup. The repository remote is [SlaviXG/cloud_squared](https://github.com/SlaviXG/cloud_squared).
- **Hackathon submission (historical).** The schedule for 16 December 2026 set the second build sprint at 14:00–16:00 London time, with a code freeze at 16:00. The GitHub repository and two-minute demo were due by 16:30.

## What runs locally

The details below describe the build at the time of this handoff.

- **Easter 2024 ERA5 replay.** In this build, `?era5` opens the regional run. The solver released 100 parcels per level over western Algeria (27–33°N, 3°W–3°E) at 2024-03-27T14:00Z. It ran forward for 75 h at 850 and 700 hPa using 20-minute RK2 steps. By 30 March 17:00 UTC, parcels at both levels reached Germany, Czechia and Austria. At 850 hPa, 17 parcels left the regional crop. The release region was fixed before the run. The 850 hPa surface intersects the Alps, and terrain clearance was unchecked. The regional file, `data/era5-easter-2024-regional.nc`, covers 20°W–25°E and 20–55°N. It contains 76 hourly snapshots merged from three ARCO-ERA5 downloads. Use `?t=<minutes>` to open playback at a given time and `?era5=smoke` to open the one-hour check.
- **Wind layers.** For display, `data/export_wind.py` packs the NetCDF into an int8 u/v grid (`*.wind.bin` plus a JSON header). The WebGL layer in `frontend/windfield.js` draws wind speed under the trails and blends it between hours. The code in `frontend/windflow.js` moves faint streaks to show wind direction. The globe redraws borders and labels above the wind colours.
- **Cloud² agent.** The planner in `planner/` uses one tool to turn questions into shared `ExperimentSpec` objects. It checks them against the schema and local run limits and explains computed summaries. The dev server loads the chat through `frontend/chat.js`. Pressing **Run** submits the specs to the local run API and opens the replay. The planner requires `ANTHROPIC_API_KEY` in the environment or a `.env` file that Git ignores. A live API call was still pending at this handoff. See `planner/README.md`.
- **Synthetic replays.** The Vite and D3 globe replays synthetic runs forward and backward at 850 and 700 hPa. The synthetic glow has 72% opacity. The Forward and Backward controls have equal widths with a 4 px gap. Use separate labels for synthetic and ERA5 runs.
- **Playback.** Synthetic, saved and ERA5 runs move smoothly between stored positions. In `frontend/playback.js`, `positionAt` uses the playhead to find a stored step and the fraction to the next step. In `frontend/smooth.js`, a Catmull-Rom curve through the stored points provides display smoothing. Sparse runs get up to 16 samples per step, while dense synthetic runs use their stored samples. The parcel head follows the same curve, and the time label follows the playhead. A stopped path holds its last stored point. Stepping, scrubbing and the end of playback land on stored timestamps. Pausing keeps the current position between steps. **Play** resumes from that position.
- **Live runs.** Start the dev server with `npm --prefix frontend run dev`, then open [the live globe](http://127.0.0.1:5173/preview.html). **Experiment draft → Run locally** submits editable synthetic specs. **Saved runs → Open** replays results after a reload. The dev-only API saves batches in `.cloud2-runs/`. It reuses runs with identical IDs and inputs, rejects conflicts, and marks interrupted runs as failed after a restart. Draw area uses a separate synthetic route, `/api/track`.
- **Offline playback.** Run `npm --prefix frontend run offline` to create `frontend/dist/cloud2.html`. Open the file directly in Chrome to replay saved runs and check the display. Use **Experiment → View ERA5 sample** or append `?era5`. Live submissions and Draw area require Vite. During the hackathon, the sandbox blocked Vite on port 5173 and blocked headless Chrome. Desktop Chrome rendered the standalone file, and Vite could run in a regular Mac terminal.
- **One-hour ERA5 smoke replay.** The run follows one parcel per pressure level in Algeria from 00:00 to 01:00 UTC on 30 March 2024. The NetCDF contains two hourly wind snapshots, and RK2 takes ten-minute steps. During visual review, the original close-up felt too tight and the wider view needed clearer terrain. The default camera was widened, and regional relief now uses more source detail at close scales. Manual zoom stops at 1.25× the default view in both modes because relief looked coarse at the former close-up. The relief is a map layer. Terrain clearance for the trajectories was still unchecked.
- **Local solver.** The Python solver validates requests against the shared schemas and checks initial wind and UTC coverage. It runs specs serially by default and supports 2–8 local workers for independent specs. A small paired ERA5 run took 3.85 ms in serial and 4.03 ms with two workers. Compare a realistic fixed workload before claiming a speedup.

## Next work

These were the open tasks at the time of the handoff.

1. **Prepare the regional wind dataset.** The sandbox could not reach the public ARCO archive. The preparation command selects 49 hourly snapshots from 28 March 12:00 UTC through 30 March 12:00 UTC, across 20°W–25°E and 20–55°N, at 700 and 850 hPa. A local fixture verified the crop logic. The download, wind completeness, terrain clearance and full regional replay remained pending for this planned window. The one-hour sample was too short to support a comparison with the Easter event. [Preparation command](data/README.md#preparing-a-regional-historical-run)
2. **Run and score a matched historical pair.** Define candidate source and receptor regions and UTC windows before inspecting results. Count completed hits separately from incomplete paths. Run the prepared dataset through the existing Python CLI and validate the outputs against the shared schemas. Check coverage before adding the regional dataset to the local API and browser. Keep the one-hour smoke replay available.
3. **Check the live workflow.** Start Vite in a regular Mac terminal. Submit a draft, reopen saved results after reloading, trigger a failed request, and check a narrow viewport and the direction controls. Connect drawn areas to the saved-run library. At 60 minutes, check whether the paths and terrain are legible with the wider ERA5 camera.
4. **Keep Modal and the Cloud² agent optional for the demo.** The hackathon plan called for one Modal job after the owner confirmed credit-only coverage. Compare that job with a local solver result. The planned optional OpenAI or Anthropic planner would propose shared specs, preserve locked fields and explain computed results. The Python solver would compute the trajectories.

## Working in parallel

Start each contributor from the tested `main` on a separate branch and worktree. Give each contributor a set of files to own, fixtures and relevant acceptance checks. The integrator owns the shared contracts and merges. Use a model suited to integration and ambiguous work, a capable coding model for scoped changes, and a vision-capable model for screenshot review. Ask each contributor to report the Conventional Commit hash, checks and unresolved issues.

After the smooth-playback change, 30 Python tests and 24 JavaScript tests passed. Both builds succeeded. To recheck, run the following commands.

```sh
.venv/bin/python -m pytest -q
.venv/bin/python contracts/check.py
node --test tests/*.test.mjs
npm --prefix frontend run build
npm --prefix frontend run offline
```
