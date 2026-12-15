//! Moving what the Studio kept in the usual places into a Studio folder, the player's choice.
//!
//! 1. **Copy** (the app runs it, with the game and the Studio's server closed): every file is
//!    copied with its hash, then read again: a file that changed meanwhile, or appeared, is copied
//!    again, until nothing moved. The list is written first to `<home>/move-journal.json`, and the
//!    configuration folder's `home.json` says `moving_to`, so a move cut short is found, finished
//!    or undone; the originals are never touched in this step.
//! 2. **Switch**: the pointer is written (beside the exe, and in `home.json`) and the Studio uses
//!    the new folder from then on; the app starts again.
//! 3. **Tidy** (on that next start, in the background): an original is removed only when it still
//!    has exactly the bytes that were copied and the copy is there with its own; anything that
//!    changed after the copy is left where it was and listed.
//!
//! The window's own data (WebView2) cannot be copied while the window runs: it is copied on the
//! next start, before the window opens, then used from `<home>/webview`.
//!
//! Never moved, whatever the choice: the game's install, Steam's Workshop, the game's files in
//! Zomboid (mods, Lua, default.txt, saves, server settings, logs), the places things are renamed
//! out of Zomboid into (see `super::ZOMBOID_ITEMS`), the game's data folders themselves
//! (pre-release, vanilla) and frozen builds on Steam's drive.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

use super::measure;
use super::{zfile_in, zomboid_rel, Env, Pointer, ZOMBOID_ITEMS};
use crate::jobs;
use super::copying::{self, is_webview_cache};
use crate::snapshots::place::{hash_file, inside, is_drive_root, is_empty_dir, normalized, same_path};

pub const JOURNAL: &str = "move-journal.json";
pub(super) const STOPPED: &str = "stopped: The move was stopped; nothing was removed. It can be finished or undone from Settings.";
/// The folder made inside a chosen folder that already holds other things.
pub const DIR_NAME: &str = "PZModStudio";
/// Room kept free on the destination's drive beyond what is copied.
const MARGIN: u64 = 512 * 1024 * 1024;

/// What is moved from, on this PC.
#[derive(Debug, Clone, Default)]
pub struct Sources {
    /// `%APPDATA%/PZModStudio`.
    pub config_dir: Option<PathBuf>,
    /// The Zomboid folders the Studio keeps things in (the main one, player 2's, the pre-release's).
    pub zomboid_dirs: Vec<PathBuf>,
    /// `%LOCALAPPDATA%/com.pzmodstudio.app` (the window's data, `EBWebView`).
    pub local_dir: Option<PathBuf>,
}

/// One group of what moves, for the player.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PlanItem {
    /// settings, media, webview, profiles, notes, brain, mods, servers, backups, versions,
    /// game-archive, logs, cache.
    pub group: String,
    /// The Zomboid folder it belongs to (None: the app's own).
    pub zomboid: Option<String>,
    pub from: Vec<String>,
    pub to: String,
    pub bytes: u64,
    pub files: u64,
    /// Copied on the next start (the window's data).
    pub later: bool,
}

