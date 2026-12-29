use crate::vfs::{self, StudioPaths};
use crate::zomboid_folder::zomboid_dir_of;
use crate::{catalog, jobs, map_cells, sandbox, save_backup, server_manager, studio_link};

#[tauri::command]
pub fn saves_overview_cmd(paths: StudioPaths) -> Result<save_backup::SavesOverview, String> {
    Ok(save_backup::overview(&zomboid_dir_of(&paths)?))
}

#[tauri::command]
pub fn save_missing_mods_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, Vec<save_backup::MissingMod>>, String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(save_backup::missing_mods(&z_dir, &catalog))
}

#[tauri::command]
pub fn save_missing_maps_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, save_backup::maps::SaveMaps>, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    Ok(save_backup::maps::missing_maps(&z, &saved.pz_install_dir, &cells))
}

#[tauri::command]
pub fn save_inside_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::inside::SaveInside, String> {
    let z = zomboid_dir_of(&paths)?;
    save_backup::inside::read(&z, &save_id)
}

#[tauri::command]
pub fn save_add_maps_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::maps::SaveMapsFix, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    let result = save_backup::maps::add_maps(&z, &saved.pz_install_dir, &cells, &save_id, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn save_profile_mods_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, save_backup::profile_mods::ProfileModsForSave>, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    Ok(studio_link::profile_mods_not_in_saves(&z, Some(&cells)))
}

#[tauri::command]
pub fn save_add_profile_mods_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::profile_mods::AddedToSave, String> {
    let z = zomboid_dir_of(&paths)?;
    if sandbox::find_running_pz_pid().is_some() {
        return Err("Project Zomboid is running: close it first, the game writes the save while it runs.".to_string());
    }
    studio_link::add_profile_mods_to_save(&z, &save_id, None)
}

#[tauri::command]
pub fn save_session_diffs_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, studio_link::SessionDiff>, String> {
    Ok(studio_link::session_diffs(&zomboid_dir_of(&paths)?))
}

#[tauri::command]
pub fn save_names_cmd(paths: StudioPaths) -> Result<Vec<String>, String> {
    let z = zomboid_dir_of(&paths)?;
    let mut names = save_backup::list_saves(&z);
    names.push(format!("bin:{}", save_backup::removed_saves_count(&z)));
    Ok(names)
}

#[tauri::command]
pub fn remove_save_cmd(paths: StudioPaths, save_id: String) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    if let Some(why) = server_manager::running_world_refusal(&paths.user_zomboid_dir, &save_id) {
        return Err(why);
    }
    let result = save_backup::remove_save(&z, &save_id, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn delete_lost_backups_cmd(paths: StudioPaths, save_id: String) -> Result<u64, String> {
    let z = zomboid_dir_of(&paths)?;
    save_backup::delete_lost_backups(&z, &save_id)
}

#[tauri::command]
pub fn restore_removed_save_cmd(paths: StudioPaths, mode: String, folder: String) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first.".to_string());
    }
    let result = save_backup::restore_removed_save(&z, &mode, &folder);
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn delete_removed_saves_cmd(paths: StudioPaths, mode: Option<String>, folder: Option<String>) -> Result<u64, String> {
    let z = zomboid_dir_of(&paths)?;
    match (mode.as_deref(), folder.as_deref()) {
        (Some(m), Some(f)) => save_backup::delete_removed_saves(&z, Some((m, f))),
        (None, None) => save_backup::delete_removed_saves(&z, None),
        _ => Err("Both the mode and the folder, or neither.".to_string()),
    }
}

#[tauri::command]
pub fn rename_save_cmd(paths: StudioPaths, save_id: String, new_name: String) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    let result = save_backup::rename_save(&z, &save_id, &new_name, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn backup_save_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::BackupOutcome, String> {
    let z = zomboid_dir_of(&paths)?;
    let result = save_backup::backup_save(&z, &save_id, save_backup::REASON_MANUAL, true);
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn restore_save_backup_cmd(paths: StudioPaths, save_id: String, file: String) -> Result<Option<save_backup::BackupOutcome>, String> {
    let z = zomboid_dir_of(&paths)?;
    if let Some(why) = server_manager::running_world_refusal(&paths.user_zomboid_dir, &save_id) {
        return Err(why);
    }
    let result = save_backup::restore_backup(&z, &save_id, &file, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn delete_save_backup_cmd(paths: StudioPaths, save_id: String, file: String) -> Result<(), String> {
    let z = zomboid_dir_of(&paths)?;
    let result = save_backup::delete_backup(&z, &save_id, &file);
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command]
pub fn open_backups_folder_cmd(paths: StudioPaths) -> Result<(), String> {
    let dir = zomboid_dir_of(&paths)?.join(save_backup::BACKUP_DIR);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    open::that(&dir).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_save_backup_kept_cmd(paths: StudioPaths, save_id: String, file: String, kept: bool) -> Result<save_backup::BackupEntry, String> {
    save_backup::set_kept(&zomboid_dir_of(&paths)?, &save_id, &file, kept)
}

#[tauri::command]
pub fn check_maps_cmd(paths: StudioPaths, picked: bool) -> Result<Vec<map_cells::validation::Report>, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let mut roots = std::collections::BTreeMap::new();
    if picked {
        let path = crate::platform::commands::MAP_EXPORT.lock().map_err(|_| "map")?.take().ok_or("map")?;
        roots.insert((String::new(), path.file_name().unwrap_or_default().to_string_lossy().into_owned()), path);
    }
    let maps = map_cells::collect_maps(&saved.pz_install_dir, &saved.workshop_dir, &z, if picked { None } else { Some(&mut roots) });
    let build = crate::load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir);
    let base = std::path::Path::new(&saved.pz_install_dir).join("media/maps").join(map_cells::VANILLA_MAP);
    Ok(roots.into_iter().map(|((id, folder), path)| map_cells::validation::check(&path, id, folder, build, &maps.maps, &base)).collect())
}

#[tauri::command]
pub fn map_cells_cmd(paths: StudioPaths) -> Result<map_cells::MapCells, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    Ok(map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z))
}

#[tauri::command]
pub fn map_images_cmd(paths: StudioPaths, px_per_cell: u32) -> Result<Vec<map_cells::images::MapImage>, String> {
    let z = zomboid_dir_of(&paths)?;
    jobs::run(jobs::Spec::new("map_images", "").quiet(), |_| {
        jobs::note("finding_maps");
        let saved = vfs::studio_paths();
        let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
        Ok(map_cells::images::map_images(&saved.pz_install_dir, &map_cells::image_dirs(&cells), &z, px_per_cell.clamp(4, 64)))
    })
}

#[tauri::command]
pub fn map_image_bytes_cmd(paths: StudioPaths, id: String) -> Result<tauri::ipc::Response, String> {
    let z = zomboid_dir_of(&paths)?;
    Ok(tauri::ipc::Response::new(map_cells::images::image_bytes(&z, &id)?))
}
