use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;
use crate::{appearance, media, snapshots};

#[tauri::command]
pub fn appearance_background_set_cmd(source: String) -> Result<String, String> {
    appearance::set(&source)
}

#[tauri::command]
pub fn appearance_background_get_cmd() -> Result<Option<String>, String> {
    appearance::get()
}

#[tauri::command]
pub fn appearance_background_clear_cmd() -> Result<(), String> {
    appearance::clear()
}

#[tauri::command]
pub fn module_tile_set_cmd(id: String, source: String) -> Result<String, String> {
    appearance::tile_set(&id, &source)
}

#[tauri::command]
pub fn module_tile_get_cmd(id: String) -> Result<Option<String>, String> {
    appearance::tile_get(&id)
}

#[tauri::command]
pub fn module_tile_clear_cmd(id: String) -> Result<(), String> {
    appearance::tile_clear(&id)
}

#[tauri::command]
pub fn module_tiles_folder_cmd() -> Result<String, String> {
    appearance::tiles_folder_path()
}

#[tauri::command]
pub fn look_image_set_cmd(place: String, key: String, source: String) -> Result<String, String> {
    appearance::look_set(&place, &key, &source)
}

#[tauri::command]
pub fn look_image_get_cmd(place: String, key: String) -> Result<Option<String>, String> {
    appearance::look_get(&place, &key)
}

#[tauri::command]
pub fn look_image_clear_cmd(place: String, key: String) -> Result<(), String> {
    appearance::look_clear(&place, &key)
}

#[tauri::command]
pub fn look_images_folder_cmd(place: String) -> Result<String, String> {
    appearance::look_folder(&place)
}

#[tauri::command]
pub fn ui_sound_set_cmd(kind: String, source: String) -> Result<String, String> {
    appearance::sound_set(&kind, &source)
}

#[tauri::command]
pub fn ui_sound_clear_cmd(kind: String) -> Result<(), String> {
    appearance::sound_clear(&kind)
}

#[tauri::command]
pub fn ui_sounds_cmd() -> Result<Vec<appearance::OwnSound>, String> {
    appearance::sounds()
}

#[tauri::command]
pub fn ui_font_add_cmd(source: String) -> Result<appearance::OwnFont, String> {
    appearance::font_add(&source)
}

#[tauri::command]
pub fn ui_font_remove_cmd(name: String) -> Result<(), String> {
    appearance::font_remove(&name)
}

#[tauri::command]
pub fn ui_fonts_cmd() -> Result<Vec<appearance::OwnFont>, String> {
    appearance::fonts()
}

#[tauri::command]
pub fn media_info_cmd(paths: Option<StudioPaths>) -> Result<media::MediaInfo, String> {
    let root = media::root()?;
    if let Some(z) = paths.as_ref().and_then(|p| zomboid_dir_of(p).ok()) {
        let _ = media::migrate_groups(&root, &z);
    }
    Ok(media::info(&root))
}

#[tauri::command]
pub fn media_list_cmd(kind: String) -> Result<Vec<media::MediaFile>, String> {
    media::list(&media::root()?, &kind)
}

#[tauri::command]
pub fn media_data_url_cmd(kind: String, name: String) -> Result<String, String> {
    media::data_url(&media::root()?, &kind, &name)
}

#[tauri::command]
pub fn media_remove_cmd(kind: String, name: String) -> Result<(), String> {
    media::remove(&media::root()?, &kind, &name)
}

#[tauri::command]
pub fn media_tidy_cmd() -> Result<usize, String> {
    media::tidy(&media::root()?)
}

#[tauri::command]
pub fn media_bin_cmd() -> Result<Vec<media::BinFile>, String> {
    Ok(media::bin_list(&media::root()?))
}

#[tauri::command]
pub fn media_restore_cmd(id: String) -> Result<(), String> {
    media::restore(&media::root()?, &id)
}

#[tauri::command]
pub fn media_empty_bin_cmd() -> Result<usize, String> {
    media::empty_bin(&media::root()?)
}

#[tauri::command]
pub fn media_open_folder_cmd(kind: Option<String>) -> Result<(), String> {
    let root = media::root()?;
    let dir = match kind {
        Some(k) => media::kind_dir(&root, &k)?,
        None => root,
    };
    open::that(&dir).map_err(|e| e.to_string())
}

fn media_forbidden(paths: &StudioPaths) -> Vec<(std::path::PathBuf, &'static str)> {
    match zomboid_dir_of(paths) {
        Ok(z) => snapshots::place::forbidden_dirs(paths, &z),
        Err(_) => Vec::new(),
    }
}

#[tauri::command]
pub fn media_move_plan_cmd(paths: StudioPaths, chosen: String) -> Result<media::MovePlan, String> {
    Ok(media::plan_move(&media::root()?, std::path::Path::new(&chosen), &media_forbidden(&paths)))
}

#[tauri::command]
pub fn media_move_cmd(paths: StudioPaths, chosen: String) -> Result<media::MoveOutcome, String> {
    media::move_root(&media::root()?, std::path::Path::new(&chosen), &media_forbidden(&paths))
}