/// What stays, and why (shown beside the plan).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StayItem {
    pub what: String,
    pub path: String,
    /// game / renamed / data_folder / frozen / chosen
    pub why: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Plan {
    /// The Studio folder the choice makes (the chosen folder, or `PZModStudio` inside it).
    pub home: String,
    pub items: Vec<PlanItem>,
    pub bytes: u64,
    pub files: u64,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    /// Refused, with why (a code then words): `game_running`, `server_running`, `bad_folder`,
    /// `no_room`, `same`.
    pub problem: Option<String>,
    pub stays: Vec<StayItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct JFile {
    pub from: String,
    pub to: String,
    /// The original's hash when it was copied (empty: not copied yet).
    #[serde(default)]
    pub hash: String,
    /// The copy's hash (differs from `hash` only for a record the move rewrote).
    #[serde(default)]
    pub dest_hash: String,
    #[serde(default)]
    pub size: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct Journal {
    pub version: u32,
    pub home: String,
    /// copying -> switched -> done (or cancelled).
    pub phase: String,
    pub started_at: u64,
    #[serde(default)]
    pub switched_at: u64,
    #[serde(default)]
    pub finished_at: u64,
    pub zomboid_dirs: Vec<String>,
    /// The legacy folders and files it moves from (removed once empty after the tidy).
    pub roots: Vec<String>,
    pub files: Vec<JFile>,
    /// Originals left where they were (changed after the copy, or could not be removed).
    #[serde(default)]
    pub left: Vec<String>,
    /// The kept-versions store moved: (old root, new root), for the records naming it.
    #[serde(default)]
    pub store_moves: Vec<(String, String)>,
    #[serde(default)]
    pub renames: Vec<super::renaming::JRename>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub kind: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub from_home: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub already: Vec<JFile>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub parts: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub dest_roots: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub left_behind: Vec<String>,
}

pub fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

/// The first parts of the names that move out of a Zomboid folder.
pub fn moving_roots() -> Vec<&'static str> {
    let mut out: Vec<&str> = Vec::new();
    for (legacy, _) in ZOMBOID_ITEMS {
        let first = legacy.split('/').next().unwrap_or(legacy);
        if zomboid_rel(first).is_some() && !out.contains(&first) {
            out.push(first);
        }
    }
    out
}

/// Files the move never copies: locks and half-written parts.
pub(super) fn skipped(rel: &str) -> bool {
    rel == "PZModStudio_VersionsMoving.lock"
        || rel == format!("PZModStudio_Versions/{}", crate::snapshots::store::LOCK_FILE)
        || rel.starts_with("PZModStudio_Versions/blobs/tmp/")
        || rel.ends_with(".tmp")
        || rel.ends_with(".part")
}

fn files_under(root: &Path) -> Vec<(PathBuf, u64)> {
    let mut out = Vec::new();
    if root.is_file() {
        if let Ok(m) = fs::metadata(root) {
            measure::found(m.len());
            out.push((root.to_path_buf(), m.len()));
        }
        return out;
    }
    for e in walkdir::WalkDir::new(root).follow_links(false).into_iter().flatten() {
        if e.file_type().is_file() {
            if measure::stopped() {
                break;
            }
            let size = e.metadata().map(|m| m.len()).unwrap_or(0);
            measure::found(size);
            out.push((e.path().to_path_buf(), size));
        }
    }
    out
}

fn rel_of(path: &Path, base: &Path) -> Option<String> {
    path.strip_prefix(base).ok().map(|r| r.to_string_lossy().replace('\\', "/"))
}

/// The media folder is the default one (not a folder the player chose).
pub(super) fn media_is_default(config: &Path) -> bool {
    fs::read_to_string(config.join("media_folder.json"))
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.get("dir").and_then(|d| d.as_str()).map(|d| d.trim().is_empty()))
        .unwrap_or(true)
}

