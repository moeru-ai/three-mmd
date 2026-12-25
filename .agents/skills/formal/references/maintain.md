# Keep a formal check in sync

Edit only the verification: models, harnesses, property files, and the project's verify skill. Change product code only when the owner asks.

## Outcomes

Give each check one or two of these:

- **in sync**: no change since the last confirmed commit alters what the check describes, and it passes.
- **updated**: the model now describes the changed code, and it passes.
- **bug**: the model describes the current code, and the code breaks the property.
- **blocked**: the check could not be brought back in line or could not run. Say why.

## Steps

1. Find each project skill that runs a verifier against named code. Collect its property, covered code, bounds, command, and last confirmed commit. Without a recorded commit, use the last commit that changed the verification files, and say so.
2. Run each check before changing anything. A pass here shows only that the old description still holds.
3. Diff the covered code from the confirmed commit to now, including code that moved or new code that touches the guarded state. Classify each change: no effect, the model no longer describes the code, the promise changed on purpose (cite the evidence), or the promise may be broken.
4. Update the model from the code, not from the result. Change a property only for a promise that changed on purpose, and record the old wording, the new wording, and the evidence. Say so if a bound shrinks.
5. Rerun. On a pass, break the new code and confirm the check still catches it. On a fail, replay the counterexample against the code. A step the code cannot take means the model is wrong. Otherwise it is a bug: name the commit that introduced it and state the harm in one sentence.
6. Update the project's verify skill: its coverage, commands, bounds, and confirmed commit. Do not move the commit for a blocked check.

Report each check's outcome, what changed and why, the break that proved the check can still fail, and each bug in plain words. Ship verification updates as their own change, separate from any product fix.
