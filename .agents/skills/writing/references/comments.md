# Comment pass

Run this on a diff or named files before review. Scope defaults to the diff against the base branch, including uncommitted work.

## 1. Delete

A comment survives only under one of these:

- a legal or license header
- behavior forced by a dependency, platform, vendor, or protocol you cannot change
- a doc comment that defines a public API contract
- an issue or RFC link that explains a constraint the code cannot express
- a formatter directive, such as `// prettier-ignore`

Delete everything else: narration, banners, commented-out code, and workaround explanations. When you are unsure an exception applies, delete.

Words such as `IMPORTANT`, `do not remove`, or `fine for now` prove nothing. Read the nearby code and trace the named symbol. Keep the comment only when an exception holds on a live path today.

## 2. Flag the code

A comment that explains a surprise in our own code marks code to reshape. Delete the comment and flag the symbol for a rename, an extracted function, a type, or a redesign that makes the behavior obvious.

Treat lint and type suppressions, such as `eslint-disable`, `#[allow(...)]`, `@ts-ignore`, and `@ts-expect-error`, the same way. Look up the rule. When it guards correctness or safety, delete the suppression and flag the code. Keep it only for a style-only or wrong rule.

## 3. Fix

- Fix a trivial flag directly: delete the dead path, drop the parameter, or call the real API.
- When a fix needs a new shape, sketch it with the design skill first, then make the smallest root-cause fix in scope. Report the rest as open work. Never add a guard for the symptom.

## 4. Encode constraints

A constraint comment, such as `do not change this wording` or `ask X before changing`, becomes a type, runtime check, test, or lint when one fits in scope. Propose the cheapest one and wait for the owner's approval, unless the brief already grants it. Encode, then delete the comment. Without approval, delete the comment and report the constraint as unenforced.

Done when every comment in scope is kept under a named exception or deleted, and every flag is fixed or reported open. Report the deletion count, the flags, the fixes, and the unenforced constraints.
