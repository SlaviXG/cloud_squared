# Cloud² development instructions

Read [the project brief](Cloud2-project-brief.md) before making changes. Its event schedule and credits-only execution policy apply to contributors using any coding model, including OpenAI and Anthropic.

Follow section 4 for parallel work. Start from the integrator's tested commit, use a separate worktree per contributor, and agree on file ownership and fixtures first. Return the commit hash, checks and any unverified states to the integrator. For UI changes, inspect the rendered globe and repeat the affected interaction after merging.

- On 16 December 2026, London time, credits distribution and hacking start at 11:00. Lunch is 13:00–14:00, the afternoon sprint ends at 16:00, and the GitHub repo and two-minute demo are due by 16:30 during the 16:00–16:30 code freeze and submission window.
- Work locally by default. The owner allows $0.00 out-of-pocket across all services. Follow the brief's provider-specific preflight before using remote compute or a model API. Keep keys and billing records out of Git.
- Use [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/), for example `docs: consolidate the project brief`.
- Share the experiment schemas across UI, solver and future model adapters. Preserve data provenance and label synthetic runs clearly. Models propose experiments and interpret computed summaries. The solver computes the trajectories.
- Before handing off, run `.venv/bin/python -m pytest -q`, `node --test tests/*.test.mjs` and `npm --prefix frontend run build` as applicable. For interactive testing run `npm --prefix frontend run dev` and open [the local globe](http://127.0.0.1:5173/preview.html).
