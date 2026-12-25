# Bakeoff

Several candidates attempt the same task. Pick a base, then graft the best parts of the others into it. Use it for a one-way-door design, a creative artifact with no single right answer, or when one attempt is unlikely to find the best shape.

1. **Frame.** Write one prompt every candidate gets: the artifact, the grounding files, and its own output location. Write a rubric of three to six gradeable criteria. Candidates see the task, not the rubric.
2. **Fan out.** Run the candidates in parallel on models from different vendors, each in its own worktree or directory. Give each candidate a different constraint, such as the smallest interface, the most flexibility, or the best fit for the most common caller, so they do not converge on one average shape. Ask each for the artifact and a short note on the alternatives it rejected.
3. **Judge.** Read every candidate in full and score it against the rubric, criterion by criterion. Ask one judge from a vendor other than yours to score them under neutral labels. Disagreement means a biased judge or an unclear rubric.
4. **Pick.** Choose the base the next maintainer can extend most easily. On a tie, prefer the smaller interface.
5. **Graft.** Port the one or two strongest parts of each other candidate by hand, keeping the base coherent. When candidates converge, ship the shared shape. When they diverge wildly, the frame was unclear, so reframe and rerun.
6. **Verify** the result with the kwaa-verify skill.

Reply with the base and why, the judge's verdict, each graft and its source, and what was rejected.
