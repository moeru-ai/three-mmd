# Bug fix

Every shipped line traces to runtime evidence. A change that "might help" is a hypothesis, not a fix.

1. Build a loop that goes red on the bug with the testing skill, on the surface where it happens. When it does not reproduce, synthesize the trigger, tighten conditions, or add instrumentation until it fires. Ask the owner only after the tools you have run out, and say why.
2. Find the cause by elimination. List the hypotheses, then take the check that rules out the most each pass. Read logs and state while the code runs. Confirm the mechanism with evidence before planning the fix.
3. Plan the smallest fix at the first wrong state. Two failed fixes on one premise mean the premise is wrong.
   - Name the broken invariant in one sentence that covers every case, not only the one that failed. Put it in the commit.
   - Fix the invariant, not the symptom. A new rule that cleans up after an old one is not a fix. Neither is a cooldown, latch, retry loop, grace period, or cache added to hide the failure. Those are design changes and follow the project's stop-and-ask rules.
   - A cap, floor, or special case bolted onto a formula marks where the formula is wrong. Fix the formula.
   - Aim for net production lines at or below zero, not counting the regression test. Justify a positive diff in the commit.
4. Brief a worker with the repro, the mechanism, and the files.
5. Verify on the same surface. The original repro now passes. Keep a test or scenario that fails without the fix.
6. Revert anything a refuted hypothesis motivated.

Reply with what broke, the root cause, the fix, and the failing-then-passing output.
