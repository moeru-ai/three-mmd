# Design red flags

Screen every candidate design. A red flag is a reason to revise or reject the shape. Assume the next contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that builds.

- **Shallow module.** Callers coordinate several calls to finish one operation, or public options expose internal stages. Learning the interface does not spare the caller from learning the implementation.
- **Information leakage.** One internal decision, such as a representation, a wire format, or a storage schema, appears in several modules, so changing it needs coordinated edits. Parse external data into domain types behind the interface.
- **Temporal decomposition.** Modules follow execution order (load, validate, transform, save) instead of the knowledge they own, so one representation and its invariants repeat across boundaries.
- **Pass-through method.** A method forwards the same arguments to another with the same shape. Remove it, or keep it only when it adds policy or adaptation.
- **Split ownership.** More than one module writes the same state or keeps its own copy. Give each piece of state one owner.
- **Two ways to do one task.** Agents copy whichever way they find first, so both keep gaining callers. Keep one way and delete the others in the same change.
- **Importable internals.** A caller can reach a module's internals, so an agent will. Make an import from outside fail the build.
- **Hand-synced lists.** Several places list the same items, and adding one means editing each. Derive the lists from one source, or fail the build when they disagree.
- **Mop-up rule.** A rule exists only to undo or hold back another rule's result, such as a cooldown, a latch, hysteresis, or a special case for one input. Fix the first rule.
- **Two copies of one rule.** A domain rule, such as a price, a range, or a physics constant, is computed in two places. A second copy is a bug even when it agrees today. Keep one and fail the build on another.
