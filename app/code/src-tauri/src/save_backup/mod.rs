//! Save backups: a zip of a save folder, checked after it is written, before anything risky
//! happens to that save.
//!
//! A save is `<Zomboid>/Saves/<mode>/<world>/`, thousands of small files the game rewrites as it
//! plays. Losing one to a mod update, a mod taken out, or a list the game emptied is what players
//! fear most, and Steam keeps no history of either. So the Studio zips a save:
//! - when the player leaves it (back to the menu, or the game closes while in it),
//! - before it loads with mods that changed since its last session (the Link mod asks and waits),
//! - before the Studio or the Link changes it (giving it the profile's mods, a restore),
//! - when the player asks.
//!
//! Each backup is `<Zomboid>/PZModStudio_SaveBackups/<mode>/<world>/<stamp>-<reason>.zip` with a
//! `.json` beside it. The zip is written as `.part`, opened again and read to the end (which
//! checks every entry's CRC) and compared with the files it was made from; only then is it named
//! `.zip` and given its `.json`, so a backup with a `.json` is a whole, readable one. Nothing is
//! started without the room for it on the disk. A save that has not changed since its newest
//! backup is not zipped again. The newest `KEEP_AUTOMATIC` automatic backups of a save are kept;
//! the ones the player made or marked are kept until the player removes them.

pub mod commands;
pub mod inside;
pub mod maps;
pub mod profile_mods;

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub const BACKUP_DIR: &str = "PZModStudio_SaveBackups";
/// Automatic backups kept per save; older ones go when a new one is made.
pub const KEEP_AUTOMATIC: usize = 5;
/// Room left free on the disk after a backup, on top of the save's own size.
const SPARE_BYTES: u64 = 256 * 1024 * 1024;

/// Why a backup was made. The ones the player makes are kept until removed.
pub const REASON_MANUAL: &str = "manual";
pub const REASON_EXIT: &str = "exit";
pub const REASON_BEFORE_LOAD: &str = "before-load";
pub const REASON_BEFORE_FIX: &str = "before-fix";
pub const REASON_BEFORE_RESTORE: &str = "before-restore";
const REASONS: &[&str] = &[REASON_MANUAL, REASON_EXIT, REASON_BEFORE_LOAD, REASON_BEFORE_FIX, REASON_BEFORE_RESTORE];

/// One backup of one save, as its `.json` describes it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BackupEntry {
    /// The zip's file name.
    pub file: String,
    pub reason: String,
    /// When it was made (unix seconds).
    pub at: u64,
    /// The zip's size on disk.
    pub zip_bytes: u64,
    /// The save's size and file count when it was made.
    pub save_bytes: u64,
    pub files: u64,
    /// Newest modification time in the save then: unchanged since means nothing to back up.
    pub save_newest: u64,
    /// The save's mod list then (its mods.txt).
    pub mods: Vec<String>,
    /// Kept until the player removes it (never pruned).
    pub kept: bool,
    /// Opened again after writing and every entry read back with a matching CRC.
    pub verified: bool,
}

/// What a backup call did.
#[derive(Debug, Clone, Serialize)]
pub struct BackupOutcome {
    pub entry: BackupEntry,
    /// The save had not changed since this (already existing) backup: nothing was written.
    pub unchanged: bool,
    /// Automatic backups taken out to keep `KEEP_AUTOMATIC`.
    pub pruned: Vec<String>,
}

/// A save folder as it is on disk now.
#[derive(Debug, Clone, Default)]
struct Scan {
    bytes: u64,
    /// Files, relative to the save, with `/`, and their sizes.
    files: Vec<(String, u64)>,
    /// Folders with nothing in them, so a restore gives them back.
    empty_dirs: Vec<String>,
    newest: u64,
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn mtime_secs(meta: &fs::Metadata) -> u64 {
    meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn saves_dir(user_zomboid_dir: &Path) -> PathBuf {
    user_zomboid_dir.join("Saves")
}

/// Where the backups of the saves in place are kept: the shared ones' at the root, a profile's own
/// in `@<profile>` beside them (two profiles' worlds can share a name; their backups must not).
fn backups_root(user_zomboid_dir: &Path) -> PathBuf {
    let set = crate::profile_saves::state(user_zomboid_dir).current;
    if set == crate::profile_saves::SHARED {
        user_zomboid_dir.studio(BACKUP_DIR)
    } else {
        user_zomboid_dir.studio(BACKUP_DIR).join(format!("@{}", set))
    }
}

/// `<mode>/<world>` -> the two names, refusing anything that is not exactly two plain names.
fn split_id(save_id: &str) -> Result<(String, String), String> {
    let parts: Vec<&str> = save_id.split(['/', '\\']).collect();
    let plain = |p: &str| {
        !p.is_empty() && p != "." && p != ".." && !p.starts_with('.') && Path::new(p).components().all(|c| matches!(c, Component::Normal(_)))
    };
    match parts.as_slice() {
        [mode, world] if plain(mode) && plain(world) => Ok((mode.to_string(), world.to_string())),
        _ => Err(format!("\"{}\" is not a save (expected <mode>/<world>).", save_id)),
    }
}

fn save_dir(user_zomboid_dir: &Path, save_id: &str) -> Result<PathBuf, String> {
    let (mode, world) = split_id(save_id)?;
    Ok(saves_dir(user_zomboid_dir).join(mode).join(world))
}

fn backup_dir_of(user_zomboid_dir: &Path, save_id: &str) -> Result<PathBuf, String> {
    let (mode, world) = split_id(save_id)?;
    Ok(backups_root(user_zomboid_dir).join(mode).join(world))
}

/// Every save on disk, as `<mode>/<world>`.
pub fn list_saves(user_zomboid_dir: &Path) -> Vec<String> {
    let mut out = Vec::new();
    let Ok(modes) = fs::read_dir(saves_dir(user_zomboid_dir)) else { return out };
    for mode in modes.flatten().filter(|e| e.path().is_dir()) {
        let Ok(worlds) = fs::read_dir(mode.path()) else { continue };
        for world in worlds.flatten().filter(|e| e.path().is_dir()) {
            let id = format!("{}/{}", mode.file_name().to_string_lossy(), world.file_name().to_string_lossy());
            if split_id(&id).is_ok() {
                out.push(id);
            }
        }
    }
    out.sort();
    out
}

fn scan(dir: &Path) -> Result<Scan, String> {
    let mut out = Scan::default();
    for entry in walkdir::WalkDir::new(dir).follow_links(false).min_depth(1) {
        let entry = entry.map_err(|e| format!("Cannot read the save: {}", e))?;
        let rel = entry.path().strip_prefix(dir).map_err(|e| e.to_string())?;
        let rel = rel.to_string_lossy().replace('\\', "/");
        let meta = entry.metadata().map_err(|e| format!("Cannot read {}: {}", rel, e))?;
        out.newest = out.newest.max(mtime_secs(&meta));
        if meta.is_dir() {
            if fs::read_dir(entry.path()).map(|mut d| d.next().is_none()).unwrap_or(false) {
                out.empty_dirs.push(rel);
            }
        } else if meta.is_file() {
            out.bytes += meta.len();
            out.files.push((rel, meta.len()));
        }
    }
    Ok(out)
}

/// The save's own mod list (its mods.txt), in order.
pub fn save_mods(save_dir: &Path) -> Vec<String> {
    let path = save_dir.join("mods.txt");
    if !path.is_file() {
        return Vec::new();
    }
    crate::load_order::ini_parser::parse_default_txt(&path)
}

/// Free and total bytes of the disk holding `path` (the nearest folder that exists).
pub fn disk_space(path: &Path) -> Option<(u64, u64)> {
    let mut probe = path.to_path_buf();
    while !probe.exists() {
        probe = probe.parent()?.to_path_buf();
    }
    disk_space_of(&probe)
}

#[cfg(windows)]
fn disk_space_of(path: &Path) -> Option<(u64, u64)> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    let (mut free, mut total, mut _all_free) = (0u64, 0u64, 0u64);
    // SAFETY: a NUL-terminated path and three valid out pointers.
    let ok = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut free, &mut total, &mut _all_free) };
    (ok != 0).then_some((free, total))
}

