//! What freezing a build copies, before anything is made: every file of the game's folder but
//! Steam's own `steamapps` and crash logs, which ones can share their data with Steam's install
//! (NTFS hardlinks, same volume only) and which must be real copies because the game, the Studio
//! or a Java mod edits them in place.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PlannedFile {
    /// Relative to the game folder, with '/'.
    pub path: String,
    pub size: u64,
    /// May be a hardlink: a file of the game's own that nothing edits in place.
    pub linkable: bool,
    #[serde(default)]
    pub modified: Option<std::time::SystemTime>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct CopyPlan {
    pub source: String,
    pub dest: String,
    pub files: Vec<PlannedFile>,
    pub total_bytes: u64,
    /// Bytes that must be real copies whatever is chosen.
    pub copy_bytes: u64,
    pub linkable_bytes: u64,
    /// Source and destination are on the same volume: hardlinks are possible.
    pub same_volume: bool,
    pub free_bytes: Option<u64>,
    /// Links and junctions inside the game folder, not followed (their target is not the game's).
    pub skipped_links: Vec<String>,
    /// `steamapps`, crash logs.
    pub excluded: Vec<String>,
    pub has_steam_appid: bool,
}

impl CopyPlan {
    /// What the copy takes on disk: everything, or with hardlinks only the real copies.
    pub fn cost(&self, hardlinks: bool) -> u64 {
        if hardlinks && self.same_volume { self.copy_bytes } else { self.total_bytes }
    }
}

fn lower_name(p: &str) -> String {
    p.rsplit('/').next().unwrap_or(p).to_ascii_lowercase()
}

/// Left out of the copy: Steam's own folder inside the game's, and the crash/replay logs.
pub fn excluded(rel: &str) -> bool {
    let first = rel.split('/').next().unwrap_or("").to_ascii_lowercase();
    if first == "steamapps" {
        return true;
    }
    let name = lower_name(rel);
    (name.starts_with("hs_err_pid") || name.starts_with("replay_pid")) && name.ends_with(".log")
}

/// Must be a real copy: edited in place by the game, the Studio (-Xmx, Java agents) or a Java mod
/// (ZombieBuddy, loose class files), or small text the player may change.
pub fn must_copy(rel: &str) -> bool {
    let lower = rel.to_ascii_lowercase();
    let first = lower.split('/').next().unwrap_or("");
    if first == "mods" || first == "zombie" || first == "projectzomboid" && lower.contains("/zombie/") {
        return true;
    }
    let name = lower_name(rel);
    if name.contains("zombiebuddy") || name.contains("zbnative") {
        return true;
    }
    let ext = name.rsplit_once('.').map(|(_, e)| e).unwrap_or("");
    !rel.contains('/') && matches!(ext, "json" | "bat" | "sh" | "ini" | "txt" | "cfg" | "log")
        || matches!(ext, "class" | "ini")
}

