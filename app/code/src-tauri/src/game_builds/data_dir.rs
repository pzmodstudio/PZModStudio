//! The pre-release's own data folder (`-cachedir`): its saves, options, logs and mod list never
//! mix with the stable ones. Its list is the active profile's without the mods the pre-release
//! would leave out; the player's own mods in `Zomboid/mods` come along (a mod in development
//! linked, the others copied); Workshop mods are read from Steam's folder as always.

use crate::catalog::{ModCatalog, ModSource};
use crate::origins::ModOrigin;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub const MARKER: &str = "PZModStudio_DataFolder.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CarryItem {
    pub mod_id: String,
    pub folder: String,
    /// link (a mod in development), copy, kept (already there), skip_compat (a compatible copy
    /// made for the stable build: the pre-release reads the Workshop original).
    pub action: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct DataDirPlan {
    pub dir: String,
    pub default_dir: String,
    pub exists: bool,
    /// Made by the Studio for this (its marker is there).
    pub prepared: bool,
    /// What the Studio's own folder takes now; 0 for any other folder, which is never measured:
    /// what making the folder takes is `copy_bytes`.
    pub size_now: u64,
    pub free_bytes: Option<u64>,
    /// The list its game loads, in order.
    pub mods: Vec<String>,
    /// Active mods left out: the target build would not load them.
    pub left_out: Vec<String>,
    pub carry: Vec<CarryItem>,
    /// What copying the carried mods takes.
    pub copy_bytes: u64,
    pub problem: Option<String>,
    /// The next best place when `dir` is refused for holding other files: a new folder inside it.
    pub instead: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
struct Marker {
    made_for: String,
    made_at: u64,
    profile: String,
    /// The first copy finished. False while it runs: a copy cut off (the app closed) leaves a
    /// folder that is the Studio's, made again, but not ready to play. A marker from before this
    /// was written says nothing: ready.
    ready: bool,
}

/// `path` with its links resolved (a junction to another drive becomes that drive's folder),
/// without the `\\?\` prefix. Parts that do not exist yet are added as given after the part that
/// does; as given when nothing of it can be resolved.
pub(crate) fn resolved(path: &Path) -> PathBuf {
    if !path.is_absolute() {
        return path.to_path_buf(); // never read against the app's working folder
    }
    let mut rest: Vec<std::ffi::OsString> = Vec::new();
    let mut probe = path.to_path_buf();
    loop {
        if let Ok(real) = std::fs::canonicalize(&probe) {
            let s = real.to_string_lossy().to_string();
            let mut out = PathBuf::from(match s.strip_prefix(r"\\?\UNC\") {
                Some(unc) => format!(r"\\{}", unc),
                None => s.strip_prefix(r"\\?\").unwrap_or(&s).to_string(),
            });
            for part in rest.iter().rev() {
                out.push(part);
            }
            return out;
        }
        match (probe.file_name().map(|n| n.to_os_string()), probe.parent().map(Path::to_path_buf)) {
            (Some(name), Some(parent)) if !parent.as_os_str().is_empty() => {
                rest.push(name);
                probe = parent;
            }
            _ => return path.to_path_buf(),
        }
    }
}

/// `<Zomboid>_prerelease` beside `zomboid` as written (no link followed).
pub fn beside(zomboid: &Path) -> PathBuf {
    let name = zomboid.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "Zomboid".into());
    zomboid.parent().map(|p| p.join(format!("{}_prerelease", name))).unwrap_or_else(|| PathBuf::from(format!("{}_prerelease", name)))
}

/// `Zomboid_prerelease` beside the player's Zomboid folder where it really is: when `Zomboid` is a
/// junction to another drive (moved there for room), the pre-release's saves go to that drive too.
/// Once the player chose a Studio folder, a new one is made in its `data` folder; one the Studio
/// already made beside Zomboid stays where it is.
pub fn default_dir(primary: &Path) -> PathBuf {
    let legacy = beside(&resolved(primary));
    match legacy.file_name().and_then(|n| crate::studio_home::data_folder(&n.to_string_lossy())) {
        Some(home) if !is_studios(&legacy) => home,
        _ => legacy,
    }
}

/// The folder when the player never chose one: a folder the Studio already made beside the link
/// itself (before the default followed links) stays; else the default.
pub fn unchosen_dir(primary: &Path) -> PathBuf {
    let old = beside(primary);
    if old.is_absolute() && is_studios(&old) {
        old
    } else {
        default_dir(primary)
    }
}

/// The folder is ready to play the pre-release with: the Studio made it and its first copy
/// finished.
pub fn is_prepared(dir: &Path) -> bool {
    std::fs::read_to_string(dir.join(MARKER)).ok().is_some_and(|t| serde_json::from_str::<serde_json::Value>(&t).ok().and_then(|v| v.get("ready").and_then(|r| r.as_bool())).unwrap_or(true))
}

/// The Studio made the folder (ready or not yet): it may be made again or brought up to date.
pub fn is_studios(dir: &Path) -> bool {
    dir.join(MARKER).is_file()
}

fn dir_size(dir: &Path) -> u64 {
    walkdir::WalkDir::new(dir).follow_links(false).into_iter().flatten().filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum()
}

fn is_empty_dir(dir: &Path) -> bool {
    std::fs::read_dir(dir).map(|mut r| r.next().is_none()).unwrap_or(false)
}

/// Why `dir` cannot be the pre-release's data folder, or None. A relative or empty path is never
/// taken: it would be read against whatever folder the app runs from.
pub fn problem(dir: &Path, primary: &Path, game_dir: &Path) -> Option<String> {
    let low = |p: &Path| p.to_string_lossy().replace('\\', "/").trim_end_matches('/').to_ascii_lowercase();
    let inside = |a: &Path, b: &Path| {
        let (a, b) = (low(a), low(b));
        !b.is_empty() && (a == b || a.starts_with(&format!("{}/", b)))
    };
    if dir.as_os_str().is_empty() || !dir.is_absolute() || dir.components().count() <= 2 {
        return Some("bad_folder: Pick a full folder path, not a drive's root.".into());
    }
    // Compared as written and with links followed: `Zomboid` may be a junction to another drive.
    let real_dir = resolved(dir);
    let clash = |b: &Path| {
        let rb = resolved(b);
        [dir, real_dir.as_path()].iter().any(|d| inside(d, b) || inside(b, d) || inside(d, &rb) || inside(&rb, d))
    };
    if clash(primary) {
        return Some("bad_folder: Not your Zomboid folder or a folder inside it: the pre-release needs its own.".into());
    }
    if clash(game_dir) {
        return Some("bad_folder: Not inside the game's folder.".into());
    }
    if dir.exists() && !dir.is_dir() {
        return Some("bad_folder: That is a file, not a folder.".into());
    }
    if dir.exists() && !is_studios(dir) && !is_empty_dir(dir) {
        return Some("data_not_empty: That folder already holds other files; the pre-release's folder must hold only its own. Pick a new or empty one.".into());
    }
    None
}

/// For a folder refused for holding other files: a new `Zomboid_prerelease` inside it (numbered
/// when taken) that can be used, if any.
pub fn instead_of(dir: &Path, primary: &Path, game_dir: &Path) -> Option<PathBuf> {
    let name = beside(primary).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "Zomboid_prerelease".into());
    (1..20).map(|n| if n == 1 { dir.join(&name) } else { dir.join(format!("{} ({})", name, n)) }).find(|c| problem(c, primary, game_dir).is_none())
}

