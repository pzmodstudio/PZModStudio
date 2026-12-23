//! Which build the Studio judges a data folder for: the build that folder really plays. The
//! Zomboid folder plays the stable (Steam's when it is on stable, else a frozen or SteamCMD copy),
//! the pre-release's folder Steam's pre-release. Diagnostics, the catalog's verdicts and the fixes
//! that write into `<folder>/mods` follow it; a build the folder does not play is only a preview.

use super::*;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct JudgeOption {
    /// "steam", "frozen:<dir>" or "steamcmd:<dir>" (the Play menu's keys).
    pub key: String,
    pub kind: String,
    pub version: Option<String>,
    pub branch: String,
    pub dir: String,
    /// The folder plays this build: fixes into its mods may be offered.
    pub plays: bool,
    /// Its branch is the pre-release (`branches::is_pre_release`); any other plays with the Zomboid folder.
    #[serde(default)]
    pub pre_release: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct JudgedBuild {
    /// normal (the Zomboid folder) or prerelease.
    pub data: String,
    pub build: JudgeOption,
    /// chosen (the player), last_session (the folder's console.txt), default, no_stable.
    pub why: String,
    /// What the player can switch to for this folder (shown when more than one).
    pub options: Vec<JudgeOption>,
    /// Steam's install is on the pre-release and holds files Steam did not put there.
    pub steam_foreign: Vec<String>,
}

impl JudgedBuild {
    pub fn version_int(&self) -> Option<u32> {
        self.build.version.as_deref().and_then(crate::load_order::mod_info::version_dir_int)
    }
}

fn norm(p: &Path) -> String {
    p.to_string_lossy().replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase()
}

pub fn same_dir(a: &Path, b: &Path) -> bool {
    if norm(a) == norm(b) {
        return true;
    }
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

/// Every build on this PC with its branch: Steam's install, frozen copies, SteamCMD folders.
pub fn candidates(game: &Path, steam: Option<&steam_state::SteamInstallState>, cfg: &BuildsConfig, branches: &[Branch]) -> Vec<JudgeOption> {
    let mut out = Vec::new();
    if let Some(s) = steam {
        out.push(JudgeOption { key: "steam".into(), kind: "steam".into(), version: jar_version(game), branch: s.mounted_branch.clone(), dir: game.to_string_lossy().to_string(), plays: false, pre_release: false });
    }
    for dir in &cfg.frozen {
        let Some(rec) = freeze::read_record(Path::new(dir)) else { continue };
        out.push(JudgeOption { key: format!("frozen:{}", dir), kind: "frozen".into(), version: Some(rec.version), branch: rec.branch, dir: dir.clone(), plays: false, pre_release: false });
    }
    for dir in &cfg.steamcmd {
        let Some(s) = steam_state::read_steamcmd_folder(Path::new(dir)).filter(|s| s.ready) else { continue };
        out.push(JudgeOption { key: format!("steamcmd:{}", dir), kind: "steamcmd".into(), version: jar_version(Path::new(dir)), branch: s.mounted_branch, dir: dir.clone(), plays: false, pre_release: false });
    }
    for o in &mut out {
        o.pre_release = crate::game_news::branches::is_pre_release(&o.branch, branches);
    }
    out
}

/// The pick, from what is on the PC. `chosen`: the player's switch and when; `last_ran`: the Java
/// the folder's last session ran (`java.home=`) and when its log was written.
pub fn pick(data: &str, all: &[JudgeOption], chosen: Option<(&str, u64)>, last_ran: Option<(&str, u64)>) -> Option<JudgedBuild> {
    let wanted = |o: &JudgeOption| o.pre_release == (data == "prerelease");
    let mut options: Vec<JudgeOption> = all.iter().filter(|o| wanted(o)).cloned().map(|o| JudgeOption { plays: true, ..o }).collect();
    let playable = options.len();
    if data == "normal" {
        options.extend(all.iter().filter(|o| o.kind == "steam" && !wanted(o)).cloned());
    }
    let last = last_ran.and_then(|(home, t)| options[..playable].iter().find(|o| launch::ran_from(home, Path::new(&o.dir))).map(|o| (o.clone(), t)));
    let chosen = chosen.and_then(|(key, at)| options.iter().find(|o| o.key == key).map(|o| (o.clone(), at)));
    let newest = || options[..playable].iter().max_by_key(|o| (o.kind == "steam", o.version.as_deref().and_then(crate::load_order::mod_info::version_dir_int))).cloned();
    let (build, why) = match (chosen, last) {
        (Some((c, at)), last) if last.as_ref().is_none_or(|(_, t)| *t <= at) => (c, "chosen"),
        (_, Some((l, _))) => (l, "last_session"),
        _ => match newest() {
            Some(n) => (n, "default"),
            None => (options.first()?.clone(), "no_stable"),
        },
    };
    Some(JudgedBuild { data: data.into(), build, why: why.into(), options, steam_foreign: Vec::new() })
}

/// `java.home=` of a folder's console.txt (its first 64 KB) and when the log was written.
fn last_ran(folder: &Path) -> Option<(String, u64)> {
    use std::io::Read;
    let log = folder.join("console.txt");
    let at = std::fs::metadata(&log).ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
    let mut head = Vec::new();
    std::fs::File::open(&log).ok()?.take(64 * 1024).read_to_end(&mut head).ok()?;
    Some((launch::java_home(&String::from_utf8_lossy(&head))?, at))
}

/// Files in the game's folder Steam does not ship: ZombieBuddy's, loose class files (a Java mod's
/// class install, e.g. under `zombie/`).
pub fn foreign_files(game: &Path) -> Vec<String> {
    let mut out: Vec<String> = crate::server_manager::java_mods::ZOMBIEBUDDY_FILES.iter().filter(|f| game.join(f).is_file()).map(|f| f.to_string()).collect();
    let classes = walkdir::WalkDir::new(game.join("zombie")).max_depth(8).into_iter().flatten().filter(|e| e.file_type().is_file() && e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("class"))).count();
    if classes > 0 {
        out.push(format!("zombie/ ({} .class)", classes));
    }
    out
}

/// Which data folder this is: normal, prerelease, or another (player 2's) = None.
fn data_of(folder: &Path, primary: &Path, cfg: &BuildsConfig) -> Option<&'static str> {
    if same_dir(folder, &prerelease_dir(cfg, primary)) {
        Some("prerelease")
    } else if same_dir(folder, primary) {
        Some("normal")
    } else {
        None
    }
}

