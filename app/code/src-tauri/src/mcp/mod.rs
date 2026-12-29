pub mod brain_tools;
pub mod commands;
pub mod log_cards;
pub mod protocol;
pub(crate) mod profile_read;
pub mod server;
pub mod server_tools;
pub mod tools;

pub use server::run_stdio_server;

/// The Studio folder as this process finds it (the same pointer the app reads): `home` (null when
/// not chosen), `legacy` (everything in the usual places), `pointer` (where it was read).
pub fn studio_home_report() -> serde_json::Value {
    let r = crate::studio_home::resolved();
    serde_json::json!({
        "home": r.home.as_ref().map(|h| h.to_string_lossy().to_string()),
        "legacy": r.home.is_none(),
        "pointer": r.source,
    })
}
