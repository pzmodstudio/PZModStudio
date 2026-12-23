use crate::catalog;
use crate::instance_manager::{self, unsubscribed};
use crate::load_order::{self, mod_info::ModManifest};
use crate::vfs::{self, StudioPaths};
use crate::zomboid_folder::zomboid_dir_of;
use crate::{lists, mod_changelog, mod_meta, whats_new};

#[tauri::command]
pub fn write_mod_list_ini_cmd(ini_path: String, active_mods: Vec<String>) -> Result<(), String> {
    instance_manager::write_game_list(&ini_path, &active_mods)
}

#[tauri::command]
pub fn scan_all_installed_mods_cmd(app: tauri::AppHandle, paths: StudioPaths) -> Result<Vec<ModManifest>, String> {
    load_order::scan_job::run_with(paths, move |paths| {
        let follow = load_order::scan_job::follow();
        scan_installed_watched(paths, move |tick| {
            follow(&tick);
            let _ = tauri::Emitter::emit(&app, load_order::scan_progress::SCAN_PROGRESS_EVENT, tick);
        })
    })
}

pub fn scan_installed_watched(paths: StudioPaths, on_tick: impl Fn(load_order::scan_progress::ScanTick) + 'static) -> Vec<ModManifest> {
    {
        let paths = paths.clone();
        std::thread::spawn(move || unsubscribed::check_steam_subscriptions(&paths));
    }
    unsubscribed::clean_up_unsubscribed(&paths);
    let mods = {
        let _watching = load_order::scan_progress::watch(on_tick);
        load_order::mod_info::scan_all_installed_mods(&paths)
    };
    if instance_manager::forget_missing::forget_missing_mods(&paths, &mods).is_empty() {
        mods
    } else {
        load_order::mod_info::scan_all_installed_mods(&paths)
    }
}

#[tauri::command]
pub fn take_forgotten_mods_cmd() -> instance_manager::forget_missing::Forgotten {
    instance_manager::forget_missing::take_forgotten()
}

#[tauri::command]
pub fn sort_load_order_cmd(paths: StudioPaths, order: Vec<String>) -> catalog::SortResult {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    catalog::sort_load_order_with_rules(catalog, &paths.user_zomboid_dir, &order)
}

#[tauri::command]
pub fn mod_list_history_cmd(paths: StudioPaths) -> Vec<load_order::ini_parser::ModListVersion> {
    load_order::ini_parser::list_mod_list_history(&paths.mod_list_ini_path, &paths.user_zomboid_dir)
}

#[tauri::command]
pub fn restore_mod_list_version_cmd(paths: StudioPaths, backup_file: String) -> Result<Vec<String>, String> {
    load_order::ini_parser::restore_mod_list_version(
        &paths.mod_list_ini_path,
        &paths.user_zomboid_dir,
        &backup_file,
    )
}

#[tauri::command]
pub fn mod_lists_cmd(user_zomboid_dir: String) -> Vec<lists::ModList> {
    lists::load_lists(&user_zomboid_dir)
}

#[tauri::command]
pub fn create_mod_list_cmd(user_zomboid_dir: String, name: String) -> Result<lists::ModList, String> {
    lists::create_list(&user_zomboid_dir, &name)
}

#[tauri::command]
pub fn rename_mod_list_cmd(user_zomboid_dir: String, list_id: String, name: String) -> Result<lists::ModList, String> {
    lists::rename_list(&user_zomboid_dir, &list_id, &name)
}

#[tauri::command]
pub fn delete_mod_list_cmd(user_zomboid_dir: String, list_id: String) -> Result<Vec<lists::ModList>, String> {
    lists::delete_list(&user_zomboid_dir, &list_id)
}

#[tauri::command]
pub fn add_to_mod_list_cmd(user_zomboid_dir: String, list_id: String, item: lists::ListItem) -> Result<lists::ModList, String> {
    lists::add_to_list(&user_zomboid_dir, &list_id, item)
}

#[tauri::command]
pub fn remove_from_mod_list_cmd(user_zomboid_dir: String, list_id: String, key: String) -> Result<lists::ModList, String> {
    lists::remove_from_list(&user_zomboid_dir, &list_id, &key)
}

#[tauri::command]
pub fn sync_game_favourites_cmd(user_zomboid_dir: String, installed: Vec<lists::InstalledMod>) -> Result<Vec<lists::ModList>, String> {
    lists::sync_game_favourites(&user_zomboid_dir, &installed)
}

