use crate::patch_generator::{self, MasterPatchRequest, MasterPatchResult};
use crate::vfs::{self, StudioPaths, VfsConflictRaw};
use crate::{catalog, jobs, zomboid_folder};

#[tauri::command]
pub fn scan_conflicts_cmd(paths: StudioPaths, package_folder: Option<String>) -> Vec<VfsConflictRaw> {
    vfs::scan_conflicts_in(&paths, package_folder.as_deref())
}

#[tauri::command]
pub fn auto_merge_conflicts_cmd(paths: StudioPaths, relative_paths: Vec<String>) -> Result<vfs::AutoMergeResult, String> {
    jobs::run(jobs::Spec::new("merger_package", "").quiet(), |_| vfs::auto_merge_conflicts(&paths, &relative_paths))
}

#[tauri::command]
pub fn package_file_states_cmd(paths: StudioPaths, active: Vec<String>) -> Vec<patch_generator::stale::PackageFileState> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    patch_generator::stale::package_file_states(&catalog, &active)
}

#[tauri::command]
pub fn mod_files_cmd(paths: StudioPaths, mod_id: String) -> Result<Vec<vfs::mod_patch::ModFile>, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    vfs::mod_patch::files_of_mod(&catalog, &mod_id)
}

#[tauri::command]
pub fn active_mods_files_requiring_cmd(paths: StudioPaths, module: String) -> Vec<vfs::mod_patch::AskingFile> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = patch_generator::get_active_mod_ids_from_disk(&paths.user_zomboid_dir, &paths.mod_list_ini_path);
    vfs::mod_patch::files_requiring_in_active_mods(&catalog, &active, &module)
}

#[tauri::command]
pub fn remove_file_from_package_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    package_folder_name: String,
    file: String,
) -> Result<MasterPatchResult, String> {
    patch_generator::refuse_package_change_while_game_runs()?;
    patch_generator::remove_file_from_package(&user_zomboid_dir, &mod_list_ini_path, &package_folder_name, &file)
}

#[tauri::command]
pub fn mod_file_to_patch_cmd(
    paths: StudioPaths,
    mod_id: String,
    relative_path: String,
) -> Result<vfs::VfsConflictRaw, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    vfs::mod_patch::conflict_for_mod_file(&catalog, &paths, &mod_id, &relative_path)
}

#[tauri::command]
pub fn polyfill_sections_cmd() -> Vec<patch_generator::PolyfillSection> {
    patch_generator::polyfill_sections()
}

#[tauri::command]
pub fn shim_patches_cmd(user_zomboid_dir: String) -> Vec<patch_generator::ShimPatch> {
    patch_generator::shim_patches(&user_zomboid_dir)
}

#[tauri::command]
pub fn set_shim_patch_cmd(user_zomboid_dir: String, name: String, enabled: bool) -> Result<usize, String> {
    patch_generator::set_patch_switch(&user_zomboid_dir, &name, enabled)
}

#[tauri::command]
pub fn generate_master_patch_cmd(req: MasterPatchRequest) -> Result<MasterPatchResult, String> {
    jobs::run(jobs::Spec::new("merger_package", "").quiet(), |_| patch_generator::generate_master_patch(req))
}

#[tauri::command]
pub fn open_package_folder_cmd(user_zomboid_dir: String, package_folder_name: String) -> Result<bool, String> {
    let _ = user_zomboid_dir;
    let clean_pkg_name = patch_generator::to_package_folder(&package_folder_name)?;

    let pkg_dir = zomboid_folder::chosen()?.join("mods").join(&clean_pkg_name);
    let _ = std::fs::create_dir_all(&pkg_dir);

    open::that(&pkg_dir).map_err(|e| format!("Error opening physical folder: {}", e))?;
    Ok(true)
}

#[tauri::command]
pub fn clean_master_patch_cmd(req: MasterPatchRequest) -> Result<bool, String> {
    patch_generator::clean_master_patch(req)
}

#[tauri::command]
pub fn publish_file_into_package_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    package_folder_name: String,
    relative_path: String,
    content: String,
) -> Result<MasterPatchResult, String> {
    patch_generator::refuse_package_change_while_game_runs()?;
    patch_generator::publish_file_into_package(
        &user_zomboid_dir,
        &mod_list_ini_path,
        &package_folder_name,
        &relative_path,
        &content,
    )
}

#[tauri::command]
pub fn get_master_patch_status_cmd(user_zomboid_dir: String, mod_list_ini_path: String, package_folder_name: Option<String>) -> patch_generator::MasterPatchStatusInfo {
    patch_generator::get_master_patch_status(&user_zomboid_dir, &mod_list_ini_path, package_folder_name)
}

#[tauri::command]
pub fn list_merged_packages_cmd(user_zomboid_dir: String, mod_list_ini_path: String) -> Vec<patch_generator::MergedPackageInfo> {
    patch_generator::list_merged_packages(&user_zomboid_dir, &mod_list_ini_path)
}

#[tauri::command]
pub fn create_merged_package_cmd(user_zomboid_dir: String, mod_list_ini_path: String, name: String, description: Option<String>) -> Result<patch_generator::MergedPackageInfo, String> {
    patch_generator::create_merged_package(&user_zomboid_dir, &mod_list_ini_path, &name, description.as_deref())
}

#[tauri::command]
pub fn rename_merged_package_cmd(user_zomboid_dir: String, mod_list_ini_path: String, old_folder: String, new_name: String, description: Option<String>) -> Result<patch_generator::MergedPackageInfo, String> {
    patch_generator::rename_merged_package(&user_zomboid_dir, &mod_list_ini_path, &old_folder, &new_name, description.as_deref())
}

#[tauri::command]
pub fn delete_merged_package_cmd(user_zomboid_dir: String, mod_list_ini_path: String, folder_name: String) -> Result<patch_generator::PackageDeleted, String> {
    patch_generator::delete_merged_package(&user_zomboid_dir, &mod_list_ini_path, &folder_name)
}

#[tauri::command]
pub fn save_draft_resolution_cmd(
    user_zomboid_dir: String,
    package_folder_name: String,
    relative_path: String,
    resolved_content: String,
    status: String,
) -> Result<bool, String> {
    patch_generator::save_draft_resolution(
        &user_zomboid_dir,
        &package_folder_name,
        &relative_path,
        &resolved_content,
        &status,
    )
}

#[tauri::command]
pub fn clear_draft_resolutions_cmd(
    user_zomboid_dir: String,
    package_folder_name: String,
) -> Result<bool, String> {
    patch_generator::clear_draft_resolutions(&user_zomboid_dir, &package_folder_name)
}

#[tauri::command]
pub fn export_merged_package_cmd(
    user_zomboid_dir: String,
    package_folder_name: String,
    target_file_path: String,
) -> Result<bool, String> {
    patch_generator::export_merged_package(&user_zomboid_dir, &package_folder_name, &target_file_path)
}

#[tauri::command]
pub fn import_merged_package_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    source_file_path: String,
) -> Result<patch_generator::MergedPackageInfo, String> {
    patch_generator::import_merged_package(&user_zomboid_dir, &mod_list_ini_path, &source_file_path)
}

#[tauri::command]
pub fn toggle_package_in_modlist_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    folder_name: String,
    enabled: bool,
) -> Result<bool, String> {
    patch_generator::toggle_package_in_modlist(&user_zomboid_dir, &mod_list_ini_path, &folder_name, enabled)
}
