# Prose audit

Agent-facing text shapes every later session. This audit cuts it to what code cannot enforce, and the eval in step 3 tests any change to it, an addition or a cut. Scope defaults to the repository: `AGENTS.md`, `CLAUDE.md`, rules, skills, prompts, and the architecture or spec docs agents read.

## 1. Classify

Record the byte size of each file in scope. Sort every claim, not every file, into one of three kinds:

- **Restates** code, types, scripts, config, or a check that already runs.
- **Enforceable** by a type, typed API, lint, test, or script.
- **Judgment** that no check can catch.

## 2. Enforce, then delete

1. Delete every restating claim.
2. Turn each enforceable claim into a check. A lint's error message names the fix. Break the rule once and watch the check fail, then delete the claim. Never keep the prose beside the check.
3. Keep operational, security, and policy rules until a real check exists and passes. A sketch of a check you have not built is not one.
4. Cut always-loaded files such as `AGENTS.md` to the judgment that applies to every task. Move task-specific judgment into a skill or a path-scoped rule.

When nothing survives, or only a few short guardrails do, stop and report the byte sizes before and after.

## 3. Eval

Run this for surviving prose you are unsure about, and before keeping any new or changed rule.

1. Pick one or two real tasks from the repository, each with a deterministic check that probes the behavior the text aims at.
2. Write the keep rule before any run, such as: keep the text only if its median score beats the version without it by 2 points with no probe failures.
3. Run each variant, with and without the text, on the same tasks and models. Use fresh, separate directories on commits that differ only in the text. Run three trials per variant when results vary.
4. Keep runs blind. The prompt reads like a normal request. No directory, file, or prompt mentions an eval or the other variant.
5. Read each transcript for the files the agent actually opened and for leaks across variants, such as reading git history or another run's branch. Do not trust self-reports.
6. Grade with the deterministic checks first. For subjective quality, one judge from a different vendor scores all outputs under neutral labels, with the order swapped across two passes. Strip branch names, commit hashes, and agent notes before grading.

## 4. Decide by the rule

Report each variant's median, spread, check pass rate, and the byte sizes. Name every doc no run opened. Keep text only when it cleared the keep rule, with no exceptions argued after the fact. Turn a failure that recurs across trials into a check, not new prose.

Land a change to agent-facing text as its own change, never inside feature work.
