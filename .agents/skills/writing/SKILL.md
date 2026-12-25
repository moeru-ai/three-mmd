---
name: writing
description: Write and edit prose that a tired reader understands on the first read, without AI tells. Covers docs, READMEs, commit messages, PR bodies, reports, error messages, and documents agents read, such as skills and AGENTS.md. Use when writing or reviewing any of these, when asked to make text plain, clear, or less sloppy, when cleaning up code comments, pruning a project's agent docs, or catching someone up or explaining how or why code works.
---

# Writing

Cut every word that does no work. Use the short, everyday word. Write the real symbol, file, flag, or command name instead of a description of it. When a rule makes a sentence worse, fix the sentence another way.

## Pick the mode

One document, one mode:

- **Tutorial**: the reader learns by doing. Every step shows a visible result.
- **How-to**: steps to a goal for a competent reader. Action only. Link the background.
- **Reference**: facts for lookup. Dry, complete, and structured like the thing it describes.
- **Explanation**: why, with context, history, and tradeoffs. Opinion belongs here and nowhere else.

Do not mix modes. Split and link instead.

A report on finished work is for a reader who saw none of it. Put the key points first, name every change in behavior, even a small one, and use no term coined during the work. To catch someone up, explain how or why code works, teach an idea, or restate a goal, follow [explain.md](references/explain.md).

## Sentences

- Talk to the reader as "you", in the present tense. Say who does what, in the active voice.
- Write instructions as commands. Put the condition before the instruction: "If the build fails, read the log."
- One instruction per sentence. Split instructions over about 20 words and other sentences over about 25.
- Give each word one meaning and keep it. Call each thing by one name everywhere.
- Keep "the", "a", and "that". Make every "it" and "this" point at one obvious thing.
- No semicolons and no long dashes. Write two sentences instead.
- Mix sentence lengths. Be specific: not "schema changes can cause issues" but "a column rename fails the build".
- Headings carry the point, in sentence case.

## Remove AI tells

Scan with [tells.md](references/tells.md) before you deliver. The common ones are filler, hedging, inflated words, forced groups of three, "not just X but Y", bold lead-ins, decorative emoji, and closing pleasantries.

## Documents agents read

A skill, `AGENTS.md`, or a doc reached by a pointer follows [agents.md](references/agents.md). Its prose is the weakest layer of control. Before writing a rule, try to encode it as a type, lint, test, or script.

## Code comments

Code says what. A comment says only why: a reason, an outside constraint, an owner's decision, or a rejected alternative, in one or two lines. Default to no comment, and reach first for a better name, type, or test. Hide the code and read the comment. When it restates the code, delete it. Put incident stories in the commit, not in the code.

To clean up the comments in a diff or a set of files, run [comments.md](references/comments.md).

## Commits and PR bodies

Every rule above applies. Commit messages and PR titles follow the project's convention. Without one, use Conventional Commits: `type(scope): summary`, lowercase and imperative, with types such as `feat`, `fix`, `docs`, `refactor`, `test`, `perf`, `build`, `ci`, and `chore`, and `!` for a breaking change. The body says why. A PR body is a briefing a reviewer reads in under a minute. Link logs and long tables instead of pasting them.
