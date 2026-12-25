# Evidence

A description is a belief. Show the change working.

| Change | Evidence |
| --- | --- |
| Something a person sees: UI, a game scene, a rendered board or model | The same view before and after, at the same size, angle, and data. A short video when it moves. |
| Bug fix | The same input on both sides, with the output each time |
| Faster, smaller, or cheaper | The same workload measured on both sides, more than once |
| Command, build, or tool output | The real captured output before and after, never retyped |
| New API | The code a caller would write to use it |
| Hardware design | The design-rule and electrical-rule check results, simulation plots, or a bench measurement |

## Capturing

1. List every affected state, such as each page, scene, theme, breakpoint, or board variant. A shared component needs several consumers, not one.
2. Check out the merge base in a detached temporary worktree, so the working branch stays untouched.
3. Capture both revisions with the same command, settings, and data. Prefer the project's own tooling, such as e2e scenarios, stories, replays, or renders. Use demo or sanitized data only.
4. Look at every capture. Agents capture the wrong page or frame with confidence. Reject blank, loading, or unstable captures unless that state is the change.
5. Write captures to an ignored directory and attach them to the PR, such as with `gh pr create --attach <file>`. Never commit them.
6. Remove the temporary worktree.

"Before" is what is live on the base, never a faked revert.
