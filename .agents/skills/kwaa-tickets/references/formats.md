# Formats

## Ticket

`.scratch/<feature>/issues/NN-slug.md`, numbered in creation order:

```markdown
# NN Title

Status: ready | in-progress | needs-info | needs-owner | done | wontfix
Type: research | prototype | question | task
Claimed: <agent or person>, <date>
Blocked-by: 01, 03
Owns: packages/x, GLOSSARY.md#Term
Seams: <interfaces the tests go through>
Check: <command or observable result that passes or fails>
Base: <commit the ticket was written against>
Stop if: <conditions where the worker reports instead of improvising>

## Goal

<what this slice changes for a user or caller, and why>

## Notes

<pointers to code, decisions, and constraints>

## Current code

<excerpts the worker needs, read at Base, only for tickets written for later workers>

## Log

- <date> <who>: <what happened, with evidence or a path to it>
```

Omit empty fields and sections. New tickets start `ready`. Waiting on another ticket is `Blocked-by:`, not a status. A worker whose `Owns:` paths changed since `Base:` compares `## Current code` with the live code first, and stops on a mismatch. `needs-info` names the question and who can answer it. `needs-owner` parks a change that crosses one of the project's stop-and-ask boundaries. It names the boundary and the proposed change.

## Map

`.scratch/<feature>/map.md`:

```markdown
# <Effort>

## Destination

<one or two lines: what reaching the end looks like>

## Decisions so far

- <ticket title> (issues/NN-slug.md): <one-line answer>

## Not yet specified

<known fog inside the scope, not ready to ticket yet>

## Out of scope

<work ruled beyond the destination>

## Considered and rejected

- <finding>: <why, so later audits skip it>
```

The map is an index. Each decision lives in its ticket, and the map gives only a one-line gist and a link.
