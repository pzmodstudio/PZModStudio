//! The player's own pictures for the app: the background, a module tile's, a module screen's and
//! a window's. Copied into the Studio's media folder (`media.rs`: `backgrounds`,
//! `pictures/modules`, `pictures/screens`, `pictures/windows`); each place ("slot") points at its
//! file there. The webview cannot open files on disk, so a picture travels as a `data:` URL.
//!
//! Until a picture moved out of the old `%APPDATA%/PZModStudio/appearance` folder could be moved,
//! it is still read (and cleared) there.

use std::path::{Path, PathBuf};

use crate::media;

pub mod commands;

const STEM: &str = "background";

fn legacy() -> Option<PathBuf> {
    #[cfg(test)]
    {
        Some(media::test_home().join("appearance"))
    }
    #[cfg(not(test))]
    {
        crate::studio_home::settings_path("appearance")
    }
}

/// The old folder's picture named `stem` in `sub` (none for the background).
fn legacy_file(sub: Option<&str>, stem: &str) -> Option<PathBuf> {
    let dir = match sub {
        Some(s) => legacy()?.join(s),
        None => legacy()?,
    };
    std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| p.file_stem().and_then(|s| s.to_str()) == Some(stem) && crate::images::media_type(p).is_some())
}

fn drop_legacy(sub: Option<&str>, stem: &str) {
    while let Some(p) = legacy_file(sub, stem) {
        if std::fs::remove_file(&p).is_err() {
            break;
        }
    }
}

fn slot_data_url(root: &Path, slot: &str, sub: Option<&str>, stem: &str) -> Result<Option<String>, String> {
    match media::slot_file(root, slot).or_else(|| legacy_file(sub, stem)) {
        Some(p) => media::data_url_of(&p).map(Some),
        None => Ok(None),
    }
}

/// Copies `source` into `kind` and points `slot` at it; returns the kept file's name.
fn set_slot_from(kind: &str, slot: &str, source: &str) -> Result<String, String> {
    let root = media::root()?;
    let name = media::copy_in(&root, kind, Path::new(source))?;
    media::set_slot(&root, slot, kind, Some(&name))?;
    Ok(name)
}

/// Copies the chosen picture into the media folder's `backgrounds` and returns it.
pub fn set(source: &str) -> Result<String, String> {
    let name = set_slot_from("backgrounds", STEM, source)?;
    drop_legacy(None, STEM);
    media::data_url_of(&media::kind_dir(&media::root()?, "backgrounds")?.join(name))
}

/// The background picture, if there is one.
pub fn get() -> Result<Option<String>, String> {
    slot_data_url(&media::root()?, STEM, None, STEM)
}

/// Back to no background picture (the copy stays in the media folder for reuse).
pub fn clear() -> Result<(), String> {
    media::set_slot(&media::root()?, STEM, "backgrounds", None)?;
    drop_legacy(None, STEM);
    Ok(())
}

fn valid_module(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.bytes().all(|b| b.is_ascii_uppercase() || b == b'_')
}

/// Where the tile pictures are copied, said to the player before a pick.
pub fn tiles_folder_path() -> Result<String, String> {
    Ok(media::kind_dir(&media::root()?, "modules")?.to_string_lossy().to_string())
}

/// Copies the picture for module `id`; returns the file name kept.
pub fn tile_set(id: &str, source: &str) -> Result<String, String> {
    if !valid_module(id) {
        return Err("Not a module of the app.".into());
    }
    let name = set_slot_from("modules", &format!("modules/{id}"), source)?;
    drop_legacy(Some("modules"), id);
    Ok(name)
}

/// Module `id`'s picture as a data URL, if it has one.
pub fn tile_get(id: &str) -> Result<Option<String>, String> {
    if !valid_module(id) {
        return Ok(None);
    }
    slot_data_url(&media::root()?, &format!("modules/{id}"), Some("modules"), id)
}

pub fn tile_clear(id: &str) -> Result<(), String> {
    if valid_module(id) {
        media::set_slot(&media::root()?, &format!("modules/{id}"), "modules", None)?;
        drop_legacy(Some("modules"), id);
    }
    Ok(())
}

/// A window's or a module screen's own picture: the media folder's `pictures/windows` or
/// `pictures/screens`, the slot named after its key (`kind-mod`, `MOD_LIST`).
fn look_kind(place: &str) -> Result<&'static str, String> {
    match place {
        "windows" => Ok("windows"),
        "screens" => Ok("screens"),
        _ => Err("Not a place for pictures of the app.".into()),
    }
}

