//! What the multiplayer test would make and where it keeps things, measured before anything is
//! made: player 2's folder (`<home>/Zomboid2`), what "Get player 2 ready" would copy or link into
//! it, the free space on its drive, and every place the test uses with its size.

use serde::Serialize;
use std::path::{Path, PathBuf};

use super::java_mods;
use super::mp_test::second_dir;
use crate::platform::is_reparse_point;
use crate::catalog::{ModCatalog, ModSource};

/// One place the test uses. `key`: `server_ini`, `server_log`, `second`, `second_mods`.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct MpPlace {
    pub key: String,
    pub path: String,
    pub exists: bool,
    /// Measured; links inside are not followed (a linked mod counts as nothing).
    pub bytes: u64,
    /// `second_mods`: folders of their own (copies) and links (mods in development).
    pub copies: usize,
    pub links: usize,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
pub struct SecondPlan {
    pub second_dir: String,
    pub exists: bool,
    /// What the folder holds now.
    pub bytes: u64,
    /// Server mods "Get player 2 ready" would copy now (missing or outdated), and their size.
    pub to_copy: Vec<String>,
    pub copy_bytes: u64,
    /// Mods in development it would link (about nothing on disk).
    pub to_link: Vec<String>,
    /// Already there and up to date.
    pub kept: Vec<String>,
    /// In the server's list but installed nowhere on this PC.
    pub missing: Vec<String>,
    /// The drive player 2's folder is (or would be) on.
    pub disk: String,
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    /// The Studio keeps this server's admin password (Windows Credential Manager): player 1 signs in as `admin`.
    pub admin_password_kept: bool,
    pub places: Vec<MpPlace>,
}

fn place(key: &str, path: &Path) -> MpPlace {
    let exists = path.exists();
    let bytes = if path.is_dir() { crate::disk_usage::size_of(path).0 } else { std::fs::metadata(path).map(|m| m.len()).unwrap_or(0) };
    let (mut copies, mut links) = (0, 0);
    if key == "second_mods" {
        for entry in std::fs::read_dir(path).into_iter().flatten().flatten() {
            if is_reparse_point(&entry.path()) {
                links += 1;
            } else if entry.path().is_dir() {
                copies += 1;
            }
        }
    }
    MpPlace { key: key.to_string(), path: path.to_string_lossy().to_string(), exists, bytes, copies, links }
}

const PLACES: [&str; 4] = ["server_ini", "server_log", "second", "second_mods"];

/// Where one place of the test is, by key.
pub fn place_path(primary: &Path, server: &str, key: &str) -> Option<PathBuf> {
    match key {
        "server_ini" => Some(primary.join("Server").join(format!("{}.ini", server))),
        "server_log" => Some(primary.join("server-console.txt")),
        "second" => Some(second_dir(primary)),
        "second_mods" => Some(second_dir(primary).join("mods")),
        _ => None,
    }
}

/// The plan for the server's mods, each with the folder the game on this PC uses (None: not installed).
pub fn plan_from(primary: &Path, server: &str, sources: &[(String, Option<PathBuf>)]) -> SecondPlan {
    let second = second_dir(primary);
    let mods_dir = second.join("mods");
    let mut plan = SecondPlan { second_dir: second.to_string_lossy().to_string(), exists: second.is_dir(), ..Default::default() };
    for (id, source) in sources {
        let Some(source) = source else {
            plan.missing.push(id.clone());
            continue;
        };
        let Some(folder) = source.file_name() else { continue };
        let dest = mods_dir.join(folder);
        let there = std::fs::symlink_metadata(&dest).is_ok();
        if is_reparse_point(source) && !source.to_string_lossy().to_ascii_lowercase().contains("workshop") {
            if there { plan.kept.push(id.clone()) } else { plan.to_link.push(id.clone()) }
            continue;
        }
        let real = std::fs::canonicalize(source).unwrap_or_else(|_| source.clone());
        let stale = there && (java_mods::marker_is_stale(&dest, &real) == Some(true) || (!is_reparse_point(&dest) && java_mods::unmarked_differs(&dest, source)));
        if there && !stale {
            plan.kept.push(id.clone());
            continue;
        }
        plan.copy_bytes += crate::disk_usage::size_of(&real).0;
        plan.to_copy.push(id.clone());
    }
    plan.disk = crate::disk_usage::disk_name(&second);
    if let Some((free, total)) = crate::save_backup::disk_space(&second) {
        plan.free_bytes = Some(free);
        plan.total_bytes = Some(total);
    }
    plan.places = PLACES.iter().filter_map(|k| place_path(primary, server, k).map(|p| place(k, &p))).collect();
    plan.bytes = plan.places[2].bytes;
    plan
}

/// The plan for `server`, its mods found as the game on this PC finds them (Zomboid/mods first).
pub fn plan(catalog: &ModCatalog, primary: &Path, server: &str) -> SecondPlan {
    let content = std::fs::read_to_string(primary.join("Server").join(format!("{}.ini", server))).unwrap_or_default();
    let sources: Vec<(String, Option<PathBuf>)> = super::mod_sync::ini_list(&content, "Mods")
        .into_iter()
        .map(|id| {
            let local = catalog.mods.iter().find(|m| m.id == id && matches!(m.source, ModSource::Local));
            let workshop = catalog.mods.iter().find(|m| m.id == id && matches!(m.source, ModSource::Workshop { .. }));
            let source = local.or(workshop).map(|m| PathBuf::from(&m.root_dir));
            (id, source)
        })
        .collect();
    plan_from(primary, server, &sources)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_plan_measures_what_would_be_copied_and_makes_nothing() {
        let base = std::env::temp_dir().join(format!("pzms-mpplan-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let primary = base.join("Zomboid");
        let src = base.join("workshop").join("A");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("big.bin"), vec![0u8; 5000]).unwrap();
        std::fs::create_dir_all(primary.join("Server")).unwrap();
        std::fs::write(primary.join("Server").join("t.ini"), "Mods=A;B\n").unwrap();
        let sources = vec![("A".to_string(), Some(src.clone())), ("B".to_string(), None)];
        let plan = plan_from(&primary, "t", &sources);
        assert_eq!(plan.to_copy, vec!["A".to_string()]);
        assert_eq!(plan.copy_bytes, 5000);
        assert_eq!(plan.missing, vec!["B".to_string()]);
        assert!(!plan.exists && !base.join("Zomboid2").exists(), "nothing is made");
        let ini = plan.places.iter().find(|p| p.key == "server_ini").unwrap();
        assert!(ini.exists && ini.bytes > 0);
        assert!(plan.places.iter().any(|p| p.key == "second" && !p.exists && p.bytes == 0));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn a_mod_already_there_is_kept_and_counted_as_a_copy() {
        let base = std::env::temp_dir().join(format!("pzms-mpplan2-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let primary = base.join("Zomboid");
        let src = base.join("workshop").join("A");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("f.txt"), "same").unwrap();
        let dest = base.join("Zomboid2").join("mods").join("A");
        std::fs::create_dir_all(&dest).unwrap();
        std::fs::write(dest.join("f.txt"), "same").unwrap();
        let plan = plan_from(&primary, "t", &[("A".to_string(), Some(src))]);
        assert_eq!(plan.kept, vec!["A".to_string()]);
        assert_eq!(plan.copy_bytes, 0);
        assert!(plan.exists && plan.bytes == 4);
        let mods = plan.places.iter().find(|p| p.key == "second_mods").unwrap();
        assert_eq!((mods.copies, mods.links), (1, 0));
        let _ = std::fs::remove_dir_all(&base);
    }
}
