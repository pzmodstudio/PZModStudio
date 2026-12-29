//! The Studio folder: one place, chosen by the player, for everything the Studio keeps of its own.
//!
//! A small pointer file finds it: `PZModStudio.home.json` beside the exe (the MCP server sits
//! beside the app's exe, so both read the same one), else `%APPDATA%/PZModStudio/home.json`. No
//! pointer means **not chosen**: every path is exactly where the Studio kept it before (the legacy
//! layout), byte for byte, so a player who never chooses sees nothing change.
//!
//! ```text
//! <home>/settings/            what was %APPDATA%/PZModStudio (paths, window, builds, servers...)
//! <home>/media/               the media folder (media.rs), unless the player put it elsewhere
//! <home>/data/                new pre-release and vanilla data folders
//! <home>/webview/             the window's own data (WebView2), from the next start
//! <home>/zomboid/<key>/       one per Zomboid folder (Zomboid, Zomboid2, Zomboid_prerelease...):
//!     profiles/ notes/ brain/ mods/ servers/ backups/ versions/ game-archive/ logs/ cache/
//! ```
//!
//! `<key>` is the Zomboid folder's name and a short hash of its full path, so two Zomboid folders
//! never mix (player 2's `Zomboid2` and the pre-release's folder keep their own profiles, notes and
//! brain). What the game reads or writes stays in the Zomboid folder whatever the choice: mods,
//! the Link's Lua files, default.txt, saves, server settings, the game's logs; so do the folders
//! the Studio takes things out of Zomboid into and puts them back from by renaming (a removed
//! save, a mod folder moved aside, profiles' parked saves, the bin, the publish staging): on the
//! same drive that stays instant and never half done.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
#[cfg_attr(test, allow(unused_imports))]
use std::time::{Duration, Instant};

pub mod adopt;
pub mod commands;
pub mod app;
pub mod layout;
pub mod move_back;
pub mod moving;
mod recovery;

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

/// The pointer beside the exe.
pub const POINTER_FILE: &str = "PZModStudio.home.json";
/// The pointer (and the player's answer) in the app's configuration folder.
pub const FALLBACK_FILE: &str = "home.json";
/// The app's configuration folder's name (`%APPDATA%/PZModStudio`).
pub const APP_DIR: &str = "PZModStudio";
/// Tauri's identifier: `%LOCALAPPDATA%/<id>` holds the window's data (`EBWebView`).
pub const APP_ID: &str = "com.pzmodstudio.app";
/// Inside each Zomboid folder's part: which folder it is, for the player and for the Settings card.
pub const FOLDER_RECORD: &str = "zomboid_folder.json";

/// What a pointer file says.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Pointer {
    /// The Studio folder; empty = not chosen.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub home: String,
    /// The player answered "keep everything where it is" (asked again only from Settings).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub declined: bool,
    /// A move into this folder was started and has not switched yet (cut short, or running).
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub moving_to: String,
}

/// Where the pointers are read: the real places, or a test's own folders.
#[derive(Debug, Clone, Default)]
pub struct Env {
    /// The folder of the running exe.
    pub exe_dir: Option<PathBuf>,
    /// `%APPDATA%/PZModStudio`.
    pub config_dir: Option<PathBuf>,
    /// `%LOCALAPPDATA%/com.pzmodstudio.app` (the window's data today).
    pub local_dir: Option<PathBuf>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    BesideExe,
    AppData,
    None,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Resolved {
    pub home: Option<PathBuf>,
    pub source: Source,
}

#[cfg(test)]
thread_local! {
    static TEST_ENV: std::cell::RefCell<Option<Env>> = const { std::cell::RefCell::new(None) };
}

/// Runs `f` with the pointers read from `env` (this thread only). Tests never read the real ones.
#[cfg(test)]
pub fn with_test_env<T>(env: Env, f: impl FnOnce() -> T) -> T {
    TEST_ENV.with(|e| *e.borrow_mut() = Some(env));
    let out = f();
    TEST_ENV.with(|e| *e.borrow_mut() = None);
    out
}

/// The real places (in tests: the test's own, or none, so no pointer is ever found).
pub fn env() -> Env {
    #[cfg(test)]
    {
        TEST_ENV.with(|e| e.borrow().clone()).unwrap_or_default()
    }
    #[cfg(not(test))]
    {
        Env {
            exe_dir: std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)),
            config_dir: dirs_next::config_dir().map(|d| d.join(APP_DIR)),
            local_dir: dirs_next::data_local_dir().map(|d| d.join(APP_ID)),
        }
    }
}

/// `%APPDATA%/PZModStudio` as the Studio has always used it (in tests: the test's, else the real
/// one, as before this module).
pub fn legacy_config_dir() -> Option<PathBuf> {
    #[cfg(test)]
    {
        if let Some(c) = TEST_ENV.with(|e| e.borrow().as_ref().and_then(|e| e.config_dir.clone())) {
            return Some(c);
        }
    }
    dirs_next::config_dir().map(|d| d.join(APP_DIR))
}

