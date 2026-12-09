//! The player's own background picture for the app, kept in `%APPDATA%/PZModStudio/appearance`.
//! The webview cannot open files on disk, so it travels as a `data:` URL.

use std::path::{Path, PathBuf};

const MAX_BYTES: u64 = 25 * 1024 * 1024;
const STEM: &str = "background";

fn folder() -> Result<PathBuf, String> {
    dirs_next::config_dir()
        .map(|d| d.join("PZModStudio").join("appearance"))
        .ok_or_else(|| "No configuration folder for the background picture.".to_string())
}

fn kept_in(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| {
        p.file_stem().and_then(|s| s.to_str()) == Some(STEM) && crate::images::media_type(p).is_some()
    })
}

fn as_data_url(path: &Path) -> Result<String, String> {
    let media = crate::images::media_type(path).ok_or("Not a picture (png, jpg, webp or gif).")?;
    let bytes = std::fs::read(path).map_err(|e| format!("Could not read {}: {e}", path.display()))?;
    Ok(format!("data:{media};base64,{}", crate::images::base64(&bytes)))
}

/// Puts `src` in `dir` as `name`, in place of what `clear` takes away. Copied to a passing name
/// first: the picture picked may be the kept one itself (from this folder), which `clear` removes.
fn keep_as(src: &Path, dir: &Path, name: &str, clear: impl FnOnce()) -> Result<(), String> {
    let incoming = dir.join(format!(".incoming-{}", std::process::id()));
    std::fs::copy(src, &incoming).map_err(|e| format!("Could not copy the picture: {e}"))?;
    clear();
    std::fs::rename(&incoming, dir.join(name)).map_err(|e| {
        let _ = std::fs::remove_file(&incoming);
        format!("Could not keep the picture: {e}")
    })
}

/// Copies the chosen picture into the app's folder (replacing the one before) and returns it.
pub fn set(source: &str) -> Result<String, String> {
    let src = Path::new(source);
    let ext = src.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
    if crate::images::media_type(src).is_none() {
        return Err("Not a picture (png, jpg, webp or gif).".into());
    }
    let size = std::fs::metadata(src).map_err(|e| format!("Could not read {source}: {e}"))?.len();
    if size > MAX_BYTES {
        return Err(format!("The picture is {} MB; up to {} MB is taken.", size / 1_048_576, MAX_BYTES / 1_048_576));
    }
    let dir = folder()?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = format!("{STEM}.{ext}");
    keep_as(src, &dir, &name, || clear_in(&dir))?;
    as_data_url(&dir.join(name))
}

/// The kept picture, if there is one.
pub fn get() -> Result<Option<String>, String> {
    match kept_in(&folder()?) {
        Some(p) => as_data_url(&p).map(Some),
        None => Ok(None),
    }
}

fn clear_in(dir: &Path) {
    while let Some(p) = kept_in(dir) {
        if std::fs::remove_file(&p).is_err() {
            break;
        }
    }
}

pub fn clear() -> Result<(), String> {
    clear_in(&folder()?);
    Ok(())
}

/// A module's own tile picture, in `appearance/modules`, named after the module (`MOD_LIST.png`).
const TILE_MAX_BYTES: u64 = 8 * 1024 * 1024;

fn tiles_folder() -> Result<PathBuf, String> {
    Ok(folder()?.join("modules"))
}

fn valid_module(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.bytes().all(|b| b.is_ascii_uppercase() || b == b'_')
}

fn tile_in(dir: &Path, id: &str) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| {
        p.file_stem().and_then(|s| s.to_str()) == Some(id) && crate::images::media_type(p).is_some()
    })
}

/// Where the tile pictures are copied, said to the player before a pick.
pub fn tiles_folder_path() -> Result<String, String> {
    Ok(tiles_folder()?.to_string_lossy().to_string())
}

/// Copies the picture for module `id` (replacing its earlier one); returns the file name kept.
pub fn tile_set(id: &str, source: &str) -> Result<String, String> {
    if !valid_module(id) {
        return Err("Not a module of the app.".into());
    }
    let src = Path::new(source);
    if crate::images::media_type(src).is_none() {
        return Err("Not a picture (png, jpg, webp or gif).".into());
    }
    let ext = src.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
    let size = std::fs::metadata(src).map_err(|e| format!("Could not read {source}: {e}"))?.len();
    if size > TILE_MAX_BYTES {
        return Err(format!("The picture is {} MB; up to {} MB is taken.", size / 1_048_576, TILE_MAX_BYTES / 1_048_576));
    }
    let dir = tiles_folder()?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = format!("{id}.{ext}");
    keep_as(src, &dir, &name, || tile_clear_in(&dir, id))?;
    Ok(name)
}

/// Module `id`'s picture as a data URL, if it has one.
pub fn tile_get(id: &str) -> Result<Option<String>, String> {
    if !valid_module(id) {
        return Ok(None);
    }
    match tile_in(&tiles_folder()?, id) {
        Some(p) => as_data_url(&p).map(Some),
        None => Ok(None),
    }
}

