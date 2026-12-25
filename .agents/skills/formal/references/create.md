# Create a formal check

## 1. Choose the target

Answer from the code. Ask the owner only what you cannot observe. If the owner named an area or a bug, start there. A good target is a promise the code makes, where a break harms users and tests rarely reach the breaking case. Choose the strongest target, not the easiest one.

## 2. State the property

Write the property and the harm of breaking it in one plain sentence each. Name the code that makes the promise, by file and function.

## 3. Build the model or harness

Build it from the code, with the project's own names. Record the bounds and assumptions. Keep the run short enough that the next agent will run it on every relevant change.

## 4. Show it can fail

Break the code the way the property guards against, such as removing a check or reordering two steps, and confirm the check catches it. Then drop the break.

## 5. Generate the project-local skill

Write `verify-<area>/SKILL.md` in the directory where the project commits its own skills, not a gitignored one, with frontmatter that names the area and says when to use it. From the skill alone, the next agent must be able to:

- tell whether a change touches the covered code, from a list of covered files and functions
- run the check with one command and a pinned tool version
- tell a real bug from a modeling error, by replaying each counterexample step against the code
- update the model when a change is intended
- see the commit at which the model was last confirmed to describe the code, and move it forward only after confirming again.

Use the project's real commands, paths, and nouns. Leave no placeholders.

## 6. Prove the skill

Follow the generated skill once, as the next agent would, on a scratch change that breaks the property. It must catch the break. Then drop the change and confirm the check is back to its starting result.

## Hand off

Tell the owner what you verified, the tool and why, the bounds, what the check found in plain words, how to run it, and what it does not cover.
