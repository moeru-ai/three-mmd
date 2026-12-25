# Principles

Each entry says when it applies and what it asks. Rules for verification, debugging, and tests live in the kwaa-verify, testing, and bug-fix guidance instead.

## Core

- **Laziness.** Sizing a diff, or tempted to add a layer. Prefer deletion and the smallest change that solves the problem.
- **Foundations first.** Before writing logic. Name the core types and data shapes, and what concurrent actors share.
- **Redesign, do not bolt on.** A new requirement meets an old design. Shape the design as if the requirement had been there from day one.
- **Subtract before you add.** Remove dead code and one-caller wrappers first, then build on the simpler base.
- **Minimize reader load.** Code is hard to trace. Count layers and hidden state, collapse wrappers, and shrink mutable scope.
- **Experience first.** Product or scope tradeoffs. Choose what the user feels over what is easy to build.
- **Occam's razor.** Naming a new concept, such as a field, hook, entry kind, or package. Add it only when the existing ones cannot do the work, and after a spec or the owner names it. A concept with one caller lives with that caller.
- **Standards first.** A need an existing standard or the platform already answers. Take that answer instead of inventing one.
- **Earn robustness.** Tempted to guard against an unlikely race or security edge case. State the failure mode, its likelihood, and the cost, and get the owner's agreement before adding the complexity.
- **Build the lever.** Repeated or large work. Write the script, codemod, or harness that does it or proves it.

## Architecture

- **Model the domain.** Branchy or stateful code. Use a state machine, typed model, table, or reducer instead of scattered conditionals.
- **Boundary discipline.** Validation and error handling. Parse and guard at system boundaries, and trust internal types.
- **Illegal states are unrepresentable.** Designing a type or signature. Brand primitives and use unions instead of loose flags.
- **Idempotent operations.** Commands, loops, or steps that can crash and retry. Running twice reaches the same end state.
- **Migrate, then delete.** A new internal API with old callers. Move every caller and delete the old API in the same wave.
- **Separate before serializing.** Two actors might write the same file, branch, or key. Remove the sharing first.

## Delegation

- **Guard the context window.** Large outputs and fan-out. Send bulk work to workers and keep summaries in the main thread.
