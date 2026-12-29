use crate::rules::commands::start_learning_in_background;
use crate::studio_home;
use crate::vfs::StudioPaths;

pub struct Recovery(pub Option<String>);

pub fn boot_recovery() -> Recovery {
    Recovery(super::recovery::problem(&super::env()))
}

#[tauri::command]
pub fn storage_recovery_cmd(state: tauri::State<'_, Recovery>) -> Option<String> {
    state.0.clone()
}

#[tauri::command]
pub fn studio_home_status_cmd(paths: StudioPaths) -> studio_home::app::Status {
    studio_home::app::status(&paths)
}

#[tauri::command]
pub fn studio_home_adopt_cmd(paths: StudioPaths) -> studio_home::adopt::Report {
    studio_home::adopt::check(&studio_home::app::zomboid_dirs(&paths))
}

#[tauri::command]
pub fn studio_home_adopt_pick_cmd(paths: StudioPaths, zomboid: String, key: String) -> Result<studio_home::adopt::Adoption, String> {
    studio_home::adopt::pick(&studio_home::app::zomboid_dirs(&paths), std::path::Path::new(&zomboid), &key)
}

#[tauri::command]
pub fn studio_home_suggestions_cmd(paths: StudioPaths) -> Vec<studio_home::app::Suggestion> {
    studio_home::app::suggestions(&paths)
}

#[tauri::command]
pub fn studio_home_plan_cmd(app: tauri::AppHandle, paths: StudioPaths, chosen: String) -> studio_home::moving::Plan {
    studio_home::app::plan_watched(&paths, &chosen, move |tick| {
        let _ = tauri::Emitter::emit(&app, studio_home::moving::MEASURE_EVENT, tick);
    })
}

#[tauri::command]
pub fn studio_home_move_cmd(paths: StudioPaths, chosen: String) -> Result<studio_home::moving::Outcome, String> {
    studio_home::app::move_now(&paths, &chosen)
}

#[tauri::command]
pub fn studio_home_cancel_cmd() -> Result<u64, String> {
    studio_home::app::cancel()
}

#[tauri::command]
pub fn studio_home_decline_cmd() -> Result<(), String> {
    studio_home::app::decline()?;
    start_learning_in_background();
    Ok(())
}

#[tauri::command]
pub fn studio_home_places_cmd(paths: StudioPaths) -> Vec<studio_home::app::Place> {
    studio_home::app::places(&paths)
}

#[tauri::command]
pub fn studio_home_open_cmd(paths: StudioPaths, path: String) -> Result<(), String> {
    studio_home::app::open(&paths, &path)
}

#[tauri::command]
pub fn studio_home_restart_cmd(app: tauri::AppHandle) {
    app.restart();
}

#[tauri::command]
pub fn studio_home_back_status_cmd() -> Option<studio_home::move_back::BackStatus> {
    studio_home::move_back::status()
}

#[tauri::command]
pub fn studio_home_folder_plan_cmd(paths: StudioPaths, chosen: String) -> studio_home::move_back::BackPlan {
    studio_home::move_back::plan_folder(&paths, &chosen)
}

#[tauri::command]
pub fn studio_home_folder_move_cmd(paths: StudioPaths, chosen: String) -> Result<studio_home::moving::Journal, String> {
    studio_home::move_back::move_folder(&paths, &chosen)
}

#[tauri::command]
pub fn studio_home_standard_plan_cmd(paths: StudioPaths) -> studio_home::move_back::BackPlan {
    studio_home::move_back::plan_standard(&paths)
}

#[tauri::command]
pub fn studio_home_standard_move_cmd(paths: StudioPaths) -> Result<studio_home::moving::Journal, String> {
    studio_home::move_back::to_standard(&paths)
}

#[tauri::command]
pub fn studio_home_back_undo_cmd(paths: StudioPaths) -> Result<String, String> {
    studio_home::move_back::undo(&paths)
}
