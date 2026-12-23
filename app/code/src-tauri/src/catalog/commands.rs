use crate::vfs::StudioPaths;
use crate::zomboid_folder::{self, zomboid_dir_of};
use crate::{api_lint, catalog, game_builds, java_patches, jobs, load_order, mplint, sandbox, vfs, zb_exclusions};

#[tauri::command]
pub fn get_mod_health_cmd(paths: StudioPaths, active: Vec<String>, quick: Option<bool>, build_version: Option<String>) -> catalog::ModHealth {
    let build = build_version.as_deref().and_then(load_order::mod_info::version_dir_int);
    catalog::mod_health_for_build(&paths, &active, quick.unwrap_or(false), build)
}

#[tauri::command]
pub fn zb_exclusions_cmd(user_zomboid_dir: String, log: String) -> Vec<zb_exclusions::ExcludedMod> {
    let Ok(z) = zomboid_folder::resolve(&user_zomboid_dir) else { return Vec::new() };
    let file = if log == "server" { "server-console.txt" } else { "console.txt" };
    sandbox::read_log_text(&z.join(file)).map(|t| zb_exclusions::analyze(&t, |_| Vec::new())).unwrap_or_default()
}

#[tauri::command]
pub fn health_inputs_cmd(paths: StudioPaths, active: Vec<String>) -> catalog::HealthInputs {
    catalog::health_inputs(&paths, &active)
}

#[tauri::command]
pub fn script_conflicts_cmd(paths: StudioPaths, active: Vec<String>) -> Vec<catalog::HealthIssue> {
    catalog::script_definition_issues(&paths, &active)
}

#[tauri::command]
pub fn resolve_failed_requires_cmd(
    paths: StudioPaths,
    wanted: Vec<String>,
) -> Vec<sandbox::requires::RequireAnswer> {
    let active: Vec<String> = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
        .map(|d| d.active_mods)
        .unwrap_or_default();
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let index = sandbox::requires::index_modules(&paths, &catalog, &active);
    wanted
        .iter()
        .map(|w| {
            let mut answer = sandbox::requires::answer_for(w, &index);
            if answer.candidates.is_empty() {
                answer.installed_off = sandbox::requires::installed_off_with(w, &catalog, &active);
            }
            answer
        })
        .collect()
}

#[tauri::command]
pub fn java_patches_mod_cmd(paths: StudioPaths, mod_id: String) -> Result<Option<java_patches::ModJavaView>, String> {
    let z = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let Some(m) = catalog.resolve(mod_id.trim()) else { return Ok(None) };
    let Some(patches) = java_patches::read_mod(&z, m, catalog.game_version_int()) else { return Ok(None) };
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    let is_active = active.iter().filter_map(|e| catalog.resolve(e.trim())).any(|a| a.id == m.id);
    let shared = if is_active { java_patches::shared_with(&java_patches::radar(&z, &catalog, &active), &m.id) } else { Vec::new() };
    Ok(Some(java_patches::ModJavaView { patches, shared }))
}

#[tauri::command]
pub fn api_lint_mod_cmd(paths: StudioPaths, mod_id: String, root_dir: String) -> Result<api_lint::ModApiReport, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !vfs::inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    jobs::run(jobs::Spec::new("api_check", "").quiet(), |_| {
        jobs::note("listing");
        let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
        let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
        api_lint::check_mod(&game_builds::judged::judged_paths(&paths), &catalog, &mod_id, &root, &active)
    })
}

#[tauri::command]
pub fn mp_check_mod_cmd(paths: StudioPaths, root_dir: String) -> Result<mplint::MpReport, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    let _ = &paths;
    if !vfs::inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    let game = (!paths.pz_install_dir.is_empty()).then(|| std::path::PathBuf::from(&paths.pz_install_dir));
    let description = ["42/mod.info", "common/mod.info", "mod.info"]
        .iter()
        .find_map(|rel| std::fs::read_to_string(root.join(rel)).ok())
        .map(|text| crate::catalog::modinfo::parse_game_mod_info(&text).description);
    mplint::assess(&root, game.as_deref(), description.as_deref())
}

#[derive(serde::Serialize)]
pub struct MpModReport {
    mod_id: String,
    name: String,
    report: mplint::MpReport,
}

#[tauri::command]
pub fn mp_check_mods_cmd(paths: StudioPaths, mod_ids: Vec<String>) -> Vec<MpModReport> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let game = (!paths.pz_install_dir.is_empty()).then(|| std::path::PathBuf::from(&paths.pz_install_dir));
    mod_ids
        .iter()
        .filter(|id| !id.starts_with("Z_PZModStudio_"))
        .filter_map(|id| catalog.resolve(id.trim()))
        .filter_map(|m| {
            mplint::assess(std::path::Path::new(&m.root_dir), game.as_deref(), Some(m.info.description.as_str()))
                .ok()
                .map(|report| MpModReport { mod_id: m.id.clone(), name: m.name.clone(), report })
        })
        .collect()
}

#[tauri::command]
pub fn mp_declared_cmd(text: String) -> Option<(mplint::MpDeclared, String)> {
    mplint::declared_mp(&text)
}
