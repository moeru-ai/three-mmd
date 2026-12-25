# Evidence brief

Write one brief per major change at `.scratch/evidence/<change>.md`. Keep it under 40 lines. Link long logs and transcripts instead of pasting them.

```markdown
# <change id or commit>: <one-line summary>

Goal: <why this change exists>
Change: <what changed, in user terms>
Scope: <paths and behaviors it touches>

## Evidence

- Gates: <commands and results>
- Scenario or run: <name, command to replay or watch, before and after numbers>
- Transcript or log: <path>

## Risk

- Who sees it: <users, groups, systems>
- Stop: <kill switch or flag>
- Rollback: <command or revert, and whether it runs on its own>
- Alerts: <metrics and thresholds that trigger it>

Approved-by: <owner | model and vendor> on <date>
```
