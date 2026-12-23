use crate::server_manager::java_mods;
use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;
use crate::{catalog, compat, disk_usage, game_builds, jobs, load_order, sandbox, shared_fixes, vfs};

fn compat_original(paths: &StudioPaths, mod_id: &str) -> Result<(u32, catalog::CatalogMod, Vec<(String, sandbox::requires::ModuleCandidate)>), String> {
    let game = load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir)
        .ok_or("The installed game version is unknown: start Project Zomboid once so Zomboid/version.txt exists.")?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, Some(game));
    let original = catalog
        .mods
        .iter()
        .find(|m| m.id == mod_id && m.source != catalog::ModSource::Local)
        .cloned()
        .ok_or_else(|| format!("{} is not installed from the Workshop.", mod_id))?;
    let active: Vec<String> = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
        .map(|d| d.active_mods)
        .unwrap_or_default();
    let index = sandbox::requires::index_modules(paths, &catalog, &active);
    Ok((game, original, index))
}

#[tauri::command]
pub fn compat_require_preview_cmd(paths: StudioPaths, mod_id: String) -> Result<Vec<String>, String> {
    let (game, original, index) = compat_original(&paths, &mod_id)?;
    Ok(compat::require_rewrites_preview(std::path::Path::new(&original.root_dir), game, &index))
}

#[tauri::command]
pub fn make_compatible_copy_cmd(paths: StudioPaths, mod_id: String, replace_existing: bool) -> Result<compat::CompatResult, String> {
    let (game, original, index) = compat_original(&paths, &mod_id)?;
    let workshop_id = match &original.source {
        catalog::ModSource::Workshop { workshop_id } => Some(workshop_id.clone()),
        _ => None,
    };
    let root = std::path::Path::new(&original.root_dir);
    let (bytes, files) = disk_usage::size_of(root);
    let dest = zomboid_dir_of(&paths)?.join("mods").join(root.file_name().unwrap_or_default());
    let spec = jobs::Spec::new("compat_copy", &original.name).from_to(root, &dest).totals(bytes, files).cancellable("nothing");
    jobs::run(spec, |_| compat::make_compatible_copy_with_index(root, &paths.user_zomboid_dir, game, workshop_id, replace_existing, &index))
}

#[tauri::command]
pub fn apply_shared_fixes_cmd(paths: StudioPaths, fixes: Vec<shared_fixes::SharedFix>, confirmed: bool) -> Result<Vec<shared_fixes::FixOutcome>, String> {
    if !confirmed { return Err("rights.apply".into()); }
    shared_fixes::apply(&paths, &fixes)
}

#[tauri::command]
pub fn compat_author_suggestion_cmd(paths: StudioPaths, mod_id: String) -> Result<String, String> {
    let game = load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir);
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, game);
    compat::author_suggestion(&catalog, &paths.user_zomboid_dir, &vfs::trusted_install_dir(), &mod_id, game)
}

#[tauri::command]
pub fn remove_local_mod_cmd(paths: StudioPaths, mod_id: String) -> Result<String, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first.".to_string());
    }
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    compat::remove_local_mod(&catalog, &paths.user_zomboid_dir, &mod_id, &active)
}

#[tauri::command]
pub fn remove_compatible_copy_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let ids: Vec<String> = catalog
        .mods
        .iter()
        .filter(|m| m.source == catalog::ModSource::Local && std::path::Path::new(&m.root_dir).file_name().is_some_and(|n| n.to_string_lossy() == folder))
        .map(|m| m.id.clone())
        .collect();
    for id in &ids {
        if let Some(servers) = catalog::listed_by_a_server(&paths.user_zomboid_dir, id) {
            return Err(format!("The copy of {} stays: the server {} lists it, and a server without Steam reads only Zomboid/mods. Take it out of that server's mods first.", id, servers));
        }
    }
    game_builds::judged::guard_mods_write(&paths.user_zomboid_dir)?;
    compat::remove_compatible_copy(&paths.user_zomboid_dir, &folder)
}

fn active_mod_copies(paths: &StudioPaths) -> Vec<java_mods::ModCopy> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    java_mods::mod_copies(&catalog, &active)
}

#[tauri::command]
pub fn adopt_workshop_copy_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let copy = active_mod_copies(&paths).into_iter().find(|c| c.folder == folder).ok_or_else(|| format!("Zomboid/mods/{} is not a copy of a Workshop mod in your list.", folder))?;
    java_mods::adopt_copy(&copy)
}

#[tauri::command]
pub fn recopy_workshop_cmd(paths: StudioPaths, mod_id: String) -> Result<Vec<String>, String> {
    let copy = active_mod_copies(&paths).into_iter().find(|c| c.id == mod_id).ok_or_else(|| format!("{} has no copy in Zomboid/mods.", mod_id))?;
    let zomboid = zomboid_dir_of(&paths)?;
    java_mods::recopy(&zomboid, &copy)
}
