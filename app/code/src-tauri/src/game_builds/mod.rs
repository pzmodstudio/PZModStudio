//! Stable and pre-release side by side. The Studio keeps a frozen copy of a build Steam had
//! installed (`<library>/PZModStudio_GameBuilds/<version>`), so Steam's install can move to the
//! pre-release; each build runs with its own data folder (the stable the Zomboid folder, the
//! pre-release its own `-cachedir`) so saves never cross builds. Steam's install is only read.
//! The list of builds: `%APPDATA%/PZModStudio/game_builds.json`.

pub mod appinfo;
pub mod commands;
pub mod data_dir;
pub mod freeze;
pub mod judged;
pub mod launch;
pub mod plan;
pub mod readiness;
pub mod steam_state;
pub mod steamcmd_client;

use crate::studio_home::StudioJoin;
use crate::game_news::branches::Branch;
use launch::BuildChoice;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct BuildsConfig {
    /// Frozen builds' folders.
    pub frozen: Vec<String>,
    /// Folders SteamCMD installs the game into for the player.
    pub steamcmd: Vec<String>,
    /// The pre-release's data folder; empty = `<home>/Zomboid_prerelease`.
    pub prerelease_dir: String,
    /// The player's switch of the build Diagnostics judges the Zomboid folder for, and when.
    pub judge_normal: String,
    pub judge_set_at: u64,
}

fn config_file() -> Option<PathBuf> {
    if cfg!(test) {
        return None;
    }
    crate::studio_home::settings_path("game_builds.json")
}

