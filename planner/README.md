# Claude planner

The planner turns a plain-language question into `ExperimentSpec` objects with one Claude tool call (`propose_experiments`). The local Python solver computes trajectories only after the user presses **Run**. Claude then interprets the computed summary from `planner.summarize`. Claude never produces trajectories or results.

## Setup

1. Calls go to the Anthropic API under your own key and are billed to your account. Each question is one short tool call; the default model is Sonnet.
2. Put the key in the environment or a repo-root `.env`, which Git ignores:

   ```sh
   ANTHROPIC_API_KEY=...
   # optional, default claude-sonnet-5-5
   CLOUD2_PLANNER_MODEL=claude-opus-5-5
   ```

3. Run `npm --prefix frontend run dev` and use **Ask Claude** on the globe.

Without a key the planner returns `{"error": "No ANTHROPIC_API_KEY is set…"}` and sends nothing. Each chat message makes at most two requests (one retry after a validation error), and each Run makes one interpretation request. `max_tokens` is 4096 and effort is `low`. Requests to `claude-opus-5-5` enable the server-side refusal fallback beta (`fallbacks: "default"`).

## CLI

```sh
echo '{"mode":"plan","messages":[{"role":"user","content":"..."}]}' | .venv/bin/python -m planner
echo '{"mode":"explain","question":"...","results":[...],"receptor_box":{...}}' | .venv/bin/python -m planner
```

The CLI prints one JSON object and exits 0. On failure it prints `{"error": "..."}`. Set `CLOUD2_PLANNER_FAKE=path/to/canned.json` to replay canned responses without a network call. See `planner/fake.py` and `tests/test_planner.py`.

## Validation

Every proposed spec passes the shared JSON Schema and the `physics.experiments.run_batch` limits. These are 850 and 700 hPa, 1–60 minute steps, the duration and parcel caps, the 250,000-sample cap, a shared timeline and distinct IDs. The spec must also fit within the dataset's time window and domain and pass the solver's `check_coverage` against the wind file. Locked fields passed as `locked` are enforced.