fn valid_key(key: &str) -> bool {
    !key.is_empty() && key.len() <= 64 && key.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

/// Where the pictures of `place` are copied, said to the player before a pick.
pub fn look_folder(place: &str) -> Result<String, String> {
    Ok(media::kind_dir(&media::root()?, look_kind(place)?)?.to_string_lossy().to_string())
}

/// Copies the picture for `key`; returns the file name kept.
pub fn look_set(place: &str, key: &str, source: &str) -> Result<String, String> {
    let kind = look_kind(place)?;
    if !valid_key(key) {
        return Err("Not a name the app gives its pictures.".into());
    }
    let name = set_slot_from(kind, &format!("{kind}/{key}"), source)?;
    drop_legacy(Some(kind), key);
    Ok(name)
}

pub fn look_get(place: &str, key: &str) -> Result<Option<String>, String> {
    let kind = look_kind(place)?;
    if !valid_key(key) {
        return Ok(None);
    }
    slot_data_url(&media::root()?, &format!("{kind}/{key}"), Some(kind), key)
}

pub fn look_clear(place: &str, key: &str) -> Result<(), String> {
    let kind = look_kind(place)?;
    if valid_key(key) {
        media::set_slot(&media::root()?, &format!("{kind}/{key}"), kind, None)?;
        drop_legacy(Some(kind), key);
    }
    Ok(())
}

/// The player's own sound for an interface sound kind (`hover`, `click`...): WAV, OGG or MP3 up to
/// 1 MB, copied into the media folder's `sounds`; returns the kept file's name.
pub fn sound_set(kind: &str, source: &str) -> Result<String, String> {
    if !media::SOUND_SLOTS.contains(&kind) {
        return Err("Not an interface sound of the app.".into());
    }
    set_slot_from("sounds", &format!("sounds/{kind}"), source)
}

/// Back to the Studio's own sound for `kind` (the file stays for reuse).
pub fn sound_clear(kind: &str) -> Result<(), String> {
    if media::SOUND_SLOTS.contains(&kind) {
        media::set_slot(&media::root()?, &format!("sounds/{kind}"), "sounds", None)?;
    }
    Ok(())
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
pub struct OwnSound {
    pub kind: String,
    pub name: String,
    pub data_url: String,
}

/// The player's own interface sounds, one per kind that has one.
pub fn sounds() -> Result<Vec<OwnSound>, String> {
    let root = media::root()?;
    Ok(media::SOUND_SLOTS
        .iter()
        .filter_map(|k| {
            let p = media::slot_file(&root, &format!("sounds/{k}"))?;
            Some(OwnSound { kind: (*k).into(), name: p.file_name()?.to_string_lossy().to_string(), data_url: media::data_url_of(&p).ok()? })
        })
        .collect())
}

/// A font the player added for the app's text: kept in the media folder's `fonts` (WOFF2, TTF or
/// OTF up to 2 MB), its slot `fonts/<name>` marking it in use until the player takes it out.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
pub struct OwnFont {
    /// The kept file's name (`<hash>.<ext>`), what a text kind's `file:<name>` points at.
    pub name: String,
    /// The name of the file the player picked, shown in the list.
    pub original: String,
    pub data_url: String,
}

fn own_font(root: &Path, f: &media::MediaFile) -> Option<OwnFont> {
    let data_url = media::data_url(root, "fonts", &f.name).ok()?;
    Some(OwnFont { name: f.name.clone(), original: f.original.clone(), data_url })
}

/// Copies the chosen font into the media folder (the picked file is only read) and returns it.
pub fn font_add(source: &str) -> Result<OwnFont, String> {
    let root = media::root()?;
    let name = media::copy_in(&root, "fonts", Path::new(source))?;
    media::set_slot(&root, &format!("fonts/{name}"), "fonts", Some(&name))?;
    let list = media::list(&root, "fonts")?;
    let f = list.iter().find(|f| f.name == name).ok_or("The font was not kept.")?;
    own_font(&root, f).ok_or_else(|| "The font could not be read back.".to_string())
}

/// The font is no longer offered (the file stays in the media folder, to remove or reuse there).
pub fn font_remove(name: &str) -> Result<(), String> {
    if !media::valid_name(name) {
        return Err("Not a file of the media folder.".into());
    }
    media::set_slot(&media::root()?, &format!("fonts/{name}"), "fonts", None)
}

/// The fonts the player added and still offers, newest first.
pub fn fonts() -> Result<Vec<OwnFont>, String> {
    let root = media::root()?;
    Ok(media::list(&root, "fonts")?.iter().filter(|f| f.used_by.iter().any(|u| u == &format!("fonts/{}", f.name))).filter_map(|f| own_font(&root, f)).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 1, 2];
    const JPG: &[u8] = &[0xFF, 0xD8, 0xFF, 7];

    #[test]
    fn pictures_go_to_the_media_folder_and_stay_for_reuse() {
        let home = media::test_home();
        let _ = std::fs::remove_dir_all(&home);
        std::fs::create_dir_all(&home).unwrap();
        let pick = home.join("pick.png");
        std::fs::write(&pick, PNG).unwrap();
        assert!(set(pick.to_str().unwrap()).unwrap().starts_with("data:image/png;base64,"));
        assert!(get().unwrap().is_some());
        assert_eq!(std::fs::read(&pick).unwrap(), PNG, "the picked file is untouched");
        clear().unwrap();
        assert!(get().unwrap().is_none());
        assert_eq!(media::list(&media::root().unwrap(), "backgrounds").unwrap().len(), 1, "kept for reuse");

        let name = tile_set("MOD_LIST", pick.to_str().unwrap()).unwrap();
        assert!(tile_get("MOD_LIST").unwrap().is_some() && tile_get("MAPS").unwrap().is_none());
        assert!(tile_set("../x", pick.to_str().unwrap()).is_err());
        // A window starting from another's picture: the same file, its own slot.
        let jpg = home.join("w.jpg");
        std::fs::write(&jpg, JPG).unwrap();
        let w = look_set("windows", "kind-mod", jpg.to_str().unwrap()).unwrap();
        let kept = Path::new(&look_folder("windows").unwrap()).join(&w);
        assert_eq!(look_set("windows", "win-mod-1", kept.to_str().unwrap()).unwrap(), w);
        look_clear("windows", "kind-mod").unwrap();
        assert!(look_get("windows", "kind-mod").unwrap().is_none() && look_get("windows", "win-mod-1").unwrap().is_some());
        assert!(look_set("modules", "x", jpg.to_str().unwrap()).is_err() && look_set("windows", "a b", jpg.to_str().unwrap()).is_err());
        assert!(Path::new(&tiles_folder_path().unwrap()).join(name).is_file());
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn an_own_sound_per_kind_and_back_to_the_studio_s() {
        let home = media::test_home();
        let _ = std::fs::remove_dir_all(&home);
        std::fs::create_dir_all(&home).unwrap();
        let wav = home.join("tick.wav");
        std::fs::write(&wav, b"RIFF\x24\0\0\0WAVEfmt ").unwrap();
        let png = home.join("p.png");
        std::fs::write(&png, PNG).unwrap();
        sound_set("click", wav.to_str().unwrap()).unwrap();
        assert!(sound_set("boom", wav.to_str().unwrap()).is_err());
        assert!(sound_set("hover", png.to_str().unwrap()).is_err());
        let s = sounds().unwrap();
        assert_eq!(s.len(), 1);
        assert!(s[0].kind == "click" && s[0].data_url.starts_with("data:audio/wav;base64,"));
        sound_clear("click").unwrap();
        assert!(sounds().unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn an_old_picture_that_could_not_move_is_still_read_and_cleared() {
        let home = media::test_home();
        let _ = std::fs::remove_dir_all(&home);
        std::fs::create_dir_all(home.join("appearance/screens")).unwrap();
        std::fs::write(home.join("appearance/screens/SAVES.png"), PNG).unwrap();
        assert!(look_get("screens", "SAVES").unwrap().is_some());
        look_clear("screens", "SAVES").unwrap();
        assert!(look_get("screens", "SAVES").unwrap().is_none());
        assert!(!home.join("appearance/screens/SAVES.png").exists());
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn an_own_font_is_kept_offered_and_taken_out_without_losing_the_file() {
        let home = media::test_home();
        let _ = std::fs::remove_dir_all(&home);
        std::fs::create_dir_all(&home).unwrap();
        let pick = home.join("Readable Sans.woff2");
        std::fs::write(&pick, b"wOF2\0\x01\0\0glyphs").unwrap();
        let f = font_add(pick.to_str().unwrap()).unwrap();
        assert!(f.name.ends_with(".woff2") && f.original == "Readable Sans.woff2");
        assert!(f.data_url.starts_with("data:font/woff2;base64,"));
        assert_eq!(std::fs::read(&pick).unwrap(), b"wOF2\0\x01\0\0glyphs", "the picked file is untouched");
        assert_eq!(fonts().unwrap(), vec![f.clone()]);
        let png = home.join("p.png");
        std::fs::write(&png, PNG).unwrap();
        assert!(font_add(png.to_str().unwrap()).is_err());
        assert!(font_remove("../x").is_err());
        font_remove(&f.name).unwrap();
        assert!(fonts().unwrap().is_empty());
        assert_eq!(media::list(&media::root().unwrap(), "fonts").unwrap().len(), 1, "kept for reuse");
        let _ = std::fs::remove_dir_all(&home);
    }
}
