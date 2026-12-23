use crate::vfs::{self, StudioPaths};
use crate::{images, zomboid_folder};

#[tauri::command]
pub fn get_auto_paths() -> StudioPaths {
    vfs::auto_detect_paths()
}

#[tauri::command]
pub fn zomboid_candidates_cmd() -> Vec<String> {
    zomboid_folder::detect_candidates().iter().map(|p| p.to_string_lossy().to_string()).collect()
}

#[tauri::command]
pub fn set_and_validate_paths(custom_paths: StudioPaths) -> StudioPaths {
    let paths = vfs::validate_paths(custom_paths);
    vfs::remember_paths(&paths);
    paths
}

#[tauri::command]
pub fn saved_paths_cmd() -> Option<StudioPaths> {
    vfs::saved_raw()
}

#[tauri::command]
pub fn zomboid_folder_state_cmd(window_folder: Option<String>) -> zomboid_folder::FolderState {
    let saved = vfs::saved_choice();
    zomboid_folder::state_of(zomboid_folder::shown_choice(&saved, window_folder.as_deref().unwrap_or("")))
}

#[tauri::command]
pub fn read_mod_image_cmd(paths: StudioPaths, path: String) -> Result<String, String> {
    images::read_as_data_url(&paths, &path)
}

#[tauri::command]
pub fn open_mod_folder_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let target = std::fs::canonicalize(&folder).map_err(|_| format!("{} is not there any more.", folder))?;
    let _ = &paths;
    if !vfs::inside_studio_folders(&target) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    if !target.is_dir() {
        return Err(format!("{} is not a folder.", folder));
    }
    open::that(&target).map_err(|e| format!("Windows could not open that folder: {}", e))?;
    Ok(())
}
