use crate::vfs::{self, inside_studio_folders, StudioPaths};
use crate::zomboid_folder::zomboid_dir_of;
use crate::{devtools, jobs, translation_drafts, workshop_publish};

#[tauri::command]
pub fn validate_mod_cmd(paths: StudioPaths, root_dir: String) -> Result<devtools::ModValidation, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    let _ = &paths;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    if !devtools::looks_like_a_mod(&root) {
        return Err("That folder has no mod.info.".to_string());
    }
    devtools::validate_mod(&root)
}

#[tauri::command]
pub fn open_in_editor_cmd(paths: StudioPaths, file: String, line: Option<u32>, col: Option<u32>) -> Result<String, String> {
    let target = std::fs::canonicalize(&file).map_err(|_| format!("{} is not there.", file))?;
    let _ = &paths;
    if !inside_studio_folders(&target) {
        return Err("That file is outside your game and Zomboid folders.".to_string());
    }
    devtools::open_in_editor(&target, line, col)
}

#[tauri::command]
pub fn map_tools_cmd(configured: Vec<String>) -> devtools::MapTools {
    devtools::find_map_tools(&configured)
}

#[tauri::command]
pub fn launch_map_tool_cmd(exe: String) -> Result<(), String> {
    devtools::launch_map_tool(&exe)
}

#[tauri::command]
pub fn check_mod_project_cmd(files: Vec<devtools::ProjectFile>) -> Result<Vec<String>, String> {
    super::project::check(&files)
}

#[tauri::command]
pub fn check_client_draft_cmd(code: String) -> Result<crate::diff_engine::lua::LuaSyntaxCheckResult, String> {
    if code.trim().is_empty() || code.len() > 65536 || code.contains('\0') {
        return Err("invalid".into());
    }
    Ok(crate::diff_engine::lua::validate_lua_syntax(&code))
}

#[cfg(test)]
#[test]
fn draft_check_only_parses_bounded_text() {
    assert!(check_client_draft_cmd("local a = 2".into()).unwrap().is_valid);
    assert!(!check_client_draft_cmd("local =".into()).unwrap().is_valid);
    for code in ["  ".into(), "a\0b".into(), "x".repeat(65537)] {
        assert!(check_client_draft_cmd(code).is_err());
    }
}

#[tauri::command]
pub fn create_mod_cmd(user_zomboid_dir: String, new_mod: devtools::NewMod) -> Result<devtools::CreatedMod, String> {
    let made = devtools::create_mod(&user_zomboid_dir, &new_mod)?;
    let z = crate::zomboid_folder::resolve(&user_zomboid_dir)?;
    if crate::zomboid_folder::chosen().is_ok_and(|dir| crate::load_order::ini_parser::same_folder(&dir, &z)) {
        if let Err(error) = super::lab::register(&z, &new_mod) {
            eprintln!("Doctor Lab: {error}");
        }
    }
    Ok(made)
}

#[tauri::command]
pub fn dev_watch_start_cmd(app: tauri::AppHandle, paths: StudioPaths, root_dir: String) -> Result<(), String> {
    devtools::start_dev_watch(app, std::path::PathBuf::from(root_dir), paths.user_zomboid_dir)
}

#[tauri::command]
pub fn dev_watch_stop_cmd(paths: StudioPaths) {
    devtools::stop_dev_watch(&paths.user_zomboid_dir);
}

#[tauri::command]
pub fn dev_reload_all_cmd(app: tauri::AppHandle, paths: StudioPaths, root_dir: String) {
    let files = devtools::changed_lua_files(std::path::Path::new(&root_dir), 0);
    std::thread::spawn(move || {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        devtools::send_reload(&app, &paths.user_zomboid_dir, files, now);
    });
}

#[tauri::command]
pub fn translation_drafts_status_cmd(root_dir: String) -> Result<translation_drafts::DraftStatus, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    translation_drafts::status(&root)
}

#[tauri::command]
pub fn write_translation_drafts_cmd(root_dir: String, langs: Vec<String>) -> Result<translation_drafts::DraftReport, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    translation_drafts::write_drafts(&vfs::studio_paths().user_zomboid_dir, &root, &langs)
}

#[tauri::command]
pub fn workshop_uploads_cmd(paths: StudioPaths) -> Result<Vec<workshop_publish::WorkshopItemMeta>, String> {
    Ok(workshop_publish::list_uploads(&zomboid_dir_of(&paths)?, &paths.workshop_dir))
}

#[tauri::command]
pub fn workshop_upload_save_meta_cmd(paths: StudioPaths, folder: String, title: String, description: String, tags: Vec<String>, visibility: String) -> Result<workshop_publish::WorkshopItemMeta, String> {
    workshop_publish::save_meta(&zomboid_dir_of(&paths)?, &folder, &title, &description, &tags, &visibility)
}

#[tauri::command]
pub fn workshop_upload_prepare_cmd(paths: StudioPaths, root_dir: String) -> Result<workshop_publish::WorkshopItemMeta, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    workshop_publish::prepare_upload(&zomboid_dir_of(&paths)?, &paths.workshop_dir, &root)
}

#[tauri::command]
pub fn workshop_upload_remove_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    workshop_publish::remove_item(&zomboid_dir_of(&paths)?, &folder)
}

#[tauri::command]
pub fn workshop_upload_preview_cmd(paths: StudioPaths, folder: String) -> Result<workshop_publish::UploadPreview, String> {
    workshop_publish::preview(&zomboid_dir_of(&paths)?, &paths.workshop_dir, &folder)
}

#[tauri::command]
pub fn workshop_game_folder_cmd(paths: StudioPaths, folder: String, review: String, rights_confirmed: bool) -> Result<String, String> {
    if !rights_confirmed { return Err("rights.confirm".into()); }
    let installed = crate::vfs::studio_paths().workshop_dir;
    workshop_publish::game_folder(&zomboid_dir_of(&paths)?, &installed, &folder, &review)
}

#[tauri::command]
pub fn workshop_publish_cmd(app: tauri::AppHandle, paths: StudioPaths, folder: String, change_note: String, review: String, rights_confirmed: bool) -> Result<workshop_publish::PublishOutcome, String> {
    if !rights_confirmed { return Err("rights.confirm".into()); }
    if crate::steam_client::web_only() { return Err("rights.webOnly".into()); }
    let z = zomboid_dir_of(&paths)?;
    jobs::run(jobs::Spec::new(workshop_publish::UPLOAD_KIND, &folder).quiet(), |_| {
        let installed = crate::vfs::studio_paths();
        workshop_publish::publish(&installed.pz_install_dir, &z, &installed.workshop_dir, &folder, &change_note, &review, |p| {
            workshop_publish::follow_in_job(&p);
            let _ = tauri::Emitter::emit(&app, "workshop-upload-progress", p);
        })
    })
}