#[cfg(not(windows))]
fn disk_space_of(path: &Path) -> Option<(u64, u64)> {
    crate::platform::disk_space(path)
}

/// The backups of a save, newest first. Zips without their `.json` are not counted: they never
/// finished (or were never checked).
pub fn backups_of(user_zomboid_dir: &Path, save_id: &str) -> Vec<BackupEntry> {
    let Ok(dir) = backup_dir_of(user_zomboid_dir, save_id) else { return Vec::new() };
    let mut out: Vec<BackupEntry> = fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
        .filter_map(|e| serde_json::from_str::<BackupEntry>(&fs::read_to_string(e.path()).ok()?).ok())
        .filter(|b| dir.join(&b.file).is_file())
        .collect();
    out.sort_by(|a, b| b.at.cmp(&a.at).then_with(|| b.file.cmp(&a.file)));
    out
}

fn sidecar(zip: &Path) -> PathBuf {
    zip.with_extension("json")
}

// Two backups of one save never run at once (the exit one and a before-load one could meet).
static BUSY: Mutex<Option<HashSet<String>>> = Mutex::new(None);

struct Busy(String);
impl Busy {
    fn take(save_id: &str) -> Result<Busy, String> {
        let mut guard = BUSY.lock().map_err(|_| "Backups are stuck; restart PZ Mod Studio.".to_string())?;
        let set = guard.get_or_insert_with(HashSet::new);
        if !set.insert(save_id.to_string()) {
            return Err(format!("This save is already being backed up ({}).", save_id));
        }
        Ok(Busy(save_id.to_string()))
    }
}
impl Drop for Busy {
    fn drop(&mut self) {
        if let Ok(mut guard) = BUSY.lock() {
            if let Some(set) = guard.as_mut() {
                set.remove(&self.0);
            }
        }
    }
}

/// Whether a backup of the save is running now.
pub fn is_busy(save_path: &str) -> bool {
    BUSY.lock().ok().and_then(|g| g.as_ref().map(|s| s.contains(save_path))).unwrap_or(false)
}

/// Zips the files of `scan` from `src` into `dest`.
fn write_zip(src: &Path, scan: &Scan, dest: &Path) -> Result<(), String> {
    let file = fs::File::create(dest).map_err(|e| format!("Cannot create {}: {}", dest.display(), e))?;
    let mut zip = zip::ZipWriter::new(io::BufWriter::new(file));
    // Fast deflate: a save is mostly binary chunks, and the player is waiting.
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .compression_level(Some(1))
        .large_file(true);
    for dir in &scan.empty_dirs {
        zip.add_directory(dir.as_str(), options).map_err(|e| format!("Cannot write the backup: {}", e))?;
    }
    for (rel, _) in &scan.files {
        if crate::jobs::stop_asked() {
            return Err("cancelled".to_string());
        }
        zip.start_file(rel.as_str(), options).map_err(|e| format!("Cannot write the backup: {}", e))?;
        let mut input = fs::File::open(src.join(rel)).map_err(|e| format!("Cannot read {} of the save: {}", rel, e))?;
        let n = io::copy(&mut input, &mut zip).map_err(|e| format!("Cannot back up {}: {}", rel, e))?;
        crate::jobs::tick(n, 1);
    }
    let writer = zip.finish().map_err(|e| format!("Cannot finish the backup: {}", e))?;
    let file = writer.into_inner().map_err(|e| format!("Cannot finish the backup: {}", e.error()))?;
    file.sync_all().map_err(|e| format!("Cannot finish the backup: {}", e))
}

/// Opens a backup and reads every entry to the end, which checks its CRC. With `expected`, the
/// entries must also be exactly those files with those sizes. Returns the files it holds.
fn verify_zip(zip_path: &Path, expected: Option<&Scan>) -> Result<u64, String> {
    let file = fs::File::open(zip_path).map_err(|e| format!("Cannot open the backup: {}", e))?;
    let mut archive = zip::ZipArchive::new(io::BufReader::new(file)).map_err(|e| format!("The backup is not a readable zip: {}", e))?;
    let mut files = 0u64;
    let mut sizes: std::collections::HashMap<String, u64> = std::collections::HashMap::new();
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| format!("The backup has a damaged entry: {}", e))?;
        if entry.enclosed_name().is_none() {
            return Err(format!("The backup has an unsafe path: {}", entry.name()));
        }
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().to_string();
        let read = io::copy(&mut entry, &mut io::sink()).map_err(|e| format!("{} does not read back from the backup: {}", name, e))?;
        if read != entry.size() {
            return Err(format!("{} reads back {} bytes from the backup, not {}.", name, read, entry.size()));
        }
        sizes.insert(name, read);
        files += 1;
    }
    if let Some(scan) = expected {
        if files != scan.files.len() as u64 {
            return Err(format!("The backup holds {} files; the save has {}.", files, scan.files.len()));
        }
        for (rel, size) in &scan.files {
            match sizes.get(rel) {
                Some(s) if s == size => {}
                Some(s) => return Err(format!("{} is {} bytes in the backup and {} in the save.", rel, s, size)),
                None => return Err(format!("{} is missing from the backup.", rel)),
            }
        }
    }
    Ok(files)
}

fn write_sidecar(zip_path: &Path, entry: &BackupEntry) -> Result<(), String> {
    let text = serde_json::to_string_pretty(entry).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(sidecar(zip_path), text).map_err(|e| format!("Cannot record the backup: {}", e))
}

/// Takes out the automatic backups of a save past the newest `KEEP_AUTOMATIC`. Never one that
/// is kept, and never `spare` (the one just made).
fn prune(dir: &Path, all: &[BackupEntry], spare: &str) -> Vec<String> {
    let mut removed = Vec::new();
    for entry in all.iter().filter(|b| !b.kept).skip(KEEP_AUTOMATIC) {
        if entry.file == spare {
            continue;
        }
        let zip = dir.join(&entry.file);
        if fs::remove_file(&zip).is_ok() {
            let _ = fs::remove_file(sidecar(&zip));
            removed.push(entry.file.clone());
        }
    }
    removed
}

/// Leftovers of backups that never finished (the app closed while zipping).
fn sweep_parts(dir: &Path) {
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        if e.file_name().to_string_lossy().ends_with(".zip.part") {
            let _ = fs::remove_file(e.path());
        }
    }
}

/// Backs a save up. `kept`: never pruned (the player's own backups). A save unchanged since its
/// newest backup is not zipped again; that backup is returned with `unchanged`.
/// From this size a backup is listed as a copy beside the downloads.
const BIG_BACKUP_BYTES: u64 = 64 << 20;

