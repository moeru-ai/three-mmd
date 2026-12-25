---
name: kwaa-tickets
description: Track work as local Markdown under .scratch/, as specs, tickets with blocking edges and owned paths, and maps for work bigger than one session. Use when planning or breaking down work, picking the next ticket, recording progress, or when a task spans more than one session. Never files issues on GitHub or another hosted tracker.
---

# Tickets

All tracking lives in the repository under `.scratch/`. Never create hosted issues for it. When the project documents its own tracker conventions, such as `docs/agents/issue-tracker.md`, follow them over this skill.

## Layout

```
.scratch/
  <feature>/
    spec.md            what and why
    issues/NN-slug.md  one ticket per independently verifiable unit
    map.md             only for work bigger than one session
    resume.md          the note a pause leaves
  audit/map.md         findings an audit considered and rejected
  loops/<name>/        an outcome loop's files and its issues/
  research/<slug>.md   research notes until someone keeps them
  evidence/<branch>.md evidence briefs, when no ship script reads them elsewhere
```

Ticket and map formats are in [formats.md](references/formats.md).

The project decides whether `.scratch/` is committed or gitignored. When it is gitignored, worktrees and CI cannot see it. Then only the lead edits tickets, in the main checkout. Briefs give the ticket's absolute path, and workers report instead of writing to it. Anything a script must check goes in a tracked path or the commit.

## Align before writing

- When the goal is unclear, ask the owner every independent question at once, each with your recommended answer. Ask a question that depends on an answer in the next round. Settle questions by prototype or measurement when you can.
- Write `spec.md` with the problem, the solution, the decisions, what is out of scope, and how the result is verified.
- For a non-trivial spec, run a fresh-context review before tickets. Give a reviewer from a different vendor only the spec and the sources it cites, not the conversation. Ask for unstated assumptions, unclear requirements, and risks. Resolve each finding with the owner or in the spec.

## Break down

- Each ticket is a thin vertical slice that one worker can finish and verify in one session.
- Each ticket names its `Owns:` paths and a `Check:` that passes or fails.
- Order the riskiest unknown first. Scaffolding and verification come before features.
- Record `Blocked-by:` edges. Do not chain tickets that could run in parallel.

## Work the frontier

- The frontier is every ticket whose status is `ready`, whose blockers are all `done`, and that nobody has claimed. Take the lowest number first.
- Claim a ticket by setting `Status: in-progress` and `Claimed:` before any work.
- A ticket is `done` only when its check passes, with the evidence in its log.
- Work that stops without a passing check sets the ticket back to `ready`, with the reason in its log.
- Parallel tickets run in separate worktrees on disjoint `Owns:` paths. A file that does not merge, such as a scene, prefab, board file, or binary asset, belongs to one in-flight ticket at a time.

## Shared files

- A lockfile has no owner. On a rebase conflict, take the trunk's copy and regenerate it with the package manager.
- Added lines in an append-only list, such as a dependency catalog or a registry, have no owner. Keep both sides, in the list's order. Changing an existing entry needs it in `Owns:`.
- Any ticket may add a glossary term or a design paragraph. Rewriting one needs it in `Owns:`, such as `GLOSSARY.md#Term`.
- Numbered files, such as ADRs or migrations, take their number at merge. When the number is taken, use the next free one and fix the references.
- Land parallel branches one at a time: rebase onto the trunk, reinstall, run the gates, then fast-forward.

## Large work

When the way to the goal is not clear yet, write `map.md` first. Fill it with decision tickets (`Type:` research, prototype, question, or task) and resolve them one at a time until the route is clear. Plan first. Execution starts when nothing is left to decide.

## Keep it small

Update a fact in one place and link to it. Delete scratch files nothing references anymore.
