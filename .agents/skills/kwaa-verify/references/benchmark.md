# Benchmark checklist

Check each item before you report or act on a measured number.

1. **Limiter.** Name what bounds the number: CPU, I/O, network, a lock, a timer, or a rate limit. A change that does not touch the limiter cannot move it.
2. **The work happened.** The run prints a count of the work done and its errors. A fast run that did nothing is a bug.
3. **Noise.** Run enough samples and report the median and spread. Compare runs interleaved under the same conditions. A gap inside the noise is no result. For a long-run or seeded workload, the noise is the base's own spread across seeds and starts.
4. **Tail.** When users feel the worst case, such as frame time, audio buffers, latency, or a real-time deadline, report p99 or the 1% low, the maximum, and the count over budget, not only the median. On constrained hardware, also report RAM, flash, and power against their budgets.
5. **Same inputs.** Both sides use the same data, seed, configuration, and machine state.
6. **Relevance.** The workload matches the case the owner cares about in size, history, and concurrency.
7. **Tuned.** Both sides run as production would: release build, production flags, warm caches where production has them. Comparing against an untuned base inflates the win.
8. **Within limits.** Check the result against arithmetic: Amdahl's law for the share of time the change touched, bandwidth, and the operation count. A speedup past what the touched part could give means a cache hit, skipped work, or a broken measurement.
9. **Deterministic counts beat wall-clock.** Prefer a count of operations, ticks, or calls when one captures the effect.