fn compute(user_zomboid_dir: &str) -> Option<JudgedBuild> {
    let paths = crate::vfs::studio_paths();
    let primary = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).ok()?;
    let folder = crate::zomboid_folder::resolve(user_zomboid_dir).ok()?;
    let cfg = load_config();
    let data = data_of(&folder, &primary, &cfg)?;
    let game = game_dir(&paths);
    let steam = steam_state::read(&game)?;
    let (branches, _) = known_branches(&primary);
    let all = candidates(&game, Some(&steam), &cfg, &branches);
    let chosen = (data == "normal" && !cfg.judge_normal.is_empty()).then(|| (cfg.judge_normal.as_str(), cfg.judge_set_at));
    let ran = last_ran(&folder);
    let mut j = pick(data, &all, chosen, ran.as_ref().map(|(h, t)| (h.as_str(), *t)))?;
    if crate::game_news::branches::is_pre_release(&steam.mounted_branch, &branches) {
        j.steam_foreign = foreign_files(&game);
    }
    Some(j)
}

type Cached = (String, Instant, Option<JudgedBuild>);
static CACHE: Mutex<Vec<Cached>> = Mutex::new(Vec::new());

/// The build judged for this data folder; None when the Studio cannot tell (no Steam record, or a
/// folder that is neither the Zomboid folder nor the pre-release's): the installed jar then.
pub fn for_folder(user_zomboid_dir: &str) -> Option<JudgedBuild> {
    if cfg!(test) {
        return None;
    }
    if let Ok(c) = CACHE.lock() {
        if let Some((_, _, j)) = c.iter().find(|(k, at, _)| k == user_zomboid_dir && at.elapsed() < Duration::from_secs(3)) {
            return j.clone();
        }
    }
    let j = compute(user_zomboid_dir);
    if let Ok(mut c) = CACHE.lock() {
        c.retain(|(k, at, _)| k != user_zomboid_dir && at.elapsed() < Duration::from_secs(3));
        c.push((user_zomboid_dir.to_string(), Instant::now(), j.clone()));
    }
    j
}

/// `paths` with the game folder of the build this data folder plays (a frozen stable while
/// Steam's install is on the pre-release, say), so every build-dependent check reads the same
/// game's files as Diagnostics; `paths` as they are when nothing is judged or that build's folder
/// has no game jar.
pub fn judged_paths(paths: &crate::vfs::StudioPaths) -> crate::vfs::StudioPaths {
    paths_for(paths, for_folder(&paths.user_zomboid_dir).as_ref())
}

pub fn paths_for(paths: &crate::vfs::StudioPaths, judged: Option<&JudgedBuild>) -> crate::vfs::StudioPaths {
    match judged.filter(|j| !j.build.dir.is_empty() && Path::new(&j.build.dir).join("projectzomboid.jar").is_file()) {
        Some(j) => crate::vfs::StudioPaths { pz_install_dir: j.build.dir.clone(), ..paths.clone() },
        None => paths.clone(),
    }
}