pub fn read_pointer(file: &Path) -> Option<Pointer> {
    let text = std::fs::read_to_string(file).ok()?;
    serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()
}

/// A pointer's folder: a relative one (a portable install) is read from the exe's folder.
fn pointed(p: &Pointer, base: Option<&Path>) -> Option<PathBuf> {
    let h = p.home.trim();
    if h.is_empty() {
        return None;
    }
    let path = PathBuf::from(h);
    if path.is_absolute() {
        Some(path)
    } else {
        base.map(|b| b.join(path))
    }
}

/// Beside the exe first, then the configuration folder; else not chosen.
pub fn resolve(env: &Env) -> Resolved {
    if let Some(dir) = &env.exe_dir {
        if let Some(home) = read_pointer(&dir.join(POINTER_FILE)).and_then(|p| pointed(&p, Some(dir))) {
            return Resolved { home: Some(home), source: Source::BesideExe };
        }
    }
    if let Some(dir) = &env.config_dir {
        if let Some(home) = read_pointer(&dir.join(FALLBACK_FILE)).and_then(|p| pointed(&p, None)) {
            return Resolved { home: Some(home), source: Source::AppData };
        }
    }
    Resolved { home: None, source: Source::None }
}

/// The answer kept in the configuration folder (declined, a move under way).
pub fn answer(env: &Env) -> Pointer {
    env.config_dir.as_ref().and_then(|d| read_pointer(&d.join(FALLBACK_FILE))).unwrap_or_default()
}

pub fn write_answer(env: &Env, p: &Pointer) -> Result<(), String> {
    let dir = env.config_dir.as_ref().ok_or("No configuration folder.")?;
    std::fs::create_dir_all(dir).map_err(|e| format!("Cannot make {}: {}", dir.display(), e))?;
    let text = serde_json::to_string_pretty(p).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(dir.join(FALLBACK_FILE), text).map_err(|e| e.to_string())
}

static CACHE: Mutex<Option<(Instant, Resolved)>> = Mutex::new(None);

/// The Studio folder now, None when not chosen. Read again every two seconds, so the MCP server
/// follows a move the app made while it ran.
pub fn resolved() -> Resolved {
    #[cfg(test)]
    {
        resolve(&env())
    }
    #[cfg(not(test))]
    {
        let mut guard = CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((at, r)) = guard.as_ref() {
            if at.elapsed() < Duration::from_secs(2) {
                return r.clone();
            }
        }
        let r = resolve(&env());
        *guard = Some((Instant::now(), r.clone()));
        r
    }
}

pub fn home() -> Option<PathBuf> {
    resolved().home
}

