---
name: kwaa-loop
description: Run an evergreen improvement loop toward one measurable outcome across many runs. Define the loop, then suggest, build, measure, keep or revert, and log each round. Use when asked to keep improving something, to run until a target is met, to hillclimb a metric, or for scheduled or overnight work toward a metric.
---

# Loop

A loop owns an outcome, not a task. Each run starts cold, does one round, writes its state to files, and stops. Any agent on any model can run the next round.

## Files

```
.scratch/loops/<name>/
  LOOP.md         the definition: goal, done, feedback, grant
  state.md        current status and the next step
  suggestions.md  candidates with evidence and options
  decisions.tsv   one row per round
```

Templates are in [templates.md](references/templates.md).

## Define the loop

When `LOOP.md` does not exist, design it with the owner before any run.

1. Find the goal behind the process. The goal is the outcome the owner wants, not the steps they take today.
2. Ask every independent question at once, each with your recommended answer, and the dependent ones in the next round, until every section of the template is filled. Pay attention to the judgment the owner applies without thinking: which source to trust when sources disagree, what "done" really means, and when to come back to them.
3. Seed `Examples` with real cases, including failures. When the project keeps real data out of the loop, rewrite those cases as synthetic scenarios.
4. Keep the `Grant` narrow. A grant for major changes requires a kill switch, an automatic rollback, and alert thresholds from a healthy baseline, as in the kwaa-verify skill.
5. Restate the goal and process in plain words, and wait for the owner to confirm.

## Earn trust before autonomy

Set `Trust: attended` until all four hold, then the owner may set `Trust: autonomous`:

- A round has run once while the owner watched, so both know what good looks like.
- The loop has the tools and signals the owner would use.
- Every step proves its result and can stop the round when it misses the bar.
- Repeated failures from attended rounds are encoded as checks or tools.

## Run a round

1. Read `LOOP.md`, `state.md`, and the last rows of `decisions.tsv`.
2. Pick the step.
   - **Suggest**, when no candidate is live. Find candidates with evidence from the feedback sources. Give each one to three options with tradeoffs. Write them to `suggestions.md`. Pick one when the grant allows it. Otherwise leave it for the owner.
   - **Build**, when a candidate is picked. Implement it on its own branch through the kwaa-orchestrate skill as a ticket in `.scratch/loops/<name>/issues/`. Stop before review and landing. Measure decides first.
   - **Measure**, after a build. Run the frozen harness, using the median of several runs, plus the regression gates. Keep the change only when the metric moves past noise and the gates stay green. Otherwise revert it completely. Then run the kwaa-verify skill on what you keep.
   - **Reflect**, every few rounds or after repeated rejects. A lead-class model rereads the log, explains what moved the metric, and changes approach. A plateau is a reason to pivot, not to stop.
3. Append one row to `decisions.tsv`. Rewrite `state.md` with the next step and pointers.
4. Stop.

## Rules

- The harness exists, is shown to be sensitive, and is frozen before the first round. Changing it is its own change, with a new baseline.
- The loop measures only what `Feedback` names.
- Every incident becomes a scenario with bounds, in the scenario library the harness runs. A bound holds over every occurrence in the run, such as each request, each fight, or each session, not a value at one moment, so a slow drift still trips it.
- When the owner spots a fault the measures missed, add a measure for it and a scenario that fails on the old code before fixing it.
- Set alert thresholds from a healthy baseline, such as 1.5 times the healthy p99, and 0 for invariants. When a healthy run trips an alert, fix the metric's definition. Never loosen the bound.
- Never relax `Done` to declare victory. A duration is not a done condition.
- When `Done` holds, switch to watch: rerun the measurement and the ratchets on the schedule and reopen the loop when either slips.
- At a real dead end, stop and write why in `state.md`.

## Trigger and report

Schedule rounds with the harness's scheduler, such as T3 Code's `schedule_task` or cron, at the pace results change. While `Trust: attended`, a scheduled round only suggests and measures. Building waits for the owner. Send a digest only when something changed for the owner or a pick is waiting. The digest covers what landed, the metric change, and each waiting pick with your recommendation, evidence, and risk.
