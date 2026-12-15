//! What a check reads from one Workshop mod, kept on disk until Steam updates the mod, so the
//! first check after the Studio starts does not read every file again. Read on a PC short of free
//! memory (the game and a server open), Windows had dropped the files from its cache and a first
//! check took one to five minutes on a 390-mod list; kept here, it is a file per mod.
//!
//! `Zomboid/PZModStudio_Cache/mods/<kind>/<hash>.json`, the key holding the mod's folder, Steam's
//! install time and size, the game build and whatever else the reading depends on. Only Workshop
//! mods (a local mod can change any time without a new install time). A cache that cannot be read
//! or written is ignored: the mod is read as before.
//!
//! Saving a mod's reading takes out the files of its earlier install (Steam updated it), and the
//! first save of a session in a folder drops files not used for two months (other game builds,
//! mods long gone), so the folder holds about one reading per mod and kind.

use crate::studio_home::StudioJoin;
use serde::{de::DeserializeOwned, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// A kept file not used for this long goes (a game build or a list long gone).
const UNUSED_DAYS: u64 = 60;

/// Bump when what is kept changes shape or meaning: every older file is then not read.
const VERSION: u32 = 1;

fn dir(kind: &str) -> Option<PathBuf> {
    if cfg!(test) {
        return None; // never the PC's own Zomboid folder from a test
    }
    let paths = crate::vfs::studio_paths();
    let z = crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next()?;
    Some(z.studio("PZModStudio_Cache/mods").join(kind))
}

fn file(kind: &str, key: &str) -> Option<PathBuf> {
    Some(dir(kind)?.join(file_name(key)))
}

fn file_name(key: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    (VERSION, key).hash(&mut h);
    format!("{:016x}.json", h.finish())
}

/// A key's mod folder and its install (Steam's install time and size): `root|time|size|extra`.
fn folder_and_install(key: &str) -> (String, String) {
    let parts: Vec<&str> = key.splitn(4, '|').collect();
    (parts.first().unwrap_or(&"").to_string(), parts.get(1..3).map(|p| p.join("|")).unwrap_or_default())
}

/// The key a kept file says it holds, read from its head only.
fn key_of(path: &Path) -> Option<String> {
    use std::io::Read;
    let mut head = vec![0u8; 4096];
    let n = std::fs::File::open(path).ok()?.read(&mut head).ok()?;
    let text = String::from_utf8_lossy(&head[..n]);
    let rest = text.strip_prefix("{\"key\":")?;
    serde_json::Deserializer::from_str(rest).into_iter::<String>().next()?.ok()
}

/// Each cache folder's files, read once a session: file name -> (mod folder, install).
type Index = std::collections::HashMap<PathBuf, std::collections::HashMap<String, (String, String)>>;
static INDEX: Mutex<Option<Index>> = Mutex::new(None);

/// Takes out of `dir` what `key` makes old: the same mod's files from an earlier install (Steam
/// updated it since). The first time a session meets the folder, its files are read once (only
/// their heads) and any not used for [`UNUSED_DAYS`] goes.
fn tidy(dir: &Path, key: &str) {
    let Ok(mut guard) = INDEX.lock() else { return };
    let index = guard.get_or_insert_with(Index::new);
    let files = index.entry(dir.to_path_buf()).or_insert_with(|| {
        let mut files = std::collections::HashMap::new();
        for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let path = e.path();
            if path.extension().is_none_or(|x| x != "json") {
                continue;
            }
            let unused = e.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|d| d.as_secs() > UNUSED_DAYS * 86_400);
            match key_of(&path) {
                Some(k) if !unused => {
                    files.insert(e.file_name().to_string_lossy().to_string(), folder_and_install(&k));
                }
                _ => {
                    let _ = std::fs::remove_file(&path);
                }
            }
        }
        files
    });
    let (root, install) = folder_and_install(key);
    let old: Vec<String> = files.iter().filter(|(_, (r, i))| *r == root && *i != install).map(|(name, _)| name.clone()).collect();
    for name in old {
        let _ = std::fs::remove_file(dir.join(&name));
        files.remove(&name);
    }
    files.insert(file_name(key), (root, install));
}

/// Marks a kept file as used now (the sweep of unused ones goes by it).
fn touch(path: &Path) {
    if let Ok(f) = std::fs::File::options().append(true).open(path) {
        let _ = f.set_modified(std::time::SystemTime::now());
    }
}

#[derive(serde::Deserialize)]
struct Kept<T> {
    key: String,
    value: T,
}

#[derive(Serialize)]
struct KeptRef<'a, T> {
    key: &'a str,
    value: &'a T,
}

pub fn load<T: DeserializeOwned>(kind: &str, key: &str) -> Option<T> {
    load_at(&file(kind, key)?, key)
}

fn load_at<T: DeserializeOwned>(path: &Path, key: &str) -> Option<T> {
    let text = std::fs::read_to_string(path).ok()?;
    let kept: Kept<T> = serde_json::from_str(&text).ok()?;
    // The hash names the file; the key inside says it is really this mod's.
    (kept.key == key).then(|| {
        touch(path);
        kept.value
    })
}

pub fn save<T: Serialize>(kind: &str, key: &str, value: &T) {
    if let Some(dir) = dir(kind) {
        save_at(&dir, key, value);
    }
}

fn save_at<T: Serialize>(dir: &Path, key: &str, value: &T) {
    let _ = std::fs::create_dir_all(dir);
    if let Ok(text) = serde_json::to_string(&KeptRef { key, value }) {
        let _ = crate::load_order::ini_parser::atomic_write(dir.join(file_name(key)), text);
    }
    tidy(dir, key);
}

/// The key of a Workshop mod as installed: folder, Steam's install time and size, and the rest.
pub fn workshop_key(m: &crate::catalog::CatalogMod, extra: &str) -> Option<String> {
    let s = m.workshop_state.as_ref()?;
    Some(format!("{}|{}|{:?}|{}", m.root_dir, s.installed_time?, s.size, extra))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_updated_mod_s_old_files_go_and_the_others_stay() {
        let dir = std::env::temp_dir().join(format!("pzms-modcache-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let a_old = "C:/ws/111/mods/A|100|Some(5)|scripts Some(42022)";
        let a_en = "C:/ws/111/mods/A|100|Some(5)|translations EN";
        let b = "C:/ws/222/mods/B|100|Some(5)|scripts Some(42022)";
        save_at(&dir, a_old, &vec![1u32]);
        save_at(&dir, a_en, &vec![2u32]);
        save_at(&dir, b, &vec![3u32]);
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 3, "another reading of the same install stays");
        assert_eq!(key_of(&dir.join(file_name(a_old))).as_deref(), Some(a_old));
        assert_eq!(load_at::<Vec<u32>>(&dir.join(file_name(b)), b), Some(vec![3]));
        // Steam updated A: its files of the earlier install go, B's stay.
        let a_new = "C:/ws/111/mods/A|200|Some(6)|scripts Some(42022)";
        save_at(&dir, a_new, &vec![4u32]);
        let mut left: Vec<String> = std::fs::read_dir(&dir).unwrap().flatten().filter_map(|e| key_of(&e.path())).collect();
        left.sort();
        assert_eq!(left, vec![a_new.to_string(), b.to_string()]);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
