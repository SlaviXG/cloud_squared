# Cloud² handoff for Claude and Codex

## Start here

[Cloud2-project-brief.md](Cloud2-project-brief.md) is the master brief, with the architecture and acceptance checks in section 4. [RESEARCH.md](RESEARCH.md) records the scientific decisions and sources. [AGENTS.md](AGENTS.md) applies to all coding contributors. Continue from the current workspace and check the Git state before changing files.

- **Submission on 16 December 2026, London time.** The second build sprint runs 14:00–16:00. Freeze at 16:00 and submit the GitHub repo and a two-minute demo by 16:30.
- **Budget.** The owner allows $0 out of pocket. Local work is available now. The owner reported Anthropic credits and saw Modal credits on the dashboard. Their current eligibility and coverage need owner verification under the brief before remote compute or model API calls. Store credentials outside Git.
- **Git.** The remote is [SlaviXG/cloud_squared](https://github.com/SlaviXG/cloud_squared). The project now has its own `.git` tracking `origin/main`, and pushes work from this session. The former external metadata at `/tmp/cloud-squared-git.04h73K` is a stale backup.

## What runs locally

- **Easter 2024 ERA5 replay (the demo case).** `?era5` opens 100 parcels per level released over western Algeria (27–33°N, 3°W–3°E) at 2024-03-27T14:00Z and run forward 75 h at 850 and 700 hPa with 20-minute RK2 steps. By 30 March 17:00 UTC both levels reach Germany, Czechia and Austria. At 850 hPa 17 parcels left the regional crop. The release region was fixed before the run. `data/era5-easter-2024-regional.nc` holds 76 hourly snapshots, 20°W–25°E and 20–55°N, merged from three ARCO-ERA5 downloads. `?t=<minutes>` opens playback at a given time and `?era5=smoke` keeps the one-hour check. The 850 hPa surface meets the Alps, and terrain clearance is unchecked.
- **Wind layers.** `data/export_wind.py` packs the NetCDF into an int8 u/v grid (`*.wind.bin` plus a JSON header), display only. `frontend/windfield.js` draws wind speed in WebGL under the trails and blends between hours. `frontend/windflow.js` advects light direction streaks. Borders and labels are redrawn above the colours.
- **Ask Claude.** `planner/` turns a question into shared ExperimentSpecs through one tool, validates them against the schema and the local run limits, and explains computed summaries. `frontend/chat.js` mounts it in dev. Run submits through the local run API and opens the replay. It needs `ANTHROPIC_API_KEY` in the environment or a git-ignored `.env`. No live call has been made yet. See `planner/README.md`.
- The Vite and D3 globe replays synthetic forward and backward runs at 850 and 700 hPa. The synthetic glow opacity is 72%. Forward and Backward have equal widths and a 4 px gap. Use separate synthetic and ERA5 labels.
- Playback glides between stored positions for synthetic, saved and ERA5 runs. `positionAt` in `frontend/playback.js` splits a continuous playhead into a stored step and a fraction, and `frontend/smooth.js` draws each trail as a Catmull-Rom curve through the stored points, display only. Sparse runs get up to 16 samples per step, and the dense synthetic runs stay as stored. The parcel head moves along the same curve. The time label follows the playhead. A stopped path holds its last stored point. Stepping, scrubbing and the end of playback still land on stored timestamps. Pausing keeps the position between steps, and Play continues from there.
- `npm --prefix frontend run dev` serves [the live globe](http://127.0.0.1:5173/preview.html). **Experiment draft → Run locally** submits editable synthetic specs. **Saved runs → Open** replays results after reload. The dev-only API saves batches in `.cloud2-runs/`, reuses identical IDs and inputs, rejects conflicts, and marks interrupted runs failed after restart. Draw area still uses the separate synthetic `/api/track` route.
- `npm --prefix frontend run offline` creates `frontend/dist/cloud2.html`. Open that file directly in Chrome for saved playback and visual QA. Use **Experiment → View ERA5 sample** or append `?era5`. The live submit and Draw area controls require Vite. The sandbox blocked Vite port 5173 and headless Chrome, while desktop Chrome could render the standalone file. A regular Mac terminal can run Vite.
- The ERA5 smoke replay has one parcel per pressure level in Algeria from 00:00 to 01:00 UTC on 30 March 2024. The NetCDF contains two hourly wind snapshots, and RK2 integrates every ten minutes. The owner found the initial close-up too tight and wants clearer terrain detail in the wider view. The default camera is wider, and the regional relief uses more source detail at close scales. Manual zoom stops at 1.25× the default view in both modes, because the relief looked low fidelity at the former close-up. The relief is a cartographic layer. Terrain clearance for trajectories has yet to be checked.
- The Python solver validates requests against the shared schemas and checks initial winds and UTC coverage. It supports serial execution by default and 2–8 local workers for independent specs. A tiny paired ERA5 run measured 3.85 ms serial and 4.03 ms with two workers. Compare a realistic fixed workload before making a speed claim.

## Next work

1. **Stage real regional winds.** The public ARCO archive could not be reached from the sandbox. [The preparation command](data/README.md#preparing-a-regional-historical-run) selects 49 hourly snapshots from 28 March 12:00 UTC through 30 March 12:00 UTC, 20°W–25°E and 20–55°N, at 700 and 850 hPa. Crop logic was verified on a local fixture. The actual download, wind completeness, terrain clearance and full regional replay remain pending. The existing hour cannot support the Easter event comparison.
2. **Run and score a matched historical pair.** Define candidate source and receptor regions and UTC windows before inspecting results. Track completed hits and incomplete paths separately. Use the existing Python CLI with the prepared dataset and validate outputs with the shared schemas. Add the regional dataset to the local API and browser only after checking coverage. Keep the one-hour smoke replay available.
3. **Complete the live workflow checks.** Start Vite in a regular Mac terminal and exercise draft submission, saved results across reload, a failed request, a narrow viewport and the direction controls. Route draws into the saved-run library next. Verify that the wider ERA5 camera has readable paths and terrain at 60 minutes.
4. **Keep cloud and AI optional for the demo.** After the owner confirms credit-only coverage, run one Modal job and compare it with a local result. The optional OpenAI or Anthropic planner should emit shared specs, preserve locked fields, and explain computed results. The Python solver owns trajectories.

## Working in parallel

Give each contributor its own branch and worktree off the tested `main`, an explicit set of files, fixtures and the relevant acceptance checks. The integrator owns shared contracts and merges. Use a strong model for integration and ambiguity, a capable coding model for scoped changes, and a vision-capable model for screenshot review. Ask each agent for its Conventional Commit hash, checks and unresolved issues.

After the smooth-playback change, 30 Python tests and 24 JavaScript tests pass. Both builds succeed. Recheck with:

```sh
.venv/bin/python -m pytest -q
.venv/bin/python contracts/check.py
node --test tests/*.test.mjs
npm --prefix frontend run build
npm --prefix frontend run offline
```
