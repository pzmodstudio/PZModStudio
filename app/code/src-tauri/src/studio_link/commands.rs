use crate::studio_link;
use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;

#[tauri::command]
pub fn backup_preferences_cmd(paths: StudioPaths, choice: Option<(String, bool)>) -> Result<(String, bool), String> {
    let root = zomboid_dir_of(&paths)?;
    if let Some((mode, exit)) = choice {
        if !matches!(mode.as_str(), "auto" | "ask" | "off") {
            return Err("Invalid backup setting".into());
        }
        let dir = root.join("Lua");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        crate::load_order::ini_parser::atomic_write(dir.join("PZModStudio_Backups.txt"), format!("{}\n{}\n", mode, if exit { "on" } else { "off" })).map_err(|e| e.to_string())?;
    }
    Ok(super::backup_preferences(&root))
}

#[tauri::command]
pub fn write_link_health_cmd(paths: StudioPaths, lines: Vec<(String, String, String, String)>) -> Result<(), String> {
    let Ok(z_dir) = zomboid_dir_of(&paths) else {
        return Ok(());
    };
    studio_link::write_health_file(&z_dir, &lines)
}

#[tauri::command]
pub fn write_link_mods_cmd(paths: StudioPaths, text: String) -> Result<(), String> {
    let Ok(z_dir) = zomboid_dir_of(&paths) else {
        return Ok(());
    };
    studio_link::write_mods_file(&z_dir, &text)
}

#[tauri::command]
pub fn write_link_doctor_cmd(paths: StudioPaths, lines: Vec<(String, String)>) -> Result<(), String> {
    let Ok(z_dir) = zomboid_dir_of(&paths) else {
        return Ok(());
    };
    studio_link::write_doctor_file(&z_dir, &lines)
}

#[tauri::command]
pub fn link_mark_resolved_cmd(paths: StudioPaths, mod_name: String, place: String, message: String) -> Result<(), String> {
    let Ok(z_dir) = zomboid_dir_of(&paths) else {
        return Ok(());
    };
    studio_link::mark_resolved(&z_dir, &mod_name, &place, &message)
}

#[tauri::command]
pub fn link_screen_choice_cmd(paths: StudioPaths) -> Result<(String, String), String> {
    Ok(studio_link::screen_choice(&zomboid_dir_of(&paths)?))
}

#[tauri::command]
pub fn set_link_screen_choice_cmd(paths: StudioPaths, screen: String) -> Result<(), String> {
    let z = zomboid_dir_of(&paths)?;
    let (_, other) = studio_link::screen_choice(&z);
    studio_link::set_screen_choice(&z, &screen, &other)
}

#[tauri::command]
pub fn link_status_cmd(paths: StudioPaths) -> studio_link::LinkStatus {
    match zomboid_dir_of(&paths) {
        Ok(z_dir) => studio_link::link_status(&z_dir),
        Err(_) => studio_link::LinkStatus::default(),
    }
}
