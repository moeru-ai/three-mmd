# Removing duplication

Find copies with a clone detector, then merge only the ones that let you delete code under a precise name. jscpd covers most languages and needs Node.js. Use the project's own tool when it has one, such as PMD CPD or Simian.

## Detect

1. Run the exact pass first: `npx jscpd --reporters ai <path>`. Add `--summary` on a large codebase to rank files by duplicated share, and `--cross-formats "js-ts"` when related formats mix.
2. After the exact clones are handled, run the noisier passes one at a time, with tight settings:
   - renamed copies: `--ignore-identifiers --min-tokens 70`
   - near-miss copies: `--max-gap-lines 1 --similarity`
3. Treat what the noisy passes report as leads to read, not defects to fix.

## Triage

Read both sides and list exactly what differs. Skip the pair, and say why, when:

- the two sides do different things despite the same shape
- the sameness is intended boilerplate, such as models, DTOs, config, route tables, or test fixtures
- the code is generated
- a shared version would need a vague name such as `processData`
- the pair is under about ten lines, or a near-miss pair scores below about 0.8.

Many renamed clones in one file usually mean one missing abstraction. Look for the shared shape before extracting pair by pair. Alike test cases are not duplication.

## Merge

| Clone kind | Strategy |
| --- | --- |
| Exact block | Extract a function, module, or constant. Update every call site, not only the two reported. |
| Renamed | Parameterize: what differed becomes a parameter. A difference that is only a literal is a missing constant or config entry. |
| Near-miss with a gap | Extract the common body and pass the divergent step in as an option, or move it to the caller. When the gap changes the meaning, keep two functions and share the common halves. |
| Same structure | Diff the two first. Extract the skeleton and inject what differs as arguments or a callback. |
| Same logic in two formats | Code was ported without deleting the original. Keep one implementation and update the imports. |

## Prove

Rerun the detector with the same flags. The clone is gone and the touched files' duplicated share went down. Tests still pass. Report skipped pairs apart from merged ones.

To keep it from coming back, gate CI on the exact pass only, with a baseline per set of flags. Do not gate on the noisy passes until someone has reviewed what they report on this codebase.
