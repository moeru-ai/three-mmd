# Diagnosis

Redact every secret in what you show. Build loops against environment variables, so credentials stay out of the output.

## 1. Build a loop that goes red

Try these roughly in order and take the first that reaches the bug:

1. A failing test at whatever seam reaches it.
2. A script against a running instance: an HTTP call, a CLI run with a fixture, a game replay, a firmware command over serial.
3. A headless driver for a UI or game build that asserts on state, logs, or frames.
4. A replay of a captured trace, request, event log, or save file.
5. A throwaway harness that runs the smallest part of the system on the bug's path.
6. A property or fuzz loop that runs many random inputs.
7. A bisection harness that boots each state and checks it, for `git bisect run`.
8. A differential loop that runs old and new versions on the same input.
9. A scripted human-in-the-loop step, as a last resort, when a person must press a button or probe a board.

The loop is done when you have run one command at least once and it is:

- **red-capable**: it drives the real bug path and asserts the owner's exact symptom
- **deterministic**: same verdict every run, or a pinned high reproduction rate
- **fast**: seconds, not minutes
- **agent-runnable**: no human, except through the scripted step.

## 2. Tighten

Cache setup, skip unrelated startup, narrow the scope. Assert on the specific symptom, not "did not crash". Pin time, seed randomness, isolate files, and freeze the network. For a flaky bug, loop the trigger, add stress, and narrow timing windows until the rate is high enough to debug.

## 3. Reproduce and minimize

Confirm the loop shows the failure the owner described, not a nearby one. Cut inputs, steps, config, and data one at a time, rerunning after each cut. Stop when removing any remaining element turns the loop green.

## 4. Hypothesize

Write three to five ranked hypotheses before testing any. Each states its prediction: "If X is the cause, changing Y makes the bug disappear." Test the one that rules out the most first. Add instrumentation and read state while the code runs instead of guessing. Tag every temporary log line with `[DEBUG-<id>]`, and grep the tag away before committing. Turn a large trace or profile into something queryable, such as SQLite or JSON lines, and query it instead of reading it whole.

## 5. Fix and keep the loop

Fix at the first wrong state. A guard is a fix only when the state it handles is legitimate. Two failed fixes on one premise mean the premise is wrong. Keep the minimized repro as a regression test or scenario, and land it before the fix in history. When no seam lets you write that test without reaching into internals, report the missing seam as a design finding instead of writing a brittle test.
