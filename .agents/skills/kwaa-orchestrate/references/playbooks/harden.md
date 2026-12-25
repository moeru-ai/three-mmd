# Harden

Turn mistakes that keep coming back into checks. To cut agent docs that no longer change behavior, run the prose audit in the writing skill.

## Encode repeated mistakes

1. Mine the history: reverts, fix-up commits, review findings, failed gates, and owner corrections. Group them into classes. A class qualifies at two occurrences.
2. For each class, pick the highest layer that makes the mistake impossible or loud: architecture, then types, then lint or a ratchet, then a test, then prose.
3. Prove the check works. Run it against the commit that had the old mistake, or reintroduce the mistake in a scratch branch, and watch it fail. A check that never failed proves nothing.
4. Ship each check as its own change, and delete the prose rule it replaces.

## Learn from a session

Run this at close out when the owner corrected you during the session, or when the owner asks you to reflect.

1. Reread the session for corrections: something the owner undid, redirected, or stated as a preference, and any step you had to retry.
2. A correction the owner stated as a rule qualifies at one occurrence. Other corrections join the classes above.
3. Route each to the narrowest home that already exists: a check, then the project's `AGENTS.md` for project facts, then the skill whose step went wrong. Edit an existing line before adding one. Test a prose change with the prose audit's eval.
4. Drop a correction that applies only to this task.

Reply with each class found, the check that now catches it, the proof that it fails on the old mistake, and the prose rule it replaced.
