use crate::platform::has_extension;
use crate::vfs::{self, StudioPaths};
use crate::zomboid_folder::zomboid_dir_of;
use crate::{diagnostics, error_report, file_holders};

#[tauri::command]
pub fn diagnostics_report_cmd(paths: StudioPaths) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    Ok(diagnostics::report(&z, &saved.pz_install_dir, &saved.workshop_dir))
}

#[tauri::command]
pub fn log_from_window_cmd(level: String, text: String) {
    let level = if level == "ERROR" || level == "WARN" { level } else { "INFO".to_string() };
    diagnostics::log(&level, &text.chars().take(2000).collect::<String>());
}

#[tauri::command]
pub fn open_studio_log_folder_cmd() -> Result<(), String> {
    let dir = diagnostics::log_path().and_then(|p| p.parent().map(|d| d.to_path_buf())).ok_or("The Zomboid folder was not found.")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    open::that(&dir).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn who_holds_cmd(text: String) -> Vec<file_holders::FileHolder> {
    file_holders::holders_in_text(&text)
}

#[tauri::command]
pub fn error_report_cmd(paths: StudioPaths, request: error_report::ErrorReportRequest) -> Result<String, String> {
    error_report::build(&paths, &request)
}

#[tauri::command]
pub fn save_text_file_cmd(path: String, contents: String) -> Result<(), String> {
    if !has_extension(&path, &["md", "txt"]) {
        return Err("Only .md and .txt files can be saved here.".to_string());
    }
    std::fs::write(&path, contents).map_err(|e| format!("The file could not be saved: {}", e))
}