/// Every (original, copy) pair of a move into `home`, grouped for the player.
pub fn listing(src: &Sources, home: &Path) -> (Vec<PlanItem>, Pairs, Vec<PathBuf>) {
    let mut items: Vec<PlanItem> = Vec::new();
    let mut pairs: Pairs = Vec::new();
    let mut roots: Vec<PathBuf> = Vec::new();
    let add = |items: &mut Vec<PlanItem>, group: &str, zomboid: Option<String>, from: &Path, to: &Path, size: u64| {
        let to_group = to.to_string_lossy().to_string();
        match items.iter_mut().find(|i| i.group == group && i.zomboid == zomboid) {
            Some(i) => {
                i.bytes += size;
                i.files += 1;
                let f = s(from);
                if !i.from.contains(&f) {
                    i.from.push(f);
                }
            }
            None => items.push(PlanItem { group: group.into(), zomboid, from: vec![s(from)], to: to_group, bytes: size, files: 1, later: false }),
        }
    };
    if let Some(config) = &src.config_dir {
        for name in super::SETTINGS_ITEMS {
            let from = config.join(name);
            if !from.exists() {
                continue;
            }
            roots.push(from.clone());
            for (file, size) in files_under(&from) {
                let rel = rel_of(&file, config).unwrap_or_default();
                if skipped(&rel) {
                    continue;
                }
                let to = rel.split('/').fold(home.join("settings"), |p, c| p.join(c));
                add(&mut items, "settings", None, &from, &home.join("settings"), size);
                pairs.push((file, to, size));
            }
        }
        let media = config.join("media");
        if media.is_dir() && media_is_default(config) {
            roots.push(media.clone());
            for (file, size) in files_under(&media) {
                let rel = rel_of(&file, &media).unwrap_or_default();
                let to = rel.split('/').fold(home.join("media"), |p, c| p.join(c));
                add(&mut items, "media", None, &media, &home.join("media"), size);
                pairs.push((file, to, size));
            }
        }
    }
    for z in &src.zomboid_dirs {
        let zname = s(z);
        for first in moving_roots() {
            let from = z.join(first);
            if !from.exists() {
                continue;
            }
            let mut any = false;
            for (file, size) in files_under(&from) {
                let Some(rel) = rel_of(&file, z) else { continue };
                if skipped(&rel) || zomboid_rel(&rel).is_none() {
                    continue;
                }
                let to = zfile_in(Some(home), z, &rel);
                let group = zomboid_rel(&rel).and_then(|r| r.components().next().map(|c| c.as_os_str().to_string_lossy().to_string())).unwrap_or_default();
                let group = if group.contains('.') { "versions".to_string() } else { group };
                add(&mut items, &group, Some(zname.clone()), &from, &super::zomboid_part(home, z).join(&group), size);
                pairs.push((file, to, size));
                any = true;
            }
            if any {
                roots.push(from);
            }
        }
    }
    if let Some(local) = &src.local_dir {
        let web = local.join("EBWebView");
        if web.is_dir() {
            let (bytes, files) = webview_size(&web);
            items.push(PlanItem { group: "webview".into(), zomboid: None, from: vec![s(&web)], to: s(&super::webview_dir_in(home)), bytes, files, later: true });
        }
    }
    (items, pairs, roots)
}

fn webview_size(web: &Path) -> (u64, u64) {
    let mut bytes = 0;
    let mut files = 0;
    for e in walkdir::WalkDir::new(web).follow_links(false).into_iter().filter_entry(|e| !is_webview_cache(e.path(), web)).flatten() {
        if e.file_type().is_file() {
            if measure::stopped() {
                break;
            }
            let size = e.metadata().map(|m| m.len()).unwrap_or(0);
            measure::found(size);
            bytes += size;
            files += 1;
        }
    }
    (bytes, files)
}

/// A folder that is already a Studio folder (made by a move or a first start).
pub fn is_studio_folder(dir: &Path) -> bool {
    dir.join(JOURNAL).is_file() || dir.join("settings").is_dir() || dir.join("zomboid").is_dir()
}

/// The Studio folder a chosen folder makes: itself when new, empty or already a Studio folder;
/// `PZModStudio` inside it when it holds other things or is a drive's root.
pub fn target_for(chosen: &Path) -> PathBuf {
    if is_drive_root(chosen) || (chosen.exists() && !is_empty_dir(chosen) && !is_studio_folder(chosen)) {
        chosen.join(DIR_NAME)
    } else {
        chosen.to_path_buf()
    }
}

/// Folders a Studio folder may not be in, each named.
pub fn forbidden(paths: &crate::vfs::StudioPaths, zomboid_dirs: &[PathBuf]) -> Vec<(PathBuf, String)> {
    let mut out = Vec::new();
    for z in zomboid_dirs {
        out.push((z.clone(), "a Zomboid folder".to_string()));
    }
    if !paths.pz_install_dir.is_empty() {
        out.push((PathBuf::from(&paths.pz_install_dir), "the game's folder".to_string()));
    }
    if !paths.workshop_dir.is_empty() {
        let ws = PathBuf::from(&paths.workshop_dir);
        out.push((ws.parent().and_then(Path::parent).map(Path::to_path_buf).unwrap_or_else(|| ws.clone()), "Steam's Workshop folder".to_string()));
    }
    out
}

