# Rust infrastructure

## General

- Read the existing configuration and follow repository conventions.
- Use edition 2024 and set `rust-version` to the minimum supported Rust version (MSRV). Raise it only when the code needs a newer feature.
- Add a crate only when a task uses it. Prefer the stack below before adding an alternative.
- Follow the code rules in [SKILL.md](../SKILL.md).

## Workspace

The root package is the binary. Library crates live in `crates/<area>`, with snake_case directory names, and are named `<project>_<area>`, such as `<project>_core` or `<project>_server`. A shared crate, `<project>_shared` or `<project>_utils`, holds code every crate needs, such as the error type and small helpers.

```toml
[workspace]
members = [
  ".",
  "./crates/core",
  "./crates/server",
  "./crates/shared",
]

[workspace.package]
version = "0.1.0"
authors = ["<author>"]
edition = "2024"
rust-version = "1.91"
license = "MIT"
publish = false

[workspace.dependencies]
project_core.path = "./crates/core"
project_server.path = "./crates/server"
project_shared.path = "./crates/shared"

anyhow = "1.0"
tokio = { version = "1", features = ["full"] }
```

- Every member inherits the package fields, such as `version.workspace = true` and `edition.workspace = true`.
- Declare internal crates and every shared third-party version in `[workspace.dependencies]`. Members write `name.workspace = true`.
- Set `publish = false` for applications.
- Comment a dependency with the issue or doc URL that explains an unusual pin or feature set.
- Put platform-specific features under `[target.'cfg(...)'.dependencies]`, and expose them as features on the root package.

## Usual stack

Web services add the crates in [web.md](web.md).

| Need | Crates |
| --- | --- |
| Async runtime | `tokio` with `full` |
| Errors | `anyhow`, `tracing-error` for span traces |
| Logging | `tracing`, `tracing-subscriber` |
| CLI | `clap` with `derive`, `human-panic` |
| Enums | `strum`, `enum_dispatch` |
| Data | `serde`, `serde_json`, `chrono`, `uuid` with `v7` |
| TLS | rustls features where the crate offers them |

## Formatting

Use `rustfmt.toml` with two-space indentation:

```toml
tab_spaces = 2
```

Group imports as standard library, external crates, then `crate`, and merge imports from one crate into one `use`. When a project pins a nightly toolchain, it may enforce this with `group_imports = "StdExternalCrate"` and `imports_granularity = "Crate"`.

## Lint

Configure lints in the root `Cargo.toml`, so rust-analyzer, plain `cargo clippy`, and CI all see the same set:

```toml
[workspace.lints.clippy]
pedantic = { level = "warn", priority = -1 }
nursery = { level = "warn", priority = -1 }
missing_errors_doc = "allow"
unwrap_used = "warn"
expect_used = "warn"
```

Each member opts in with `[lints] workspace = true`. Allow `module_name_repetitions` when crate names repeat in item names by design.

Let tests unwrap with a `clippy.toml`:

```toml
allow-unwrap-in-tests = true
allow-expect-in-tests = true
```

CI runs `cargo clippy --all-targets -- -D warnings`, so a warning fails the build.

## Task runner

Each project has a `Justfile` with `set dotenv-load` and short recipes:

```just
set dotenv-load

# show available recipes.
list:
  @just --list

# running the app.
run *args:
  bacon run -- {{args}}

# building production.
build:
  cargo build --release

# format code. (args example: just fmt --check)
fmt *args='':
  cargo fmt --all {{args}}

# check code.
check *args='':
  cargo check --all {{args}}

# lint code. (args example: just lint --fix)
lint *args='':
  cargo clippy --all-targets {{args}}

# running tests.
test *args='':
  cargo test --all {{args}}

# update dependencies.
up:
  cargo update
```

Use `bacon` for the watch loop. Add `docker` and `db_*` recipes when the project has services or migrations.

## Profiles

```toml
[profile.release]
codegen-units = 1
lto = "fat"
opt-level = 3
strip = "symbols"
```

- Keep the default `panic = "unwind"` for servers. tokio catches a panic inside a task, so one bad request fails alone. With `abort`, it takes down the whole process.
- Use `panic = "abort"` for CLIs, wasm, and embedded targets, where a panic ends the program anyway.
- Use `opt-level = "z"` when binary size matters more than speed.
- To speed up debug builds that run heavy dependencies, set `opt-level = 1` for the project and `opt-level = 3` for `[profile.dev.package."*"]`.
- Offer an alternative allocator, such as `snmalloc`, behind a feature.

## Environment

Stable Rust plus the MSRV in `rust-version` is enough for most projects. When builds must be reproducible to the exact toolchain, provide a Nix flake for the development shell, and pin the toolchain in it with `fenix` if needed. Ship a `Dockerfile` and a `docker-compose.yml` for services such as Postgres.

## Final checks

Run `just fmt --check`, `just lint`, and `just test`. CI adds `-D warnings` to the lint step.
