use crate::vfs::StudioPaths;
use crate::zomboid_bridge;

#[tauri::command]
pub fn zomboid_bridge_back_plan_cmd(paths: StudioPaths) -> Result<zomboid_bridge::BackPlan, String> {
    zomboid_bridge::app::back_plan(&paths)
}

#[tauri::command]
pub fn zomboid_bridge_back_cmd(paths: StudioPaths) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::bring_back(&paths)
}

#[tauri::command]
pub fn zomboid_bridge_status_cmd(paths: StudioPaths) -> zomboid_bridge::app::Status {
    zomboid_bridge::app::status(&paths)
}

#[tauri::command]
pub fn zomboid_bridge_plan_cmd(paths: StudioPaths, base: String) -> Result<zomboid_bridge::Plan, String> {
    zomboid_bridge::app::plan(&paths, &base)
}

#[tauri::command]
pub fn zomboid_bridge_move_cmd(paths: StudioPaths, base: String) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::move_now(&paths, &base)
}

#[tauri::command]
pub fn zomboid_bridge_finish_cmd(paths: StudioPaths) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::finish(&paths)
}

#[tauri::command]
pub fn zomboid_bridge_undo_cmd(paths: StudioPaths) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::undo(&paths)
}
