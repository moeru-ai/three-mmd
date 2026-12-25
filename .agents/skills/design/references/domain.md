# Domain language

Create these files lazily, only when there is something to write. When the project already keeps its terms or decisions elsewhere, follow it.

## GLOSSARY.md

```markdown
# <Context name>

<One or two sentences on what this context is.>

## Language

**Order**:
A request from a customer to buy items.
_Avoid_: purchase, transaction
```

- Pick one word per concept and list the rejected synonyms under `_Avoid_`.
- Define what the term is in one or two sentences, not what the code does with it.
- Include only terms specific to this project, not general programming words.
- Keep implementation details out. The glossary is not a spec or a scratch pad.
- A repository with several contexts keeps a `GLOSSARY-MAP.md` at the root that points to each context's glossary.

## During design

- When a term conflicts with the glossary, say so at once and ask which meaning holds.
- Propose a precise term for a vague or overloaded one.
- Test relationships with concrete edge-case scenarios.
- When the owner describes behavior, check it against the code and surface contradictions.
- Update the glossary the moment a term is resolved.

## ADRs

Write an ADR at `docs/adr/NNNN-slug.md` only when a decision is hard to reverse, surprising without context, and the result of a real tradeoff. If any of the three is missing, skip it. An ADR can be one paragraph: the context, the decision, and why. Add considered options or consequences only when they are worth remembering.
