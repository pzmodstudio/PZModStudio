use std::path::PathBuf;

fn recordings_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("private").join("test-recordings")
}

const RESERVED: [&str; 4] = ["con", "prn", "aux", "nul"];

fn reserved(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or("").to_ascii_lowercase();
    RESERVED.contains(&stem.as_str()) || ((stem.starts_with("com") || stem.starts_with("lpt")) && stem.len() == 4 && stem.as_bytes()[3].is_ascii_digit())
}

fn valid_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 80 && !name.starts_with('.') && !name.ends_with('.') && !reserved(name) && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

pub fn save_recording(dir: PathBuf, name: &str, json: &str) -> Result<String, String> {
    if !valid_name(name) {
        return Err(format!("bad recording name: {name}"));
    }
    serde_json::from_str::<serde_json::Value>(json).map_err(|e| format!("not JSON: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(format!("{name}.json"));
    std::fs::write(&file, json).map_err(|e| e.to_string())?;
    Ok(file.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn save_ui_recording_cmd(name: String, json: String) -> Result<String, String> {
    if !cfg!(debug_assertions) {
        return Err("UI recordings are saved only by a development build".into());
    }
    save_recording(recordings_dir(), &name, &json)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_only_good_names_and_json() {
        let dir = std::env::temp_dir().join(format!("pz-ui-rec-{}", std::process::id()));
        assert!(save_recording(dir.clone(), "../x", "{}").is_err());
        assert!(save_recording(dir.clone(), "con", "{}").is_err());
        assert!(save_recording(dir.clone(), "a.", "{}").is_err());
        assert!(save_recording(dir.clone(), "a", "not json").is_err());
        let path = save_recording(dir.clone(), "a-1", "{\"version\":1}").unwrap();
        assert_eq!(std::fs::read_to_string(path).unwrap(), "{\"version\":1}");
        let _ = std::fs::remove_dir_all(dir);
    }
}

pub fn show_in_background(window: &tauri::WebviewWindow) -> bool {
    if !cfg!(debug_assertions) || std::env::var_os("PZ_UI_BACKGROUND").is_none() {
        return false;
    }
    let _ = window.set_skip_taskbar(true);
    let _ = window.set_focusable(false);
    let _ = window.set_size(tauri::PhysicalSize::new(1440, 900));
    let _ = window.set_position(tauri::PhysicalPosition::new(-6000, 0));
    let _ = window.show();
    true
}