pub fn backup_save(user_zomboid_dir: &Path, save_id: &str, reason: &str, kept: bool) -> Result<BackupOutcome, String> {
    if !REASONS.contains(&reason) {
        return Err(format!("Unknown backup reason \"{}\".", reason));
    }
    let src = save_dir(user_zomboid_dir, save_id)?;
    if !src.is_dir() {
        return Err(format!("There is no save {}.", save_id));
    }
    let _busy = Busy::take(&src.to_string_lossy())?;
    let dir = backup_dir_of(user_zomboid_dir, save_id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Cannot create {}: {}", dir.display(), e))?;
    sweep_parts(&dir);

    let scan = scan(&src)?;
    let existing = backups_of(user_zomboid_dir, save_id);
    if let Some(newest) = existing.first() {
        if newest.verified && newest.save_newest == scan.newest && newest.save_bytes == scan.bytes && newest.files == scan.files.len() as u64 {
            let mut entry = newest.clone();
            if kept && !entry.kept {
                entry.kept = true;
                write_sidecar(&dir.join(&entry.file), &entry)?;
            }
            return Ok(BackupOutcome { entry, unchanged: true, pruned: Vec::new() });
        }
    }

    // Room for it: the zip can be as big as the save, and the disk keeps some spare.
    if let Some((free, _)) = disk_space(&dir) {
        let needed = scan.bytes + SPARE_BYTES;
        if free < needed {
            return Err(format!(
                "Not enough free space to back up {} ({}): the disk has {} free and the backup needs up to {}.",
                save_id,
                crate::disk_usage::size_text(scan.bytes),
                crate::disk_usage::size_text(free),
                crate::disk_usage::size_text(needed)
            ));
        }
    }

    let at = now_secs();
    let stamp = chrono::Local::now().format("%Y-%m-%d_%H-%M-%S-%3f").to_string();
    let mut name = format!("{}-{}.zip", stamp, reason);
    let mut n = 1;
    while dir.join(&name).exists() {
        n += 1;
        name = format!("{}-{}-{}.zip", stamp, reason, n);
    }
    let final_path = dir.join(&name);
    let part = dir.join(format!("{}.part", name));
    // A big save shows as a copy beside the downloads; a stop leaves no backup and the save as it is.
    let write = || write_zip(&src, &scan, &part).and_then(|_| verify_zip(&part, Some(&scan)));
    let result = if scan.bytes >= BIG_BACKUP_BYTES {
        let spec = crate::jobs::Spec::new("save_backup", save_id).from_to(&src, &final_path).totals(scan.bytes, scan.files.len() as u64).cancellable("no_backup");
        crate::jobs::run(spec, |_| write())
    } else {
        write()
    };
    if let Err(e) = result {
        let _ = fs::remove_file(&part);
        return Err(e);
    }
    fs::rename(&part, &final_path).map_err(|e| {
        let _ = fs::remove_file(&part);
        format!("Cannot finish the backup: {}", e)
    })?;
    let entry = BackupEntry {
        file: name.clone(),
        reason: reason.to_string(),
        at,
        zip_bytes: fs::metadata(&final_path).map(|m| m.len()).unwrap_or(0),
        save_bytes: scan.bytes,
        files: scan.files.len() as u64,
        save_newest: scan.newest,
        mods: save_mods(&src),
        kept,
        verified: true,
    };
    if let Err(e) = write_sidecar(&final_path, &entry) {
        let _ = fs::remove_file(&final_path);
        return Err(e);
    }
    let pruned = prune(&dir, &backups_of(user_zomboid_dir, save_id), &name);
    Ok(BackupOutcome { entry, unchanged: false, pruned })
}

/// The backup's file inside its save's folder, refusing any other path.
fn backup_file(user_zomboid_dir: &Path, save_id: &str, file: &str) -> Result<PathBuf, String> {
    if file.is_empty() || file.contains(['/', '\\']) || !file.ends_with(".zip") || file.starts_with('.') {
        return Err(format!("\"{}\" is not a backup.", file));
    }
    let path = backup_dir_of(user_zomboid_dir, save_id)?.join(file);
    if !path.is_file() {
        return Err(format!("There is no backup {} of {}.", file, save_id));
    }
    Ok(path)
}

/// Marks a backup kept (never pruned) or automatic again.
pub fn set_kept(user_zomboid_dir: &Path, save_id: &str, file: &str, kept: bool) -> Result<BackupEntry, String> {
    let zip = backup_file(user_zomboid_dir, save_id, file)?;
    let mut entry = backups_of(user_zomboid_dir, save_id)
        .into_iter()
        .find(|b| b.file == file)
        .ok_or_else(|| format!("{} has no record; it may not have finished.", file))?;
    entry.kept = kept;
    write_sidecar(&zip, &entry)?;
    Ok(entry)
}

/// Removes one backup (the zip and its record).
pub fn delete_backup(user_zomboid_dir: &Path, save_id: &str, file: &str) -> Result<(), String> {
    let zip = backup_file(user_zomboid_dir, save_id, file)?;
    fs::remove_file(&zip).map_err(|e| format!("Cannot remove {}: {}", file, e))?;
    let _ = fs::remove_file(sidecar(&zip));
    Ok(())
}

/// Puts a backup back as the save. The game must be closed. The backup is checked first, the
/// save as it is now is backed up first, the backup is unpacked beside the save, and only then
/// are the two swapped; if the swap fails the save is put back as it was.
pub fn restore_backup(user_zomboid_dir: &Path, save_id: &str, file: &str, game_running: bool) -> Result<Option<BackupOutcome>, String> {
    if game_running {
        return Err("Close Project Zomboid first: the game keeps the save open while it runs.".to_string());
    }
    let zip_path = backup_file(user_zomboid_dir, save_id, file)?;
    verify_zip(&zip_path, None).map_err(|e| format!("The backup cannot be restored: {}", e))?;
    let target = save_dir(user_zomboid_dir, save_id)?;
    let parent = target.parent().ok_or("The save has no folder.")?.to_path_buf();
    fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
    let world = target.file_name().ok_or("The save has no name.")?.to_string_lossy().to_string();

    // Room to unpack it beside the save.
    let unpacked: u64 = {
        let f = fs::File::open(&zip_path).map_err(|e| e.to_string())?;
        let mut a = zip::ZipArchive::new(io::BufReader::new(f)).map_err(|e| e.to_string())?;
        (0..a.len()).filter_map(|i| a.by_index(i).ok().map(|e| e.size())).sum()
    };
    if let Some((free, _)) = disk_space(&parent) {
        if free < unpacked + SPARE_BYTES {
            return Err(format!("Not enough free space to restore: it unpacks to {} and the disk has {} free.", crate::disk_usage::size_text(unpacked), crate::disk_usage::size_text(free)));
        }
    }

    let before = if target.is_dir() { Some(backup_save(user_zomboid_dir, save_id, REASON_BEFORE_RESTORE, false)?) } else { None };

    let staging = parent.join(format!(".{}.pzms-restore", world));
    let old = parent.join(format!(".{}.pzms-old", world));
    if old.exists() {
        return Err(format!("{} is left from an earlier restore; move it away first.", old.display()));
    }
    let _ = fs::remove_dir_all(&staging);
    fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    let unpack = (|| -> Result<(), String> {
        let f = fs::File::open(&zip_path).map_err(|e| e.to_string())?;
        let mut archive = zip::ZipArchive::new(io::BufReader::new(f)).map_err(|e| e.to_string())?;
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
            let rel = entry.enclosed_name().ok_or_else(|| format!("Unsafe path in the backup: {}", entry.name()))?;
            let out = staging.join(rel);
            if entry.is_dir() {
                fs::create_dir_all(&out).map_err(|e| e.to_string())?;
                continue;
            }
            if let Some(p) = out.parent() {
                fs::create_dir_all(p).map_err(|e| e.to_string())?;
            }
            let mut w = fs::File::create(&out).map_err(|e| format!("Cannot write {}: {}", out.display(), e))?;
            io::copy(&mut entry, &mut w).map_err(|e| format!("Cannot unpack {}: {}", entry.name(), e))?;
        }
        Ok(())
    })();
    if let Err(e) = unpack {
        let _ = fs::remove_dir_all(&staging);
        return Err(e);
    }
    if target.exists() {
        fs::rename(&target, &old).map_err(|e| {
            let _ = fs::remove_dir_all(&staging);
            format!("Cannot move the save aside (is something using it?): {}", e)
        })?;
    }
    if let Err(e) = fs::rename(&staging, &target) {
        if old.exists() {
            let _ = fs::rename(&old, &target);
        }
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("Cannot put the backup in place; the save is as it was: {}", e));
    }
    // The save as it was is in the before-restore backup.
    let _ = fs::remove_dir_all(&old);
    Ok(before)
}

/// Copies a save to `<world>_copy` (or `_copy2`, ...) beside it, for playing a save whose mods
/// changed without risking the save itself. The copy is made in a hidden folder first and
/// only then given its name, so a half-made copy never shows in the game's Load list. Returns
/// the copy's `<mode>/<world>`.
pub fn copy_save(user_zomboid_dir: &Path, save_id: &str) -> Result<String, String> {
    copy_world(user_zomboid_dir, user_zomboid_dir, save_id, false)
}

pub fn preview_candidate(root: &Path, id: &str) -> bool {
    let Ok((mode, _)) = split_id(id) else { return false };
    let Ok(src) = save_dir(root, id) else { return false };
    !mode.eq_ignore_ascii_case("Multiplayer") && !crate::platform::is_link_or_unreadable(&src)
        && maps::read_map_ver(&src).is_some_and(|(version, _)| version > 0)
}

