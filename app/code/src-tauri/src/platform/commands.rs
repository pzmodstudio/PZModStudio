use crate::{app_update, self_update, window_prefs};

pub(crate) static MAP_EXPORT: std::sync::Mutex<Option<std::path::PathBuf>> = std::sync::Mutex::new(None);

#[tauri::command]
pub fn pick_map_export_cmd() -> bool {
    let picked = rfd::FileDialog::new().pick_folder();
    let ok = picked.is_some();
    *MAP_EXPORT.lock().unwrap_or_else(|e| e.into_inner()) = picked;
    ok
}

#[tauri::command]
pub fn pick_folder_cmd(default_path: Option<String>) -> Option<String> {
    let mut dialog = rfd::FileDialog::new();
    if let Some(start) = default_path.as_deref().and_then(picker_start) {
        dialog = dialog.set_directory(start);
    }
    dialog.pick_folder().map(|p| p.to_string_lossy().to_string())
}

fn picker_start(path: &str) -> Option<std::path::PathBuf> {
    let mut probe = std::path::PathBuf::from(path.trim());
    if !probe.is_absolute() {
        return None;
    }
    while !probe.is_dir() {
        probe = probe.parent()?.to_path_buf();
    }
    Some(probe)
}

#[tauri::command]
pub fn pick_save_file_cmd(
    default_name: Option<String>,
    filter_name: Option<String>,
    filter_ext: Option<String>,
) -> Option<String> {
    let mut dialog = rfd::FileDialog::new();
    if let (Some(ref fname), Some(ref fext)) = (filter_name, filter_ext) {
        dialog = dialog.add_filter(fname, &[fext.as_str()]);
    } else {
        dialog = dialog.add_filter("PZ Mod Studio File", &["pzmerge", "pzpack", "json"]);
    }
    if let Some(name) = default_name {
        dialog = dialog.set_file_name(&name);
    }
    dialog.save_file().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn pick_open_file_cmd(
    filter_name: Option<String>,
    filter_ext: Option<String>,
) -> Option<String> {
    let mut dialog = rfd::FileDialog::new();
    if let (Some(ref fname), Some(ref fext)) = (filter_name, filter_ext) {
        let exts: Vec<&str> = fext.split(',').map(str::trim).filter(|e| !e.is_empty()).collect();
        dialog = dialog.add_filter(fname, &exts);
    } else {
        dialog = dialog.add_filter("PZ Mod Studio File", &["pzmerge", "pzpack", "json"]);
    }
    dialog.pick_file().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn open_external_url_cmd(url: String) -> Result<(), String> {
    let url = validate_external_url(&url)?;
    open::that(url).map_err(|e| format!("Failed to open URL in browser: {}", e))
}

fn validate_external_url(url: &str) -> Result<&str, String> {
    let url = url.trim();
    let lower = url.to_ascii_lowercase();
    let has_web_scheme = lower.starts_with("https://") || lower.starts_with("http://");
    let has_control_chars = url.chars().any(|c| c.is_control() || c == '"');
    if !has_web_scheme || has_control_chars || url.len() > 2048 {
        return Err(format!("Refusing to open non-web URL: {}", url));
    }
    Ok(url)
}

pub(crate) static STARTED: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();

#[tauri::command]
pub fn measure_startup_cmd(marks: [Option<u64>;5], diagnostic: Option<[u64;5]>) -> Result<Option<u64>, String> {
    use std::io::Write;
    let Some(start) = STARTED.get() else {return Ok(None)};
    let elapsed = start.elapsed().as_millis() as u64;
    if let Some([start_ms, inputs_ms, report_ms, done_ms, incomplete]) = diagnostic {
        static FINISHED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
        if FINISHED.load(std::sync::atomic::Ordering::Relaxed) { return Ok(None); }
        let report = serde_json::json!({
            "version": env!("CARGO_PKG_VERSION"),
            "since_launch_ms": elapsed,
            "inputs_ms": inputs_ms.saturating_sub(start_ms),
            "health_ms": report_ms.saturating_sub(inputs_ms),
            "scripts_ms": done_ms.saturating_sub(report_ms),
            "total_ms": done_ms.saturating_sub(start_ms),
            "pending": incomplete
        });
        let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis();
        let path = std::env::temp_dir().join(format!("PZMS-diagnostics-{stamp}-{}.json", std::process::id()));
        std::fs::OpenOptions::new().write(true).create_new(true).open(path)
            .and_then(|mut f| f.write_all(report.to_string().as_bytes())).map_err(|e| e.to_string())?;
        if incomplete == 0 { FINISHED.store(true, std::sync::atomic::Ordering::Relaxed); }
        return Ok(None);
    }
    let [paths,profiles,mods,opening,ready] = marks;
    let delta = |a:Option<u64>, b:Option<u64>| b?.checked_sub(a?);
    let report = serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "total_ms":elapsed,
        "paths_ms":delta(paths,profiles),
        "profiles_ms":delta(profiles,mods),
        "mod_scan_ms":delta(mods,opening),
        "open_ms":delta(opening,ready),
        "webview_to_ready_ms":ready
    });
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis();
    let path = std::env::temp_dir().join(format!("PZMS-startup-{stamp}-{}.json",std::process::id()));
    static SAVED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if SAVED.swap(true, std::sync::atomic::Ordering::Relaxed) { return Ok(None); }
    std::fs::OpenOptions::new().write(true).create_new(true).open(path)
        .and_then(|mut f| f.write_all(report.to_string().as_bytes())).map_err(|_| "startup")?;
    Ok(Some(elapsed))
}

