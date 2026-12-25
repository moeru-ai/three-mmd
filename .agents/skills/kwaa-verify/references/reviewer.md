# Reviewer brief

Give the reviewer pointers, not pasted content:

- the diff range, such as `git diff <base>..<head>`
- the ticket or spec the change implements
- the project's standards: `AGENTS.md`, plus a standards file if the project has one
- the gate results and evidence paths

Ask for two separate passes.

1. **Spec.** Does the change do what the ticket asks, all of it, and nothing more?
2. **Standards.** Does it follow the project's standards? Look for comments the writing skill's comment pass would delete or flag, needless layers, dead code, duplicated rules, and guards for states that cannot happen.

Each finding gives the file and line, what is wrong, a concrete failure scenario or the rule it breaks, and a severity: blocking, follow-up, or nit. Blocking needs a failing run at this head, a user-visible bug, a broken project rule, or a doc the change made wrong. For a T2 or major change, a blocking bug finding comes with a command that reproduces it and its output. A finding the reviewer could not reproduce drops to follow-up. The reviewer may run code in a scratch directory but does not edit the change.