pub fn forget() {
    if let Ok(mut c) = CACHE.lock() {
        c.clear();
    }
}

/// The player's switch for the Zomboid folder (empty = automatic again).
pub fn set_normal(key: &str) -> Result<(), String> {
    let mut cfg = load_config();
    cfg.judge_normal = key.trim().to_string();
    cfg.judge_set_at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    save_config(&cfg)?;
    forget();
    Ok(())
}

/// Refuses a change to `<folder>/mods` made for a build that folder does not play.
pub fn guard_mods_write(user_zomboid_dir: &str) -> Result<(), String> {
    match for_folder(user_zomboid_dir) {
        Some(j) if !j.build.plays => Err(format!(
            "build_preview: Diagnostics is judging {} only as a preview: this folder does not play it, so nothing is copied into its mods for it. Switch Diagnostics back to the build you play.",
            j.build.version.unwrap_or_default()
        )),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn opt(key: &str, kind: &str, version: &str, branch: &str, dir: &str) -> JudgeOption {
        JudgeOption { key: key.into(), kind: kind.into(), version: Some(version.into()), branch: branch.into(), dir: dir.into(), plays: false, pre_release: crate::game_news::branches::is_pre_release(branch, &[]) }
    }

    fn on_pre_with_frozen() -> Vec<JudgeOption> {
        vec![opt("steam", "steam", "42.23", "pre-release", "D:/Steam/common/ProjectZomboid"), opt("frozen:D:/B/42.22.2", "frozen", "42.22.2", "public", "D:/B/42.22.2")]
    }

    #[test]
    fn the_zomboid_folder_is_judged_for_the_frozen_stable_while_steam_is_on_the_pre_release() {
        let j = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
        assert_eq!((j.build.key.as_str(), j.build.plays, j.why.as_str()), ("frozen:D:/B/42.22.2", true, "default"));
        assert_eq!(j.version_int(), Some(42_022));
        assert_eq!(j.options.len(), 2);
        assert!(!j.options.iter().find(|o| o.key == "steam").unwrap().plays);
    }

    #[test]
    fn the_pre_release_folder_is_judged_for_steams_pre_release() {
        let j = pick("prerelease", &on_pre_with_frozen(), None, None).unwrap();
        assert_eq!((j.build.key.as_str(), j.build.plays), ("steam", true));
        assert_eq!(j.version_int(), Some(42_023));
        assert_eq!(j.options.len(), 1);
    }

    #[test]
    fn steam_on_stable_wins_unless_the_last_session_ran_a_frozen_copy() {
        let all = vec![opt("steam", "steam", "42.24", "public", "D:/Steam/common/ProjectZomboid"), opt("frozen:D:/B/42.22.2", "frozen", "42.22.2", "public", "D:/B/42.22.2")];
        assert_eq!(pick("normal", &all, None, None).unwrap().build.key, "steam");
        let j = pick("normal", &all, None, Some(("D:\\B\\42.22.2\\jre64", 100))).unwrap();
        assert_eq!((j.build.key.as_str(), j.why.as_str()), ("frozen:D:/B/42.22.2", "last_session"));
    }

    #[test]
    fn a_switch_holds_until_the_folder_plays_another_session() {
        let all = on_pre_with_frozen();
        let j = pick("normal", &all, Some(("steam", 200)), Some(("D:/B/42.22.2/jre64", 100))).unwrap();
        assert_eq!((j.build.key.as_str(), j.build.plays, j.why.as_str()), ("steam", false, "chosen"));
        let later = pick("normal", &all, Some(("steam", 200)), Some(("D:/B/42.22.2/jre64", 300))).unwrap();
        assert_eq!(later.build.key, "frozen:D:/B/42.22.2");
        let gone = pick("normal", &all, Some(("frozen:D:/old", 200)), None).unwrap();
        assert_eq!(gone.why, "default");
    }

    #[test]
    fn with_no_stable_on_the_pc_the_zomboid_folder_gets_a_preview_only() {
        let all = vec![opt("steam", "steam", "42.23", "pre-release", "D:/Steam/common/ProjectZomboid")];
        let j = pick("normal", &all, None, None).unwrap();
        assert_eq!((j.why.as_str(), j.build.plays), ("no_stable", false));
        assert!(pick("prerelease", &[opt("steam", "steam", "42.22", "public", "G")], None, None).is_none());
    }

    #[test]
    fn the_catalog_says_not_loadable_only_for_the_build_it_is_judged_for() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = std::env::temp_dir().join(format!("pzms_judged_cat_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&t);
        let z = t.join("Zomboid");
        let info = z.join("mods/Viewpoint/42.22");
        std::fs::create_dir_all(&info).unwrap();
        std::fs::write(info.join("mod.info"), "id=Viewpoint\nname=Viewpoint\nversionMax=42.22\n").unwrap();
        let j = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
        let ws = t.join("ws").to_string_lossy().to_string();
        let stable = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), j.version_int());
        assert_eq!(stable.get("Viewpoint").unwrap().loadability, crate::catalog::Loadability::Loadable);
        let pre = pick("prerelease", &on_pre_with_frozen(), None, None).unwrap();
        let on_pre = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), pre.version_int());
        assert_ne!(on_pre.get("Viewpoint").unwrap().loadability, crate::catalog::Loadability::Loadable);
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn files_steam_does_not_ship_are_found() {
        let t = std::env::temp_dir().join(format!("pzms_foreign_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&t);
        std::fs::create_dir_all(t.join("zombie/popman")).unwrap();
        std::fs::write(t.join("zombie/popman/Renderer.class"), "x").unwrap();
        std::fs::write(t.join("ZombieBuddy.jar"), "x").unwrap();
        std::fs::write(t.join("projectzomboid.jar"), "x").unwrap();
        assert_eq!(foreign_files(&t), vec!["ZombieBuddy.jar".to_string(), "zombie/ (1 .class)".to_string()]);
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn a_preview_offers_no_fix_that_changes_the_folders_mods() {
        use crate::catalog::{HealthIssue, HealthReport, Severity, SuggestedFix};
        let issue = HealthIssue {
            severity: Severity::Warning,
            state: Default::default(),
            code: "outside_version_range".into(),
            mod_id: Some("Viewpoint".into()),
            message: String::new(),
            fixes: vec![SuggestedFix::MakeCompatibleCopy { mod_id: "Viewpoint".into() }, SuggestedFix::RemoveCompatibleCopy { folder: "Viewpoint".into() }, SuggestedFix::DisableMod { mod_id: "Viewpoint".into() }],
            related: vec![],
            details: vec![],
            params: Default::default(),
            own_mod: false,
        };
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 1, errors: 0, warnings: 1, issues: vec![issue], incomplete: vec![], judged: None };
        let plays = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
        crate::catalog::preview_only(&mut report, &plays);
        assert_eq!(report.issues[0].fixes.len(), 3);
        let preview = pick("normal", &on_pre_with_frozen(), Some(("steam", 1)), None).unwrap();
        crate::catalog::preview_only(&mut report, &preview);
        assert_eq!(report.issues[0].fixes, vec![SuggestedFix::DisableMod { mod_id: "Viewpoint".into() }]);
    }

    #[test]
    fn steam_on_another_branch_is_what_the_zomboid_folder_plays() {
        let all = vec![opt("steam", "steam", "41.78.16", "legacy41", "D:/Steam/common/ProjectZomboid"), opt("frozen:D:/B/42.22.2", "frozen", "42.22.2", "public", "D:/B/42.22.2")];
        let j = pick("normal", &all, None, Some(("D:/Steam/common/ProjectZomboid/jre64", 100))).unwrap();
        assert_eq!((j.build.key.as_str(), j.build.plays, j.why.as_str()), ("steam", true, "last_session"));
        assert!(pick("prerelease", &all, None, None).is_none(), "legacy41 is no pre-release");
    }

    #[test]
    fn checks_read_the_game_folder_of_the_build_the_folder_plays() {
        let root = std::env::temp_dir().join(format!("pzms-judged-paths-{}", std::process::id()));
        let frozen = root.join("frozen");
        std::fs::create_dir_all(&frozen).unwrap();
        std::fs::write(frozen.join("projectzomboid.jar"), b"jar").unwrap();
        let paths = crate::vfs::StudioPaths { pz_install_dir: "D:/Steam/common/ProjectZomboid".into(), workshop_dir: "w".into(), user_zomboid_dir: "z".into(), mod_list_ini_path: "m".into(), carrier_workshop_id: None, is_valid: true };
        let mut j = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
        j.build.dir = frozen.to_string_lossy().to_string();
        assert_eq!(paths_for(&paths, Some(&j)).pz_install_dir, j.build.dir);
        assert_eq!(paths_for(&paths, Some(&j)).user_zomboid_dir, "z");
        j.build.dir = root.join("empty").to_string_lossy().to_string();
        assert_eq!(paths_for(&paths, Some(&j)).pz_install_dir, paths.pz_install_dir);
        assert_eq!(paths_for(&paths, None).pz_install_dir, paths.pz_install_dir);
        let _ = std::fs::remove_dir_all(&root);
    }
}
