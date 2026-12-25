# PR body

Pick sections by what the reviewer needs. Do not invent content to fill a heading. If the repository has a PR template, keep its headings and fill them.

## Always

- `## Summary`: the problem or capability first, then what changed and why this approach. Note a stacked base. Put linked issues one per line, as `- close #123`, or `- refs #123` for issues that stay open. For a large PR, end with a two-sentence plain-language line for readers outside the module.
- `## Verification`: the exact commands and their results, the evidence by change type from [evidence.md](evidence.md), and what was not run.

## Only when it helps

- `## Change map`: a table of module, before, after, and reason, for changes across several modules. Rows are modules or boundaries, never a raw file list.
- `## Behavior`: a Mermaid flow, sequence, or state diagram when ordering, async work, or state transitions changed. For a fix, pair a before and an after diagram at the same level and name the step that changed.
- `## User prompts`: the facts the owner stated during the session, in order: requests, constraints, preferences, and corrections. No interpretation and no secrets. Ask the owner first, and include it only when they agree.
- `## Boundaries and risks`: a table of invariant, failure mode, protection, and evidence. Write `Not verified` instead of turning a risk into a claim.
- `## Visible changes`: a before and after table of captures.
- `## Rollout`: migrations, flags, staged release, known gaps, and whether each gap blocks merge.

## Style

Start sentences with the fact. No filler such as "This PR aims to". Use plain hyphens, not long dashes. Keep security fix descriptions short until release.