pub fn copy_world(user_zomboid_dir: &Path, target: &Path, save_id: &str, preview: bool) -> Result<String, String> {
    let (mode, world) = split_id(save_id)?;
    let src = save_dir(user_zomboid_dir, save_id)?;
    if preview && !preview_candidate(user_zomboid_dir, save_id) {
        return Err("Choose a single-player save with a valid map_ver.bin.".into());
    }
    if !src.is_dir() {
        return Err(format!("There is no save {}.", save_id));
    }
    let scan = scan(&src)?;
    let root = saves_dir(target);
    let parent = root.join(&mode);
    for path in [&root, &parent] {
        if !path.exists() {
            fs::create_dir(path).map_err(|e| e.to_string())?;
        }
        if preview && crate::platform::is_link_or_unreadable(path) {
            return Err("The destination must not be a link.".into());
        }
    }
    if let Some((free, _)) = disk_space(&parent) {
        if free < scan.bytes + SPARE_BYTES {
            return Err(format!("Not enough free space to copy {} ({}): the disk has {} free.", save_id, crate::disk_usage::size_text(scan.bytes), crate::disk_usage::size_text(free)));
        }
    }
    let mut name = if preview { world.clone() } else { format!("{}_copy", world) };
    let mut n = 1;
    while parent.join(&name).exists() {
        n += 1;
        name = format!("{}_copy{}", world, n);
    }
    let staging = parent.join(format!(".{}.pzms-copy", name));
    fs::create_dir(&staging).map_err(|e| e.to_string())?;
    let copied = (|| -> Result<(), String> {
        for dir in &scan.empty_dirs {
            fs::create_dir_all(staging.join(dir)).map_err(|e| e.to_string())?;
        }
        for (rel, _) in &scan.files {
            let to = staging.join(rel);
            if let Some(p) = to.parent() {
                fs::create_dir_all(p).map_err(|e| e.to_string())?;
            }
            fs::copy(src.join(rel), &to).map_err(|e| format!("Cannot copy {}: {}", rel, e))?;
        }
        Ok(())
    })();
    if let Err(e) = copied {
        let _ = fs::remove_dir_all(&staging);
        return Err(e);
    }
    fs::rename(&staging, parent.join(&name)).map_err(|e| {
        let _ = fs::remove_dir_all(&staging);
        format!("Cannot name the copy: {}", e)
    })?;
    Ok(format!("{}/{}", mode, name))
}

/// The game build a save's world version (`map_ver.bin`) was written by. The game bumps the
/// version when the save format changes, not on every build, so a version names the first build
/// that wrote it and the ones after it until the next bump (pzdataspec's version_mapping, MIT,
/// checked against saves here: 42.21 writes 249 too).
pub fn build_of_world_version(version: i32) -> Option<&'static str> {
    Some(match version {
        143 => "40.43",
        195 => "41.78",
        241 => "42.13",
        243 => "42.14",
        244 => "42.15",
        245 => "42.16-42.18",
        247 => "42.19",
        249 => "42.20+",
        _ => return None,
    })
}

/// One save, for the Saves screen.
#[derive(Debug, Clone, Serialize)]
pub struct SaveSummary {
    /// `<mode>/<world>`.
    pub id: String,
    pub mode: String,
    pub world: String,
    pub bytes: u64,
    pub files: u64,
    /// Newest modification in the save (unix seconds): when it was last played or saved.
    pub modified: u64,
    pub mods: Vec<String>,
    pub backups: Vec<BackupEntry>,
    /// Unchanged since its newest backup.
    pub backed_up: bool,
    pub busy: bool,
    /// The save format's version (`map_ver.bin`), and the build that wrote it when known.
    pub world_version: Option<i32>,
    pub made_on: Option<String>,
    /// `single` (a game of the player's own), `server_world` (the world of a dedicated server
    /// kept on this PC: `Zomboid/Server/<world>.ini` exists) or `joined` (what the game keeps of
    /// a server the player joined). A multiplayer save has no mods.txt: the server decides.
    pub kind: String,
    /// For a server's world: how many mods that server's `Mods=` lists.
    pub server_mods: Option<usize>,
    /// For a server's world: those mods, to tell which profile the server was made with.
    pub server_mod_ids: Vec<String>,
    /// Another save of the same mode whose name this one starts with (`myserver_week25` beside
    /// `myserver`): a copy someone made by hand in the saves folder.
    pub copy_of: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SavesOverview {
    pub saves: Vec<SaveSummary>,
    /// Where backups go.
    pub backup_dir: String,
    /// Everything the backups take.
    pub backups_bytes: u64,
    /// The disk holding the backups.
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub keep_automatic: usize,
    /// Saves taken out of the saves folder and not yet deleted for good.
    pub removed: Vec<RemovedSave>,
    /// Saves that are gone from disk and still have backups.
    pub lost: Vec<LostSave>,
}

pub fn summary(user_zomboid_dir: &Path, save_id: &str) -> Option<SaveSummary> {
    let (mode, world) = split_id(save_id).ok()?;
    let dir = save_dir(user_zomboid_dir, save_id).ok()?;
    let scan = scan(&dir).ok()?;
    let backups = backups_of(user_zomboid_dir, save_id);
    let backed_up = backups.first().is_some_and(|b| b.verified && b.save_newest == scan.newest && b.save_bytes == scan.bytes);
    Some(SaveSummary {
        id: save_id.to_string(),
        mode,
        world,
        bytes: scan.bytes,
        files: scan.files.len() as u64,
        modified: scan.newest,
        mods: save_mods(&dir),
        backups,
        backed_up,
        busy: is_busy(&dir.to_string_lossy()),
        world_version: maps::read_map_ver(&dir).map(|(v, _)| v),
        made_on: maps::read_map_ver(&dir).and_then(|(v, _)| build_of_world_version(v)).map(str::to_string),
        kind: "single".to_string(),
        server_mods: None,
        server_mod_ids: Vec::new(),
        copy_of: None,
    })
}

/// What the Studio remembers of each save (`PZModStudio_SaveRefs.json`): the entry of a save that
/// was renamed follows it, the entry of one that was removed goes.
fn move_save_ref(user_zomboid_dir: &Path, from: &str, to: Option<&str>) {
    let path = user_zomboid_dir.studio("PZModStudio_SaveRefs.json");
    let Ok(text) = fs::read_to_string(&path) else { return };
    let Ok(mut refs) = serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(&text) else { return };
    let Some(entry) = refs.remove(from) else { return };
    if let Some(to) = to {
        refs.insert(to.to_string(), entry);
    }
    if let Ok(out) = serde_json::to_string_pretty(&refs) {
        let _ = crate::load_order::ini_parser::atomic_write(&path, out);
    }
}

/// A multiplayer save the game or a server finds by its folder's name: a server's world, or what
/// the game keeps of a server joined. A copy made by hand beside one of them is not.
fn found_by_name(user_zomboid_dir: &Path, mode: &str, world: &str) -> bool {
    if mode != "Multiplayer" {
        return false;
    }
    let others = list_saves(user_zomboid_dir);
    !others.iter().any(|id| id.strip_prefix("Multiplayer/").is_some_and(|w| w != world && world.starts_with(&format!("{}_", w))))
}

/// Takes a save out of the game's saves folder. Nothing is deleted: the folder is moved to
/// `Zomboid/PZModStudio_Backups/saves/<mode>/<world>-removed-<when>`, and its zip backups stay.
/// Refused while the game runs or the save is being copied. Returns where it went.
pub fn remove_save(user_zomboid_dir: &Path, save_id: &str, game_running: bool) -> Result<String, String> {
    let (mode, world) = split_id(save_id)?;
    let dir = save_dir(user_zomboid_dir, save_id)?;
    if !dir.is_dir() {
        return Err(format!("There is no save {}.", save_id));
    }
    if game_running {
        return Err("The game is running: close it first.".to_string());
    }
    if is_busy(&dir.to_string_lossy()) {
        return Err("A backup of this save is being made: wait for it to end.".to_string());
    }
    let when = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let parent = user_zomboid_dir.studio("PZModStudio_Backups/saves").join(&mode);
    fs::create_dir_all(&parent).map_err(|e| format!("Cannot make {}: {}", parent.display(), e))?;
    let mut to = parent.join(format!("{}-removed-{}", world, when));
    let mut n = 1;
    while to.exists() {
        n += 1;
        to = parent.join(format!("{}-removed-{}-{}", world, when, n));
    }
    fs::rename(&dir, &to).map_err(|e| format!("Cannot move the save away (is the game or a server using it?): {}", e))?;
    move_save_ref(user_zomboid_dir, save_id, None);
    Ok(to.to_string_lossy().to_string())
}

/// The backups of a save that is no longer on disk (deleted in the game, for one): the one case
/// a backup is for, and the list of saves no longer has a row to reach them from.
#[derive(Debug, Clone, Serialize)]
pub struct LostSave {
    /// `<mode>/<world>`, as the save was called.
    pub id: String,
    pub mode: String,
    pub world: String,
    /// Its backups, newest first.
    pub backups: Vec<BackupEntry>,
    /// What the zips take on disk.
    pub zip_bytes: u64,
}

/// Every save that has backups and no folder among the saves, newest backup first.
pub fn lost_saves(user_zomboid_dir: &Path) -> Vec<LostSave> {
    let mut out = Vec::new();
    let Ok(modes) = fs::read_dir(backups_root(user_zomboid_dir)) else { return out };
    // `@<profile>`: another profile's own backups, not a game mode.
    for mode in modes.flatten().filter(|e| e.path().is_dir() && !e.file_name().to_string_lossy().starts_with('@')) {
        let Ok(worlds) = fs::read_dir(mode.path()) else { continue };
        for world in worlds.flatten().filter(|e| e.path().is_dir()) {
            let id = format!("{}/{}", mode.file_name().to_string_lossy(), world.file_name().to_string_lossy());
            let Ok((m, w)) = split_id(&id) else { continue };
            if save_dir(user_zomboid_dir, &id).is_ok_and(|d| d.exists()) {
                continue;
            }
            // Another profile's own save, put away while this one is on: not lost.
            if crate::profile_saves::is_put_away(user_zomboid_dir, &id) {
                continue;
            }
            let backups = backups_of(user_zomboid_dir, &id);
            if backups.is_empty() {
                continue;
            }
            out.push(LostSave { zip_bytes: backups.iter().map(|b| b.zip_bytes).sum(), id, mode: m, world: w, backups });
        }
    }
    out.sort_by(|a, b| b.backups[0].at.cmp(&a.backups[0].at));
    out
}

/// Deletes for good every backup of a save that is no longer on disk. Refused while the save
/// exists: its backups are then pruned and removed one by one from its own row. Returns the bytes freed.
pub fn delete_lost_backups(user_zomboid_dir: &Path, save_id: &str) -> Result<u64, String> {
    if save_dir(user_zomboid_dir, save_id)?.exists() {
        return Err(format!("{} is among the saves: its backups are removed from its own row.", save_id));
    }
    // Only a save the lost list shows: one another profile put away is not lost.
    if !lost_saves(user_zomboid_dir).iter().any(|l| l.id == save_id) {
        return Err(format!("{} is not a lost save (another profile may keep it): its backups stay.", save_id));
    }
    let dir = backup_dir_of(user_zomboid_dir, save_id)?;
    if !dir.is_dir() || crate::platform::is_link_or_unreadable(&dir) {
        return Err(format!("There are no backups of {}.", save_id));
    }
    let freed = walkdir::WalkDir::new(&dir).into_iter().flatten().filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum();
    fs::remove_dir_all(&dir).map_err(|e| format!("Cannot delete the backups of {}: {}", save_id, e))?;
    Ok(freed)
}

/// A save taken out of the saves folder, waiting in `Zomboid/PZModStudio_Backups/saves`.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct RemovedSave {
    pub mode: String,
    /// The folder there: `<world>-removed-<when>`.
    pub folder: String,
    /// The name it had as a save.
    pub world: String,
    pub bytes: u64,
    /// When it was taken out (unix seconds), read from the folder's name.
    pub removed_at: u64,
}

