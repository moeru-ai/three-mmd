---
name: kwaa-rust
description: kwaa's Rust rules for code and project setup. Use when writing, editing, or reviewing .rs files, or when configuring a Cargo workspace, crates, lints, formatting, release profiles, or the task runner.
---

# Rust

For the workspace layout, `Cargo.toml`, formatting, lints, profiles, and the `Justfile`, follow [infra.md](references/infra.md). For an HTTP service or a database, also follow [web.md](references/web.md). Read the project's existing code and configuration first, and follow it where it differs.

These rules cover structure and style. The project decides the details of error types, configuration loading, and similar mechanics. Follow what it already does.

## Code

| Rule | Summary |
|------|---------|
| Explicit exports | Keep modules private in `lib.rs` with `mod x;`, and re-export the public items with `pub use x::Item;`. Use `pub mod` only for a namespace of related functions, such as `url` or `date`. |
| One file per entry | Give each handler, job, or migration its own file, and let a parent module wire them together, such as building the router. Other modules stay whole. Do not split a module into files just to keep files short. |
| `?` over matching | Propagate with `?`. Use `let ... else` and early returns instead of nested `match` or `if let` pyramids. |
| No panics at runtime | Do not `unwrap` or `expect` on runtime paths. Panicking is fine in tests and before the app starts serving, such as when required configuration is missing. Read configuration once at startup so a missing value fails there, not inside a request. |
| `#[must_use]` | Mark constructors and pure functions that return a value with `#[must_use]`. |
| Enums over flags | Model variants as enums, and derive names and parsing with `strum`. When the set of variants is closed, `enum_dispatch` calls a shared trait without `Box<dyn Trait>`. An open set, such as plugins, may use `Box<dyn Trait>`. |
| Documented contracts | Put `///` docs on public types and on fields that appear in an API schema. Link specs and sources as `<https://...>`. Note code adapted from elsewhere with a `// https://...` line above it. |
| Async | Use `tokio`. Run independent futures concurrently with `futures` combinators or `tokio::join!`. Instrument long-running work with `tracing`. |
| Lint clean | Code passes the lints configured in `Cargo.toml`, `clippy::pedantic` and `clippy::nursery` by default. Fix the code instead of allowing a lint. When a macro forces a lint, allow it at the narrowest scope. |
| Tests | Put unit tests in `#[cfg(test)] mod tests` beside the code. Put integration tests in `tests/`. Run `cargo test --all`. |
