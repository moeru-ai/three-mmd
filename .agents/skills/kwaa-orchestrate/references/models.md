# Models

Pick models by tier and role. The names below are examples of each tier, not a fixed list. Model names change often, so place a new model by its price and benchmark standing.

## Tiers

| Tier | What it is | Examples |
| --- | --- | --- |
| Flagship | Strongest judgment and agentic coding. The most expensive per task. | Claude Opus, Gemini Neon, GPT Astra |
| Mid | Clearly more expensive than cheap models, clearly cheaper than flagships, often around half a flagship's price. | Claude Sonnet, Gemini Hydrogen, GPT Sol |
| Cheap | A tenth of a mid model's price or less. Good with code and tools on a clear brief. | DeepSeek Flash, Muse Ember, GPT Luna |

Compare cost per task, not per token. Models differ a lot in how many thinking tokens they spend, so a cheaper token can make a dearer task. Benchmark sites such as Artificial Analysis report cost per task beside the score.

## Choosing

1. List the models the harness can run now, such as with T3 Code's `orchestrator_capabilities` or the harness's model picker.
2. For each role, take an available model from its tier. When the tier has none, take the nearest tier and say so.
3. Say which model each role got, and why, when it differs from the table below.

## Roles

| Role | Criteria | Tier |
| --- | --- | --- |
| Lead | Designs, briefs, decides. Usually you. | Flagship |
| Implement | Writes code from a clear brief. | Cheap. Mid for subtle logic, or after a cheap model failed the brief twice. |
| Verify | Runs sections 1 to 3 of the kwaa-verify skill: gates, simulations, evidence. Spends most of the tokens. | Cheap, at low effort |
| Review | Reads a diff cold. Comes from a different vendor than the implementer, or follows the single-vendor fallback in the kwaa-verify skill. T2 uses three, as that skill describes. | Mid. Flagship for T2 and major changes. |
| Diverge | Wide ideas and design alternatives. Prefer a vendor other than the lead's. | Flagship |

## Effort

- Never use the maximum effort level. It costs time and rarely changes the result.
- Use high effort for subtle logic and low effort for mechanical edits.
- After two failed runs of the same brief, first check the brief's premise. When the premise holds, move the task up one tier: cheap to mid, mid to flagship. When it does not, fix the brief.

## Budget

When the owner says quota is tight, drop review one tier, as in the kwaa-verify skill: a panel becomes one reviewer, and one reviewer becomes gates only. Deterministic gates and required evidence never drop.