const REMOVED_MARK: &str = "-removed-";

fn removed_root(user_zomboid_dir: &Path) -> PathBuf {
    user_zomboid_dir.studio("PZModStudio_Backups/saves")
}

/// One removed save's folder, refusing anything that is not `<mode>/<world>-removed-<when>` right
/// under the bin: what is deleted for good is only ever what `remove_save` put there.
fn removed_dir(user_zomboid_dir: &Path, mode: &str, folder: &str) -> Result<PathBuf, String> {
    split_id(&format!("{}/{}", mode, folder))?;
    if !folder.contains(REMOVED_MARK) {
        return Err(format!("{} is not a removed save.", folder));
    }
    let dir = removed_root(user_zomboid_dir).join(mode).join(folder);
    if !dir.is_dir() || crate::platform::is_link_or_unreadable(&dir) {
        return Err(format!("There is no removed save {}/{}.", mode, folder));
    }
    Ok(dir)
}

/// How many saves wait in the bin, without measuring them.
pub fn removed_saves_count(user_zomboid_dir: &Path) -> usize {
    let Ok(modes) = fs::read_dir(removed_root(user_zomboid_dir)) else { return 0 };
    modes
        .flatten()
        .filter_map(|mode| fs::read_dir(mode.path()).ok())
        .flat_map(|folders| folders.flatten())
        .filter(|e| e.path().is_dir() && e.file_name().to_string_lossy().contains(REMOVED_MARK))
        .count()
}

/// `20261112-224551` (and `-2` after it), as `remove_save` writes it, in local time.
fn removed_time(stamp: &str) -> Option<u64> {
    let stamp = stamp.get(..15)?;
    let naive = chrono::NaiveDateTime::parse_from_str(stamp, "%Y%m%d-%H%M%S").ok()?;
    use chrono::TimeZone;
    chrono::Local.from_local_datetime(&naive).single().map(|t| t.timestamp().max(0) as u64)
}

/// The saves waiting in the bin, newest first.
pub fn removed_saves(user_zomboid_dir: &Path) -> Vec<RemovedSave> {
    let mut out = Vec::new();
    let Ok(modes) = fs::read_dir(removed_root(user_zomboid_dir)) else { return out };
    for mode in modes.flatten().filter(|e| e.path().is_dir()) {
        let Ok(folders) = fs::read_dir(mode.path()) else { continue };
        for entry in folders.flatten().filter(|e| e.path().is_dir()) {
            let folder = entry.file_name().to_string_lossy().to_string();
            let Some(at) = folder.rfind(REMOVED_MARK) else { continue };
            let removed_at = removed_time(&folder[at + REMOVED_MARK.len()..]).or_else(|| entry.metadata().ok().map(|m| mtime_secs(&m))).unwrap_or(0);
            let bytes = walkdir::WalkDir::new(entry.path()).into_iter().flatten().filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum();
            out.push(RemovedSave {
                mode: mode.file_name().to_string_lossy().to_string(),
                world: folder[..at].to_string(),
                folder,
                bytes,
                removed_at,
            });
        }
    }
    out.sort_by(|a, b| b.removed_at.cmp(&a.removed_at).then(a.folder.cmp(&b.folder)));
    out
}