#[tauri::command]
pub fn window_prefs_cmd() -> window_prefs::WindowPrefs {
    window_prefs::prefs()
}

#[tauri::command]
pub fn set_window_prefs_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, prefs: window_prefs::WindowPrefs) {
    window_prefs::set_prefs(&app_handle, prefs);
}

#[tauri::command]
pub fn app_update_status_cmd(user_zomboid_dir: String, force: bool) -> app_update::UpdateStatus {
    app_update::check(&user_zomboid_dir, force)
}

#[tauri::command]
pub fn self_update_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, version: String) -> Result<(), String> {
    let exe = self_update::install(&version)?;
    std::process::Command::new(&exe).spawn().map_err(|e| format!("The new version is in place but did not start: {}. Open it again by hand.", e))?;
    app_handle.exit(0);
    Ok(())
}

#[tauri::command]
pub fn set_app_update_check_cmd(user_zomboid_dir: String, enabled: bool) -> Result<app_update::UpdateStatus, String> {
    app_update::set_enabled(&user_zomboid_dir, enabled)
}

#[tauri::command]
pub fn dismiss_app_update_cmd(user_zomboid_dir: String, version: String) -> Result<(), String> {
    app_update::dismiss(&user_zomboid_dir, &version)
}

#[cfg(test)]
mod tests {
    use super::validate_external_url;

    #[test]
    fn a_folder_not_made_yet_opens_its_nearest_existing_parent() {
        let t = std::env::temp_dir().join(format!("pzms_picker_{}", std::process::id()));
        std::fs::create_dir_all(&t).unwrap();
        let wanted = t.join("Zomboid_prerelease").join("deeper");
        assert_eq!(super::picker_start(&wanted.to_string_lossy()), Some(t.clone()));
        assert_eq!(super::picker_start(&t.to_string_lossy()), Some(t.clone()));
        assert_eq!(super::picker_start(""), None, "never the working directory");
        assert_eq!(super::picker_start("Zomboid_prerelease"), None, "a relative path is not a place");
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn only_web_urls_are_opened() {
        assert!(validate_external_url("https://steamcommunity.com/sharedfiles/filedetails/?id=1&b=2").is_ok());
        assert!(validate_external_url(" HTTP://example.com ").is_ok());
        for bad in ["steam://url/CommunityFilePage/2699828474", "steam://run/108600", "ftp://x&calc", "file:///C:/Windows/System32/calc.exe", "calc.exe", "ms-settings:", "https://x\"&calc", "https://x\r\ncalc"] {
            assert!(validate_external_url(bad).is_err(), "accepted {:?}", bad);
        }
    }

    #[test]
    fn only_the_file_pickers_stay_on_the_main_thread() {
        let source = include_str!("commands.rs");
        for name in crate::ON_THE_MAIN_THREAD {
            let start = source.find(&format!("fn {name}(")).unwrap_or_else(|| panic!("{name} is not a command here"));
            let body = &source[start..start + source[start..].find("\n}").unwrap()];
            assert!(body.contains("rfd::FileDialog"), "{name} has no dialog to keep on the main thread");
        }
    }
}
