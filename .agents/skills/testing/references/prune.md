# Pruning a test suite

Delete every test that catches no bug another test does not already catch, along with the fixtures, golden files, mocks, and helpers only those tests use. The suite gets faster and smaller without letting through a bug it catches today.

## Build the kill matrix

1. Run mutation testing with every mutant against every test that reaches it, and record all the tests that kill it, not just the first. Most tools stop at the first kill by default. Turn that off, such as PIT's `fullMutationMatrix`.
2. Without a tool, inject faults by hand: flip conditions, drop calls, shift bounds by one, return early.
3. Use per-test coverage to skip pairs that cannot kill. Do not mutate logging or other code no test should assert on.
4. Build the matrix twice and drop kills that differ between runs. Those come from flaky tests.
5. Count a kill only when an assertion fails, not when the test times out or crashes.

## Choose what to keep

1. Keep the essential tests first: each one is the only killer of some mutant. Name that mutant.
2. Cover the remaining mutants as a weighted set cover, with each test's runtime as its cost. Go greedy, or exact with an ILP solver when the matrix is small. When two tests kill the same mutants, keep the faster one.
3. Delete the rest. Do not rewrite them.
4. Keep tests that check what the tool does not mutate, such as config, SQL, templates, concurrency, performance, or real service calls. List them as out of scope, not redundant.

## Prove

- Show a before and after table of test count, runtime, and mutation score over the same mutants. The score is equal or higher.
- Run the kept suite in random order and each test alone, to catch tests that passed only because a deleted test set up their state.
- List mutants that survive every test as gaps, marking any that look equivalent to the original. Do not write new tests in the same change.
- When a slow test is the only one that catches its bug, say so instead of deleting it.