/// What stays outside, for the plan.
pub fn stays(src: &Sources) -> Vec<StayItem> {
    let mut out = Vec::new();
    for z in &src.zomboid_dirs {
        for (what, name) in [("mods", "mods"), ("lua", "Lua"), ("saves", "Saves"), ("server", "Server"), ("default_txt", "mods/default.txt")] {
            let p = z.join(name);
            if p.exists() {
                out.push(StayItem { what: what.into(), path: s(&p), why: "game".into() });
            }
        }
        for (legacy, to) in ZOMBOID_ITEMS {
            if to.is_empty() {
                let p = super::legacy_join(z, legacy);
                if p.exists() {
                    out.push(StayItem { what: legacy.to_string(), path: s(&p), why: "renamed".into() });
                }
            }
        }
    }
    out
}

pub type Pairs = Vec<(PathBuf, PathBuf, u64)>;

/// The plan for moving into the folder the player chose (read-only).
pub fn plan(src: &Sources, chosen: &Path, forbidden: &[(PathBuf, String)], game_running: bool, server_running: bool, space: impl Fn(&Path) -> Option<(u64, u64)>) -> Plan {
    plan_listed(src, chosen, forbidden, game_running, server_running, space).0
}

fn plan_listed(src: &Sources, chosen: &Path, forbidden: &[(PathBuf, String)], game_running: bool, server_running: bool, space: impl Fn(&Path) -> Option<(u64, u64)>) -> (Plan, Pairs, Vec<PathBuf>) {
    let home = target_for(chosen);
    let (items, pairs, roots) = listing(src, &home);
    let bytes: u64 = items.iter().map(|i| i.bytes).sum();
    let files: u64 = items.iter().map(|i| i.files).sum();
    let probe = home.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| home.clone());
    let (free, total) = space(&probe).map(|(f, t)| (Some(f), Some(t))).unwrap_or((None, None));
    let mut plan = Plan {
        home: s(&home),
        items,
        bytes,
        files,
        drive: crate::disk_usage::disk_name(&normalized(&home)),
        free_bytes: free,
        total_bytes: total,
        problem: None,
        stays: stays(src),
    };
    plan.problem = check(&home, forbidden, game_running, server_running).err().or_else(|| {
        let needed: u64 = plan.bytes.saturating_add(MARGIN);
        free.filter(|f| *f < needed).map(|f| format!("no_room: {} has {} MB free; the Studio's things take {} MB.", plan.drive, f >> 20, plan.bytes >> 20))
    });
    (plan, pairs, roots)
}

/// Refusals before anything is written.
pub fn check(home: &Path, forbidden: &[(PathBuf, String)], game_running: bool, server_running: bool) -> Result<(), String> {
    if game_running {
        return Err("game_running: Close the game first: it writes in the Zomboid folder while it runs.".into());
    }
    if server_running {
        return Err("server_running: Stop the Studio's server first.".into());
    }
    if !home.is_absolute() {
        return Err(format!("bad_folder: {} is not a full path (it needs its drive, like D:\\PZModStudio).", home.display()));
    }
    if is_drive_root(home) {
        return Err(format!("bad_folder: The root of a drive ({}) cannot be the Studio folder.", home.display()));
    }
    for (dir, name) in forbidden {
        if inside(home, dir) || inside(dir, home) {
            return Err(format!("bad_folder: {} is inside {} ({}), or holds it; choose a folder of its own.", home.display(), name, dir.display()));
        }
    }
    if home.exists() && !home.is_dir() {
        return Err(format!("bad_folder: {} is a file.", home.display()));
    }
    Ok(())
}

pub fn journal_path(home: &Path) -> PathBuf {
    home.join(JOURNAL)
}

pub fn read_journal(home: &Path) -> Option<Journal> {
    read_journal_file(&journal_path(home))
}

pub fn read_journal_file(file: &Path) -> Option<Journal> {
    serde_json::from_str(&fs::read_to_string(file).ok()?).ok()
}

pub(super) fn write_journal(home: &Path, j: &Journal) -> Result<(), String> {
    write_journal_file(&journal_path(home), j)
}

