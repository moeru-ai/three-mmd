# Setup

Give the project an `AGENTS.md` that answers what the workflow skills look up. Run it on first use in a project, or when a lookup below comes back empty.

1. Read what exists: `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, the README, package scripts, CI config, `.gitignore`, and recent history. Run each command you find once to confirm it works.
2. Draft an answer for each lookup from that evidence. Mark every answer you inferred rather than found.
3. Ask the owner about the inferred and missing answers all at once, each with your recommended answer.
4. Write the answers into `AGENTS.md`. Keep each to a line or two, and link a longer doc instead of pasting it. Put no rule there that a script, type, or lint can enforce. Write it with the writing skill.

| Lookup | Read by |
| --- | --- |
| The commands for build, test, lint, typecheck, and any ship or deploy script | every worker, kwaa-verify |
| What counts as a major change, by paths or kinds of change | kwaa-verify |
| Who may approve a major change besides the owner, if anyone | kwaa-verify, kwaa-loop |
| Stop-and-ask boundaries, such as new state, a new cache, or a cross-module import | kwaa-orchestrate, workers |
| How work lands: direct commit, merge, or pull request | kwaa-orchestrate, kwaa-create-pr |
| Whether `.scratch/` is committed or gitignored | kwaa-tickets |
| Where the glossary and ADRs live | the design skill |

Done when every lookup has an answer the owner confirmed or a line saying the project has none. Reply with the diff to `AGENTS.md` and each answer you could not confirm.
