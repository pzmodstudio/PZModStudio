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
use std::cell::RefCell;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use super::{resolve, s, zfile_in, zomboid_rel, Env, Pointer, ZOMBOID_ITEMS};
use crate::jobs;
use crate::snapshots::place::{copy_hashed, copy_hashed_with, hash_file, inside, is_drive_root, is_empty_dir, normalized, same_path};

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
    pub renames: Vec<JRename>,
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
            found(m.len());
            out.push((root.to_path_buf(), m.len()));
        }
        return out;
    }
    for e in walkdir::WalkDir::new(root).follow_links(false).into_iter().flatten() {
        if e.file_type().is_file() {
            if stopped() {
                break;
            }
            let size = e.metadata().map(|m| m.len()).unwrap_or(0);
            found(size);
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
            if stopped() {
                break;
            }
            let size = e.metadata().map(|m| m.len()).unwrap_or(0);
            found(size);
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
        free.filter(|f| *f < needed).map(|f| format!("no_room: {} has {} free; the Studio's things take {}.", plan.drive, crate::disk_usage::size_text(f), crate::disk_usage::size_text(plan.bytes)))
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
        let _w = watch(0, |t| jobs::totals(t.bytes, t.files), jobs::stop_asked);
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

    let mut guard = Guard::new(env, &home);
    jobs::note("renaming");
    rename_all(src, &home, &mut journal, stop)?;
    let (renamed_bytes, renamed_files) = drop_renamed(&mut pairs, &mut journal);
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
        let copied = match copy_pass(&mut journal, &save, tick, stop, pass == 0) {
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
        if old.is_dir() || store_renamed(&journal, &old) {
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
    let out = tidy_journal(&mut j);
    write_journal(home, &j)?;
    Ok(out)
}

/// The Studio's own log and the records of the window and of the copies under way: rewritten all
/// the time, never worth keeping an old place for.
pub(super) fn transient(from: &Path) -> bool {
    from.components().any(|c| c.as_os_str() == "PZModStudio_Logs") || from.file_name().is_some_and(|n| n == "jobs.json" || n == "window.json")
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
        put_back(&home)?;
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
    copy_webview(&old, &dest).then_some(dir)
}

/// Whether there is anything of the Studio in the usual places (a player who already used it).
pub fn legacy_data(src: &Sources) -> bool {
    let settings = src.config_dir.as_ref().is_some_and(|c| super::SETTINGS_ITEMS.iter().any(|n| c.join(n).exists()) || c.join("media").is_dir());
    settings || src.zomboid_dirs.iter().any(|z| moving_roots().iter().any(|n| z.join(n).exists()))
}

pub type Save<'a> = &'a dyn Fn(&Journal) -> Result<(), String>;

pub fn add_pairs(j: &mut Journal, pairs: &Pairs) {
    let mut known: HashSet<String> = j.files.iter().map(|f| f.from.clone()).collect();
    for (from, to, size) in pairs {
        if known.insert(s(from)) {
            j.files.push(JFile { from: s(from), to: s(to), hash: String::new(), dest_hash: String::new(), size: *size });
        }
    }
}

pub fn copy_pass(j: &mut Journal, save: Save, tick: &dyn Fn(u64, u64), stop: &dyn Fn() -> bool, first: bool) -> Result<u64, String> {
    let mut copied = 0u64;
    for f in j.files.iter_mut() {
        if stop() {
            return Err(STOPPED.into());
        }
        let from = Path::new(&f.from);
        if !from.is_file() {
            continue;
        }
        let now_hash = hash_file(from).map_err(|e| format!("Cannot read {}: {}", from.display(), e))?;
        let dest = Path::new(&f.to);
        let up_to_date = !f.hash.is_empty() && f.hash == now_hash && dest.is_file() && hash_file(dest).is_ok_and(|h| h == f.dest_hash || h == now_hash);
        if up_to_date {
            if first {
                tick(f.size, 1);
            }
            continue;
        }
        if dest.is_file() {
            writable(dest);
        }
        let h = copy_hashed_with(from, dest, f.size >= 4 << 20).map_err(|e| format!("Copying {} failed: {}. Nothing was removed.", from.display(), e))?;
        let back = hash_file(dest).map_err(|e| format!("Cannot read the copy {}: {}", dest.display(), e))?;
        if back != h {
            return Err(format!("The copy of {} does not match the original. Nothing was removed.", from.display()));
        }
        f.hash = h.clone();
        f.dest_hash = h;
        f.size = fs::metadata(from).map(|m| m.len()).unwrap_or(f.size);
        copied += 1;
        if first {
            tick(f.size, 1);
        }
    }
    save(j)?;
    Ok(copied)
}

pub fn writable(path: &Path) {
    let Ok(m) = fs::symlink_metadata(path) else { return };
    let mut p = m.permissions();
    if p.readonly() && !crate::platform::is_link(path) {
        #[allow(clippy::permissions_set_readonly_false)]
        p.set_readonly(false);
        let _ = fs::set_permissions(path, p);
    }
}

pub fn remove_file(path: &Path) -> bool {
    if fs::remove_file(path).is_ok() {
        return true;
    }
    writable(path);
    fs::remove_file(path).is_ok()
}

pub fn tidy_journal(j: &mut Journal) -> Tidied {
    let mut out = Tidied { left: back_again(j), ..Default::default() };
    for f in j.files.iter().chain(j.already.iter()) {
        let from = Path::new(&f.from);
        if !from.is_file() {
            continue;
        }
        let to = Path::new(&f.to);
        let same = !f.hash.is_empty() && hash_file(from).is_ok_and(|h| h == f.hash);
        let copy_ok = to.is_file() && hash_file(to).is_ok_and(|h| h == f.dest_hash || h == f.hash);
        if ((same && copy_ok) || (transient(from) && to.is_file())) && remove_file(from) {
            out.removed += 1;
        } else {
            out.left.push(f.from.clone());
        }
    }
    for root in &j.roots {
        remove_empty(Path::new(root));
    }
    for part in &j.parts {
        let part = Path::new(part);
        let _ = fs::remove_file(part.join(super::FOLDER_RECORD));
        remove_empty(part);
    }
    if !j.from_home.is_empty() {
        let old = Path::new(&j.from_home);
        if read_journal(old).is_some_and(|o| o.phase == "done") {
            let _ = fs::remove_file(journal_path(old));
        }
        for sub in ["settings", "zomboid", "media"] {
            remove_empty(&old.join(sub));
        }
        let _ = fs::remove_dir(old);
    }
    j.left = out.left.clone();
    j.phase = "done".into();
    j.finished_at = now();
    out
}

pub fn remove_empty(dir: &Path) {
    if !dir.is_dir() {
        return;
    }
    let mut dirs: Vec<PathBuf> = walkdir::WalkDir::new(dir).follow_links(false).into_iter().flatten().filter(|e| e.file_type().is_dir()).map(|e| e.path().to_path_buf()).collect();
    dirs.sort_by_key(|d| std::cmp::Reverse(d.components().count()));
    for d in dirs {
        let _ = fs::remove_dir(&d);
    }
}

pub const WEBVIEW_CACHES: &[&str] = &["Cache", "Code Cache", "GPUCache", "GrShaderCache", "ShaderCache", "DawnCache", "DawnGraphiteCache", "DawnWebGPUCache", "Crashpad", "component_crx_cache"];

pub fn is_webview_cache(path: &Path, root: &Path) -> bool {
    path != root && path.file_name().is_some_and(|n| WEBVIEW_CACHES.iter().any(|c| n.to_string_lossy().eq_ignore_ascii_case(c)))
}

pub fn copy_webview(old: &Path, dest: &Path) -> bool {
    let Some(parent) = dest.parent() else { return false };
    let part = parent.join("EBWebView.part");
    let _ = fs::remove_dir_all(&part);
    for e in walkdir::WalkDir::new(old).follow_links(false).into_iter().filter_entry(|e| !is_webview_cache(e.path(), old)).flatten() {
        if !e.file_type().is_file() {
            continue;
        }
        let Ok(rel) = e.path().strip_prefix(old) else { continue };
        let to = part.join(rel);
        match copy_hashed(e.path(), &to) {
            Ok(h) if hash_file(&to).is_ok_and(|b| b == h) => {}
            _ => {
                let _ = fs::remove_dir_all(&part);
                return false;
            }
        }
    }
    if fs::create_dir_all(&part).is_err() || fs::rename(&part, dest).is_err() {
        let _ = fs::remove_dir_all(&part);
        return false;
    }
    let _ = fs::remove_dir_all(old);
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct JRename {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub done: bool,
}

#[cfg(test)]
thread_local! {
    static COPY_ONLY: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

#[cfg(test)]
pub fn copy_only(on: bool) {
    COPY_ONLY.with(|c| c.set(on));
}

fn renames_allowed() -> bool {
    #[cfg(test)]
    {
        !COPY_ONLY.with(|c| c.get())
    }
    #[cfg(not(test))]
    {
        true
    }
}

pub fn same_volume(a: &Path, b: &Path) -> bool {
    let name = |p: &Path| crate::disk_usage::disk_name(&normalized(p));
    renames_allowed() && name(a).eq_ignore_ascii_case(&name(b))
}

pub fn units(src: &Sources, home: &Path) -> Vec<(PathBuf, PathBuf)> {
    let mut out = Vec::new();
    if let Some(config) = &src.config_dir {
        for name in super::SETTINGS_ITEMS {
            let from = config.join(name);
            if from.exists() {
                out.push((from, home.join("settings").join(name)));
            }
        }
        if config.join("media").is_dir() && media_is_default(config) {
            out.push((config.join("media"), home.join("media")));
        }
    }
    for z in &src.zomboid_dirs {
        for first in moving_roots() {
            zomboid_units(z, home, first, &mut out);
        }
    }
    out.retain(|(from, _)| !transient(from));
    out
}

fn zomboid_units(z: &Path, home: &Path, rel: &str, out: &mut Vec<(PathBuf, PathBuf)>) {
    if skipped(rel) || super::zomboid_rel(rel).is_none() {
        return;
    }
    let from = rel.split('/').fold(z.to_path_buf(), |p, c| p.join(c));
    if !from.exists() {
        return;
    }
    let prefix = format!("{}/", rel);
    if from.is_file() || !super::ZOMBOID_ITEMS.iter().any(|(l, _)| l.starts_with(&prefix)) {
        out.push((from, super::zfile_in(Some(home), z, rel)));
        return;
    }
    for e in fs::read_dir(&from).into_iter().flatten().flatten() {
        zomboid_units(z, home, &format!("{}{}", prefix, e.file_name().to_string_lossy()), out);
    }
}

pub(super) fn settle(j: &mut Journal) {
    for r in j.renames.iter_mut().filter(|r| !r.done) {
        r.done = !Path::new(&r.from).exists() && Path::new(&r.to).exists();
    }
    j.renames.retain(|r| r.done);
}

pub fn rename_all(src: &Sources, home: &Path, j: &mut Journal, stop: &dyn Fn() -> bool) -> Result<(), String> {
    settle(j);
    for (from, to) in units(src, home) {
        let f = s(&from);
        if j.renames.iter().any(|r| r.from == f) || to.exists() || !same_volume(&from, home) {
            continue;
        }
        if stop() {
            write_journal(home, j)?;
            return Err(STOPPED.into());
        }
        j.renames.push(JRename { from: f, to: s(&to), done: false });
        write_journal(home, j)?;
        if rename_one(&from, &to) {
            if let Some(r) = j.renames.last_mut() {
                r.done = true;
            }
        } else {
            j.renames.pop();
        }
        write_journal(home, j)?;
    }
    Ok(())
}

pub(super) fn rename_one(from: &Path, to: &Path) -> bool {
    let store = from.file_name().is_some_and(|n| n == crate::snapshots::store::STORE_DIR || n == "versions") && from.is_dir();
    let lock = match store.then(|| crate::snapshots::store::Store::in_dir(from).lock(0)) {
        Some(Err(_)) => return false,
        other => other.and_then(Result::ok),
    };
    let ok = move_path(from, to).is_ok();
    if ok && lock.is_some() {
        let _ = fs::remove_file(to.join(crate::snapshots::store::LOCK_FILE));
    }
    drop(lock);
    ok
}

fn move_path(from: &Path, to: &Path) -> std::io::Result<()> {
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::rename(normalized(from), normalized(to))
}

pub fn drop_renamed(pairs: &mut Pairs, j: &mut Journal) -> (u64, u64) {
    let done: Vec<PathBuf> = j.renames.iter().filter(|r| r.done).map(|r| PathBuf::from(&r.from)).collect();
    let under = |p: &Path| done.iter().any(|d| p.starts_with(d));
    let (mut bytes, mut files) = (0, 0);
    pairs.retain(|(from, _, size)| {
        let renamed = under(from);
        if renamed {
            bytes += size;
            files += 1;
        }
        !renamed
    });
    j.files.retain(|f| !under(Path::new(&f.from)));
    (bytes, files)
}

pub fn store_renamed(j: &Journal, old: &Path) -> bool {
    j.renames.iter().any(|r| r.done && Path::new(&r.from) == old)
}

pub fn put_back(home: &Path) -> Result<u64, String> {
    let Some(mut j) = read_journal(home) else { return Ok(0) };
    if j.phase == "done" || j.renames.is_empty() {
        return Ok(0);
    }
    let out = put_back_journal(&mut j);
    write_journal(home, &j)?;
    out
}

pub fn put_back_journal(j: &mut Journal) -> Result<u64, String> {
    settle(j);
    let mut back = 0;
    let mut failed: Vec<String> = Vec::new();
    for r in j.renames.iter_mut().rev() {
        let (from, to) = (Path::new(&r.from), Path::new(&r.to));
        if !to.exists() {
            r.done = false;
        } else if from.exists() {
            failed.push(format!("{} (something new is in its old place)", r.to));
        } else {
            match move_path(to, from) {
                Ok(()) => {
                    r.done = false;
                    back += 1;
                }
                Err(e) => failed.push(format!("{} ({})", r.to, e)),
            }
        }
    }
    j.renames.retain(|r| r.done);
    for (old, new) in std::mem::take(&mut j.store_moves) {
        if let Some(z) = Path::new(&old).parent() {
            let origins = z.join("PZModStudio_Origins.json");
            if origins.is_file() {
                let _ = repoint_file(&origins, Path::new(&new), Path::new(&old));
            }
        }
    }
    j.phase = "copying".into();
    if failed.is_empty() {
        Ok(back)
    } else {
        Err(format!("These could not be put back in their old place: {}", failed.join(", ")))
    }
}

pub fn back_again(j: &Journal) -> Vec<String> {
    j.renames.iter().filter(|r| r.done && Path::new(&r.from).exists()).map(|r| r.from.clone()).collect()
}

pub struct Guard {
    env: Env,
    home: PathBuf,
    pub armed: bool,
}

impl Guard {
    pub fn new(env: &Env, home: &Path) -> Guard {
        Guard { env: env.clone(), home: home.to_path_buf(), armed: true }
    }
}

impl Drop for Guard {
    fn drop(&mut self) {
        if self.armed && !resolve(&self.env).home.is_some_and(|h| same_path(&h, &self.home)) {
            if let Err(e) = put_back(&self.home) {
                crate::diagnostics::log("WARN", &format!("Studio folder: {}", e));
            }
        }
    }
}

pub const MEASURE_EVENT: &str = "studio-home-measure";
const EVERY: Duration = Duration::from_millis(150);

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
pub struct Tick {
    pub ticket: u64,
    pub files: u64,
    pub bytes: u64,
    pub done: bool,
}

type Sink = Box<dyn Fn(Tick)>;
type Stop = Box<dyn Fn() -> bool>;

struct Watch {
    sink: Sink,
    stop: Stop,
    tick: Tick,
    last: Option<Instant>,
}

thread_local! {
    static WATCH: RefCell<Option<Watch>> = const { RefCell::new(None) };
}

pub struct Watching;

impl Drop for Watching {
    fn drop(&mut self) {
        let Some(mut w) = WATCH.with(|c| c.borrow_mut().take()) else { return };
        if !(w.stop)() {
            w.tick.done = true;
            (w.sink)(w.tick.clone());
        }
    }
}

pub fn watch(ticket: u64, sink: impl Fn(Tick) + 'static, stop: impl Fn() -> bool + 'static) -> Watching {
    let tick = Tick { ticket, ..Default::default() };
    WATCH.with(|c| *c.borrow_mut() = Some(Watch { sink: Box::new(sink), stop: Box::new(stop), tick, last: None }));
    Watching
}

pub fn found(bytes: u64) {
    WATCH.with(|c| {
        let mut slot = c.borrow_mut();
        let Some(w) = slot.as_mut() else { return };
        w.tick.files += 1;
        w.tick.bytes += bytes;
        if w.last.is_none_or(|t| t.elapsed() >= EVERY) {
            w.last = Some(Instant::now());
            (w.sink)(w.tick.clone());
        }
    });
}

pub fn stopped() -> bool {
    WATCH.with(|c| c.borrow().as_ref().is_some_and(|w| (w.stop)()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio_home::tests::{legacy_pc, no_space, put, tmp, Tmp};
    use crate::studio_home::{answer, write_answer};
    use std::cell::Cell;
    use std::rc::Rc;

    #[test]
    fn counts_are_throttled_and_the_last_one_is_whole() {
        let seen: Rc<RefCell<Vec<Tick>>> = Rc::default();
        {
            let out = seen.clone();
            let _w = watch(3, move |t| out.borrow_mut().push(t), || false);
            for _ in 0..1000 {
                found(10);
            }
            assert!(!stopped());
        }
        let seen = seen.borrow();
        assert!(seen.len() < 20);
        assert_eq!(seen.last().unwrap(), &Tick { ticket: 3, files: 1000, bytes: 10_000, done: true });
    }

    #[test]
    fn a_stopped_measure_sends_no_last_count() {
        let seen: Rc<RefCell<Vec<Tick>>> = Rc::default();
        {
            let out = seen.clone();
            let _w = watch(1, move |t| out.borrow_mut().push(t), || true);
            assert!(stopped());
        }
        assert!(seen.borrow().iter().all(|t| !t.done));
        found(5);
        assert!(!stopped(), "nothing is counted outside a watch");
    }

    fn renaming_pc(t: &Tmp) -> (Env, Sources, PathBuf) {
        let (env, src, z) = legacy_pc(t);
        copy_only(false);
        fs::create_dir_all(env.exe_dir.as_ref().unwrap()).unwrap();
        for i in 0..50 {
            put(&z.join(format!("PZModStudio_Versions/blobs/ab/{}.bin", i)), &format!("blob {}", i));
        }
        (env, src, z)
    }

    fn move_into(env: &Env, src: &Sources, chosen: &Path, stop: &dyn Fn() -> bool) -> Result<Outcome, String> {
        copy_and_switch(env, src, chosen, &[], false, false, no_space, &|_, _| {}, stop)
    }

    fn originals_in_place(t: &Tmp, z: &Path) {
        for f in ["PZModStudio_Instances/inst_1.json", "PZModStudio_Learned.json", "PZModStudio_Cache/api/x.json", "PZModStudio_Versions/blobs/ab/7.bin", "PZModStudio_Backups/default.txt.1.bak"] {
            assert!(z.join(f).is_file(), "{} is back", f);
        }
        assert!(t.0.join("appdata/PZModStudio/paths.json").is_file());
        assert!(t.0.join("appdata/PZModStudio/media/pictures/groups/abc.png").is_file());
    }

    fn moved_into(chosen: &Path, z: &Path) {
        let inst = zfile_in(Some(chosen), z, "PZModStudio_Instances").join("inst_1.json");
        assert_eq!(fs::read_to_string(inst).unwrap(), r#"{"id":"inst_1"}"#);
        assert!(zfile_in(Some(chosen), z, "PZModStudio_Versions").join("blobs/ab/7.bin").is_file());
        assert!(zfile_in(Some(chosen), z, "PZModStudio_Backups").join("default.txt.1.bak").is_file());
        assert!(chosen.join("settings/paths.json").is_file());
        assert!(chosen.join("media/pictures/groups/abc.png").is_file());
    }

    #[test]
    fn on_one_volume_whole_items_are_renamed_and_nothing_is_left_to_tidy() {
        let t = tmp("ren-move");
        let (env, src, z) = renaming_pc(&t);
        let chosen = t.0.join("Studio");
        let out = move_into(&env, &src, &chosen, &|| false).unwrap();
        assert!(out.renamed >= 8, "{:?}", out);
        assert!(out.files <= 2, "only what is rewritten all the time is copied: {:?}", out);
        assert_eq!(resolve(&env).home, Some(chosen.clone()));
        moved_into(&chosen, &z);
        for gone in ["PZModStudio_Instances", "PZModStudio_Versions", "PZModStudio_Cache", "PZModStudio_Learned.json", "PZModStudio_Backups/default.txt.1.bak", "PZModStudio_VersionsMoving.lock"] {
            assert!(!z.join(gone).exists(), "{}", gone);
        }
        assert!(!t.0.join("appdata/PZModStudio/paths.json").exists());
        for keep in ["PZModStudio_Backups/mods/Foo-1/mod.info", "mods/default.txt", "Saves/Sandbox/w/map.bin"] {
            assert!(z.join(keep).is_file(), "{}", keep);
        }
        let origins = fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Origins.json")).unwrap();
        assert!(origins.contains(&*zfile_in(Some(&chosen), &z, "PZModStudio_Versions").to_string_lossy().replace('\\', "\\\\")), "{}", origins);
        assert!(read_journal(&chosen).unwrap().renames.iter().all(|r| r.done));
        let tidied = tidy(&chosen).unwrap();
        assert!(tidied.left.is_empty(), "{:?}", tidied.left);
        moved_into(&chosen, &z);
    }

    #[test]
    fn a_stop_midway_puts_back_what_was_renamed_and_the_move_resumes() {
        let t = tmp("ren-stop");
        let (env, src, z) = renaming_pc(&t);
        let chosen = t.0.join("Studio");
        let calls = Cell::new(0);
        let stop = || {
            calls.set(calls.get() + 1);
            calls.get() > 3
        };
        let e = move_into(&env, &src, &chosen, &stop).unwrap_err();
        assert!(e.starts_with("stopped"), "{}", e);
        assert_eq!(resolve(&env).home, None);
        assert_eq!(answer(&env).moving_to, chosen.to_string_lossy());
        originals_in_place(&t, &z);
        let j = read_journal(&chosen).unwrap();
        assert!(j.renames.is_empty() && j.phase == "copying", "{:?}", j.renames);
        let out = move_into(&env, &src, &chosen, &|| false).unwrap();
        assert!(out.renamed >= 8, "{:?}", out);
        moved_into(&chosen, &z);
        assert!(!z.join("PZModStudio_Instances").exists());
    }

    #[test]
    fn a_crash_after_renaming_is_undone_by_renaming_back() {
        let t = tmp("ren-undo");
        let (env, src, z) = renaming_pc(&t);
        let chosen = t.0.join("Studio");
        write_answer(&env, &Pointer { moving_to: chosen.to_string_lossy().to_string(), ..Default::default() }).unwrap();
        let mut j = Journal { version: 1, home: chosen.to_string_lossy().to_string(), phase: "copying".into(), ..Default::default() };
        rename_all(&src, &chosen, &mut j, &|| false).unwrap();
        assert!(!z.join("PZModStudio_Instances").exists());
        j.renames.last_mut().unwrap().done = false;
        write_journal(&chosen, &j).unwrap();
        cancel(&env).unwrap();
        originals_in_place(&t, &z);
        assert!(answer(&env).moving_to.is_empty());
        assert!(!chosen.exists(), "nothing is left in the folder that was not used");

        write_answer(&env, &Pointer { moving_to: chosen.to_string_lossy().to_string(), ..Default::default() }).unwrap();
        let mut j = Journal { version: 1, home: chosen.to_string_lossy().to_string(), phase: "copying".into(), ..Default::default() };
        rename_all(&src, &chosen, &mut j, &|| false).unwrap();
        assert!(put_back(&chosen).unwrap() >= 8);
        originals_in_place(&t, &z);
        move_into(&env, &src, &chosen, &|| false).unwrap();
        moved_into(&chosen, &z);
    }

    #[cfg(windows)]
    #[test]
    fn an_item_that_cannot_be_renamed_is_copied_and_checked() {
        use std::os::windows::fs::OpenOptionsExt;
        let t = tmp("ren-held");
        let (env, src, z) = renaming_pc(&t);
        let chosen = t.0.join("Studio");
        let held = z.join("PZModStudio_Cache/api/x.json");
        let handle = fs::OpenOptions::new().read(true).share_mode(1).open(&held).unwrap();
        let out = move_into(&env, &src, &chosen, &|| false).unwrap();
        let j = read_journal(&chosen).unwrap();
        assert!(!j.renames.iter().any(|r| r.from.contains("PZModStudio_Cache")), "{:?}", j.renames);
        assert!(out.renamed >= 7 && out.files >= 1, "{:?}", out);
        assert_eq!(fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Cache/api/x.json")).unwrap(), "cached");
        assert!(held.is_file(), "the original stays until the next start");
        moved_into(&chosen, &z);
        drop(handle);
        assert!(tidy(&chosen).unwrap().left.is_empty());
        assert!(!held.exists());
    }

    #[test]
    fn across_volumes_everything_is_still_copied() {
        let t = tmp("ren-cross");
        let (env, src, z) = renaming_pc(&t);
        copy_only(true);
        let chosen = t.0.join("Studio");
        let out = move_into(&env, &src, &chosen, &|| false).unwrap();
        assert_eq!(out.renamed, 0);
        assert!(out.files >= 55, "{:?}", out);
        moved_into(&chosen, &z);
        originals_in_place(&t, &z);
        assert!(tidy(&chosen).unwrap().left.is_empty());
        assert!(!z.join("PZModStudio_Instances").exists());
        copy_only(false);
        if cfg!(windows) {
            assert!(same_volume(Path::new("C:\\a"), Path::new("C:\\b")));
            assert!(!same_volume(Path::new("C:\\a"), Path::new("Q:\\b")));
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_zomboid_folder_behind_a_junction_is_renamed_on_its_real_volume() {
        let t = tmp("ren-junction");
        let (env, mut src, z) = renaming_pc(&t);
        let real = t.0.join("RealZomboid");
        fs::rename(&z, &real).unwrap();
        let made = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(&z).arg(&real).output().unwrap();
        assert!(made.status.success(), "{:?}", made);
        src.zomboid_dirs = vec![z.clone()];
        let chosen = t.0.join("Studio");
        let out = move_into(&env, &src, &chosen, &|| false).unwrap();
        assert!(out.renamed >= 8, "{:?}", out);
        moved_into(&chosen, &z);
        assert!(!real.join("PZModStudio_Instances").exists());
        assert!(!real.join("PZModStudio_Versions").exists());
        assert!(real.join("mods/default.txt").is_file() && z.join("mods/default.txt").is_file());
        assert!(tidy(&chosen).unwrap().left.is_empty());
        fs::remove_dir(&z).unwrap();
        assert!(real.join("Saves/Sandbox/w/map.bin").is_file(), "removing the junction leaves the real folder");
    }
}
