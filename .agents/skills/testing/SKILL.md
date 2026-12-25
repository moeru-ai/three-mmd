---
name: testing
description: Build tight feedback loops and tests worth keeping. Red-green slices at agreed seams, and a diagnosis loop that goes red on a bug before any theory. Use when writing or changing tests, working test-first, debugging a hard or flaky bug, building a repro for a regression, or pruning a slow or redundant test suite.
---

# Testing

Everything rests on a **tight** loop: one command that is fast, deterministic, and goes **red** on the behavior in question. Build the loop first. Theories and fixes come after.

## Tests worth keeping

- Test behavior at a **seam**, the public interface where you observe behavior without reaching inside. A test that breaks on a refactor that kept behavior is coupled to the implementation.
- Prefer integration and end-to-end tests over many unit tests. Use unit tests for invariants and pure arithmetic.
- Take expected values from an independent source: a known-good literal, a worked example, a spec, or a recording. An assertion that recomputes the value the way the code does passes by construction.
- A mock returns only what the real dependency would. Take its behavior from a recording, the dependency's types or docs, or a contract test.
- Reach for stronger tools when examples run out: property-based tests, fuzzing, golden or snapshot tests, differential tests against a second implementation, deterministic simulation, and record and replay. For every-case guarantees, use the formal skill.

## Test-first loop

1. Take the seams under test from the owner, the ticket, or the brief. When none names them, pick them yourself and report the choice. Note what each seam catches and misses.
2. Work in vertical slices: one failing test, then the least code that passes it. Do not write all tests first.
3. Watch each test fail for the right reason before making it pass.
4. Refactor only while the tests are green, after the slice passes, never while one is red.

## Diagnosis loop

Follow [diagnosis.md](references/diagnosis.md) for a hard bug, a flaky failure, or a performance regression. In short:

1. Build a loop that goes red on the owner's exact symptom, using the cheapest tool that reaches it, from a failing test up to a scripted human-in-the-loop step.
2. Tighten it until it is fast and deterministic. For flaky bugs, raise the reproduction rate until it is debuggable.
3. Minimize the repro until every remaining element is load-bearing.
4. Rank three to five falsifiable hypotheses, then test the one that cuts the most space first.
5. Fix at the first wrong state. Keep the minimized repro as the regression test.

When no loop can be built, stop, list what you tried, and ask for access, a captured artifact, or permission to add instrumentation. Do not guess without a loop.

## Prune the suite

When the suite is slow or bloated, cut it to the smallest set that catches every bug it catches today, with [prune.md](references/prune.md).