/// Puts a removed save back among the saves, under the name it had. Refused when a save of that
/// name exists again. Returns its `<mode>/<world>`.
pub fn restore_removed_save(user_zomboid_dir: &Path, mode: &str, folder: &str) -> Result<String, String> {
    let dir = removed_dir(user_zomboid_dir, mode, folder)?;
    let world = &folder[..folder.rfind(REMOVED_MARK).unwrap_or(folder.len())];
    let id = format!("{}/{}", mode, world);
    let to = save_dir(user_zomboid_dir, &id)?;
    if to.exists() {
        return Err(format!("There is a save called {} again: rename that one first.", world));
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(&dir, &to).map_err(|e| format!("Cannot put the save back: {}", e))?;
    Ok(id)
}

/// Deletes removed saves for good: one (`only`), or every one in the bin. Returns the bytes freed.
/// This is the one place a save is really deleted, and only from the bin.
pub fn delete_removed_saves(user_zomboid_dir: &Path, only: Option<(&str, &str)>) -> Result<u64, String> {
    let mut freed = 0;
    if let Some((mode, folder)) = only {
        removed_dir(user_zomboid_dir, mode, folder)?;
    }
    for r in removed_saves(user_zomboid_dir) {
        if only.is_some_and(|(mode, folder)| mode != r.mode || folder != r.folder) {
            continue;
        }
        let dir = removed_dir(user_zomboid_dir, &r.mode, &r.folder)?;
        fs::remove_dir_all(&dir).map_err(|e| format!("Cannot delete {}: {}", r.folder, e))?;
        freed += r.bytes;
    }
    Ok(freed)
}

/// Gives a save another name: its folder, its zip backups and what the Studio remembers of it.
/// Refused while the game runs, for a name that is taken or is not a plain folder name, and for a
/// multiplayer save the game or a server finds by that name. Returns the new `<mode>/<world>`.
pub fn rename_save(user_zomboid_dir: &Path, save_id: &str, new_name: &str, game_running: bool) -> Result<String, String> {
    let (mode, world) = split_id(save_id)?;
    let new_name = new_name.trim();
    let new_id = format!("{}/{}", mode, new_name);
    if split_id(&new_id).is_err() || new_name.len() > 80 || new_name.chars().any(|c| "<>:\"|?*".contains(c) || c.is_control()) || new_name.ends_with('.') {
        return Err(format!("\"{}\" cannot be a save's name: use letters, numbers, spaces, - and _.", new_name));
    }
    if new_name == world {
        return Ok(save_id.to_string());
    }
    let dir = save_dir(user_zomboid_dir, save_id)?;
    if !dir.is_dir() {
        return Err(format!("There is no save {}.", save_id));
    }
    if game_running {
        return Err("The game is running: close it first.".to_string());
    }
    if is_busy(&dir.to_string_lossy()) {
        return Err("A backup of this save is being made: wait for it to end.".to_string());
    }
    if found_by_name(user_zomboid_dir, &mode, &world) {
        return Err("A server's world or a server you joined is found by this name: renamed, the server or the game would start a new one.".to_string());
    }
    let to = save_dir(user_zomboid_dir, &new_id)?;
    if to.exists() {
        return Err(format!("There already is a save called {}.", new_name));
    }
    fs::rename(&dir, &to).map_err(|e| format!("Cannot rename the save (is the game using it?): {}", e))?;
    // Its backups follow it; when that folder cannot move, the save is still renamed and the
    // backups stay under the old name, where "Open the backups folder" shows them.
    if let (Ok(old_b), Ok(new_b)) = (backup_dir_of(user_zomboid_dir, save_id), backup_dir_of(user_zomboid_dir, &new_id)) {
        if old_b.is_dir() && !new_b.exists() {
            let _ = fs::rename(&old_b, &new_b);
        }
    }
    move_save_ref(user_zomboid_dir, save_id, Some(&new_id));
    Ok(new_id)
}

/// What each save is beside the others: a server's world, a server joined, a copy made by hand.
fn classify(user_zomboid_dir: &Path, saves: &mut [SaveSummary]) {
    let names: Vec<(String, String)> = saves.iter().map(|s| (s.mode.clone(), s.world.clone())).collect();
    for save in saves.iter_mut() {
        // The longest other name this one continues with "_": `myserver_week25` is a copy of `myserver`.
        save.copy_of = names
            .iter()
            .filter(|(mode, world)| *mode == save.mode && *world != save.world && save.world.starts_with(&format!("{}_", world)))
            .map(|(_, world)| world.clone())
            .max_by_key(|w| w.len());
        if save.mode != "Multiplayer" {
            continue;
        }
        let server = save.copy_of.clone().unwrap_or_else(|| save.world.clone());
        match fs::read_to_string(user_zomboid_dir.join("Server").join(format!("{}.ini", server))) {
            Ok(ini) => {
                save.kind = "server_world".to_string();
                save.server_mod_ids = crate::server_manager::mod_sync::ini_list(&ini, "Mods");
                save.server_mods = Some(save.server_mod_ids.len());
            }
            Err(_) => save.kind = "joined".to_string(),
        }
    }
}

/// A mod a save's list names that is not installed: the save will not load with it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct MissingMod {
    /// The mod id, as the list names it (without its Workshop item).
    pub id: String,
    /// The Workshop item, when the list names one (`<item>/<id>`, the Build 42 form).
    pub workshop_id: Option<String>,
}

/// For each save whose own list (`mods.txt`) names mods that are not installed: those mods.
/// A server's save keeps no list (the server says which mods, and the game downloads them).
pub fn missing_mods(user_zomboid_dir: &Path, catalog: &crate::catalog::ModCatalog) -> BTreeMap<String, Vec<MissingMod>> {
    let mut out = BTreeMap::new();
    for id in list_saves(user_zomboid_dir) {
        let missing: Vec<MissingMod> = save_mods(&saves_dir(user_zomboid_dir).join(&id))
            .iter()
            .filter(|entry| catalog.resolve(entry).is_none())
            .map(|entry| {
                let entry = crate::load_order::mod_info::sanitize_mod_id(entry);
                match entry.split_once('/') {
                    Some((item, mod_id)) if !item.is_empty() && item.chars().all(|c| c.is_ascii_digit()) => MissingMod { id: mod_id.to_string(), workshop_id: Some(item.to_string()) },
                    _ => MissingMod { id: entry.to_string(), workshop_id: None },
                }
            })
            .collect();
        if !missing.is_empty() {
            out.insert(id, missing);
        }
    }
    out
}

