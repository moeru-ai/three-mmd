# Documents agents read

The same levers apply to a skill, an `AGENTS.md`, and any doc an agent reaches by a pointer.

## Pointers

A pointer is a line in the agent's context that names material and the condition for reading it, such as a skill description or an `AGENTS.md` line naming a doc. Its wording decides when the agent reads the target.

- Front-load the word that triggers it.
- Give one trigger per distinct case. Synonyms for the same case count once.
- Every word of an always-loaded pointer costs on every turn. Keep it short.

## Hierarchy

1. Steps the agent performs, in order, stay in the main file.
2. Reference every path needs stays in the main file.
3. Reference only some paths need moves to a separate file behind a pointer.

Keep a concept's definition, rules, and caveats together under one heading. A document that is too long thins the agent's attention even when every line is true.

## Steps

End every step on a completion criterion the agent can check. "Every modified file accounted for" drives more thorough work than "produce a list".

## Leading words

A compact word the model already knows, such as _tight_, _red_, or _tracer bullet_, carries a whole behavior when repeated. Replace a restated triad with one such word.

Steer by what to do, not by prohibition. Naming a forbidden behavior makes it more available.

## Pruning

- Keep each fact in one place.
- Do not restate what the environment says: scripts, config, directory layout, `--help` output.
- Delete lines that no longer bear on the task.
- Delete instructions the model already follows by default.
- Before keeping a new rule, test it with the eval in [prose-audit.md](prose-audit.md). To prune a whole project's agent docs, run the full audit.

## Skill mechanics

- Frontmatter needs `name` and a `description` that says what the skill does and when to use it.
- Agents must be able to invoke the skill on their own. Do not disable model invocation.
- Keep `SKILL.md` short and move branch-specific detail to `references/`.
- Name no harness-specific tool as the only way to do a step. Offer it as an example.
