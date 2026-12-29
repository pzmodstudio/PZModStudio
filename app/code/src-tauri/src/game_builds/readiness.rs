//! "Ready for the pre-release?": each active mod read with the game's own folder rules for the
//! target build (common/ + the highest version folder up to it, versionMin/versionMax, a mod left
//! out with every mod that requires it), compared with the build played now.

use crate::catalog::{build_catalog, game_load_order, Loadability, ModCatalog};
use crate::catalog::modinfo::format_game_version;
use crate::load_order::mod_info::select_mod_info_for_build;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModReadiness {
    pub mod_id: String,
    pub name: String,
    /// ships_folder: a folder for the target build (`folder`); blocked: its own versionMin/Max or
    /// no folder it can read (`version_max`, `takes_down`); taken_down: loads by itself but a mod
    /// it requires is blocked (`by`); same: no specific folder, loads what it loads now;
    /// unknown: not installed, invalid mod.info, or not loading now either (`reason`).
    pub status: String,
    pub folder: Option<String>,
    pub version_min: Option<String>,
    pub version_max: Option<String>,
    pub takes_down: Vec<String>,
    pub by: Option<String>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Readiness {
    pub from: String,
    pub to: String,
    pub mods: Vec<ModReadiness>,
    pub ships_folder: usize,
    pub blocked: usize,
    pub taken_down: usize,
    pub same: usize,
    pub unknown: usize,
    /// The active list without what the target build would leave out, in its order.
    pub loads: Vec<String>,
}

fn plain(id: &str) -> &str {
    id.trim().trim_start_matches('\\')
}

/// Every mod `id` requires, at any depth.
fn requirements(catalog: &ModCatalog, id: &str) -> HashSet<String> {
    let mut seen = HashSet::new();
    let mut todo = vec![id.to_string()];
    while let Some(next) = todo.pop() {
        if let Some(m) = catalog.get(&next) {
            for r in &m.info.require {
                let r = plain(r).to_string();
                if !r.is_empty() && seen.insert(r.clone()) {
                    todo.push(r);
                }
            }
        }
    }
    seen
}

fn folder_name(p: &Path) -> Option<String> {
    p.parent()?.file_name().map(|n| n.to_string_lossy().to_string())
}

/// Classifies `active` for build `to`, against `from`.
pub fn assess(from_cat: &ModCatalog, to_cat: &ModCatalog, active: &[String], from: u32, to: u32) -> Readiness {
    let loaded: HashSet<String> = game_load_order(to_cat, active).into_iter().collect();
    let mut out = Readiness { from: format_game_version(from), to: format_game_version(to), ..Default::default() };
    let blank = |id: &str, name: &str, status: &str| ModReadiness { mod_id: id.into(), name: name.into(), status: status.into(), folder: None, version_min: None, version_max: None, takes_down: vec![], by: None, reason: None };
    let blocked_ids: HashSet<String> = active.iter().filter_map(|e| to_cat.resolve(plain(e))).filter(|m| !matches!(m.loadability, Loadability::Loadable | Loadability::InvalidModInfo { .. })).map(|m| m.id.clone()).collect();
    for entry in active {
        let Some(m) = to_cat.resolve(plain(entry)) else {
            out.mods.push(ModReadiness { reason: Some("not_installed".into()), ..blank(plain(entry), plain(entry), "unknown") });
            continue;
        };
        let now = from_cat.get(&m.id).map(|f| f.loadability == Loadability::Loadable).unwrap_or(false);
        let mut r = blank(&m.id, &m.name, "same");
        match &m.loadability {
            Loadability::InvalidModInfo { .. } => {
                r.status = "unknown".into();
                r.reason = Some("invalid_mod_info".into());
            }
            _ if !now => {
                r.status = "unknown".into();
                r.reason = Some("off_now".into());
            }
            Loadability::OutsideVersionRange { version_min, version_max } => {
                r.status = "blocked".into();
                r.version_min = version_min.clone();
                r.version_max = version_max.clone();
            }
            Loadability::NoFolderForBuild { .. } => {
                r.status = "blocked".into();
                r.reason = Some("no_folder".into());
            }
            Loadability::Loadable if !loaded.contains(&m.id) => {
                r.status = "taken_down".into();
                r.by = requirements(to_cat, &m.id).into_iter().filter(|q| blocked_ids.contains(q) || to_cat.get(q).is_none()).min();
            }
            Loadability::Loadable => {
                let root = Path::new(&m.root_dir);
                let (a, b) = (select_mod_info_for_build(root, Some(from)), select_mod_info_for_build(root, Some(to)));
                if a != b {
                    r.status = "ships_folder".into();
                    r.folder = b.as_deref().and_then(folder_name);
                }
            }
        }
        out.mods.push(r);
    }
    let down: Vec<(String, HashSet<String>)> = out.mods.iter().filter(|r| r.status == "taken_down").map(|r| (r.mod_id.clone(), requirements(to_cat, &r.mod_id))).collect();
    for r in out.mods.iter_mut().filter(|r| r.status == "blocked") {
        r.takes_down = down.iter().filter(|(_, reqs)| reqs.contains(&r.mod_id)).map(|(id, _)| id.clone()).collect();
        r.takes_down.sort();
    }
    for r in &out.mods {
        match r.status.as_str() {
            "ships_folder" => out.ships_folder += 1,
            "blocked" => out.blocked += 1,
            "taken_down" => out.taken_down += 1,
            "same" => out.same += 1,
            _ => out.unknown += 1,
        }
    }
    out.loads = active.iter().filter(|e| to_cat.resolve(plain(e)).is_some_and(|m| loaded.contains(&m.id))).cloned().collect();
    out
}

/// The report for the mods installed on this PC.
pub fn report(workshop_dir: &str, user_zomboid_dir: &str, active: &[String], from: u32, to: u32) -> Readiness {
    let from_cat = build_catalog(workshop_dir, user_zomboid_dir, Some(from));
    let to_cat = build_catalog(workshop_dir, user_zomboid_dir, Some(to));
    assess(&from_cat, &to_cat, active, from, to)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn write_mod(dir: &Path, info: &str) {
        fs::create_dir_all(dir).unwrap();
        fs::write(dir.join("mod.info"), info).unwrap();
    }

    #[test]
    fn each_mod_is_read_with_the_target_builds_rules() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = std::env::temp_dir().join(format!("pzms_ready_{}", std::process::id()));
        let _ = fs::remove_dir_all(&t);
        let mods = t.join("Zomboid/mods");
        write_mod(&mods.join("Fishing/42.20"), "id=Fishing\nname=Better Fishing\n");
        write_mod(&mods.join("Fishing/42.23"), "id=Fishing\nname=Better Fishing\n");
        write_mod(&mods.join("Viewpoint/42"), "id=Viewpoint\nversionMax=42.22.2\n");
        write_mod(&mods.join("ViewpointStars/42"), "id=ViewpointStars\nrequire=\\Viewpoint\n");
        write_mod(&mods.join("Addon/42"), "id=Addon\nrequire=\\ViewpointStars\n");
        write_mod(&mods.join("Plain/common"), "id=Plain\n");
        write_mod(&mods.join("Old/42"), "id=Old\nversionMax=42.21\n");
        write_mod(&mods.join("Future/42.24"), "id=Future\n");
        let ws = t.join("workshop").to_string_lossy().to_string();
        let z = t.join("Zomboid").to_string_lossy().to_string();
        let active: Vec<String> = ["Fishing", "Viewpoint", "ViewpointStars", "Addon", "Plain", "Old", "Gone", "Future"].iter().map(|s| s.to_string()).collect();
        let r = report(&ws, &z, &active, 42_022, 42_023);
        let st = |id: &str| r.mods.iter().find(|m| m.mod_id == id).unwrap().clone();
        assert_eq!((st("Fishing").status.as_str(), st("Fishing").folder.as_deref()), ("ships_folder", Some("42.23")));
        let vp = st("Viewpoint");
        assert_eq!((vp.status.as_str(), vp.version_max.as_deref()), ("blocked", Some("42.22.2")));
        assert_eq!(vp.takes_down, vec!["Addon".to_string(), "ViewpointStars".to_string()]);
        assert_eq!((st("ViewpointStars").status.as_str(), st("ViewpointStars").by.as_deref()), ("taken_down", Some("Viewpoint")));
        assert_eq!(st("Addon").status, "taken_down");
        assert_eq!(st("Plain").status, "same");
        assert_eq!((st("Old").status.as_str(), st("Old").reason.as_deref()), ("unknown", Some("off_now")));
        assert_eq!((st("Gone").status.as_str(), st("Gone").reason.as_deref()), ("unknown", Some("not_installed")));
        assert_eq!((st("Future").status.as_str(), st("Future").reason.as_deref()), ("unknown", Some("off_now")));
        assert_eq!((r.ships_folder, r.blocked, r.taken_down, r.same, r.unknown), (1, 1, 2, 1, 3));
        assert_eq!(r.loads, vec!["Fishing".to_string(), "Plain".to_string()]);
        assert_eq!((r.from.as_str(), r.to.as_str()), ("42.22", "42.23"));
        let _ = fs::remove_dir_all(&t);
    }
}
