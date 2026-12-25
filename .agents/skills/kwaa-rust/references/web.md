# Rust web services

For projects with an HTTP API or a database. The project's existing setup wins.

| Need | Crates |
| --- | --- |
| HTTP server | `axum` with `macros` |
| OpenAPI | `utoipa`, `utoipa-axum`, `utoipa-scalar` |
| Database | `sea-orm`, `sea-orm-migration`, with `runtime-tokio-rustls` |
| Background jobs | `apalis` |

| Rule | Summary |
|------|---------|
| Handlers | An axum handler is an `async fn` returning `Result`, annotated with `#[utoipa::path(...)]` and `#[debug_handler]`. Extract state and inputs with extractors, not globals. |
| Schemas from types | Derive `Serialize`, `Deserialize`, and `ToSchema` on API types. Use `#[serde(rename_all = "camelCase")]` and `skip_serializing_if = "Option::is_none"` when the wire format needs them. |
| Database | Keep migrations in a migration crate, one file per migration named by date. Generate entities with `sea-orm-cli` instead of writing them by hand. |
| HTTP tests | Send requests to the `Router` with `tower::ServiceExt::oneshot` in `tests/`, instead of starting a server. |
