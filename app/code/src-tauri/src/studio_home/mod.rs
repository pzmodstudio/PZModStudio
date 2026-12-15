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
pub mod app;
pub mod back_app;
pub mod copying;
pub mod layout;
pub mod measure;
pub mod moving;
pub mod relocate;
pub mod relocate_run;
pub mod renaming;
pub mod repoint;

#[cfg(test)]
mod adopt_tests;
#[cfg(test)]
mod relocate_tests;
#[cfg(test)]
mod rename_tests;
#[cfg(test)]
mod tests;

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
    "paths.json",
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
