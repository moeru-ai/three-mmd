# Templates

## LOOP.md

```markdown
# <Loop name>

Trust: attended | autonomous

## Goal

<the outcome, in user terms; not the process>

## Process

<how the work is done today; the loop may propose a better one>

## Judgment

<which source wins when sources disagree; what to watch for; when to stop and ask>

## Done

- Target: <metric, direction, value>
- Minimum rounds: <so one lucky win does not end the loop>
- Guards: <metrics and gates that must not regress>

## Examples

<real cases, including failures, or the synthetic scenarios written from them>

## Feedback

- Metric command: <one command that prints the metric, its error count, and its work count>
- Sources: <the only data this loop measures; the IDs that link them>

## Trigger

<schedule or event; budget per day; model classes per role when they differ from the defaults>

## Grant

<what the loop may do without the owner: merge, major changes and who approves them; what always waits>

- Kill switch: <flag or command per feature>
- Rollback: <automatic trigger and command>
- Alerts: <metric, threshold, healthy baseline it came from>

## Escape

<when to stop and write up a dead end>
```

## state.md

```markdown
Status: defining | running | watching | stopped
Next: <one step, with pointers to the ticket, branch, or candidate>
Baseline: <metric value, date, commit>
Best: <metric value, round, commit>
Notes: <anything the next round must know>
```

## decisions.tsv

Tab-separated, one row per round:

```
round	date	step	hypothesis	change	before	after	gates	verdict	note
```

`verdict` is one of kept, reverted, suggested, or reflected.

## suggestions.md

```markdown
## <Candidate>

Evidence: <data, logs, or scenario results, with paths>
Options:
1. <option>: <tradeoff, scope, risk>
2. <option>: <tradeoff, scope, risk>
Recommendation: <option and why>
Status: open | picked <option> | rejected
```