fn tile_clear_in(dir: &Path, id: &str) {
    while let Some(p) = tile_in(dir, id) {
        if std::fs::remove_file(&p).is_err() {
            break;
        }
    }
}

pub fn tile_clear(id: &str) -> Result<(), String> {
    if valid_module(id) {
        tile_clear_in(&tiles_folder()?, id);
    }
    Ok(())
}

/// A window's or a module screen's own picture: `appearance/windows` or `appearance/screens`,
/// named after its key (`kind-mod.png`, `MOD_LIST.jpg`).
fn look_folder_of(place: &str) -> Result<PathBuf, String> {
    match place {
        "windows" | "screens" => Ok(folder()?.join(place)),
        _ => Err("Not a place for pictures of the app.".into()),
    }
}

fn valid_key(key: &str) -> bool {
    !key.is_empty() && key.len() <= 64 && key.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// Where the pictures of `place` are copied, said to the player before a pick.
pub fn look_folder(place: &str) -> Result<String, String> {
    Ok(look_folder_of(place)?.to_string_lossy().to_string())
}

/// Copies the picture for `key` (replacing its earlier one); returns the file name kept.
pub fn look_set(place: &str, key: &str, source: &str) -> Result<String, String> {
    if !valid_key(key) {
        return Err("Not a name the app gives its pictures.".into());
    }
    let src = Path::new(source);
    if crate::images::media_type(src).is_none() {
        return Err("Not a picture (png, jpg, webp or gif).".into());
    }
    let ext = src.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
    let size = std::fs::metadata(src).map_err(|e| format!("Could not read {source}: {e}"))?.len();
    if size > MAX_BYTES {
        return Err(format!("The picture is {} MB; up to {} MB is taken.", size / 1_048_576, MAX_BYTES / 1_048_576));
    }
    let dir = look_folder_of(place)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = format!("{key}.{ext}");
    keep_as(src, &dir, &name, || tile_clear_in(&dir, key))?;
    Ok(name)
}

pub fn look_get(place: &str, key: &str) -> Result<Option<String>, String> {
    if !valid_key(key) {
        return Ok(None);
    }
    match tile_in(&look_folder_of(place)?, key) {
        Some(p) => as_data_url(&p).map(Some),
        None => Ok(None),
    }
}

pub fn look_clear(place: &str, key: &str) -> Result<(), String> {
    if valid_key(key) {
        tile_clear_in(&look_folder_of(place)?, key);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_and_clears_the_kept_picture() {
        let dir = std::env::temp_dir().join(format!("pzms_appearance_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("background.png"), [137u8, 80, 78, 71]).unwrap();
        std::fs::write(dir.join("notes.txt"), "x").unwrap();
        let found = kept_in(&dir).unwrap();
        assert!(as_data_url(&found).unwrap().starts_with("data:image/png;base64,"));
        clear_in(&dir);
        assert!(kept_in(&dir).is_none());
        assert!(dir.join("notes.txt").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_tile_is_found_by_its_module_only() {
        let dir = std::env::temp_dir().join(format!("pzms_tiles_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("MOD_LIST.png"), [137u8, 80, 78, 71]).unwrap();
        std::fs::write(dir.join("MAPS.jpg"), [0xFFu8, 0xD8, 0xFF]).unwrap();
        assert!(tile_in(&dir, "MOD_LIST").is_some());
        tile_clear_in(&dir, "MOD_LIST");
        assert!(tile_in(&dir, "MOD_LIST").is_none());
        assert!(tile_in(&dir, "MAPS").is_some());
        assert!(!valid_module("../x") && !valid_module("") && valid_module("SAVES"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn picking_the_kept_picture_itself_keeps_it() {
        let dir = std::env::temp_dir().join(format!("pzms_keep_as_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let kept = dir.join("MOD_LIST.png");
        std::fs::write(&kept, [137u8, 80, 78, 71, 1]).unwrap();
        keep_as(&kept, &dir, "MOD_LIST.png", || tile_clear_in(&dir, "MOD_LIST")).unwrap();
        assert_eq!(std::fs::read(&kept).unwrap(), [137u8, 80, 78, 71, 1]);
        // Another picture in its place: the earlier one (another extension) goes, nothing passing stays.
        let other = dir.join("pick.jpg");
        std::fs::write(&other, [0xFFu8, 0xD8, 0xFF]).unwrap();
        keep_as(&other, &dir, "MOD_LIST.jpg", || tile_clear_in(&dir, "MOD_LIST")).unwrap();
        assert!(!kept.exists() && dir.join("MOD_LIST.jpg").is_file());
        assert!(!std::fs::read_dir(&dir).unwrap().flatten().any(|e| e.file_name().to_string_lossy().starts_with(".incoming")));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn look_pictures_stay_in_their_place() {
        assert!(look_folder_of("windows").is_ok() && look_folder_of("screens").is_ok());
        assert!(look_folder_of("../x").is_err() && look_folder_of("modules").is_err());
        assert!(valid_key("kind-mod") && valid_key("win-mod-1a2b") && valid_key("MOD_LIST"));
        assert!(!valid_key("../x") && !valid_key("") && !valid_key("a b") && !valid_key(&"x".repeat(65)));
    }
}
