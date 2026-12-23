use crate::instance_manager;
use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;
use crate::{profile_saves, profile_snapshots};

#[tauri::command]
pub fn mark_profile_played_cmd(user_zomboid_dir: String, instance_id: String) -> Result<Option<String>, String> {
    instance_manager::mark_instance_played(user_zomboid_dir, instance_id)
}

#[tauri::command]
pub fn profile_saves_cmd(paths: StudioPaths, set: String) -> Vec<String> {
    zomboid_dir_of(&paths).map(|z| profile_saves::worlds_of(&z, &set)).unwrap_or_default()
}

#[tauri::command]
pub fn profile_left_shared_cmd(paths: StudioPaths) -> Vec<profile_saves::LeftShared> {
    zomboid_dir_of(&paths).map(|z| profile_saves::left_shared(&z)).unwrap_or_default()
}

fn photos_dir(paths: &StudioPaths) -> Result<std::path::PathBuf, String> {
    zomboid_dir_of(paths)
}

#[tauri::command]
pub fn profile_snapshot_save_cmd(paths: StudioPaths, profile_id: String, json: String) -> Result<String, String> {
    profile_snapshots::save(&photos_dir(&paths)?, &profile_id, &json)
}

#[tauri::command]
pub fn profile_snapshot_list_cmd(paths: StudioPaths, profile_id: String) -> Result<Vec<profile_snapshots::SnapshotEntry>, String> {
    profile_snapshots::list(&photos_dir(&paths)?, &profile_id)
}

#[tauri::command]
pub fn profile_snapshot_read_cmd(paths: StudioPaths, profile_id: String, file: String) -> Result<String, String> {
    profile_snapshots::read(&photos_dir(&paths)?, &profile_id, &file)
}

#[tauri::command]
pub fn profile_snapshot_info_cmd(paths: StudioPaths) -> Result<(usize, u64), String> {
    Ok(profile_snapshots::info(&photos_dir(&paths)?))
}

#[tauri::command]
pub fn profile_snapshot_clear_cmd(paths: StudioPaths) -> Result<usize, String> {
    profile_snapshots::clear_all(&photos_dir(&paths)?)
}

#[tauri::command]
pub fn profile_snapshot_delete_cmd(paths: StudioPaths, profile_id: String, file: String) -> Result<(), String> {
    profile_snapshots::delete(&photos_dir(&paths)?, &profile_id, &file)
}
