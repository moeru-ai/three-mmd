---
name: kwaa-verify
description: Decide whether a change may land. Run the project's deterministic gates, check that each gate tests the real thing, review the diff with a model from a different vendor, and record evidence and approval for major changes. Use before committing, merging, or deploying, when a worker reports done, and when asked to review a change.
---

# Verify

The lead owns this skill. A verify worker may run sections 1 to 3 when its brief says so. Review, approval, and the verdict stay with the lead. A worker that only needs to finish its brief follows the brief's bar, not this skill.

Evidence decides, not confidence. A verdict is VERIFIED, NOT VERIFIED, or INCONCLUSIVE. INCONCLUSIVE is not a pass.

## 1. Run the gates

Run the checks the project defines for the touched paths, such as types, lint, tests, simulations, benchmarks, design-rule checks, formal checks, and any ship or deploy script. Use the project's own commands. A failing gate means NOT VERIFIED.

Ratchets, ship-script checks, and the proof each kind of change needs are in [gates.md](references/gates.md).

## 2. Check that the gate is real

Before trusting a simulation, scenario, benchmark, or test, ask whether it models what the real system does: the real opponent or player, the real user's behavior, the real data size and timing, the real hardware's tolerances. A gate that passes against a spherical cow proves nothing. When a gate is not real, the verdict is INCONCLUSIVE. Fix the gate in its own change before relying on it.

## 3. Prove it on the real thing

- Run the changed behavior where a user or operator meets it: the running app, the game build, the device, or the project's simulator. A bug fix shows the original repro failing before and passing after. A refactor shows identical output against the base.
- When the project has no scripted way to drive the real thing, build one with [driver.md](references/driver.md) first.
- For a number, use [benchmark.md](references/benchmark.md) before you trust it.
- For a property that must hold in every case, use the formal skill.
- Find the blast radius. Name the one fact the change's safety depends on, such as no other caller, an unchanged wire format, or an ordering guarantee, and test it with a run, not only a search. Look past grep: dependency source, serialized data, other languages, configuration, and timing.
- Inspect the artifact yourself. Never accept a worker's self-report as proof.

## 4. Review at the right tier

Before any reviewer reads the diff, run the comment pass from the writing skill on it.

| Tier | When | What |
| --- | --- | --- |
| T0 | Mechanical or wording-only change, or a change of a few lines whose behavior a gate exercises | Gates only |
| T1 | Default | One reviewer from a different vendor than the implementer, briefed with [reviewer.md](references/reviewer.md) |
| T2 | Contested design, architecture, or a one-way door | Three reviewers from different vendors. Then the lead judges each finding on its merits. |

When T2 cannot get three vendors other than the implementer's, use two vendors and add a second reviewer from one of them with a different lens in its brief, such as security, performance, or the caller's view. Say so in the report.

With only one vendor available, review with a fresh-context model of another family or tier from that vendor, and say in the report that the review was same-vendor. The same fallback applies wherever another skill asks for a different vendor.

When the owner says quota is tight, drop one tier. Gates never drop.

Record the tier as a trailer on the commit: `Reviewed: <tier> <reviewer model>`, or `Reviewed: T0 gates`.

Block only for a failing run at this head, a bug a user would hit, a broken project rule, or a doc the change made wrong. Report a problem the base already has in one line and move on.

## 5. Record major changes

The project's `AGENTS.md` defines what is major, by paths or kinds of change. Without a definition, a change is major when real people see its effect, when it deletes or rewrites data, when it deploys or publishes a release, or when it spends money, such as ordering boards or parts.

1. Write the evidence brief from [evidence.md](references/evidence.md) where the project's ship script reads it, such as a tracked `docs/evidence/<branch>.md` or the pull request body. Without a ship script that checks it, `.scratch/evidence/<branch>.md` is enough.
2. Get approval. The owner approves unless the project grants delegation in `AGENTS.md` or the loop's `LOOP.md`. A delegated approver is a model from a different vendor that neither wrote nor briefed the change. It reads only the brief and the evidence it links.
3. Record `Approved-by:` in the brief and as a trailer on the commit.

A grant to approve major changes without the owner holds only when the change can be stopped and undone without the owner: a kill switch per feature or module, a rollback the script runs on its own, and alert thresholds taken from a healthy baseline. Without these, the owner approves.

The project's ship or deploy script should refuse a major change whose brief or trailer is missing. When the script does not check yet, say so, and propose that check as its own change.

## 6. Learn

When the same finding comes up a second time, encode it as a lint, type, test, ratchet, or script instead of another review comment. When agents keep breaking a rule written in `AGENTS.md` or a skill, run the prose audit from the writing skill on that text. When the owner spots a fault by watching, turn it into a measure and a scenario that fails on the old code.
