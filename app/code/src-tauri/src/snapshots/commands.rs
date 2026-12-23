use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;
use crate::{catalog, jobs, sandbox, snapshots};

#[tauri::command]
pub fn keep_mod_version_cmd(paths: StudioPaths, mod_id: String) -> Result<snapshots::KeptVersion, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let (name, from) = catalog.resolve(&mod_id).map(|m| (m.name.clone(), m.root_dir.clone())).unwrap_or((mod_id.clone(), String::new()));
    let store = snapshots::store::Store::at(&zomboid_dir_of(&paths)?).root;
    let spec = jobs::Spec::new("keep_version", &name).from_to(&from, &store).cancellable("nothing");
    jobs::run(spec, |_| snapshots::keep_mod(&catalog, &paths.user_zomboid_dir, &paths.workshop_dir, &mod_id))
}

#[derive(serde::Serialize)]
pub struct KeepBatchOutcome {
    kept: Vec<String>,
    failed: Vec<(String, String)>,
    cancelled: bool,
}

#[tauri::command]
pub fn keep_mod_versions_cmd(paths: StudioPaths, mod_ids: Vec<String>, title: String) -> Result<KeepBatchOutcome, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let store = snapshots::store::Store::at(&zomboid_dir_of(&paths)?).root;
    let spec = jobs::Spec::new("keep_versions", &title).from_to(&paths.workshop_dir, &store).steps(mod_ids.len() as u64).cancellable("keeps_done");
    let mut out = KeepBatchOutcome { kept: Vec::new(), failed: Vec::new(), cancelled: false };
    let _ = jobs::run(spec, |job| {
        for (i, id) in mod_ids.iter().enumerate() {
            if job.cancelled() {
                out.cancelled = true;
                return Err("cancelled".to_string());
            }
            job.step(i as u64, &catalog.resolve(id).map(|m| m.name.clone()).unwrap_or_else(|| id.clone()));
            match snapshots::keep_mod(&catalog, &paths.user_zomboid_dir, &paths.workshop_dir, id) {
                Ok(_) => out.kept.push(id.clone()),
                Err(_) if job.cancelled() => {
                    out.cancelled = true;
                    return Err("cancelled".to_string());
                }
                Err(e) => out.failed.push((id.clone(), e)),
            }
        }
        job.step(mod_ids.len() as u64, "");
        Ok(())
    });
    Ok(out)
}

#[tauri::command]
pub fn back_to_workshop_version_cmd(paths: StudioPaths, mod_id: String) -> Result<String, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first, it holds the mod's files.".to_string());
    }
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    if let Some(servers) = catalog::listed_by_a_server(&paths.user_zomboid_dir, &mod_id) {
        return Err(format!("The kept version of {} stays: the server {} lists it, and a server without Steam reads only Zomboid/mods. Take it out of that server's mods first.", mod_id, servers));
    }
    snapshots::back_to_workshop(&catalog, &paths.user_zomboid_dir, &mod_id)
}

#[tauri::command]
pub fn kept_versions_estimate_cmd(paths: StudioPaths) -> u64 {
    snapshots::estimate_bytes(&paths)
}

#[tauri::command]
pub fn kept_versions_summary_cmd(paths: StudioPaths) -> Result<snapshots::StoreSummary, String> {
    snapshots::summary(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn set_kept_versions_settings_cmd(paths: StudioPaths, enabled: bool, cap_bytes: u64) -> Result<snapshots::StoreSummary, String> {
    snapshots::set_settings(&paths.user_zomboid_dir, enabled, cap_bytes)
}

#[tauri::command]
pub fn set_kept_versions_folder_cmd(paths: StudioPaths, folder: String) -> Result<snapshots::FolderMoved, String> {
    snapshots::set_folder(&paths, &folder)
}

#[tauri::command]
pub fn kept_versions_round_cmd(paths: StudioPaths) -> Result<snapshots::StoreSummary, String> {
    snapshots::keep_round(&paths, true)?;
    snapshots::summary(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn list_kept_versions_cmd(paths: StudioPaths) -> Vec<snapshots::KeptVersion> {
    snapshots::list_kept_versions(&paths.user_zomboid_dir, &paths.workshop_dir)
}

#[tauri::command]
pub fn restore_kept_version_cmd(paths: StudioPaths, path: String) -> Result<snapshots::KeptVersion, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first, it holds the mod's files.".to_string());
    }
    snapshots::restore_kept_version(&paths.user_zomboid_dir, &path)
}

#[tauri::command]
pub fn delete_kept_version_cmd(paths: StudioPaths, path: String) -> Result<(), String> {
    snapshots::delete_kept_version(&paths.user_zomboid_dir, &path)
}
