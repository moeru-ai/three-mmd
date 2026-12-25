# Refactoring

The structure changes. The behavior does not.

1. Pin the current behavior before moving anything, with a characterization test, a snapshot, a replay, or a scenario. Types and lint are not a pin.
2. Name the target shape: the modules, types, and call graph you would build today. Use the design skill.
3. Delete first. Remove dead code, one-caller wrappers, and redundant checks.
4. Move in small steps that keep the pin green. Migrate every caller and delete the old API in the same wave, with no compatibility shims.
5. Prove the behavior did not change on the real artifact.
6. Keep the change only when it lowers reader load somewhere. Otherwise revert it.

A missing feature or real bug found on the way becomes its own change. Reply with the pin, the proof, and what got simpler.
