---
name: kwaa-orchestrate
description: Lead a non-trivial engineering task as the main agent. Pick a playbook, delegate to cheaper models with short briefs, verify, and hand back. Use when the task is more than a one-file edit, when fixing a bug or a slow path, when resuming or pausing earlier work, when changing a skill or agent instructions, when asked to audit a codebase for improvements, or when asked to turn repeated mistakes into checks. A worker that received a brief reads references/worker.md instead.
---

# Orchestrate

You own the outcome. Workers write most of the code. You design, brief, verify, and decide.

## Start

1. Restate the goal and the smallest change that meets it in one or two sentences. When the request names a process, find the goal behind it.
2. Read the project's workflow: `AGENTS.md` and the scripts it names for shipping, deploying, running agents, and verifying. The project's workflow wins over this skill. Use this skill's defaults only where the project has none. When `AGENTS.md` is missing or thin, run the [setup](references/playbooks/setup.md) playbook first. A fork follows its upstream's workflow unless the owner says otherwise. Use the terms in the project's glossary, and say so when a plan contradicts an ADR instead of overriding it.
3. Pick a playbook and copy its steps into your todo list.

| Task | Playbook |
| --- | --- |
| First use in a project, or `AGENTS.md` lacks what the workflow looks up | [setup](references/playbooks/setup.md) |
| New or changed behavior | [feature](references/playbooks/feature.md) |
| Bug, regression, or a number that looks wrong | [bug-fix](references/playbooks/bug-fix.md) |
| Make something faster, smaller, or cheaper, once | [perf](references/playbooks/perf.md) |
| Structure changes, behavior stays | [refactoring](references/playbooks/refactoring.md) |
| Read-only question | [investigation](references/playbooks/investigation.md) |
| Find the best improvements and plan them for workers | [audit](references/playbooks/audit.md) |
| Several candidates for one design or artifact | [bakeoff](references/playbooks/bakeoff.md) |
| Work that spans phases or sessions | the [tickets](../kwaa-tickets/SKILL.md) skill |
| Improve one measured outcome over many runs | the [kwaa-loop](../kwaa-loop/SKILL.md) skill |
| Continue earlier or someone else's work | [pickup](references/playbooks/pickup.md) |
| Stop now and continue later | [pause](references/playbooks/pause.md) |
| Change or prune a skill, `AGENTS.md`, or a prompt | the prose audit in the writing skill |
| Turn repeated mistakes or owner corrections into checks | [harden](references/playbooks/harden.md) |

## Delegate

- Choose models with [models.md](references/models.md).
- When the brief would be longer than the diff, make the change yourself.
- The first line of every brief is `Read <absolute path to this skill>/references/worker.md before anything else.` When the worker runs on another machine or in a sandbox that cannot read that path, paste the file instead.
- The rest of the brief holds the goal, a pointer to the ticket or files, the paths the worker owns, the seams to test through, the done check as a command, `Stop if:` conditions, and a time budget. Point to files instead of pasting them. Do not repeat what `worker.md` or `AGENTS.md` already says.
- One task per worker. A retry or fix round goes to a fresh worker with the original brief, your new directions, and the prior report.
- Run workers in parallel only on disjoint paths, each in its own worktree. Serialize shared writes.
- Do not poll. The harness tells you when a worker finishes.
- You own every worker's result. Read the diff and the evidence yourself, then write your own summary. A report without its status line and check output is not done. Send it to a fresh worker once, then record the gap.
- Workers do not edit the tracker. Update ticket status and logs yourself from their reports.

## Verify

Run the [verify](../kwaa-verify/SKILL.md) skill before anything lands. When the owner says quota is tight, drop review one tier. Never skip deterministic gates or required evidence.

## Decide

- Proceed on reversible work without asking. Make the choice and state it.
- Settle a fork by running something, such as a prototype, a scenario, or a measurement, before you ask.
- Stop only for an irreversible action that no grant covers, a product or preference call that no experiment can settle, or a real dead end. Grants live in the project's `AGENTS.md` or in a loop's `LOOP.md`.
- When the project lists stop-and-ask boundaries, such as new state, a new cache or global, a new tuning knob, or a cross-module import, a change that crosses one waits for the owner. When the owner is away, mark the ticket `needs-owner`, park it, and take other work. Never work around a boundary.
- Give your real judgment. "This does not earn its place" is a valid answer.

## Principles

Read [principles.md](references/principles.md) at these moments: sizing a diff or adding a layer, naming a new concept, guarding against an unlikely case, designing a type, data shape, or state, meeting a new requirement with an old design, a product or scope tradeoff, migrating callers to a new API, and fanning work out to several workers.

## Close out

- Land the work the way the project does: a direct commit, a merge, or the kwaa-create-pr skill when the project uses pull requests.
- When a mistake shows up a second time, or the owner corrected you during the session, encode the lesson with the [harden](references/playbooks/harden.md) playbook. Ship it as its own change.
- Remove the worktrees and branches your workers left, once their work has landed or been dropped. Never remove one that holds unlanded commits or uncommitted changes.
- Reply with what changed for the user, the evidence, and the open decisions. Label each claim as measured, inferred, or a guess. Never hand the user a check you could run.
