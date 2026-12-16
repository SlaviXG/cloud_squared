# Claude planner

The Cloud² agent uses the planner to turn a plain-language question into `ExperimentSpec` objects with one Claude tool call (`propose_experiments`). You can review the proposal before pressing **Run**. The Python solver then computes every trajectory, whether the experiment runs on Modal or on your laptop. The Cloud² agent interprets the computed summary from `planner.summarize`.

## Setup

1. Calls use your Anthropic API key and are billed to your account. The planner uses Sonnet by default and normally needs one short tool call per question.
2. Set the key in the environment or in a `.env` file at the repository root. Git ignores this file.

   ```sh
   ANTHROPIC_API_KEY=...
   # optional, default claude-sonnet-5-5
   CLOUD2_PLANNER_MODEL=claude-opus-5-5
   ```

3. Run `npm --prefix frontend run dev` and select **Ask Claude** on the globe.

Without a key, the planner returns `{"error": "No ANTHROPIC_API_KEY is set…"}` before sending a request. Each chat message makes at most two requests, with one retry after a validation error. Each Run makes one interpretation request. The planner sets `max_tokens` to 4096 and effort to `low`. Requests to `claude-opus-5-5` enable the server-side refusal fallback beta (`fallbacks: "default"`).

## CLI

```sh
echo '{"mode":"plan","messages":[{"role":"user","content":"..."}]}' | .venv/bin/python -m planner
echo '{"mode":"explain","question":"...","results":[...],"receptor_box":{...}}' | .venv/bin/python -m planner
```

The CLI prints one JSON object and exits with status 0. On failure, that object is `{"error": "..."}`. Set `CLOUD2_PLANNER_FAKE=path/to/canned.json` to replay saved responses without a network call. See `planner/fake.py` and `tests/test_planner.py`.

## Validation

The planner checks every proposed spec against the shared JSON Schema and the limits in `physics.experiments.run_batch`. The supported levels are 850 and 700 hPa, and steps must be 1–60 minutes. The planner enforces the duration and parcel caps and the 250,000-sample cap. Specs in a batch must share a timeline and have distinct IDs.

Each spec must fit the dataset's time window and domain. It must also pass the solver's `check_coverage` check against the wind file. The planner enforces any field locks passed as `locked`.
