# Ablation

Test whether a change needs its abstractions by removing them one at a time. Run it after implementation and before review.

1. List the requirements and the full change since the work began, including uncommitted work. Run the relevant checks and record the baseline.
2. List the parts of the new design you could remove or simplify: interfaces, options, extension points, layers, and defensive code. For each, name its purpose and what removing it would affect.
3. Remove or simplify one part and update its callers. Run checks that tell the original and the simpler design apart. Keep the simpler design when it still meets the requirements and project rules. Otherwise restore the part. Never weaken a test to make an experiment pass.
4. Repeat for each plausible part, then run the final checks.

Report what you removed, what you kept and why, and anything you could not verify. If nothing could go, say so.
