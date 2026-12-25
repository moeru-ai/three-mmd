# Performance

Make one thing faster, smaller, or cheaper against a stated target. For sustained improvement over many runs, use the kwaa-loop skill.

1. Agree on the target and the representative workload. Measure the baseline with the benchmark checklist in the kwaa-verify skill, including the tail when users feel the worst case.
2. Profile. Name the limiter before choosing a fix.
3. Try these in order, and stop at the first that meets the target:
   1. Do not do the work.
   2. Do it once, and reuse the result.
   3. Do less of it.
   4. Do it later, or off the hot path.
   5. Do it in parallel.
   6. Do it cheaper.
4. Brief a worker with the limiter, the chosen step, and the benchmark command.
5. Verify with an interleaved A/B on the same inputs, plus the regression gates. Check the gain against what the touched share of time could give.

Reply with the baseline, the result, the delta with its noise, the step taken, and where the artifacts are.
