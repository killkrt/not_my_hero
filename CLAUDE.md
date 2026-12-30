# Not My Hero

- **Language**: write to the user in plain, concise Italian, using everyday words.
- **Reporting**: report only what matters: key results, problems, and deviations from the plan. Mark each problem or deviation with an emoji (e.g. ⚠️).
- **Questions**: when anything is doubtful, unclear, or contradictory, ask before proceeding. Ask every question through the interactive question tool, and give the pros and cons of each answer option.
- **Git**: keep the project in a git repo. Each milestone gets its own branch and ends with a commit.
- **Docs**: every documentation file lives under `docs/`. The one exception is the glossary, which stays at the repo root as `GLOSSARY.md` because the agent skills look for it there. Specs and tickets are working files and stay in `.scratch/`.

## Agent skills

### Issue tracker

Specs and tickets are local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels, recorded as a `Status:` line in each ticket. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the repo root, ADRs in `docs/adr/`. See `docs/agents/domain.md`.