pub fn overview(user_zomboid_dir: &Path) -> SavesOverview {
    let mut saves: Vec<SaveSummary> = list_saves(user_zomboid_dir).iter().filter_map(|id| summary(user_zomboid_dir, id)).collect();
    saves.sort_by(|a, b| b.modified.cmp(&a.modified));
    classify(user_zomboid_dir, &mut saves);
    let root = backups_root(user_zomboid_dir);
    let backups_bytes = walkdir::WalkDir::new(&root).into_iter().flatten().filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum();
    let space = disk_space(&root);
    SavesOverview {
        saves,
        backup_dir: root.to_string_lossy().to_string(),
        backups_bytes,
        free_bytes: space.map(|s| s.0),
        total_bytes: space.map(|s| s.1),
        keep_automatic: KEEP_AUTOMATIC,
        removed: removed_saves(user_zomboid_dir),
        lost: lost_saves(user_zomboid_dir),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_link_or_a_missing_folder_in_the_bin_is_not_a_removed_save() {
        let base = std::env::temp_dir().join(format!("pzms-saves-bin-link-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let real = removed_root(&base).join("Apocalypse").join("town-removed-20261112-224551");
        let linked = removed_root(&base).join("Apocalypse").join("farm-removed-20261112-224551");
        let outside = base.join("outside");
        fs::create_dir_all(&real).unwrap();
        fs::create_dir_all(&outside).unwrap();
        crate::platform::link_dir(&linked, &outside).unwrap();
        assert!(removed_dir(&base, "Apocalypse", "town-removed-20261112-224551").is_ok());
        assert!(removed_dir(&base, "Apocalypse", "farm-removed-20261112-224551").is_err());
        assert!(removed_dir(&base, "Apocalypse", "gone-removed-20261112-224551").is_err());
        let _ = fs::remove_dir(&linked);
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn saves_are_told_apart_a_servers_world_a_joined_server_and_a_copy_by_hand() {
        let base = std::env::temp_dir().join(format!("pzms-saves-kind-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        for world in ["myserver", "myserver_week25", "127.0.0.1_16261_abc"] {
            let dir = base.join("Saves").join("Multiplayer").join(world);
            fs::create_dir_all(&dir).unwrap();
            fs::write(dir.join("map_t.bin"), b"x").unwrap();
        }
        fs::create_dir_all(base.join("Saves").join("Apocalypse").join("mine")).unwrap();
        fs::write(base.join("Saves").join("Apocalypse").join("mine").join("map_t.bin"), b"x").unwrap();
        fs::create_dir_all(base.join("Server")).unwrap();
        fs::write(base.join("Server").join("myserver.ini"), "Mods=A;B;C
").unwrap();
        let saves = overview(&base).saves;
        let of = |world: &str| saves.iter().find(|s| s.world == world).unwrap();
        assert_eq!((of("myserver").kind.as_str(), of("myserver").server_mods, of("myserver").copy_of.clone()), ("server_world", Some(3), None));
        assert_eq!((of("myserver_week25").kind.as_str(), of("myserver_week25").copy_of.as_deref()), ("server_world", Some("myserver")));
        assert_eq!((of("127.0.0.1_16261_abc").kind.as_str(), of("127.0.0.1_16261_abc").server_mods), ("joined", None));
        assert_eq!((of("mine").kind.as_str(), of("mine").copy_of.clone()), ("single", None));
        // A save of the player's own is renamed with what the Studio remembers of it; a server's
        // world is not; a removed save is moved, not deleted.
        fs::write(base.join("PZModStudio_SaveRefs.json"), r#"{"Apocalypse/mine":{"at":1,"mods":[]}}"#).unwrap();
        assert_eq!(rename_save(&base, "Apocalypse/mine", "my town", false).unwrap(), "Apocalypse/my town");
        assert!(base.join("Saves").join("Apocalypse").join("my town").join("map_t.bin").is_file());
        assert!(fs::read_to_string(base.join("PZModStudio_SaveRefs.json")).unwrap().contains("Apocalypse/my town"));
        assert!(rename_save(&base, "Multiplayer/myserver", "other", false).is_err(), "a server finds its world by name");
        assert!(rename_save(&base, "Multiplayer/myserver_week25", "week 25", false).is_ok(), "a copy by hand is free to rename");
        assert!(rename_save(&base, "Apocalypse/my town", "a/b", false).is_err());
        assert!(rename_save(&base, "Apocalypse/my town", "x", true).is_err(), "not while the game runs");
        let went = remove_save(&base, "Apocalypse/my town", false).unwrap();
        assert!(Path::new(&went).join("map_t.bin").is_file() && went.contains("PZModStudio_Backups"));
        assert!(!base.join("Saves").join("Apocalypse").join("my town").exists());
        assert!(!fs::read_to_string(base.join("PZModStudio_SaveRefs.json")).unwrap().contains("my town"));
        // The bin: what was removed is listed, comes back under its name, and is deleted for good
        // only from there.
        let bin = removed_saves(&base);
        assert_eq!((bin.len(), bin[0].world.as_str(), bin[0].bytes), (1, "my town", 1));
        let folder = bin[0].folder.clone();
        assert!(delete_removed_saves(&base, Some(("Apocalypse", "my town"))).is_err(), "not a removed save's folder: refused");
        assert!(bin[0].removed_at > 1_700_000_000, "the time comes from the folder's name: {}", bin[0].removed_at);
        assert_eq!(removed_time("20261112-224551-2").map(|t| t > 0), Some(true));
        assert!(removed_dir(&base, "Apocalypse", "..").is_err());
        assert_eq!(restore_removed_save(&base, "Apocalypse", &folder).unwrap(), "Apocalypse/my town");
        assert!(base.join("Saves").join("Apocalypse").join("my town").join("map_t.bin").is_file() && removed_saves(&base).is_empty());
        remove_save(&base, "Apocalypse/my town", false).unwrap();
        remove_save(&base, "Multiplayer/week 25", false).unwrap();
        assert_eq!(removed_saves(&base).len(), 2);
        assert_eq!(delete_removed_saves(&base, None).unwrap(), 2);
        assert!(removed_saves(&base).is_empty());
        assert!(base.join("Saves").join("Multiplayer").join("myserver").join("map_t.bin").is_file(), "the saves themselves are untouched");
        // A save deleted outside the Studio keeps its backups: they are listed as a lost save,
        // which comes back from the newest one, or whose backups are deleted for good.
        let gone = base.join("Saves").join("Apocalypse").join("gone");
        fs::create_dir_all(&gone).unwrap();
        fs::write(gone.join("map_t.bin"), b"world").unwrap();
        let made = backup_save(&base, "Apocalypse/gone", REASON_MANUAL, true).unwrap();
        assert!(lost_saves(&base).is_empty(), "the save is there: not lost");
        assert!(delete_lost_backups(&base, "Apocalypse/gone").is_err(), "not while the save exists");
        fs::remove_dir_all(&gone).unwrap();
        let lost = lost_saves(&base);
        assert_eq!((lost.len(), lost[0].id.as_str(), lost[0].backups.len()), (1, "Apocalypse/gone", 1));
        restore_backup(&base, "Apocalypse/gone", &made.entry.file, false).unwrap();
        assert_eq!(fs::read(gone.join("map_t.bin")).unwrap(), b"world");
        assert!(lost_saves(&base).is_empty());
        fs::remove_dir_all(&gone).unwrap();
        // Put away by another profile: not lost, its backups stay.
        let parked = base.join("PZModStudio_ProfileSaves").join("B").join("Saves").join("Apocalypse").join("gone");
        fs::create_dir_all(&parked).unwrap();
        assert!(delete_lost_backups(&base, "Apocalypse/gone").is_err(), "a save another profile keeps");
        fs::remove_dir_all(base.join("PZModStudio_ProfileSaves")).unwrap();
        assert!(delete_lost_backups(&base, "Apocalypse/nothing").is_err(), "not in the lost list");
        assert!(delete_lost_backups(&base, "Apocalypse/gone").unwrap() > 0);
        assert!(lost_saves(&base).is_empty() && !backups_root(&base).join("Apocalypse").join("gone").exists());
        let _ = fs::remove_dir_all(&base);
    }

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-saves-{}-{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn make_save(z: &Path, id: &str) -> PathBuf {
        let dir = save_dir(z, id).unwrap();
        fs::create_dir_all(dir.join("map").join("0")).unwrap();
        fs::create_dir_all(dir.join("apop")).unwrap(); // stays empty
        fs::write(dir.join("map.bin"), vec![7u8; 5000]).unwrap();
        fs::write(dir.join("map").join("0").join("12.bin"), b"chunk").unwrap();
        fs::write(dir.join("mods.txt"), "VERSION = 1,\n\nmods\n{\n    mod = \\ModA,\n    mod = ModB,\n}\n").unwrap();
        dir
    }

    #[test]
    fn a_world_version_names_the_build_that_wrote_it() {
        assert_eq!(build_of_world_version(249), Some("42.20+"));
        assert_eq!(build_of_world_version(195), Some("41.78"));
        assert_eq!(build_of_world_version(245), Some("42.16-42.18"));
        assert_eq!(build_of_world_version(248), None);
    }

    #[test]
    fn a_backup_is_checked_and_a_save_unchanged_since_is_not_zipped_again() {
        let z = temp("backup");
        make_save(&z, "Sandbox/World 1");
        let first = backup_save(&z, "Sandbox/World 1", REASON_EXIT, false).unwrap();
        assert!(!first.unchanged && first.entry.verified);
        assert_eq!(first.entry.files, 3);
        assert_eq!(first.entry.mods, vec!["ModA".to_string(), "ModB".to_string()]);
        let again = backup_save(&z, "Sandbox/World 1", REASON_BEFORE_LOAD, false).unwrap();
        assert!(again.unchanged);
        assert_eq!(again.entry.file, first.entry.file);
        let listed = backups_of(&z, "Sandbox/World 1");
        assert_eq!(listed.len(), 1);
        assert!(summary(&z, "Sandbox/World 1").unwrap().backed_up);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn mods_a_save_lists_and_nobody_installed_are_named() {
        let z = temp("missing");
        let save = make_save(&z, "Sandbox/W");
        fs::write(save.join("mods.txt"), "VERSION = 1,\nmods\n{\n    mod = 123/Gone,\n    mod = \\AlsoGone,\n}\n").unwrap();
        let server = make_save(&z, "Multiplayer/1.2.3.4_16261_f5e85281397522383aa0b8b39114e853");
        fs::remove_file(server.join("mods.txt")).unwrap();
        let catalog = crate::catalog::ModCatalog { game_version: None, mods: Vec::new(), ..Default::default() };
        let missing = missing_mods(&z, &catalog);
        assert_eq!(
            missing.get("Sandbox/W").cloned().unwrap_or_default(),
            vec![MissingMod { id: "Gone".into(), workshop_id: Some("123".into()) }, MissingMod { id: "AlsoGone".into(), workshop_id: None }]
        );
        assert_eq!(missing.len(), 1);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn automatic_backups_are_pruned_and_kept_ones_are_not() {
        let z = temp("prune");
        let dir = make_save(&z, "Sandbox/W");
        let kept = backup_save(&z, "Sandbox/W", REASON_MANUAL, true).unwrap().entry.file;
        for i in 0..(KEEP_AUTOMATIC + 2) {
            fs::write(dir.join("map.bin"), vec![i as u8; 100 + i]).unwrap();
            backup_save(&z, "Sandbox/W", REASON_EXIT, false).unwrap();
        }
        let all = backups_of(&z, "Sandbox/W");
        assert_eq!(all.iter().filter(|b| !b.kept).count(), KEEP_AUTOMATIC);
        assert!(all.iter().any(|b| b.file == kept && b.kept));
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn a_damaged_backup_is_refused_and_a_restore_puts_the_save_back() {
        let z = temp("restore");
        let dir = make_save(&z, "Survival/W");
        let file = backup_save(&z, "Survival/W", REASON_MANUAL, true).unwrap().entry.file;
        // The save goes on: a file changes, one is added.
        fs::write(dir.join("map.bin"), b"changed").unwrap();
        fs::write(dir.join("new.bin"), b"new").unwrap();
        assert!(restore_backup(&z, "Survival/W", &file, true).is_err(), "never with the game running");
        let before = restore_backup(&z, "Survival/W", &file, false).unwrap().unwrap();
        assert_eq!(before.entry.reason, REASON_BEFORE_RESTORE);
        assert_eq!(fs::read(dir.join("map.bin")).unwrap(), vec![7u8; 5000]);
        assert!(!dir.join("new.bin").exists());
        assert!(dir.join("apop").is_dir(), "empty folders come back");
        assert!(!dir.parent().unwrap().join(".W.pzms-old").exists());

        // A zip that does not read back is refused before anything is touched.
        let zip = backup_dir_of(&z, "Survival/W").unwrap().join(&file);
        let mut bytes = fs::read(&zip).unwrap();
        let mid = bytes.len() / 3;
        for b in &mut bytes[mid..mid + 20] {
            *b ^= 0xFF;
        }
        fs::write(&zip, bytes).unwrap();
        assert!(restore_backup(&z, "Survival/W", &file, false).is_err());
        assert_eq!(fs::read(dir.join("map.bin")).unwrap(), vec![7u8; 5000]);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn preview_keeps_mode_and_source_and_never_replaces_a_world() {
        let base = std::env::temp_dir().join(format!("pzms-preview-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let src = base.join("Saves/Sandbox/Farm");
        let dst = base.join("preview");
        fs::create_dir_all(src.join("db")).unwrap();
        fs::create_dir(&dst).unwrap();
        assert!(copy_world(&base, &dst, "Sandbox/Farm", true).is_err());
        fs::write(src.join("map_ver.bin"), [0,0,0,240,0,0,0,0]).unwrap();
        fs::write(src.join("db/data"), "original").unwrap();
        assert_eq!(copy_world(&base, &dst, "Sandbox/Farm", true).unwrap(), "Sandbox/Farm");
        let file = dst.join("Saves/Sandbox/Farm/db/data");
        assert_eq!(fs::read_to_string(&file).unwrap(), "original");
        fs::write(&file, "converted").unwrap();
        assert!(copy_world(&base, &dst, "Sandbox/Farm", true).unwrap().starts_with("Sandbox/Farm_copy"));
        assert_eq!(fs::read_to_string(file).unwrap(), "converted");
        assert_eq!(fs::read_to_string(src.join("db/data")).unwrap(), "original");
        assert!(copy_world(&base, &dst, "../Farm", true).is_err());
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn a_copy_is_whole_beside_the_save_and_never_takes_an_existing_name() {
        let z = temp("copy");
        let dir = make_save(&z, "Sandbox/W");
        assert_eq!(copy_save(&z, "Sandbox/W").unwrap(), "Sandbox/W_copy");
        assert_eq!(copy_save(&z, "Sandbox/W").unwrap(), "Sandbox/W_copy2");
        let copy = dir.parent().unwrap().join("W_copy");
        assert_eq!(fs::read(copy.join("map.bin")).unwrap(), vec![7u8; 5000]);
        assert!(copy.join("apop").is_dir());
        assert_eq!(save_mods(&copy), vec!["ModA".to_string(), "ModB".to_string()]);
        assert!(!dir.parent().unwrap().join(".W_copy.pzms-copy").exists());
        assert!(copy_save(&z, "Sandbox/Nope").is_err());
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn only_plain_save_ids_and_backup_names_are_taken() {
        let z = temp("ids");
        for bad in ["..", "Sandbox", "Sandbox/../x", "a/b/c", "/abs", "Sandbox/.hidden", ""] {
            assert!(split_id(bad).is_err(), "{}", bad);
        }
        make_save(&z, "Sandbox/W");
        for bad in ["../x.zip", "x.json", ".x.zip", "a/b.zip"] {
            assert!(backup_file(&z, "Sandbox/W", bad).is_err(), "{}", bad);
        }
        assert!(backup_save(&z, "Sandbox/W", "whatever", false).is_err());
        assert!(backup_save(&z, "Sandbox/None", REASON_EXIT, false).is_err());
        let _ = fs::remove_dir_all(&z);
    }

    /// A real save, copied first: `PZMS_REAL_ZOMBOID=<Zomboid folder> cargo test -- --ignored real_save`.
    /// The real folder is only read.
    #[test]
    #[ignore]
    fn a_real_save_backs_up_checks_and_restores() {
        let Ok(real) = std::env::var("PZMS_REAL_ZOMBOID") else { return };
        let real = PathBuf::from(real);
        let Some(id) = list_saves(&real).into_iter().find(|id| id.starts_with("Sandbox/")) else { return };
        let z = temp("real");
        let copy_to = save_dir(&z, &id).unwrap();
        for e in walkdir::WalkDir::new(save_dir(&real, &id).unwrap()).into_iter().flatten() {
            let rel = e.path().strip_prefix(save_dir(&real, &id).unwrap()).unwrap();
            let out = copy_to.join(rel);
            if e.file_type().is_dir() { fs::create_dir_all(&out).unwrap() } else { fs::copy(e.path(), &out).unwrap(); }
        }
        let started = std::time::Instant::now();
        let out = backup_save(&z, &id, REASON_EXIT, false).unwrap();
        println!("{}: {} files, {} -> {} in {:?}", id, out.entry.files, crate::disk_usage::size_text(out.entry.save_bytes), crate::disk_usage::size_text(out.entry.zip_bytes), started.elapsed());
        let before = scan(&copy_to).unwrap();
        fs::remove_file(copy_to.join("map.bin")).ok();
        restore_backup(&z, &id, &out.entry.file, false).unwrap();
        let after = scan(&copy_to).unwrap();
        assert_eq!(before.files.len(), after.files.len());
        assert_eq!(before.bytes, after.bytes);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn a_backup_that_never_finished_is_not_listed_and_is_swept() {
        let z = temp("parts");
        make_save(&z, "Sandbox/W");
        let dir = backup_dir_of(&z, "Sandbox/W").unwrap();
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("2026-01-01_00-00-00-exit.zip.part"), b"half").unwrap();
        fs::write(dir.join("2026-01-01_00-00-00-exit.zip"), b"no record").unwrap();
        assert!(backups_of(&z, "Sandbox/W").is_empty());
        backup_save(&z, "Sandbox/W", REASON_EXIT, false).unwrap();
        assert!(!dir.join("2026-01-01_00-00-00-exit.zip.part").exists());
        assert!(disk_space(&dir).is_some_and(|(free, total)| free > 0 && total >= free));
        let _ = fs::remove_dir_all(&z);
    }
}