#[tauri::command]
pub fn mod_meta_cmd(paths: StudioPaths) -> Result<mod_meta::ModMeta, String> {
    let z = zomboid_dir_of(&paths)?;
    let meta = mod_meta::try_read(&z)?;
    mod_meta::write_link_copy(&z, &meta);
    Ok(meta)
}

#[tauri::command]
pub fn set_mod_note_cmd(paths: StudioPaths, mod_id: String, note: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_note(&zomboid_dir_of(&paths)?, &mod_id, &note)
}

#[tauri::command]
pub fn set_studio_note_cmd(paths: StudioPaths, mod_id: String, note: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_studio_note(&zomboid_dir_of(&paths)?, &mod_id, &note)
}

#[tauri::command]
pub fn set_in_mod_group_cmd(paths: StudioPaths, group: String, mod_ids: Vec<String>, inside: bool) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_in_group(&zomboid_dir_of(&paths)?, &group, &mod_ids, inside)
}

#[tauri::command]
pub fn rename_mod_group_cmd(paths: StudioPaths, from: String, to: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::rename_group(&zomboid_dir_of(&paths)?, &from, &to)
}

#[tauri::command]
pub fn set_mod_group_note_cmd(paths: StudioPaths, name: String, note: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_note(&zomboid_dir_of(&paths)?, &name, &note)
}

#[tauri::command]
pub fn delete_mod_group_cmd(paths: StudioPaths, name: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::delete_group(&zomboid_dir_of(&paths)?, &name)
}

#[tauri::command]
pub fn set_mods_hidden_cmd(paths: StudioPaths, mod_ids: Vec<String>, hidden: bool) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_mods_hidden(&zomboid_dir_of(&paths)?, &mod_ids, hidden)
}

#[tauri::command]
pub fn set_mod_group_hidden_cmd(paths: StudioPaths, name: String, hidden: bool) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_hidden(&zomboid_dir_of(&paths)?, &name, hidden)
}

#[tauri::command]
pub fn set_mod_group_image_cmd(paths: StudioPaths, name: String, source: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_image(&zomboid_dir_of(&paths)?, &name, std::path::Path::new(&source))
}

#[tauri::command]
pub fn clear_mod_group_image_cmd(paths: StudioPaths, name: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::clear_group_image(&zomboid_dir_of(&paths)?, &name)
}

#[tauri::command]
pub fn mod_group_image_cmd(paths: StudioPaths, file: String) -> Result<String, String> {
    mod_meta::group_image_data_url(&zomboid_dir_of(&paths)?, &file)
}

#[tauri::command]
pub fn set_mod_group_color_cmd(paths: StudioPaths, name: String, color: Option<String>) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_color(&zomboid_dir_of(&paths)?, &name, color.as_deref())
}

#[tauri::command]
pub fn mod_changelog_cmd(paths: StudioPaths, mod_id: String) -> Option<mod_changelog::ModChangelog> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let m = catalog.mods.iter().find(|m| m.id == mod_id && m.shadowed_by.is_none())?;
    mod_changelog::for_mod(std::path::Path::new(&m.root_dir))
}

#[tauri::command]
pub fn changelog_mark_read_cmd(paths: StudioPaths, mod_id: String) -> Result<(), String> {
    whats_new::mark_changelog_read(&zomboid_dir_of(&paths)?, &mod_id)
}

#[tauri::command]
pub fn whats_new_cmd(paths: StudioPaths, with_notes: bool, since: Option<u64>) -> Result<whats_new::WhatsNew, String> {
    let workshop = vfs::studio_paths().workshop_dir;
    Ok(whats_new::whats_new(&zomboid_dir_of(&paths)?, &workshop, with_notes, since))
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_windows_write_of_the_mod_list_reaches_the_active_profile() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-window-list-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&z);
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let dir = z.join("PZModStudio_Instances");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::create_dir_all(z.join("mods")).unwrap();
        std::fs::write(dir.join("a.json"), r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A"],"load_order":["A","B"],"members":["A","B"]}"#).unwrap();
        let on = vec!["A".to_string(), "B".to_string()];
        super::write_mod_list_ini_cmd(z.join("ModListData.ini").to_string_lossy().to_string(), on.clone()).unwrap();
        assert_eq!(crate::load_order::ini_parser::parse_default_txt(&z.join("mods").join("default.txt")), on);
        let profile = crate::instance_manager::active_profile_on(&z).expect("an active profile");
        assert_eq!(profile.2, on);
        let _ = std::fs::remove_dir_all(&z);
    }
}
