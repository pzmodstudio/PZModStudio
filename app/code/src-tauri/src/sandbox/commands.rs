use crate::platform::has_extension;
use crate::sandbox::{self, SandboxLaunchConfig};
use crate::vfs::{self, StudioPaths};
use crate::zomboid_folder::{self, zomboid_dir_of};
use crate::{commit_guard, game_memory, live, resources, rules, server_manager, studio_link, zb_watermark};

#[tauri::command]
pub fn launch_sandbox_cmd<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    mut config: SandboxLaunchConfig,
    approved_java_only: Option<bool>,
    review_java: Option<bool>,
) -> Result<u32, String> {
    config.pz_install_dir = vfs::trusted_install_dir();
    sandbox::launch_with_policy(app_handle, config, false, approved_java_only.unwrap_or(false), review_java.unwrap_or(false))
}

#[tauri::command]
pub fn set_launch_save_cmd(paths: StudioPaths, save: Option<String>) -> Result<(), String> {
    studio_link::write_load_file(&zomboid_dir_of(&paths)?, save.as_deref())
}

#[tauri::command]
pub fn java_agents_plan_cmd(paths: StudioPaths, active_mod_ids: Vec<String>) -> Result<(studio_link::AgentChanges, bool), String> {
    let z = zomboid_dir_of(&paths)?;
    let install = vfs::studio_paths().pz_install_dir;
    if install.is_empty() {
        return Ok((studio_link::AgentChanges::default(), false));
    }
    let plan = studio_link::plan_java_agents(std::path::Path::new(&install), &z, &active_mod_ids)?;
    Ok((plan, sandbox::find_running_pz_pid().is_some()))
}

#[tauri::command]
pub fn zb_watermark_cmd(paths: StudioPaths, show: bool, apply: bool) -> Result<zb_watermark::WatermarkState, String> {
    let primary = zomboid_dir_of(&paths)?;
    let apply = apply && sandbox::find_running_pz_pid().is_none();
    let state = zb_watermark::set(&primary, show, apply)?;
    let _ = zb_watermark::set(&server_manager::mp_test::second_dir(&primary), show, apply);
    Ok(state)
}

#[tauri::command]
pub fn game_status_cmd() -> Option<u32> {
    sandbox::find_running_pz_pid()
}

#[tauri::command]
pub fn sandbox_cards_so_far() -> Vec<sandbox::TranslatedErrorPayload> {
    sandbox::catch_up::cards_so_far()
}

#[tauri::command]
pub fn sandbox_read_line_so_far() -> Option<String> {
    sandbox::catch_up::read_line_so_far()
}

#[tauri::command]
pub fn error_history_cmd(paths: StudioPaths, lines: Vec<String>) -> Result<sandbox::history::ErrorHistoryView, String> {
    let z = zomboid_dir_of(&paths)?;
    Ok(sandbox::history::lookup(&z, &lines))
}

#[tauri::command]
pub fn mod_error_stats_cmd(paths: StudioPaths) -> Vec<sandbox::ModErrorStat> {
    sandbox::error_stats_from_console(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn mod_load_times_cmd(paths: StudioPaths) -> sandbox::load_times::LoadTimes {
    sandbox::load_times::from_logs(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn boot_history_cmd(paths: StudioPaths) -> Vec<sandbox::load_times::BootTimes> {
    sandbox::load_times::boot_history(&paths.user_zomboid_dir, 12)
}

#[tauri::command]
pub fn game_live_cmd(paths: StudioPaths) -> live::LiveSnapshot {
    live::snapshot(&paths)
}

#[tauri::command]
pub fn profiler_status_cmd(paths: StudioPaths) -> sandbox::profiler::ProfilerStatus {
    sandbox::profiler::status(&paths.user_zomboid_dir, &paths.workshop_dir)
}

#[tauri::command]
pub fn smooth_frames_cmd(paths: StudioPaths) -> Option<sandbox::smooth_frames::SmoothFramesReport> {
    sandbox::smooth_frames::read(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn profiler_set_cmd(paths: StudioPaths, on: bool) -> Result<sandbox::profiler::ProfilerStatus, String> {
    sandbox::profiler::set_on(&paths.user_zomboid_dir, &paths.workshop_dir, on)
}

#[tauri::command]
pub fn game_memory_cmd(paths: StudioPaths) -> game_memory::GameMemory {
    game_memory::status(&paths.pz_install_dir, &paths.user_zomboid_dir)
}

#[tauri::command]
pub fn commit_guard_cmd(paths: StudioPaths, build_dir: Option<String>, active: Option<Vec<String>>, with_peak: Option<bool>) -> Option<commit_guard::CommitCheck> {
    let peak = if with_peak.unwrap_or(true) {
        rules::brain::context(&paths, active).and_then(|(zomboid, catalog, ids)| commit_guard::list_peak_mb(&zomboid, &catalog, &ids))
    } else {
        None
    };
    commit_guard::check(build_dir.filter(|d| !d.is_empty()).as_deref().unwrap_or(&paths.pz_install_dir), peak)
}

#[tauri::command]
pub fn set_game_memory_cmd(paths: StudioPaths, mb: u64) -> Result<game_memory::GameMemory, String> {
    game_memory::set(&paths.pz_install_dir, &paths.user_zomboid_dir, mb)
}

#[tauri::command]
pub fn resources_cmd(paths: StudioPaths) -> resources::Resources {
    resources::read(&paths)
}

#[tauri::command]
pub fn open_logs_folder_cmd(user_zomboid_dir: String) -> Result<bool, String> {
    let zomboid = zomboid_folder::resolve(&user_zomboid_dir)?;
    let logs_dir = zomboid.join("Logs");
    let target = if logs_dir.exists() { logs_dir } else { zomboid };

    open::that(&target).map_err(|e| format!("Error opening logs folder: {}", e))?;
    Ok(true)
}

#[tauri::command]
pub fn list_available_log_files_cmd(user_zomboid_dir: String) -> Vec<sandbox::LogFileInfo> {
    sandbox::list_available_log_files(&user_zomboid_dir)
}

#[tauri::command]
pub fn read_log_file_cmd(file_path: String, max_lines: Option<usize>) -> Result<Vec<String>, String> {
    if !has_extension(&file_path, &["txt", "log"]) {
        return Err("Only .txt and .log files are read as logs.".to_string());
    }
    sandbox::read_log_file(&file_path, max_lines)
}
