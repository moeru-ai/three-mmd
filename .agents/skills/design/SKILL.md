---
name: design
description: Shape modules, interfaces, and the project's domain language before and after code. Deep modules at clean seams, types-first sketches, two or more competing designs, ablation to remove what a change does not need, and GLOSSARY and ADR upkeep. Use when designing or restructuring code, deciding where something belongs, simplifying a finished change, surveying a codebase for structural debt or running an architecture review, removing duplicated code, or when project terms are unclear.
---

# Design

Good design makes the right change the easy change for the next agent, which copies the nearest example and takes the shortest path that builds.

## Vocabulary

Use these words consistently. The full glossary and principles are in [modules.md](references/modules.md).

- **Module**: anything with an interface and an implementation, at any scale.
- **Interface**: everything a caller must know: types, invariants, ordering, errors, configuration, cost.
- **Deep**: much behavior behind a small interface. **Shallow**: the interface is nearly as large as what it hides.
- **Seam**: where an interface lives and behavior can change without editing that place.

## Sketch before code

1. Trace every system the change touches.
2. Write the caller's usage first, then derive types, signatures, and module boundaries with unimplemented bodies.
3. For a one-way-door decision, produce at least two structurally different sketches, ideally from separate workers on models from different vendors. Compare them on depth, locality, and seam placement. Screen each one with [red-flags.md](references/red-flags.md).
4. Implement against the chosen sketch. A needed deviation is a signal to surface, not friction to absorb.
5. When the same workaround keeps appearing, scrap the sketch, delete first, and redesign as if the new constraints had been there from day one.

## Prototype

A prototype answers one question and is thrown away. Keep it out of the main line, give it no persistence or polish, and record only the answer, in the ticket or the glossary.

## Simplify a finished change

Run [ablation.md](references/ablation.md) after implementation and before review: remove one abstraction, option, or guard at a time, and keep the removal when the requirements still hold.

## Survey for structural debt

To find deepening opportunities, read the codebase for shallow modules, pass-through layers, duplicated rules, and concepts spread across many files. Rank candidates by how much locality they would buy. Present the top few with the files involved, the proposed seam, and the deletion test result. Act on the one the owner or the loop picks.

For copy-paste duplication, find clones with a detector and merge them with [duplication.md](references/duplication.md).

## Domain language

Keep the project's terms in `GLOSSARY.md` and hard decisions in ADRs, created lazily. Formats and rules are in [domain.md](references/domain.md). Challenge a term that conflicts with the glossary as soon as it appears, and update the glossary when a term is resolved.

The domain may be software, a game's rules, or a hardware design. The same discipline applies to module boundaries in firmware, scene graphs, and schematic hierarchies.
