# AGENTS.md

## Commands

- Test: `pnpm test`
- Lint: `pnpm lint`
- Typecheck: `pnpm exec tsc -b`
- Build: `pnpm build`
- Ship / release: `pnpm bump` (creates tag `v*`, which triggers `.github/workflows/publish.yml`)

## Workflow

- Work lands by direct commits on `main` or pull requests (CI runs `.github/workflows/check.yml`: `pnpm lint`, `pnpm test`, `pnpm build`).
- `.scratch/` is gitignored; only the lead edits tickets in the main checkout.
- No separate glossary or ADR directory yet; architecture research notes live in `docs/research/` (gitignored).

## Change classification and approval

- **Major changes**: public API breaking changes across `@moeru/three-mmd` or physics packages, publishing a release (`pnpm bump` / tags), or making `@moeru/three-mmd-r3f` public.
- **Approver**: owner only for major changes.

## Stop-and-ask boundaries

- Changing public exports or `morphTargetInfluences` / `morphTargetDictionary` index contracts.
- Adding new runtime dependencies to published packages (`packages/three-mmd`, `packages/three-mmd-physics-ammo`, `packages/three-mmd-physics-springbone`).
- Making `packages/three-mmd-r3f` public.