/// Forget what was read (the pointer just changed).
pub fn reload() {
    *CACHE.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

// ---------------------------------------------------------------------------------------------
// The app's own settings (%APPDATA%/PZModStudio)
// ---------------------------------------------------------------------------------------------

/// A settings file or folder of the app: `%APPDATA%/PZModStudio/<name>` until a Studio folder is
/// chosen, `<home>/settings/<name>` after.
pub fn settings_path_in(home: Option<&Path>, legacy_config: Option<&Path>, name: &str) -> Option<PathBuf> {
    match home {
        Some(h) => Some(h.join("settings").join(name)),
        None => legacy_config.map(|c| c.join(name)),
    }
}

pub fn settings_path(name: &str) -> Option<PathBuf> {
    settings_path_in(home().as_deref(), legacy_config_dir().as_deref(), name)
}

/// The settings files and folders that move into `settings/`.
pub const SETTINGS_ITEMS: &[&str] = &[
    "launcher-watch.json",
    "external-launcher.json",
    "paths.json",
    "background_subscriptions.json",
    "steam_web_only.json",
    "window.json",
    "game_builds.json",
    "jobs.json",
    "dedicated_server.json",
    "dedicated_install.json",
    "media_folder.json",
    "appearance",
];

/// The media folder's default (media.rs): `<home>/media` once chosen.
pub fn media_default_in(home: Option<&Path>, legacy_config: Option<&Path>) -> Option<PathBuf> {
    match home {
        Some(h) => Some(h.join("media")),
        None => legacy_config.map(|c| c.join("media")),
    }
}

/// Where a new data folder of the game (`Zomboid_prerelease`, `Zomboid_vanilla`) is made by
/// default once a Studio folder is chosen; None = beside the Zomboid folder, as before.
pub fn data_folder(name: &str) -> Option<PathBuf> {
    home().map(|h| h.join("data").join(name))
}

/// The window's own data (WebView2): `<home>/webview` once chosen.
pub fn webview_dir_in(home: &Path) -> PathBuf {
    home.join("webview")
}

// ---------------------------------------------------------------------------------------------
// What the Studio keeps in a Zomboid folder
// ---------------------------------------------------------------------------------------------

/// Kept in the Zomboid folder whatever the choice.
pub const STAYS: &str = "";

/// Each name the Studio used in a Zomboid folder (a first part, or a deeper path for a part of a
/// folder that is placed apart), and where it goes inside that folder's part of the Studio folder.
/// The longest matching entry wins. A name not listed stays where it is.
pub const ZOMBOID_ITEMS: &[(&str, &str)] = &[
    // Profiles and what goes with them.
    ("PZModStudio_Instances", "profiles/instances"),
    ("PZModStudio_MasterLoadOrder.json", "profiles/master_load_order.json"),
    ("PZModStudio_ProfileSnapshots", "profiles/snapshots"),
    ("PZModStudio_Lists.json", "profiles/lists.json"),
    ("PZModStudio_GameFavourites.json", "profiles/game_favourites_seen.json"),
    ("PZModStudio_Rules.json", "profiles/load_rules.json"),
    ("PZModStudio_Patches.json", "profiles/patch_switches.json"),
    ("PZModStudio_GameMemory.txt", "profiles/game_memory.txt"),
    ("PZModStudio_JavaAgents.json", "profiles/java_agents.json"),
    ("PZModStudio_JavaAgentsPending.txt", "profiles/java_agents_pending.txt"),
    ("PZModStudio_Unsubscribed.json", "profiles/unsubscribed.json"),
    ("PZModStudio_ForgetHeld.json", "profiles/forget_held.json"),
    ("PZModStudio_SaveRefs.json", "profiles/save_refs.json"),
    // Notes and groups.
    ("PZModStudio_ModMeta.json", "notes/mod_meta.json"),
    // The brain: what this PC learned.
    ("PZModStudio_Learned.json", "brain/learned.json"),
    ("PZModStudio_BrainFixes.json", "brain/fixes.json"),
    ("PZModStudio_LocalIndex.json", "brain/local_index.json"),
    ("PZModStudio_ErrorHistory.json", "brain/error_history.json"),
    ("PZModStudio_Performance.json", "brain/performance.json"),
    ("PZModStudio_SessionChanges.json", "brain/session_changes.json"),
    ("PZModStudio_Bisect.json", "brain/bisect.json"),
    ("PZModStudio_UpdateCycle.json", "brain/update_cycle.json"),
    ("PZModStudio_GameBuilds.json", "brain/game_builds.json"),
    ("PZModStudio_ChangelogSeen.json", "brain/changelog_seen.json"),
    ("PZModStudio_BrainFeedback.jsonl", "brain/feedback.jsonl"),
    ("PZModStudio_BrainAsked.json", "brain/asked.json"),
    ("PZModStudio_Guardian", "brain/guardian"),
    ("PZModStudio_GuardianHistory", "brain/guardian-history"),
    ("PZModStudio_DiaryLessons.json", "brain/diary_lessons.json"),
    ("PZModStudio_DiaryJournal.jsonl", "brain/diary_journal.jsonl"),
    ("PZModStudio_DiaryEdits.json", "brain/diary_edits.json"),
    ("PZModStudio_LastOpen.json", "brain/last_open.json"),
    // Records about mods.
    ("PZModStudio_Origins.json", "mods/origins.json"),
    ("PZModStudio_Downloads.json", "mods/downloads.json"),
    ("PZModStudio_JarPatches.json", "mods/jar_patches.json"),
    // Servers.
    ("PZModStudio_Servers.json", "servers/saved_servers.json"),
    ("PZModStudio_ServerSchedule.json", "servers/schedule.json"),
    ("PZModStudio_ServerRestarts.json", "servers/restarts.json"),
    ("PZModStudio_ServerRestartRequest.json", "servers/restart_request.json"),
    ("PZModStudio_ServerStopAsked.txt", "servers/stop_asked.txt"),
    ("PZModStudio_Discord.json", "servers/discord.json"),
    ("PZModStudio_MpTest.json", "servers/mp_test.json"),
    ("PZModStudio_MpTestSettings.json", "servers/mp_test_settings.json"),
    ("pz_server_state.json", "servers/server_state.json"),
    // Backups the Studio writes (copies of files)...
    ("PZModStudio_Backups", "backups/files"),
    ("PZModStudio_SaveBackups", "backups/saves"),
    // ...and the places things are renamed into from Zomboid and back: they stay on its drive.
    ("PZModStudio_Backups/mods", STAYS),
    ("PZModStudio_Backups/saves", STAYS),
    ("PZModStudio_Backups/deleted_servers", STAYS),
    ("PZModStudio_Backups/ProfileSettings", STAYS),
    ("PZModStudio_ProfileSaves", STAYS),
    ("PZModStudio_ProfileSaves.json", STAYS),
    ("PZModStudio_ProfileSavesShared.json", STAYS),
    ("PZModStudio_Bin", STAYS),
    ("PZModStudio_Bin.json", STAYS),
    ("PZModStudio_Staging", STAYS),
    // The plain copies from before the versions store: read where they are.
    ("PZModStudio_Snapshots", STAYS),
    // Kept versions.
    ("PZModStudio_Versions", "versions"),
    ("PZModStudio_VersionsFolder.json", "versions_folder.json"),
    ("PZModStudio_VersionsMoving.lock", "versions_moving.lock"),
    // The game's code of each build, logs, cache.
    ("PZModStudio_GameArchive", "game-archive"),
    ("PZModStudio_Logs", "logs"),
    ("PZModStudio_Cache", "cache"),
    ("PZModStudio_Changelogs.json", "cache/changelogs.json"),
    ("PZModStudio_UpdateCheck.json", "cache/update_check.json"),
];

fn parts(name: &str) -> Vec<&str> {
    name.split(['/', '\\']).filter(|p| !p.is_empty()).collect()
}

/// Where `name` (a legacy path inside a Zomboid folder) goes inside that folder's part: None when
/// it stays in the Zomboid folder.
pub fn zomboid_rel(name: &str) -> Option<PathBuf> {
    let p = parts(name);
    let mut best: Option<(usize, &str)> = None;
    for (legacy, to) in ZOMBOID_ITEMS {
        let l = parts(legacy);
        if l.len() <= p.len() && l.iter().zip(&p).all(|(a, b)| a == b) && best.is_none_or(|(n, _)| l.len() > n) {
            best = Some((l.len(), to));
        }
    }
    let (n, to) = best?;
    if to.is_empty() {
        return None;
    }
    let mut out = PathBuf::new();
    for c in parts(to).into_iter().chain(p[n..].iter().copied()) {
        out.push(c);
    }
    Some(out)
}

/// The comparable form of a folder: links resolved, one separator, lower case on Windows.
pub fn folder_key_text(z: &Path) -> String {
    let s = crate::snapshots::place::normalized(z).to_string_lossy().replace('/', "\\");
    let s = s.trim_end_matches('\\').to_string();
    if cfg!(windows) {
        s.to_lowercase()
    } else {
        s
    }
}

/// `Zomboid-1a2b3c4d`: the folder's name and a short hash of its full path.
pub fn zomboid_key(z: &Path) -> String {
    let text = folder_key_text(z);
    let hash = format!("{:x}", Sha256::digest(text.as_bytes()));
    let name: String = crate::snapshots::place::normalized(z)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .take(32)
        .collect();
    format!("{}-{}", if name.is_empty() { "Zomboid".to_string() } else { name }, &hash[..8])
}

/// A Zomboid folder's part of the Studio folder.
pub fn zomboid_part(home: &Path, z: &Path) -> PathBuf {
    home.join("zomboid").join(zomboid_key(z))
}

/// `name` joined to `z` one part at a time, as the callers always did.
fn legacy_join(z: &Path, name: &str) -> PathBuf {
    parts(name).into_iter().fold(z.to_path_buf(), |p, c| p.join(c))
}

/// Where the Studio file `name` (its legacy path in the Zomboid folder `z`) is, with `home` the
/// Studio folder (None = not chosen: `z/name`, exactly as before).
pub fn zfile_in(home: Option<&Path>, z: &Path, name: &str) -> PathBuf {
    match (home, zomboid_rel(name)) {
        (Some(h), Some(rel)) => zomboid_part(h, z).join(rel),
        _ => legacy_join(z, name),
    }
}

static RECORDED: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Notes in a Zomboid folder's part which folder it belongs to, once per run.
fn record_folder(home: &Path, z: &Path) {
    if cfg!(test) {
        return;
    }
    let key = zomboid_key(z);
    {
        let mut done = RECORDED.lock().unwrap_or_else(|e| e.into_inner());
        if done.contains(&key) {
            return;
        }
        done.push(key);
    }
    let part = zomboid_part(home, z);
    let file = part.join(FOLDER_RECORD);
    if !home.is_dir() || recovery::problem(&env()).is_some() {
        return;
    }
    let stamped = std::fs::read_to_string(&file).is_ok_and(|t| t.contains("\"resolved\""));
    if !stamped && z.is_dir() && std::fs::create_dir_all(&part).is_ok() {
        let _ = std::fs::write(&file, adopt::record_json(z));
    }
}

/// Where the Studio file `name` of the Zomboid folder `z` is now. `name` is the path the Studio
/// always used inside that folder (`PZModStudio_Instances`, `PZModStudio_Cache/api`...).
pub fn zfile(z: &Path, name: &str) -> PathBuf {
    let home = home();
    if let (Some(h), true) = (home.as_deref(), zomboid_rel(name).is_some()) {
        record_folder(h, z);
    }
    zfile_in(home.as_deref(), z, name)
}

/// `zomboid.studio("PZModStudio_Instances")`: `zfile` as a method of any path, so a caller that
/// joined a Studio name to a Zomboid folder reads the same and finds it wherever it is now.
pub trait StudioJoin {
    fn studio(&self, name: &str) -> PathBuf;
}

impl<P: AsRef<Path> + ?Sized> StudioJoin for P {
    fn studio(&self, name: &str) -> PathBuf {
        zfile(self.as_ref(), name)
    }
}

/// The Zomboid folder a Studio path belongs to: the inverse of `zfile_in` for a path made from
/// `name` (`PZModStudio_Instances` -> its Zomboid folder). In the Studio folder it is read from the
/// part's `zomboid_folder.json`; not chosen, the name's parts are taken off, as callers did with
/// `parent()`.
pub fn zomboid_of_in(home: Option<&Path>, path: &Path, name: &str) -> Option<PathBuf> {
    if let (Some(h), Some(_)) = (home, zomboid_rel(name)) {
        let root = h.join("zomboid");
        if let Ok(rest) = path.strip_prefix(&root) {
            let key = rest.components().next()?;
            let text = std::fs::read_to_string(root.join(key.as_os_str()).join(FOLDER_RECORD)).ok()?;
            let v: serde_json::Value = serde_json::from_str(&text).ok()?;
            return v.get("zomboid").and_then(|z| z.as_str()).map(PathBuf::from);
        }
    }
    let mut p = path;
    for _ in parts(name) {
        p = p.parent()?;
    }
    Some(p.to_path_buf())
}

pub fn zomboid_of(path: &Path, name: &str) -> Option<PathBuf> {
    zomboid_of_in(home().as_deref(), path, name)
}

/// Writes which Zomboid folder a part belongs to (the move does it for every folder it moves).
pub fn write_folder_record(home: &Path, z: &Path) -> std::io::Result<()> {
    let part = zomboid_part(home, z);
    std::fs::create_dir_all(&part)?;
    std::fs::write(part.join(FOLDER_RECORD), adopt::record_json(z))
}

#[cfg(test)]
mod tests {
    use super::moving::{self, Sources};
    use super::*;
    use std::fs;

    pub(super) struct Tmp(pub(super) PathBuf);
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    pub(super) fn tmp(tag: &str) -> Tmp {
        let t = Tmp(std::env::temp_dir().join(format!("pzms-home-{}-{}", tag, std::process::id())));
        let _ = fs::remove_dir_all(&t.0);
        fs::create_dir_all(&t.0).unwrap();
        t
    }

    pub(super) fn test_env(t: &Tmp) -> Env {
        Env { exe_dir: Some(t.0.join("exe")), config_dir: Some(t.0.join("appdata/PZModStudio")), local_dir: Some(t.0.join("local/com.pzmodstudio.app")) }
    }

    pub(super) fn put(path: &Path, text: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    fn pointer_text(home: &Path) -> String {
        serde_json::to_string(&Pointer { home: home.to_string_lossy().to_string(), ..Default::default() }).unwrap()
    }

    #[test]
    fn no_pointer_means_not_chosen() {
        let t = tmp("none");
        let env = test_env(&t);
        assert_eq!(resolve(&env), Resolved { home: None, source: Source::None });
        assert_eq!(resolve(&super::env()).home, None);
    }

    #[test]
    fn the_pointer_beside_the_exe_wins_over_the_one_in_appdata() {
        let t = tmp("prec");
        let env = test_env(&t);
        put(&t.0.join("appdata/PZModStudio").join(FALLBACK_FILE), &pointer_text(&t.0.join("B")));
        assert_eq!(resolve(&env), Resolved { home: Some(t.0.join("B")), source: Source::AppData });
        put(&t.0.join("exe").join(POINTER_FILE), &pointer_text(&t.0.join("A")));
        assert_eq!(resolve(&env), Resolved { home: Some(t.0.join("A")), source: Source::BesideExe });
        put(&t.0.join("exe").join(POINTER_FILE), "{}");
        assert_eq!(resolve(&env).home, Some(t.0.join("B")));
        put(&t.0.join("appdata/PZModStudio").join(FALLBACK_FILE), r#"{"declined":true}"#);
        assert_eq!(resolve(&env).home, None);
        assert!(answer(&env).declined);
    }

    #[test]
    fn a_relative_pointer_beside_the_exe_is_read_from_the_exe_folder() {
        let t = tmp("rel");
        let env = test_env(&t);
        put(&t.0.join("exe").join(POINTER_FILE), r#"{"home":"Studio data"}"#);
        assert_eq!(resolve(&env).home, Some(t.0.join("exe").join("Studio data")));
    }

    #[test]
    fn not_chosen_keeps_every_path_where_it_always_was() {
        let z = Path::new(r"C:\Users\p\Zomboid");
        for (legacy, _) in ZOMBOID_ITEMS {
            let joined = legacy.split('/').fold(z.to_path_buf(), |p, c| p.join(c));
            assert_eq!(zfile_in(None, z, legacy), joined, "{}", legacy);
        }
        assert_eq!(zfile_in(None, z, "PZModStudio_Backups/mods"), z.join("PZModStudio_Backups").join("mods"));
        assert_eq!(zfile_in(None, z, "PZModStudio_Cache/game_news.json"), z.join("PZModStudio_Cache").join("game_news.json"));
        assert_eq!(settings_path_in(None, Some(Path::new("C:/a/PZModStudio")), "paths.json"), Some(Path::new("C:/a/PZModStudio").join("paths.json")));
        assert_eq!(zfile(z, "PZModStudio_Instances"), z.join("PZModStudio_Instances"));
    }

    #[test]
    fn chosen_puts_each_name_in_its_group_and_keeps_what_the_game_needs() {
        let home = Path::new(r"D:\PZModStudio");
        let z = Path::new(r"C:\Users\p\Zomboid");
        let part = zomboid_part(home, z);
        assert!(part.starts_with(home.join("zomboid")));
        assert_eq!(zfile_in(Some(home), z, "PZModStudio_Instances"), part.join("profiles").join("instances"));
        assert_eq!(zfile_in(Some(home), z, "PZModStudio_Learned.json"), part.join("brain").join("learned.json"));
        assert_eq!(zfile_in(Some(home), z, "PZModStudio_Cache/api/jars"), part.join("cache").join("api").join("jars"));
        assert_eq!(zfile_in(Some(home), z, "PZModStudio_Backups"), part.join("backups").join("files"));
        assert_eq!(zfile_in(Some(home), z, "PZModStudio_Backups/profiles"), part.join("backups").join("files").join("profiles"));
        for stays in ["PZModStudio_Backups/mods", "PZModStudio_Backups/saves/Sandbox", "PZModStudio_ProfileSaves", "PZModStudio_Bin", "PZModStudio_Staging", "PZModStudio_Snapshots"] {
            assert!(zfile_in(Some(home), z, stays).starts_with(z), "{}", stays);
        }
        for game in ["mods", "Lua/PZModStudio_LinkLive.txt", "Saves", "console.txt", "PZModStudio_DataFolder.json"] {
            assert_eq!(zfile_in(Some(home), z, game), game.split('/').fold(z.to_path_buf(), |p, c| p.join(c)));
        }
        assert_eq!(settings_path_in(Some(home), None, "window.json"), Some(home.join("settings").join("window.json")));
    }

    #[test]
    fn two_zomboid_folders_never_share_a_part() {
        let t = tmp("keys");
        let a = t.0.join("Zomboid");
        let b = t.0.join("Zomboid2");
        let c = t.0.join("other").join("Zomboid");
        for d in [&a, &b, &c] {
            fs::create_dir_all(d).unwrap();
        }
        let home = t.0.join("home");
        let parts: Vec<PathBuf> = [&a, &b, &c].iter().map(|d| zfile_in(Some(&home), d, "PZModStudio_Instances")).collect();
        assert_ne!(parts[0], parts[1]);
        assert_ne!(parts[0], parts[2], "same name, other place: other part");
        assert!(zomboid_key(&a).starts_with("Zomboid-") && zomboid_key(&b).starts_with("Zomboid2-"));
        let again = PathBuf::from(format!("{}/", a.to_string_lossy()));
        assert_eq!(zomboid_key(&a), zomboid_key(&again));
    }

    pub(super) fn legacy_pc(t: &Tmp) -> (Env, Sources, PathBuf) {
        super::moving::copy_only(true);
        let env = test_env(t);
        let z = t.0.join("Zomboid");
        let config = t.0.join("appdata/PZModStudio");
        put(&config.join("paths.json"), r#"{"user_zomboid_dir":"x"}"#);
        put(&config.join("appearance/look.json"), "{}");
        put(&config.join("media/pictures/groups/abc.png"), "png");
        put(&z.join("PZModStudio_Instances/inst_1.json"), r#"{"id":"inst_1"}"#);
        put(&z.join("PZModStudio_Learned.json"), "{}");
        put(&z.join("PZModStudio_Cache/api/x.json"), "cached");
        put(&z.join("PZModStudio_Backups/default.txt.1.bak"), "old list");
        put(&z.join("PZModStudio_Backups/mods/Foo-1/mod.info"), "id=Foo");
        put(&z.join("PZModStudio_Versions/heads/1.json"), "{}");
        put(&z.join("PZModStudio_Origins.json"), &serde_json::json!({ "Foo": { "origin": { "kind": "compat", "workshop_id": null, "source_dir": z.join("PZModStudio_Versions/heads/1.json").to_string_lossy(), "changes": [] }, "installed_at": "" } }).to_string());
        put(&z.join("mods/default.txt"), "VERSION = 1,");
        put(&z.join("mods/Z_StudioLink/mod.info"), "id=Z_StudioLink");
        put(&z.join("Lua/PZModStudio_LinkLive.txt"), "live");
        put(&z.join("Saves/Sandbox/w/map.bin"), "save");
        put(&z.join("console.txt"), "log");
        put(&t.0.join("local/com.pzmodstudio.app/EBWebView/Default/Local Storage/leveldb/1.ldb"), "ls");
        put(&t.0.join("local/com.pzmodstudio.app/EBWebView/Default/Cache/big"), "cache");
        let src = Sources { config_dir: Some(config), zomboid_dirs: vec![z.clone()], local_dir: env.local_dir.clone() };
        (env, src, z)
    }

    pub(super) fn no_space(_: &Path) -> Option<(u64, u64)> {
        None
    }

    #[test]
    fn moving_copies_checks_switches_then_tidies_and_leaves_the_games_files() {
        let t = tmp("move");
        let (env, src, z) = legacy_pc(&t);
        fs::create_dir_all(env.exe_dir.as_ref().unwrap()).unwrap();
        assert!(moving::legacy_data(&src));
        let chosen = t.0.join("Studio");
        let plan = moving::plan(&src, &chosen, &[], false, false, no_space);
        assert!(plan.problem.is_none(), "{:?}", plan.problem);
        assert!(plan.items.iter().any(|i| i.group == "profiles") && plan.items.iter().any(|i| i.group == "settings") && plan.items.iter().any(|i| i.group == "webview" && i.later));
        assert!(plan.stays.iter().any(|s| s.what == "PZModStudio_Backups/mods"));

        let out = moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
        assert!(out.files >= 9, "{:?}", out);
        assert_eq!(resolve(&env), Resolved { home: Some(chosen.clone()), source: Source::BesideExe });
        assert_eq!(answer(&env).home, chosen.to_string_lossy());
        assert!(answer(&env).moving_to.is_empty());
        let inst = zfile_in(Some(&chosen), &z, "PZModStudio_Instances").join("inst_1.json");
        assert_eq!(fs::read_to_string(&inst).unwrap(), r#"{"id":"inst_1"}"#);
        assert_eq!(fs::read_to_string(chosen.join("settings/paths.json")).unwrap(), r#"{"user_zomboid_dir":"x"}"#);
        assert!(chosen.join("media/pictures/groups/abc.png").is_file());
        let origins = fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Origins.json")).unwrap();
        assert!(origins.contains(&*zfile_in(Some(&chosen), &z, "PZModStudio_Versions").to_string_lossy().replace('\\', "\\\\")), "{}", origins);
        assert!(z.join("PZModStudio_Instances/inst_1.json").is_file());

        let tidied = moving::tidy(&chosen).unwrap();
        assert!(tidied.left.is_empty(), "{:?}", tidied.left);
        assert!(!z.join("PZModStudio_Instances").exists());
        assert!(!z.join("PZModStudio_Learned.json").exists());
        assert!(!t.0.join("appdata/PZModStudio/paths.json").exists());
        assert!(t.0.join("appdata/PZModStudio").join(FALLBACK_FILE).is_file(), "the fallback pointer stays");
        for keep in ["mods/default.txt", "mods/Z_StudioLink/mod.info", "Lua/PZModStudio_LinkLive.txt", "Saves/Sandbox/w/map.bin", "console.txt", "PZModStudio_Backups/mods/Foo-1/mod.info"] {
            assert!(z.join(keep).is_file(), "{}", keep);
        }
        assert!(!z.join("PZModStudio_Backups/default.txt.1.bak").exists());

        let web = moving::prepare_webview(&env, &chosen).unwrap();
        assert!(web.join("EBWebView/Default/Local Storage/leveldb/1.ldb").is_file());
        assert!(!web.join("EBWebView/Default/Cache").exists());
        assert!(!t.0.join("local/com.pzmodstudio.app/EBWebView").exists());
    }

    #[test]
    fn moving_is_refused_while_the_game_or_the_server_runs_and_nothing_is_written() {
        let t = tmp("refuse");
        let (env, src, z) = legacy_pc(&t);
        let chosen = t.0.join("Studio");
        let e = moving::copy_and_switch(&env, &src, &chosen, &[], true, false, no_space, &|_, _| {}, &|| false).unwrap_err();
        assert!(e.starts_with("game_running"), "{}", e);
        let e = moving::copy_and_switch(&env, &src, &chosen, &[], false, true, no_space, &|_, _| {}, &|| false).unwrap_err();
        assert!(e.starts_with("server_running"), "{}", e);
        assert!(!chosen.exists());
        assert_eq!(resolve(&env).home, None);
        let e = moving::copy_and_switch(&env, &src, &z.join("Studio"), &[(z.clone(), "a Zomboid folder".into())], false, false, no_space, &|_, _| {}, &|| false).unwrap_err();
        assert!(e.starts_with("bad_folder"), "{}", e);
        let p = moving::plan(&src, &chosen, &[], false, false, |_| Some((10, 1000)));
        assert!(p.problem.unwrap().starts_with("no_room"));
    }

    #[test]
    fn a_move_cut_short_resumes_or_is_undone_without_touching_the_originals() {
        let t = tmp("resume");
        let (env, src, z) = legacy_pc(&t);
        let chosen = t.0.join("Studio");
        let e = moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| true).unwrap_err();
        assert!(e.starts_with("stopped"), "{}", e);
        assert_eq!(answer(&env).moving_to, chosen.to_string_lossy());
        assert_eq!(moving::read_journal(&chosen).unwrap().phase, "copying");
        assert_eq!(resolve(&env).home, None);
        moving::cancel(&env).unwrap();
        assert!(answer(&env).moving_to.is_empty());
        assert!(!moving::journal_path(&chosen).exists());
        assert!(z.join("PZModStudio_Instances/inst_1.json").is_file());

        let _ = moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| true);
        let first = zfile_in(Some(&chosen), &z, "PZModStudio_Learned.json");
        put(&first, "{}");
        put(&z.join("PZModStudio_Instances/inst_1.json"), r#"{"id":"inst_1","name":"changed"}"#);
        moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
        assert_eq!(fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Instances").join("inst_1.json")).unwrap(), r#"{"id":"inst_1","name":"changed"}"#);
        assert_eq!(resolve(&env).home, Some(chosen.clone()));
    }

    #[test]
    fn the_tidy_keeps_an_original_that_changed_after_the_copy() {
        let t = tmp("changed");
        let (env, src, z) = legacy_pc(&t);
        let chosen = t.0.join("Studio");
        moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
        put(&z.join("PZModStudio_Learned.json"), r#"{"written":"after the switch"}"#);
        let tidied = moving::tidy(&chosen).unwrap();
        assert_eq!(tidied.left.len(), 1, "{:?}", tidied.left);
        assert!(z.join("PZModStudio_Learned.json").is_file());
        assert_eq!(moving::read_journal(&chosen).unwrap().phase, "done");
    }

    #[test]
    fn a_chosen_folder_with_other_things_gets_a_studio_folder_inside() {
        let t = tmp("target");
        let busy = t.0.join("Games");
        put(&busy.join("other.txt"), "x");
        assert_eq!(moving::target_for(&busy), busy.join(moving::DIR_NAME));
        assert_eq!(moving::target_for(&t.0.join("New")), t.0.join("New"));
    }

    #[test]
    fn the_mcp_server_reads_the_same_folder_as_the_app() {
        let t = tmp("mcp");
        let env = test_env(&t);
        put(&t.0.join("exe").join(POINTER_FILE), &pointer_text(&t.0.join("Studio")));
        let z = t.0.join("Zomboid");
        fs::create_dir_all(&z).unwrap();
        let app = with_test_env(env.clone(), || zfile(&z, "PZModStudio_Learned.json"));
        let mcp = with_test_env(env, || crate::mcp::studio_home_report());
        assert_eq!(app, zfile_in(Some(&t.0.join("Studio")), &z, "PZModStudio_Learned.json"));
        assert_eq!(mcp["home"], serde_json::json!(t.0.join("Studio").to_string_lossy()));
        assert_eq!(mcp["legacy"], serde_json::json!(false));
    }

    #[test]
    fn once_a_studio_folder_is_in_use_a_second_move_is_refused() {
        let t = tmp("again");
        let (env, src, _) = legacy_pc(&t);
        let chosen = t.0.join("Studio");
        moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
        let e = moving::copy_and_switch(&env, &src, &t.0.join("Other"), &[], false, false, no_space, &|_, _| {}, &|| false).unwrap_err();
        assert!(e.starts_with("already"), "{}", e);
        assert!(!t.0.join("Other").exists());
        assert_eq!(resolve(&env).home, Some(chosen));
    }

    #[test]
    fn a_profiles_folder_finds_its_zomboid_folder_in_both_layouts() {
        let t = tmp("inverse");
        let (env, src, z) = legacy_pc(&t);
        let legacy = zfile_in(None, &z, "PZModStudio_Instances");
        assert_eq!(zomboid_of_in(None, &legacy, "PZModStudio_Instances"), Some(z.clone()));
        assert_eq!(zomboid_of_in(None, &z.join("PZModStudio_Cache").join("api"), "PZModStudio_Cache/api"), Some(z.clone()));
        let chosen = t.0.join("Studio");
        moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
        let moved = zfile_in(Some(&chosen), &z, "PZModStudio_Instances");
        assert_eq!(zomboid_of_in(Some(&chosen), &moved, "PZModStudio_Instances"), Some(z.clone()));
    }
}