/// Every file to copy from `source`, sorted; `dest` only for the volume and free space.
pub fn make_plan(source: &Path, dest: &Path) -> Result<CopyPlan, String> {
    if !crate::platform::game_launcher(source).is_file() && !source.join("projectzomboid.jar").is_file() {
        return Err(format!("not_a_game: {} does not hold the game.", source.display()));
    }
    let mut plan = CopyPlan { source: source.to_string_lossy().to_string(), dest: dest.to_string_lossy().to_string(), ..Default::default() };
    let mut walk = walkdir::WalkDir::new(source).follow_links(false).sort_by_file_name().into_iter();
    while let Some(entry) = walk.next() {
        let entry = entry.map_err(|e| e.to_string())?;
        let Ok(rel) = entry.path().strip_prefix(source) else { continue };
        let rel = rel.to_string_lossy().replace('\\', "/");
        if rel.is_empty() {
            continue;
        }
        if excluded(&rel) {
            plan.excluded.push(rel);
            if entry.file_type().is_dir() {
                walk.skip_current_dir();
            }
            continue;
        }
        if entry.path_is_symlink() || crate::platform::is_reparse_point(entry.path()) {
            plan.skipped_links.push(rel);
            if entry.file_type().is_dir() {
                walk.skip_current_dir();
            }
            continue;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        let meta = entry.metadata().map_err(|e| e.to_string())?;
        let size = meta.len();
        let modified = Some(meta.modified().map_err(|e|e.to_string())?);
        let linkable = !must_copy(&rel);
        plan.total_bytes += size;
        if linkable {
            plan.linkable_bytes += size;
        } else {
            plan.copy_bytes += size;
        }
        if rel.eq_ignore_ascii_case("steam_appid.txt") {
            plan.has_steam_appid = true;
        }
        plan.files.push(PlannedFile { path: rel, size, linkable, modified });
    }
    plan.same_volume = same_volume(source, dest);
    plan.free_bytes = crate::save_backup::disk_space(dest).map(|(free, _)| free);
    Ok(plan)
}

fn nearest_existing(p: &Path) -> Option<PathBuf> {
    let mut probe = p.to_path_buf();
    while !probe.exists() {
        probe = probe.parent()?.to_path_buf();
    }
    std::fs::canonicalize(&probe).ok()
}

/// Whether two paths are on one volume (junctions followed): only then can a hardlink join them.
pub fn same_volume(a: &Path, b: &Path) -> bool {
    let (Some(a), Some(b)) = (nearest_existing(a), nearest_existing(b)) else { return false };
    #[cfg(windows)]
    {
        use std::path::Component;
        let drive = |p: &Path| match p.components().next() {
            Some(Component::Prefix(x)) => Some(x.as_os_str().to_string_lossy().to_ascii_lowercase()),
            _ => None,
        };
        drive(&a).is_some() && drive(&a) == drive(&b)
    }
    #[cfg(not(windows))]
    {
        use std::os::unix::fs::MetadataExt;
        match (std::fs::metadata(&a), std::fs::metadata(&b)) {
            (Ok(x), Ok(y)) => x.dev() == y.dev(),
            _ => false,
        }
    }
}

/// `<library>/PZModStudio_GameBuilds`: next to the library that holds the game
/// (`<library>/steamapps/common/ProjectZomboid`), so hardlinks can work.
pub fn default_root(game_dir: &Path) -> PathBuf {
    let library = game_dir.parent().and_then(|c| c.parent()).and_then(|s| s.parent()).unwrap_or(game_dir);
    library.join("PZModStudio_GameBuilds")
}

/// Why a folder cannot take a frozen build, or None.
pub fn dest_problem(dest: &Path, game_dir: &Path, zomboid: &Path) -> Option<String> {
    if !dest.is_absolute() || dest.parent().is_none() || dest.components().count() <= 2 {
        return Some("bad_folder: Pick a full folder path, not a drive's root.".into());
    }
    let low = |p: &Path| p.to_string_lossy().replace('\\', "/").trim_end_matches('/').to_ascii_lowercase();
    let inside = |a: &Path, b: &Path| {
        let (a, b) = (low(a), low(b));
        !b.is_empty() && (a == b || a.starts_with(&format!("{}/", b)))
    };
    if inside(dest, game_dir) || inside(game_dir, dest) {
        return Some("bad_folder: Not inside the game's folder: Steam owns it.".into());
    }
    if inside(dest, zomboid) || inside(zomboid, dest) {
        return Some("bad_folder: Not inside the Zomboid folder (saves, mods, settings).".into());
    }
    if low(dest).contains("/steamapps/") {
        return Some("bad_folder: Not inside Steam's steamapps folder.".into());
    }
    if dest.exists() && std::fs::read_dir(dest).map(|mut r| r.next().is_some()).unwrap_or(true) {
        return Some("not_empty: That folder already has files: pick a new or empty one.".into());
    }
    None
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::fs;

    pub fn fixture(root: &Path) {
        for (p, text) in [
            ("ProjectZomboid64.exe", "exe"),
            ("ProjectZomboid64.json", "{\"vmArgs\":[]}"),
            ("steam_appid.txt", "108600"),
            ("projectzomboid.jar", "jarjarjar"),
            ("zbNative.dll", "dll"),
            ("ZombieBuddy.jar", "zb"),
            ("media/maps/Muldraugh/0_0.lotheader", "map data"),
            ("media/lua/client/ISUI.lua", "lua"),
            ("mods/examplemod/mod.info", "id=examplemod"),
            ("zombie/popman/Renderer.class", "class"),
            ("jre64/bin/java.exe", "java"),
            ("hs_err_pid123.log", "crash"),
            ("steamapps/workshop/content/1/x.txt", "server download"),
            ("imgui.ini", "[x]"),
        ] {
            let f = root.join(p);
            fs::create_dir_all(f.parent().unwrap()).unwrap();
            fs::write(f, text).unwrap();
        }
    }

    #[test]
    fn plan_splits_links_from_real_copies_and_leaves_steam_out() {
        let t = std::env::temp_dir().join(format!("pzms_plan_{}", std::process::id()));
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fixture(&game);
        let plan = make_plan(&game, &t.join("lib/PZModStudio_GameBuilds/42.22.2")).unwrap();
        let kind = |p: &str| plan.files.iter().find(|f| f.path == p).map(|f| f.linkable);
        assert_eq!(kind("projectzomboid.jar"), Some(true));
        assert_eq!(kind("media/maps/Muldraugh/0_0.lotheader"), Some(true));
        assert_eq!(kind("jre64/bin/java.exe"), Some(true));
        for real in ["ProjectZomboid64.json", "steam_appid.txt", "zbNative.dll", "ZombieBuddy.jar", "mods/examplemod/mod.info", "zombie/popman/Renderer.class", "imgui.ini"] {
            assert_eq!(kind(real), Some(false), "{}", real);
        }
        assert_eq!(kind("hs_err_pid123.log"), None);
        assert!(plan.files.iter().all(|f| !f.path.starts_with("steamapps")));
        assert!(plan.excluded.contains(&"steamapps".to_string()));
        assert!(plan.has_steam_appid && plan.same_volume);
        assert_eq!(plan.total_bytes, plan.copy_bytes + plan.linkable_bytes);
        assert_eq!(plan.cost(true), plan.copy_bytes);
        assert_eq!(plan.cost(false), plan.total_bytes);
        assert_eq!(default_root(&game), t.join("lib/PZModStudio_GameBuilds"));
        assert!(make_plan(&t.join("nothing"), &t).is_err());
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn a_frozen_build_never_goes_inside_the_game_or_zomboid() {
        let t = std::env::temp_dir().join(format!("pzms_dest_{}", std::process::id()));
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        let z = t.join("Zomboid");
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&z).unwrap();
        assert!(dest_problem(&game.join("copy"), &game, &z).unwrap().starts_with("bad_folder"));
        assert!(dest_problem(&z.join("b"), &game, &z).unwrap().starts_with("bad_folder"));
        assert!(dest_problem(&t.join("lib/steamapps/x"), &game, &z).is_some());
        fs::create_dir_all(t.join("full")).unwrap();
        fs::write(t.join("full/a"), "x").unwrap();
        assert!(dest_problem(&t.join("full"), &game, &z).unwrap().starts_with("not_empty"));
        assert_eq!(dest_problem(&t.join("Builds/42.22.2"), &game, &z), None);
        let _ = fs::remove_dir_all(&t);
    }
}
