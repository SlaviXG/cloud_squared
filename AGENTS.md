# Cloud² development instructions

Before making changes, read the historical hackathon plan and architecture in the [project brief](Cloud2-project-brief.md).

For parallel work, follow section 4 of the brief. Start from the integrator's tested commit and use one worktree per contributor. Agree on file ownership and test fixtures before editing. When handing off, give the integrator the commit hash, the checks you ran and anything you could not verify. For UI changes, inspect the rendered globe before merging. After the merge, repeat the affected interaction.

- Work locally by default. Check your account limits before using Modal or a model API, since those services bill the account that runs them. Keep keys and billing records out of Git.
- Follow the commit format in [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). An example is `docs: consolidate the project brief`.
- Use the shared experiment schemas for the UI, the solver and future model adapters. Record where the data came from and label synthetic runs clearly. Models propose experiments and interpret computed summaries. The solver computes the trajectories.
- Before handing off, run `.venv/bin/python -m pytest -q`, `node --test tests/*.test.mjs` and `npm --prefix frontend run build` as applicable. For interactive testing, run `npm --prefix frontend run dev` and open [the local globe](http://127.0.0.1:5173/preview.html).

**Hackathon schedule (historical).** The schedule for 16 December 2026 set credit distribution and the start of hacking at 11:00 London time. Lunch was scheduled for 13:00–14:00, with the afternoon sprint ending at 16:00. The code freeze and submission window was 16:00–16:30. The GitHub repository and two-minute demo were due by 16:30.
