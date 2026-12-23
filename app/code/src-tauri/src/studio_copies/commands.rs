use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;
use crate::{catalog, disk_usage, jobs, jobs_open, sandbox, server_manager, studio_copies, vfs};

#[tauri::command]
pub fn studio_copies_cmd(paths: StudioPaths, kinds: Option<Vec<String>>) -> Result<Vec<studio_copies::CopyPlace>, String> {
    studio_copies::list(&paths, kinds.as_deref())
}

#[tauri::command]
pub fn studio_copies_remove_cmd(paths: StudioPaths, key: String, to: String) -> Result<studio_copies::CopyPlace, String> {
    let kind = key.split(':').next().unwrap_or_default().to_string();
    studio_copies::remove::remove_with(&studio_copies::read_ctx(&paths, Some(&[kind]))?, &key, &to)
}

#[tauri::command]
pub fn studio_copies_put_back_cmd(paths: StudioPaths, key: String) -> Result<(), String> {
    studio_copies::remove::put_back(&zomboid_dir_of(&paths)?, &key)
}

#[tauri::command]
pub fn studio_copies_open_cmd(paths: StudioPaths, key: String) -> Result<(), String> {
    let kind = key.split(':').next().unwrap_or_default().to_string();
    let place = studio_copies::list(&paths, Some(&[kind]))?.into_iter().find(|p| p.key == key).ok_or("That copy is not there any more.")?;
    open::that(&place.path).map_err(|e| format!("Could not open {}: {}", place.path, e))
}

#[tauri::command]
pub fn jobs_list_cmd() -> Vec<jobs::Job> {
    jobs::list()
}

#[tauri::command]
pub fn jobs_cancel_cmd(id: String) -> Result<(), String> {
    jobs::cancel(&id)
}

#[tauri::command]
pub fn jobs_hide_cmd(ids: Option<Vec<String>>) {
    jobs::hide(ids)
}

#[tauri::command]
pub fn jobs_open_cmd(id: String) -> Result<(), String> {
    jobs_open::open(&id)
}

#[tauri::command]
pub fn disk_report_cmd(paths: StudioPaths) -> Result<disk_usage::DiskReport, String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(disk_usage::report(&paths.pz_install_dir, &paths.workshop_dir, &z_dir, &catalog))
}

#[tauri::command]
pub fn disk_recycle_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let report = disk_usage::report(&paths.pz_install_dir, &paths.workshop_dir, &z_dir, &catalog);
    disk_usage::recycle(&report, &folder, sandbox::find_running_pz_pid().is_some())
}

#[tauri::command]
pub fn cleanup_info_cmd(paths: StudioPaths) -> Result<disk_usage::Cleanup, String> {
    Ok(disk_usage::cleanup_info(&zomboid_dir_of(&paths)?))
}

#[tauri::command]
pub fn cleanup_clear_cache_cmd(paths: StudioPaths) -> Result<u64, String> {
    disk_usage::clear_cache(&zomboid_dir_of(&paths)?)
}

#[tauri::command]
pub fn cleanup_remove_second_cmd(paths: StudioPaths) -> Result<(), String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let second = server_manager::mp_test::second_dir(&z_dir);
    let norm = |p: &std::path::Path| p.to_string_lossy().replace('/', "\\").trim_end_matches('\\').to_lowercase();
    let status = server_manager::mp_test::status(&z_dir, std::path::Path::new(&vfs::trusted_install_dir()));
    let in_use = status.processes.iter().any(|p| norm(std::path::Path::new(&p.zomboid_dir)) == norm(&second));
    disk_usage::remove_second_player(&z_dir, in_use)
}