pub(super) fn write_journal_file(file: &Path, j: &Journal) -> Result<(), String> {
    let dir = file.parent().ok_or("No folder for the journal.")?;
    fs::create_dir_all(dir).map_err(|e| format!("Cannot make {}: {}", dir.display(), e))?;
    let text = serde_json::to_string(j).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(file, text).map_err(|e| e.to_string())
}

/// What a copy did.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Outcome {
    pub home: String,
    pub files: u64,
    pub bytes: u64,
    /// Files copied again because they changed while the copy ran.
    pub again: u64,
    pub renamed: u64,
    pub pointer: String,
}

/// Steps 1 and 2: copies and checks everything, then switches the pointer. `tick` is told each
/// file's bytes. Resumes a move cut short (copies already right are not copied again).
#[allow(clippy::too_many_arguments)]
pub fn copy_and_switch(
    env: &Env,
    src: &Sources,
    chosen: &Path,
    forbidden: &[(PathBuf, String)],
    game_running: bool,
    server_running: bool,
    space: impl Fn(&Path) -> Option<(u64, u64)>,
    tick: &dyn Fn(u64, u64),
    stop: &dyn Fn() -> bool,
) -> Result<Outcome, String> {
    let home = target_for(chosen);
    jobs::note("measuring");
    let (plan, mut pairs, roots) = {
        let _w = measure::watch(0, |t| jobs::totals(t.bytes, t.files), jobs::stop_asked);
        plan_listed(src, chosen, forbidden, game_running, server_running, space)
    };
    if let Some(p) = plan.problem {
        return Err(p);
    }
    jobs::note("preparing");
    if let Some(h) = super::resolve(env).home {
        return Err(if same_path(&h, &home) { "same: The Studio already uses that folder.".to_string() } else { format!("already: The Studio already keeps its things in {}.", h.display()) });
    }
    // A journal of another move still to tidy there: finish it first.
    let mut journal = match read_journal(&home) {
        Some(j) if j.phase == "copying" => j,
        Some(j) if j.phase == "switched" => return Err(format!("busy: A move into {} is still tidying the old places; start the Studio again first.", j.home)),
        _ => Journal { version: 1, home: s(&home), phase: "copying".into(), started_at: now(), ..Default::default() },
    };
    journal.zomboid_dirs = src.zomboid_dirs.iter().map(|z| s(z)).collect();
    let mut answer = super::answer(env);
    answer.moving_to = s(&home);
    answer.declined = false;
    super::write_answer(env, &answer)?;
    fs::create_dir_all(&home).map_err(|e| format!("Cannot make {}: {}", home.display(), e))?;

    // The kept-versions store's rounds wait while it moves.
    let marks: Vec<PathBuf> = src.zomboid_dirs.iter().map(|z| z.join("PZModStudio_VersionsMoving.lock")).collect();
    for (z, m) in src.zomboid_dirs.iter().zip(&marks) {
        if z.join("PZModStudio_Versions").is_dir() {
            let _ = fs::write(m, format!("{} {}", std::process::id(), now()));
        }
    }
    struct Unmark(Vec<PathBuf>);
    impl Drop for Unmark {
        fn drop(&mut self) {
            for m in &self.0 {
                let _ = fs::remove_file(m);
            }
        }
    }
    let _unmark = Unmark(marks);

    let mut guard = super::renaming::Guard::new(env, &home);
    jobs::note("renaming");
    super::renaming::rename_all(src, &home, &mut journal, stop)?;
    let (renamed_bytes, renamed_files) = super::renaming::drop_renamed(&mut pairs, &mut journal);
    tick(renamed_bytes, renamed_files);

    let mut out = Outcome { home: s(&home), ..Default::default() };
    let mut first = Some((pairs, roots));
    // Copy, then look again until a pass copies nothing (at most four passes).
    for pass in 0..4 {
        let (pairs, roots) = first.take().unwrap_or_else(|| {
            jobs::note("recheck");
            let (_, p, r) = listing(src, &home);
            (p, r)
        });
        journal.roots = roots.iter().map(|r| s(r)).collect();
        let mut known: std::collections::HashSet<String> = journal.files.iter().map(|f| f.from.clone()).collect();
        for (from, to, size) in &pairs {
            if known.insert(s(from)) {
                journal.files.push(JFile { from: s(from), to: s(to), hash: String::new(), dest_hash: String::new(), size: *size });
            }
        }
        write_journal(&home, &journal)?;
        if pass == 0 {
            jobs::totals(journal.files.iter().map(|f| f.size).sum::<u64>() + renamed_bytes, journal.files.len() as u64 + renamed_files);
            jobs::note("copying");
        }
        let save = |j: &Journal| write_journal(&home, j);
        let copied = match copying::copy_pass(&mut journal, &save, tick, stop, pass == 0) {
            Ok(n) => n,
            Err(e) => {
                write_journal(&home, &journal)?;
                return Err(e);
            }
        };
        if pass > 0 {
            out.again += copied;
        }
        if copied == 0 {
            break;
        }
    }
    jobs::note("switching");
    // A file that was there and is gone now (the app removed it meanwhile): no copy kept of it.
    journal.files.retain(|f| {
        let gone = !Path::new(&f.from).exists();
        if gone {
            let _ = fs::remove_file(&f.to);
        }
        !gone
    });

    // The kept-versions store moved with its Zomboid folder: the records of copies put back from
    // it name the new folder.
    journal.store_moves.clear();
    for z in &src.zomboid_dirs {
        let old = z.join("PZModStudio_Versions");
        if old.is_dir() || super::renaming::store_renamed(&journal, &old) {
            let new = zfile_in(Some(&home), z, "PZModStudio_Versions");
            journal.store_moves.push((s(&old), s(&new)));
            let origins = zfile_in(Some(&home), z, "PZModStudio_Origins.json");
            if origins.is_file() {
                repoint_file(&origins, &old, &new)?;
                if let Some(f) = journal.files.iter_mut().find(|f| same_path(Path::new(&f.to), &origins)) {
                    f.dest_hash = hash_file(&origins).unwrap_or_default();
                }
            }
        }
    }
    out.files = journal.files.len() as u64;
    out.renamed = journal.renames.len() as u64;
    out.bytes = journal.files.iter().map(|f| f.size).sum();

    // Each Zomboid folder's part says which folder it is (profiles find their Zomboid folder by it).
    for z in &src.zomboid_dirs {
        super::write_folder_record(&home, z).map_err(|e| format!("Cannot write in {}: {}", home.display(), e))?;
    }

    // Switch.
    journal.phase = "switched".into();
    journal.switched_at = now();
    write_journal(&home, &journal)?;
    out.pointer = write_pointer(env, &home)?;
    let mut answer = super::answer(env);
    answer.moving_to.clear();
    answer.declined = false;
    answer.home = s(&home);
    super::write_answer(env, &answer)?;
    guard.armed = false;
    super::reload();
    Ok(out)
}

