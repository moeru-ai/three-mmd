# Gates in scripts

A rule that only lives in prose gets skipped. Put each rule a reviewer keeps repeating into a script that fails.

## Ratchets

A ratchet is a number checked into the repository that may only go down. Use one for anything that grows when agents work unattended:

- lines per module, or the share of comment lines
- bundle or binary size, memory, flash, or CPU per operation
- a count the system reports, such as queries per request or allocations per frame
- a prediction or estimation error
- dependencies or `allow` attributes

Rules:

1. Keep the limits in one file, such as `ceilings.json`, with a script that fails when any value is over its limit, and when a file falls under no limit.
2. Never raise a limit to make a change pass. Pay for an addition by deleting something first.
3. Lower the limit when a change brings the value well under it, so the gain is kept.
4. Splitting a module splits its limit, with a stated small headroom, not a fresh large one.

The same script can enforce "one rule, one place": fail when a constant or rule that belongs to one module appears anywhere else.

## Ship script

The project's ship, merge, or deploy script is the last gate. It should check the process, not only the code:

- **Review recorded.** Refuse a commit without its `Reviewed:` trailer, as the kwaa-verify skill writes it. A major change also needs its `Approved-by:` trailer and its evidence brief.
- **Same tree.** Refuse when the revision being shipped differs from the files the gates ran on.
- **Scoped checks.** Pick the slow checks by touched paths. A change inside one module runs that module's scenarios. A change to shared code runs all of them. Edited scenarios always run.
- **Retries, not reruns.** Retry a flaky push. Do not rerun the whole suite to get a pass.

When the project's script lacks one of these checks, say so in the report and propose the check as its own change.

## Change type and proof

| Change | Proof |
| --- | --- |
| Refactor, no intended behavior change | Identical output against the base: a bit-identical replay, snapshot, or golden run. The first differing step is the bug. |
| Bug or behavior fix | A new test or scenario that reproduces the incident, fails on the old code, and passes on the new. Existing scenarios do not regress. |
| Performance | The project's representative benchmark, run as an interleaved A/B with the same inputs, or a deterministic count. Never one wall-clock run. |
| Long-run metric, such as growth, retention, or a game economy | A/B over several seeds and starts. A gap smaller than the base's own spread across seeds is noise. |
| Model or estimate | The error against what actually happened does not rise. |