/// What making (or bringing up to date) the folder would do.
pub fn plan(catalog: &ModCatalog, primary: &Path, dir: &Path, game_dir: &Path, list: &[String], left_out: &[String]) -> DataDirPlan {
    let origins = crate::origins::load(primary);
    let problem = problem(dir, primary, game_dir);
    // Only an absolute path is looked at on disk: a relative one would be read against the
    // folder the app runs from.
    let real = dir.is_absolute();
    let prepared = real && is_prepared(dir);
    let instead = match problem.as_deref() {
        Some(p) if p.starts_with("data_not_empty") => instead_of(dir, primary, game_dir).map(|d| d.to_string_lossy().to_string()),
        _ => None,
    };
    let mut p = DataDirPlan {
        dir: dir.to_string_lossy().to_string(),
        default_dir: default_dir(primary).to_string_lossy().to_string(),
        exists: real && dir.exists(),
        prepared,
        // Only the Studio's own folder is measured; another folder's size says nothing about this.
        size_now: if prepared { dir_size(dir) } else { 0 },
        free_bytes: if real { crate::save_backup::disk_space(dir).map(|(f, _)| f) } else { None },
        mods: list.to_vec(),
        left_out: left_out.to_vec(),
        problem,
        instead,
        ..Default::default()
    };
    for id in list {
        let Some(m) = catalog.resolve(id.trim_start_matches('\\')).filter(|m| m.source == ModSource::Local) else { continue };
        let root = Path::new(&m.root_dir);
        let folder = root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        if folder.is_empty() {
            continue;
        }
        let compat = matches!(origins.get(&folder).map(|o| &o.origin), Some(ModOrigin::Compat { .. }));
        let action = if prepared && std::fs::symlink_metadata(dir.join("mods").join(&folder)).is_ok() {
            "kept"
        } else if compat {
            "skip_compat"
        } else if m.in_development {
            "link"
        } else {
            "copy"
        };
        let bytes = if action == "copy" { dir_size(root) } else { 0 };
        p.copy_bytes += bytes;
        p.carry.push(CarryItem { mod_id: m.id.clone(), folder, action: action.into(), bytes });
    }
    p
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Makes the folder or brings it up to date: options.ini the first time, the list, the carried mods.
pub fn create(catalog: &ModCatalog, primary: &Path, plan: &DataDirPlan, profile: &str) -> Result<Vec<String>, String> {
    if let Some(p) = &plan.problem {
        return Err(p.clone());
    }
    let dir = Path::new(&plan.dir);
    let mods_dir = dir.join("mods");
    std::fs::create_dir_all(&mods_dir).map_err(|e| format!("Cannot make {}: {}", mods_dir.display(), e))?;
    // The folder is marked the Studio's first, ready only once everything is in: a copy cut off
    // halfway is not taken for a folder to play with (one already ready stays ready while it is
    // brought up to date: what is missing is copied the next time).
    let mut marker = Marker { made_for: "pre-release".into(), made_at: now(), profile: profile.into(), ready: is_prepared(dir) };
    let write_marker = |m: &Marker| std::fs::write(dir.join(MARKER), serde_json::to_string_pretty(m).unwrap_or_default()).map_err(|e| e.to_string());
    write_marker(&marker)?;
    if !dir.join("options.ini").exists() && primary.join("options.ini").is_file() {
        std::fs::copy(primary.join("options.ini"), dir.join("options.ini")).map_err(|e| e.to_string())?;
    }
    let text = crate::load_order::ini_parser::build_default_txt(&plan.mods, &[]);
    let reset = mods_dir.join("reset-mods-42_00.txt");
    if !reset.exists() {
        std::fs::write(reset, b"").map_err(|e| e.to_string())?;
    }
    crate::load_order::ini_parser::atomic_write(mods_dir.join("default.txt"), text).map_err(|e| e.to_string())?;
    let mut done = Vec::new();
    for c in &plan.carry {
        let Some(m) = catalog.resolve(&c.mod_id) else { continue };
        if let Some(job) = crate::jobs::current().filter(|_| c.action == "copy" || c.action == "link") {
            job.step(done.len() as u64, &m.name);
        }
        let dest = mods_dir.join(&c.folder);
        match c.action.as_str() {
            "link" => {
                let target = std::fs::canonicalize(&m.root_dir).map_err(|e| format!("Cannot follow {}: {}", m.root_dir, e))?;
                crate::platform::link_dir(&dest, &target).map_err(|e| format!("Could not link {}: {}", dest.display(), e))?;
            }
            "copy" => {
                let source = std::fs::canonicalize(&m.root_dir).unwrap_or_else(|_| PathBuf::from(&m.root_dir));
                let copy = crate::server_manager::java_mods::WorkshopCopy {
                    id: m.id.clone(),
                    name: m.name.clone(),
                    source: source.to_string_lossy().to_string(),
                    folder: c.folder.clone(),
                    workshop_id: String::new(),
                    need: crate::server_manager::java_mods::CopyNeed::Missing,
                    required_by: vec![],
                };
                crate::server_manager::java_mods::copy_into_mods(dir, &[copy])?;
            }
            _ => continue,
        }
        done.push(c.mod_id.clone());
    }
    marker.ready = true;
    write_marker(&marker)?;
    Ok(done)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn the_folder_gets_its_own_list_and_the_players_local_mods() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = std::env::temp_dir().join(format!("pzms_datadir_{}", std::process::id()));
        let _ = fs::remove_dir_all(&t);
        let primary = t.join("Zomboid");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fs::create_dir_all(&game).unwrap();
        for (folder, id) in [("MyTweaks", "MyTweaks"), ("DevMod", "DevMod"), ("FixedCopy", "FixedCopy")] {
            fs::create_dir_all(primary.join("mods").join(folder).join("42")).unwrap();
            fs::write(primary.join("mods").join(folder).join("42/mod.info"), format!("id={}\n", id)).unwrap();
        }
        fs::write(primary.join("options.ini"), "fullscreen=false").unwrap();
        crate::origins::record(&primary, &["FixedCopy".to_string()], &ModOrigin::Compat { workshop_id: Some("1".into()), source_dir: "x".into(), changes: vec![] }).unwrap();
        let mut cat = crate::catalog::build_catalog(&t.join("ws").to_string_lossy(), &primary.to_string_lossy(), Some(42_022));
        for m in cat.mods.iter_mut().filter(|m| m.id == "DevMod") {
            m.in_development = true;
        }
        let dir = default_dir(&primary);
        assert_eq!(dir, resolved(&t).join("Zomboid_prerelease"));
        let list: Vec<String> = ["MyTweaks", "DevMod", "FixedCopy", "WorkshopMod"].iter().map(|s| s.to_string()).collect();
        let p = plan(&cat, &primary, &dir, &game, &list, &["Viewpoint".to_string()]);
        let act = |id: &str| p.carry.iter().find(|c| c.mod_id == id).map(|c| c.action.clone());
        assert_eq!(act("MyTweaks").as_deref(), Some("copy"));
        assert_eq!(act("DevMod").as_deref(), Some("link"));
        assert_eq!(act("FixedCopy").as_deref(), Some("skip_compat"));
        assert_eq!(act("WorkshopMod"), None);
        assert!(p.copy_bytes > 0 && p.problem.is_none() && !p.prepared);

        // A first copy cut off: the folder is the Studio's (made again), not ready to play.
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(MARKER), r#"{"made_for":"pre-release","made_at":1,"profile":"Main","ready":false}"#).unwrap();
        fs::write(dir.join("half.txt"), "x").unwrap();
        assert!(!is_prepared(&dir) && is_studios(&dir));
        assert!(problem(&dir, &primary, &game).is_none(), "a half-made folder of the Studio's can be made again");
        let p = plan(&cat, &primary, &dir, &game, &list, &["Viewpoint".to_string()]);
        create(&cat, &primary, &p, "Main").unwrap();
        assert!(is_prepared(&dir));
        assert_eq!(fs::read_to_string(dir.join("options.ini")).unwrap(), "fullscreen=false");
        assert!(dir.join("mods/reset-mods-42_00.txt").is_file());
        let listed = crate::load_order::ini_parser::try_parse_default_txt(&dir.join("mods/default.txt")).unwrap();
        assert_eq!(listed, list);
        assert!(dir.join("mods/MyTweaks/42/mod.info").is_file());
        assert!(dir.join("mods/DevMod/42/mod.info").is_file(), "linked");
        assert!(!dir.join("mods/FixedCopy").exists());
        // Run again: what is there is kept, and the folder is still its own.
        let again = plan(&cat, &primary, &dir, &game, &list, &[]);
        assert_eq!(again.problem, None);
        assert_eq!(again.carry.iter().find(|c| c.mod_id == "MyTweaks").unwrap().action, "kept");
        assert!(problem(&primary.join("sub"), &primary, &game).is_some());
        fs::create_dir_all(t.join("other")).unwrap();
        fs::write(t.join("other/x"), "1").unwrap();
        assert!(problem(&t.join("other"), &primary, &game).unwrap().starts_with("data_not_empty"));
        if dir.join("mods/DevMod").exists() {
            let _ = fs::remove_dir(dir.join("mods/DevMod"));
        }
        let _ = fs::remove_dir_all(&t);
    }

    fn place(name: &str) -> (PathBuf, PathBuf, PathBuf) {
        let t = resolved(&std::env::temp_dir()).join(format!("pzms_datadir_{}_{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&t);
        let primary = t.join("Zomboid");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fs::create_dir_all(primary.join("mods")).unwrap();
        fs::create_dir_all(&game).unwrap();
        (t, primary, game)
    }

    #[test]
    fn a_relative_or_empty_path_is_never_a_data_folder() {
        let (t, primary, game) = place("relative");
        for bad in ["", ".", "Zomboid_prerelease", "../x"] {
            assert!(problem(Path::new(bad), &primary, &game).unwrap().starts_with("bad_folder"), "{:?}", bad);
        }
        // Not looked at on disk either: the app's working folder is never measured as the plan's.
        let cat = crate::catalog::ModCatalog::default();
        let p = plan(&cat, &primary, Path::new("."), &game, &[], &[]);
        assert!(!p.exists && !p.prepared && p.size_now == 0 && p.free_bytes.is_none() && p.instead.is_none());
        assert!(p.problem.unwrap().starts_with("bad_folder"));
        // A relative folder in the settings falls back to the default.
        let cfg = super::super::BuildsConfig { prerelease_dir: "Zomboid_prerelease".into(), ..Default::default() };
        assert_eq!(super::super::prerelease_dir(&cfg, &primary), default_dir(&primary));
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn a_folder_with_other_files_is_refused_unmeasured_and_a_new_one_inside_is_offered() {
        let (t, primary, game) = place("busy");
        let busy = t.join("Projects");
        fs::create_dir_all(busy.join("src")).unwrap();
        fs::write(busy.join("src/big.bin"), vec![0u8; 4096]).unwrap();
        let cat = crate::catalog::ModCatalog::default();
        let p = plan(&cat, &primary, &busy, &game, &[], &[]);
        assert!(p.problem.as_deref().unwrap().starts_with("data_not_empty"));
        assert_eq!(p.size_now, 0, "another folder's size is not what making this one takes");
        assert!(p.exists && !p.prepared);
        assert_eq!(p.instead.as_deref(), Some(busy.join("Zomboid_prerelease").to_string_lossy().as_ref()));
        // Taken too: the next number.
        fs::create_dir_all(busy.join("Zomboid_prerelease")).unwrap();
        fs::write(busy.join("Zomboid_prerelease/x"), "1").unwrap();
        assert_eq!(instead_of(&busy, &primary, &game), Some(busy.join("Zomboid_prerelease (2)")));
        // An empty folder is taken as it is; the Studio's own folder is measured.
        let empty = t.join("Empty");
        fs::create_dir_all(&empty).unwrap();
        assert_eq!(problem(&empty, &primary, &game), None);
        fs::write(empty.join(MARKER), "{}").unwrap();
        let own = plan(&cat, &primary, &empty, &game, &[], &[]);
        assert!(own.prepared && own.problem.is_none() && own.size_now > 0);
        // A file is not a folder.
        assert!(problem(&busy.join("src/big.bin"), &primary, &game).unwrap().starts_with("bad_folder"));
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn the_default_follows_a_junction_and_a_folder_made_beside_the_link_stays() {
        let (t, real, game) = place("junction");
        let home = t.join("home");
        fs::create_dir_all(&home).unwrap();
        let link = home.join("Zomboid");
        if crate::platform::link_dir(&link, &real).is_err() {
            let _ = fs::remove_dir_all(&t);
            return; // links not allowed here
        }
        // Zomboid moved to another place for room: the pre-release's saves go there too.
        assert_eq!(default_dir(&link), t.join("Zomboid_prerelease"));
        assert_eq!(unchosen_dir(&link), t.join("Zomboid_prerelease"));
        // Inside the real Zomboid folder, reached through the link or not, is refused.
        assert!(problem(&real.join("sub"), &link, &game).unwrap().starts_with("bad_folder"));
        assert!(problem(&link.join("sub"), &real, &game).unwrap().starts_with("bad_folder"));
        // A folder the Studio made beside the link before stays the one used.
        let old = home.join("Zomboid_prerelease");
        fs::create_dir_all(&old).unwrap();
        fs::write(old.join(MARKER), "{}").unwrap();
        assert_eq!(unchosen_dir(&link), old);
        let cfg = super::super::BuildsConfig::default();
        assert_eq!(super::super::prerelease_dir(&cfg, &link), old);
        let _ = fs::remove_dir(&link);
        let _ = fs::remove_dir_all(&t);
    }
}