/// The pointer beside the exe when that folder takes it, and always in `home.json` (found when
/// the exe is moved). Returns the file the Studio reads first.
pub(super) fn write_pointer(env: &Env, home: &Path) -> Result<String, String> {
    let p = Pointer { home: s(home), ..Default::default() };
    let text = serde_json::to_string_pretty(&p).map_err(|e| e.to_string())?;
    if let Some(dir) = &env.exe_dir {
        let file = dir.join(super::POINTER_FILE);
        if crate::load_order::ini_parser::atomic_write(&file, &text).is_ok() {
            return Ok(s(&file));
        }
    }
    let dir = env.config_dir.as_ref().ok_or("No place for the pointer.")?;
    Ok(s(&dir.join(super::FALLBACK_FILE)))
}

/// Points every string of a JSON file that names something inside `from` at `to` instead.
pub(super) fn repoint_file(file: &Path, from: &Path, to: &Path) -> Result<(), String> {
    let text = fs::read_to_string(file).map_err(|e| e.to_string())?;
    let mut v: serde_json::Value = serde_json::from_str(&text).map_err(|e| format!("{}: {}", file.display(), e))?;
    fn walk(v: &mut serde_json::Value, from: &Path, to: &Path) {
        match v {
            serde_json::Value::String(st) => {
                let p = Path::new(st.as_str());
                if inside(p, from) {
                    if let Ok(rest) = normalized(p).strip_prefix(normalized(from)) {
                        *st = s(&to.join(rest));
                    }
                }
            }
            serde_json::Value::Array(a) => a.iter_mut().for_each(|x| walk(x, from, to)),
            serde_json::Value::Object(o) => o.values_mut().for_each(|x| walk(x, from, to)),
            _ => {}
        }
    }
    walk(&mut v, from, to);
    crate::load_order::ini_parser::atomic_write(file, serde_json::to_string_pretty(&v).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

/// What the tidy did.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Tidied {
    pub removed: u64,
    pub left: Vec<String>,
}

/// Step 3: removes each original that still has exactly the copied bytes, when its copy is there
/// with its own; then the legacy folders left empty. The rest stays and is listed.
pub fn tidy(home: &Path) -> Result<Tidied, String> {
    let mut j = read_journal(home).ok_or("No move to finish.")?;
    if j.phase != "switched" {
        return Ok(Tidied { removed: 0, left: j.left });
    }
    let out = copying::tidy_journal(&mut j);
    write_journal(home, &j)?;
    Ok(out)
}

/// The Studio's own log and the records of the window and of the copies under way: rewritten all
/// the time, never worth keeping an old place for.
pub(super) fn transient(from: &Path) -> bool {
    from.components().any(|c| c.as_os_str() == "PZModStudio_Logs") || from.file_name().is_some_and(|n| n == "jobs.json" || n == "window.json")
}

fn remove_empty(dir: &Path) {
    copying::remove_empty(dir)
}

/// Undoes a move cut short before it switched: removes the copies it made (the originals were
/// never touched) and forgets it.
pub fn cancel(env: &Env) -> Result<u64, String> {
    let mut answer = super::answer(env);
    let target = answer.moving_to.trim().to_string();
    if target.is_empty() {
        return Ok(0);
    }
    let home = PathBuf::from(&target);
    let mut removed = 0;
    if let Some(j) = read_journal(&home) {
        if j.phase != "copying" {
            return Err("That move already switched; it cannot be undone this way.".into());
        }
        super::renaming::put_back(&home)?;
        for f in &j.files {
            if Path::new(&f.from).is_file() && fs::remove_file(&f.to).is_ok() {
                removed += 1;
            }
        }
        let _ = fs::remove_file(journal_path(&home));
        for sub in ["settings", "media", "zomboid"] {
            remove_empty(&home.join(sub));
        }
        let _ = fs::remove_dir(&home);
    }
    answer.moving_to.clear();
    super::write_answer(env, &answer)?;
    Ok(removed)
}

/// Before the window opens: once a Studio folder is in use, the window's data is copied into
/// `<home>/webview` the first time (caches left out), then the old folder removed. Returns the
/// folder the window should use, or None to leave it where it is (the copy failed: tried again
/// next start).
pub fn prepare_webview(env: &Env, home: &Path) -> Option<PathBuf> {
    let dir = super::webview_dir_in(home);
    let dest = dir.join("EBWebView");
    if dest.is_dir() {
        return Some(dir);
    }
    let moved_from = read_journal(home).filter(|j| j.kind == "folder" && !j.from_home.is_empty()).map(|j| super::webview_dir_in(Path::new(&j.from_home)).join("EBWebView"));
    let Some(old) = moved_from.or_else(|| env.local_dir.as_ref().map(|l| l.join("EBWebView"))).filter(|p| p.is_dir()) else {
        let _ = fs::create_dir_all(&dir);
        return Some(dir);
    };
    copying::copy_webview(&old, &dest).then_some(dir)
}

/// Whether there is anything of the Studio in the usual places (a player who already used it).
pub fn legacy_data(src: &Sources) -> bool {
    let settings = src.config_dir.as_ref().is_some_and(|c| super::SETTINGS_ITEMS.iter().any(|n| c.join(n).exists()) || c.join("media").is_dir());
    settings || src.zomboid_dirs.iter().any(|z| moving_roots().iter().any(|n| z.join(n).exists()))
}