pub fn load_config() -> BuildsConfig {
    config_file().and_then(|f| std::fs::read_to_string(f).ok()).and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

pub fn save_config(cfg: &BuildsConfig) -> Result<(), String> {
    let Some(file) = config_file() else { return Ok(()) };
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    crate::load_order::ini_parser::atomic_write(&file, serde_json::to_string_pretty(cfg).unwrap_or_default()).map_err(|e| e.to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct FrozenView {
    pub dir: String,
    pub version: String,
    pub build_id: Option<String>,
    pub branch: String,
    pub frozen_at: u64,
    pub total_bytes: u64,
    pub linked_bytes: u64,
    /// Steam's branch has another build now: (its build id, its version when the news names it).
    pub behind_build: Option<String>,
    pub behind_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct SteamcmdBuild {
    pub dir: String,
    pub version: Option<String>,
    pub state: Option<steam_state::SteamInstallState>,
}

/// Everything the builds screen and the Play selector show.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct GameBuildsView {
    pub game_dir: String,
    pub installed_version: Option<String>,
    pub steam: Option<steam_state::SteamInstallState>,
    /// Steam's branches: from its own cache (`steam`), else SteamCMD's record (`steamcmd`).
    pub branches: Vec<Branch>,
    pub branches_source: String,
    pub stable_version: Option<String>,
    pub pre_release_version: Option<String>,
    pub pre_release_active: bool,
    pub frozen: Vec<FrozenView>,
    pub steamcmd_builds: Vec<SteamcmdBuild>,
    pub choices: Vec<BuildChoice>,
    pub prerelease_dir: String,
    pub prerelease_default: String,
    pub prerelease_ready: bool,
    pub freeze_root: String,
    pub freeze: Option<freeze::FreezeProgress>,
    pub game_running: bool,
    pub steamcmd: Option<String>,
    pub steam_exe: bool,
    /// Readiness pair as major.minor ("42.22", "42.23"), when both are known.
    pub ready_from: Option<String>,
    pub ready_to: Option<String>,
    pub last_launch: Option<launch::LaunchCheck>,
    /// Steam's install is on the pre-release and holds files Steam does not ship.
    pub steam_foreign: Vec<String>,
    /// The build Diagnostics judges the Zomboid folder for.
    pub judged: Option<judged::JudgedBuild>,
}

pub fn primary_dir(paths: &crate::vfs::StudioPaths) -> Result<PathBuf, String> {
    // Only a full path: everything beside it (the pre-release's folder) is placed from it.
    crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().find(|d| d.is_absolute()).ok_or_else(|| "Zomboid folder not found".to_string())
}

/// The game's folder as the Studio trusts it (the window's paths only when it has none).
pub fn game_dir(paths: &crate::vfs::StudioPaths) -> PathBuf {
    let trusted = crate::vfs::trusted_install_dir();
    PathBuf::from(if trusted.trim().is_empty() { &paths.pz_install_dir } else { &trusted })
}

pub fn prerelease_dir(cfg: &BuildsConfig, primary: &Path) -> PathBuf {
    // A chosen folder counts only as a full path: a relative one would be read against the
    // folder the app runs from (the portable exe's), never the player's choice.
    let chosen = PathBuf::from(cfg.prerelease_dir.trim());
    if chosen.is_absolute() { chosen } else { data_dir::unchosen_dir(primary) }
}

/// Steam's branches: its own cache first (offline), else what SteamCMD printed last.
pub fn known_branches(zomboid: &Path) -> (Vec<Branch>, String) {
    let from_cache = appinfo::read_branches();
    if !from_cache.is_empty() {
        return (from_cache, "steam".into());
    }
    let hist: crate::game_news::BuildsFile = std::fs::read_to_string(zomboid.studio(crate::game_news::HISTORY_FILE)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    if hist.source == "steamcmd" && !hist.branches.is_empty() {
        return (hist.branches, "steamcmd".into());
    }
    (Vec::new(), String::new())
}

fn major_minor(v: &str) -> Option<u32> {
    crate::load_order::mod_info::version_dir_int(v)
}

fn jar_version(dir: &Path) -> Option<String> {
    crate::load_order::mod_info::jar_game_version(&dir.join("projectzomboid.jar")).map(crate::catalog::modinfo::format_game_version)
}

/// Which build to read the active mods for, and against which one: (played now, pre-release).
/// Steam on another branch (`legacy41`, a pinned build) has no pair: it is neither.
pub fn readiness_pair(v: &GameBuildsView) -> Option<(u32, u32)> {
    let mounted = v.steam.as_ref().map(|s| s.mounted_branch.as_str()).unwrap_or("public");
    let on_pre = crate::game_news::branches::is_pre_release(mounted, &v.branches);
    if !on_pre && mounted != "public" {
        return None;
    }
    let installed = v.installed_version.as_deref().and_then(major_minor);
    let frozen_stable = v.frozen.iter().filter(|f| f.branch == "public").filter_map(|f| major_minor(&f.version)).max();
    let news_stable = v.stable_version.as_deref().and_then(major_minor);
    let news_pre = v.pre_release_version.as_deref().filter(|_| v.pre_release_active).and_then(major_minor);
    let cmd_pre = v.steamcmd_builds.iter().filter_map(|b| b.version.as_deref().and_then(major_minor)).max();
    if on_pre {
        Some((frozen_stable.or(news_stable)?, installed?))
    } else {
        Some((installed?, news_pre.or(cmd_pre)?))
    }
}

pub fn view(paths: &crate::vfs::StudioPaths) -> Result<GameBuildsView, String> {
    let primary = primary_dir(paths)?;
    let game = game_dir(paths);
    let cfg = load_config();
    let (branches, branches_source) = known_branches(&primary);
    let hist: crate::game_news::BuildsFile = std::fs::read_to_string(primary.studio(crate::game_news::HISTORY_FILE)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    let pre_dir = prerelease_dir(&cfg, &primary);
    let steam = steam_state::read(&game);
    let mut v = GameBuildsView {
        game_dir: game.to_string_lossy().to_string(),
        installed_version: crate::game_archive::installed_build(&game, &primary).map(|b| b.version),
        steam: steam.clone(),
        branches: branches.clone(),
        branches_source,
        stable_version: hist.stable.as_ref().and_then(|s| s.version.clone()),
        pre_release_version: hist.pre_release.as_ref().and_then(|s| s.version.clone()),
        pre_release_active: match (crate::game_news::branches::pre_release(&branches), crate::game_news::branches::stable(&branches)) {
            (Some(p), Some(s)) => p.build_id != s.build_id,
            _ => hist.pre_release.as_ref().is_some_and(|p| p.active),
        },
        prerelease_dir: pre_dir.to_string_lossy().to_string(),
        prerelease_default: data_dir::default_dir(&primary).to_string_lossy().to_string(),
        prerelease_ready: data_dir::is_prepared(&pre_dir),
        freeze_root: plan::default_root(&game).to_string_lossy().to_string(),
        freeze: freeze::progress(),
        game_running: crate::sandbox::find_running_pz_pid().is_some(),
        steamcmd: crate::server_manager::dedicated::find_steamcmd(&crate::server_manager::dedicated::load_config()).map(|p| p.to_string_lossy().to_string()),
        steam_exe: steam_exe().is_some(),
        last_launch: launch::last_check(),
        ..Default::default()
    };
    let build_of = |branch: &str| branches.iter().find(|b| b.name == branch).map(|b| b.build_id.clone());
    for dir in &cfg.frozen {
        let Some(rec) = freeze::read_record(Path::new(dir)) else { continue };
        let now = build_of(&rec.branch);
        let behind = now.filter(|b| rec.build_id.as_ref().is_some_and(|r| r != b));
        v.frozen.push(FrozenView {
            behind_version: behind.as_ref().and(if rec.branch == "public" { v.stable_version.clone() } else { None }).filter(|s| major_minor(s).is_some() && *s != rec.version),
            behind_build: behind,
            dir: dir.clone(),
            version: rec.version,
            build_id: rec.build_id,
            branch: rec.branch,
            frozen_at: rec.frozen_at,
            total_bytes: rec.total_bytes,
            linked_bytes: rec.linked_bytes,
        });
    }
    for dir in &cfg.steamcmd {
        let d = Path::new(dir);
        v.steamcmd_builds.push(SteamcmdBuild { dir: dir.clone(), version: jar_version(d), state: steam_state::read_steamcmd_folder(d) });
    }
    if steam.as_ref().is_some_and(|s| crate::game_news::branches::is_pre_release(&s.mounted_branch, &branches)) {
        v.steam_foreign = judged::foreign_files(&game);
    }
    v.judged = judged::for_folder(&paths.user_zomboid_dir);
    v.choices = choices(&v, &primary, &pre_dir);
    if let Some((from, to)) = readiness_pair(&v) {
        v.ready_from = Some(crate::catalog::modinfo::format_game_version(from));
        v.ready_to = Some(crate::catalog::modinfo::format_game_version(to));
    }
    Ok(v)
}

/// The builds Play can start, Steam's install first.
pub fn choices(v: &GameBuildsView, primary: &Path, pre_dir: &Path) -> Vec<BuildChoice> {
    let ready = data_dir::is_prepared(pre_dir);
    let mut out = Vec::new();
    let mut add = |key: String, kind: &str, version: Option<String>, branch: &str, build_id: Option<String>, dir: String, problem: Option<String>| {
        let (data, data_dir) = launch::data_for(branch, &v.branches, primary, pre_dir);
        let problem = problem.or_else(|| (data == "prerelease" && !ready).then(|| "data_missing: The pre-release needs its own data folder first.".to_string()));
        out.push(BuildChoice { key, kind: kind.into(), version, branch: branch.into(), build_id, dir, data, data_dir: data_dir.to_string_lossy().to_string(), problem });
    };
    if let Some(s) = &v.steam {
        let problem = s.updating.then(|| "steam_updating: Steam is still downloading this build.".to_string());
        add("steam".into(), "steam", v.installed_version.clone(), &s.mounted_branch, s.build_id.clone(), v.game_dir.clone(), problem);
    }
    for f in &v.frozen {
        let problem = (!crate::platform::game_launcher(Path::new(&f.dir)).is_file()).then(|| "missing: The copy's folder is not there any more.".to_string());
        add(format!("frozen:{}", f.dir), "frozen", Some(f.version.clone()), &f.branch, f.build_id.clone(), f.dir.clone(), problem);
    }
    for b in &v.steamcmd_builds {
        let Some(s) = b.state.as_ref() else { continue };
        let problem = (!s.ready).then(|| "steamcmd_not_ready: SteamCMD has not finished this build.".to_string());
        add(format!("steamcmd:{}", b.dir), "steamcmd", b.version.clone(), &s.mounted_branch, s.build_id.clone(), b.dir.clone(), problem);
    }
    out
}

/// Steam's own program (opening it shows the library; nothing is started through a link).
pub fn steam_exe() -> Option<PathBuf> {
    if !cfg!(windows) {
        return None;
    }
    Some(crate::vfs::steam_path()?.join("steam.exe")).filter(|p| p.is_file())
}

/// The active profile's mods, else the game's list.
pub fn active_list(primary: &Path) -> (String, Vec<String>) {
    if let Some((_, name, ids)) = crate::instance_manager::active_profile_on(primary) {
        return (name, ids);
    }
    (String::new(), crate::load_order::ini_parser::try_parse_default_txt(&primary.join("mods").join("default.txt")).unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(on: &str, installed: &str) -> GameBuildsView {
        GameBuildsView {
            installed_version: Some(installed.into()),
            steam: Some(steam_state::SteamInstallState { mounted_branch: on.into(), chosen_branch: on.into(), ready: true, ..Default::default() }),
            stable_version: Some("42.22.2".into()),
            pre_release_version: Some("42.23.0-RC2".into()),
            pre_release_active: true,
            ..Default::default()
        }
    }

    #[test]
    fn readiness_reads_from_the_stable_to_the_pre_release() {
        assert_eq!(readiness_pair(&v("public", "42.22.2")), Some((42_022, 42_023)));
        let mut on_pre = v("pre-release", "42.23");
        on_pre.frozen.push(FrozenView { version: "42.22.2".into(), branch: "public".into(), ..Default::default() });
        assert_eq!(readiness_pair(&on_pre), Some((42_022, 42_023)));
        let mut unknown = v("public", "42.22.2");
        unknown.pre_release_active = false;
        assert_eq!(readiness_pair(&unknown), None);
    }

    #[test]
    fn the_pre_release_never_starts_without_its_folder_and_the_stable_never_with_it() {
        let t = std::env::temp_dir().join(format!("pzms_choices_{}", std::process::id()));
        let (z, pre) = (t.join("Zomboid"), t.join("Zomboid_prerelease"));
        let mut view = v("pre-release", "42.23");
        view.game_dir = "G".into();
        view.frozen.push(FrozenView { dir: t.join("none").to_string_lossy().to_string(), version: "42.22.2".into(), branch: "public".into(), ..Default::default() });
        let c = choices(&view, &z, &pre);
        assert_eq!(c[0].key, "steam");
        assert_eq!((c[0].data.as_str(), c[0].data_dir.as_str()), ("prerelease", pre.to_string_lossy().as_ref()));
        assert!(c[0].problem.as_deref().unwrap().starts_with("data_missing"));
        assert_eq!((c[1].kind.as_str(), c[1].data.as_str()), ("frozen", "normal"));
        assert!(c[1].problem.as_deref().unwrap().starts_with("missing"));
        std::fs::create_dir_all(&pre).unwrap();
        std::fs::write(pre.join(data_dir::MARKER), "{}").unwrap();
        assert_eq!(choices(&view, &z, &pre)[0].problem, None);
        let _ = std::fs::remove_dir_all(&t);
    }

    fn steam_on(branch: &str) -> GameBuildsView {
        let mut view = v(branch, "41.78.16");
        view.game_dir = "G".into();
        view.branches = crate::game_news::branches::parse_app_info(include_str!("../game_news/testdata/app_info_108600.txt"));
        view
    }

    #[test]
    fn another_branch_plays_with_the_zomboid_folder_and_is_no_pre_release() {
        let (z, pre) = (Path::new("C:/Users/p/Zomboid"), Path::new("C:/Users/p/Zomboid_prerelease_none"));
        for other in ["legacy41", "42.19", "public"] {
            let c = choices(&steam_on(other), z, pre);
            assert_eq!((c[0].data.as_str(), c[0].data_dir.as_str()), ("normal", z.to_string_lossy().as_ref()), "{other}");
            assert_eq!(c[0].problem, None, "{other}: Play is not refused");
        }
        let c = choices(&steam_on("pre-release"), z, pre);
        assert_eq!(c[0].data, "prerelease");
        assert!(c[0].problem.as_deref().unwrap().starts_with("data_missing"));
        assert_eq!(readiness_pair(&steam_on("legacy41")), None, "Build 41 is not read against the pre-release");
        assert_eq!(readiness_pair(&steam_on("42.19")), None);
        let mut on_pre = steam_on("pre-release");
        on_pre.installed_version = Some("42.23".into());
        on_pre.frozen.push(FrozenView { version: "42.22.2".into(), branch: "public".into(), ..Default::default() });
        assert_eq!(readiness_pair(&on_pre), Some((42_022, 42_023)));
    }
}
