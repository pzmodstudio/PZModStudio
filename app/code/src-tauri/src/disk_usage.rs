//! Disk use: what every installed mod takes on the disk, and which of them nothing uses.
//!
//! A mod is in use when a profile has it (on, or among its members), the game's active list has
//! it, a save's own list (`mods.txt`) names it, or a kept server loaded it the last time it was
//! joined. Anything else only takes room. The unit of room is what can be given back as one: a
//! subscribed Workshop item (all the mods inside it), a folder in `Zomboid/mods`, and a Workshop
//! folder Steam left behind after an unsubscribe. A Workshop item goes by unsubscribing (Steam
//! removes its files); a local folder or a leftover goes to the Recycle Bin, so it can come back.
//! The player's own uploads (`Zomboid/Workshop`) are listed, never offered for removal.

use crate::studio_home::StudioJoin;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use crate::catalog::{ModCatalog, ModSource};

#[derive(Debug, Clone, Default, Serialize)]
pub struct UsedBy {
    /// Profiles that have it on.
    pub profiles: Vec<String>,
    /// Profiles that keep it among their mods, switched off.
    pub profiles_off: Vec<String>,
    /// Save ids (`<mode>/<world>`).
    pub saves: Vec<String>,
    /// Kept servers' names.
    pub servers: Vec<String>,
    /// On in the game's active list (`default.txt`).
    pub active: bool,
}

impl UsedBy {
    pub fn is_empty(&self) -> bool {
        self.profiles_off.is_empty() && self.is_idle()
    }

    /// Nothing plays with it: on nowhere, in no save, on no server (a profile may keep it off).
    pub fn is_idle(&self) -> bool {
        self.profiles.is_empty() && self.saves.is_empty() && self.servers.is_empty() && !self.active
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct DiskUnit {
    /// `workshop` (subscribed item), `local` (Zomboid/mods), `upload` (the player's own Workshop
    /// upload) or `leftover` (a Workshop folder that is no longer subscribed).
    pub kind: String,
    pub workshop_id: Option<String>,
    pub folder: String,
    /// The first mod's name, or the folder's name.
    pub name: String,
    pub mod_ids: Vec<String>,
    pub bytes: u64,
    pub files: u64,
    pub used_by: UsedBy,
    pub unused: bool,
    /// Only kept switched off by some profile: nothing plays with it.
    pub idle: bool,
    pub link_target: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudioFolder {
    /// The folder's name in `Zomboid` (`PZModStudio_SaveBackups`, `Logs`...), or the folder's name.
    pub name: String,
    /// What it is, for the UI's words: `game` (the game's install), `workshop` (the subscribed
    /// items), `mods` (`Zomboid/mods`), `saves` (`Zomboid/Saves`), or the name for the rest.
    pub kind: String,
    pub path: String,
    pub bytes: u64,
    /// The drive it is on (`D:`), with its space in `DiskReport::disks`.
    pub disk: String,
}

/// One disk among those holding the game, the Workshop items and the Zomboid folder.
#[derive(Debug, Clone, Serialize)]
pub struct DiskSpace {
    /// `C:` on Windows, the mount otherwise.
    pub name: String,
    pub free_bytes: u64,
    pub total_bytes: u64,
    /// What is on it: `game`, `workshop`, `zomboid`.
    pub holds: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct DiskReport {
    /// Biggest first.
    pub units: Vec<DiskUnit>,
    pub folders: Vec<StudioFolder>,
    pub mods_bytes: u64,
    pub unused_bytes: u64,
    pub unused_count: usize,
    pub idle_bytes: u64,
    pub idle_count: usize,
    /// The disk holding the Workshop folder (or Zomboid when there is none).
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    /// Every disk the game, the Workshop items and Zomboid are on, each named, once.
    pub disks: Vec<DiskSpace>,
}

/// The disk a path is on, by name: `D:` on Windows, `/` or the mount elsewhere.
pub(crate) fn disk_name(path: &Path) -> String {
    let root = path.ancestors().last().map(|r| r.to_string_lossy().to_string()).unwrap_or_default();
    let name = root.trim_end_matches(['\\', '/']);
    if name.is_empty() { root } else { name.to_string() }
}

pub(crate) fn reported_disk_name(path: &Path) -> String {
    disk_name(&crate::game_builds::data_dir::resolved(path))
}

pub(crate) fn size_text(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut v = bytes as f64;
    let mut unit = 0;
    while v >= 1024.0 && unit < UNITS.len() - 1 {
        v /= 1024.0;
        unit += 1;
    }
    if unit == 0 { format!("{} B", bytes) } else { format!("{:.1} {}", v, UNITS[unit]) }
}

/// Bytes and files under `dir`.
pub(crate) fn size_of(dir: &Path) -> (u64, u64) {
    let mut bytes = 0;
    let mut files = 0;
    for entry in walkdir::WalkDir::new(dir).follow_links(false).into_iter().flatten() {
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                bytes += meta.len();
                files += 1;
            }
        }
    }
    (bytes, files)
}

fn plain(id: &str) -> String {
    let id = crate::load_order::mod_info::sanitize_mod_id(id);
    id.rsplit('/').next().unwrap_or_default().to_string()
}

/// Who uses each mod id (plain ids).
fn uses(user_zomboid_dir: &Path) -> BTreeMap<String, UsedBy> {
    let mut out: BTreeMap<String, UsedBy> = BTreeMap::new();
    let profiles = crate::instance_manager::list_instances(user_zomboid_dir.to_string_lossy().to_string()).unwrap_or_default();
    for p in &profiles {
        let on: BTreeSet<String> = p.active_mod_ids.iter().map(|m| plain(m)).collect();
        let off: BTreeSet<String> = p.members.iter().flatten().map(|m| plain(m)).filter(|m| !on.contains(m)).collect();
        for id in on {
            out.entry(id).or_default().profiles.push(p.name.clone());
        }
        for id in off {
            out.entry(id).or_default().profiles_off.push(p.name.clone());
        }
    }
    for id in crate::load_order::ini_parser::parse_default_txt(&user_zomboid_dir.join("mods").join("default.txt")) {
        out.entry(plain(&id)).or_default().active = true;
    }
    for save in crate::save_backup::list_saves(user_zomboid_dir) {
        let ids: BTreeSet<String> = crate::save_backup::save_mods(&crate::save_backup::saves_dir(user_zomboid_dir).join(&save)).iter().map(|m| plain(m)).collect();
        for id in ids {
            out.entry(id).or_default().saves.push(save.clone());
        }
    }
    for server in crate::server_browser::read_saved(user_zomboid_dir) {
        let ids: BTreeSet<String> = server.mods.iter().map(|m| plain(m)).collect();
        for id in ids {
            out.entry(id).or_default().servers.push(server.name.clone());
        }
    }
    out
}

fn merge(into: &mut UsedBy, from: &UsedBy) {
    for (a, b) in [(&mut into.profiles, &from.profiles), (&mut into.profiles_off, &from.profiles_off), (&mut into.saves, &from.saves), (&mut into.servers, &from.servers)] {
        for x in b {
            if !a.contains(x) {
                a.push(x.clone());
            }
        }
    }
    into.active |= from.active;
}

pub fn report(pz_install_dir: &str, workshop_dir: &str, user_zomboid_dir: &Path, catalog: &ModCatalog) -> DiskReport {
    let used = uses(user_zomboid_dir);
    // One unit per folder that goes as one: a Workshop item, a folder in Zomboid/mods, an upload.
    let mut units: BTreeMap<String, DiskUnit> = BTreeMap::new();
    for m in &catalog.mods {
        let root = PathBuf::from(&m.root_dir);
        let (kind, workshop_id, folder) = match &m.source {
            // <workshop>/<item>/mods/<mod>: the item folder.
            ModSource::Workshop { workshop_id } => ("workshop", Some(workshop_id.clone()), root.parent().and_then(Path::parent).map(Path::to_path_buf)),
            // <Zomboid>/Workshop/<item>/Contents/mods/<mod>: the item folder.
            ModSource::WorkshopUpload { .. } => ("upload", None, root.parent().and_then(Path::parent).and_then(Path::parent).map(Path::to_path_buf)),
            ModSource::Local => ("local", None, Some(root.clone())),
        };
        let Some(folder) = folder else { continue };
        let key = folder.to_string_lossy().to_string();
        let unit = units.entry(key.clone()).or_insert_with(|| DiskUnit {
            kind: kind.to_string(),
            workshop_id,
            folder: key,
            name: m.name.clone(),
            mod_ids: Vec::new(),
            bytes: 0,
            files: 0,
            used_by: UsedBy::default(),
            unused: false,
            idle: false,
            link_target: if kind == "local" { crate::security::link_target(&folder) } else { None },
        });
        if !unit.mod_ids.contains(&m.id) {
            unit.mod_ids.push(m.id.clone());
        }
        if let Some(u) = used.get(&plain(&m.id)) {
            merge(&mut unit.used_by, u);
        }
    }
    // Workshop folders that are no longer subscribed: Steam sometimes leaves them behind.
    let workshop = Path::new(workshop_dir);
    if !workshop_dir.is_empty() {
        if let Some(subscribed) = crate::load_order::mod_info::get_subscribed_workshop_ids(workshop) {
            // Items the player unsubscribed from are not shown at all while Steam deletes them.
            let unsubscribed = crate::instance_manager::unsubscribed::pending_in(workshop_dir, &user_zomboid_dir.to_string_lossy());
            for entry in std::fs::read_dir(workshop).into_iter().flatten().flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if !entry.path().is_dir() || name.is_empty() || !name.chars().all(|c| c.is_ascii_digit()) || subscribed.contains(&name) || unsubscribed.contains(&name) {
                    continue;
                }
                let key = entry.path().to_string_lossy().to_string();
                units.entry(key.clone()).or_insert_with(|| DiskUnit {
                    kind: "leftover".into(),
                    workshop_id: Some(name.clone()),
                    folder: key,
                    name: name.clone(),
                    mod_ids: Vec::new(),
                    bytes: 0,
                    files: 0,
                    used_by: UsedBy::default(),
                    unused: true,
                    idle: false,
                    link_target: None,
                });
            }
        }
    }
    let mut units: Vec<DiskUnit> = units.into_values().collect();
    for unit in &mut units {
        let (bytes, files) = size_of(Path::new(&unit.folder));
        unit.bytes = bytes;
        unit.files = files;
        // The Studio's own mods (the Agent, the Profiler, its packages) are the Studio's to keep:
        // never offered to free, on or off.
        let studio = !unit.mod_ids.is_empty() && unit.mod_ids.iter().all(|m| crate::studio_mods::is_studio_mod(m));
        unit.unused = unit.kind != "upload" && !studio && unit.used_by.is_empty();
        unit.idle = unit.kind != "upload" && !studio && !unit.unused && unit.used_by.is_idle();
    }
    units.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.name.cmp(&b.name)));

    let mut folders: Vec<StudioFolder> = std::fs::read_dir(user_zomboid_dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_dir())
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_string();
            n.starts_with("PZModStudio_") || n == "Logs"
        })
        .map(|e| StudioFolder { name: e.file_name().to_string_lossy().to_string(), kind: e.file_name().to_string_lossy().to_string(), path: e.path().to_string_lossy().to_string(), bytes: size_of(&e.path()).0, disk: String::new() })
        .filter(|f| f.bytes > 0)
        .collect();
    // This Zomboid folder's part of the Studio folder, once the player chose one.
    if let Some(home) = crate::studio_home::home() {
        let part = crate::studio_home::zomboid_part(&home, user_zomboid_dir);
        let bytes = if part.is_dir() { size_of(&part).0 } else { 0 };
        if bytes > 0 {
            folders.push(StudioFolder { name: "PZModStudio".into(), kind: "studio_home".into(), path: part.to_string_lossy().to_string(), bytes, disk: String::new() });
        }
    }
    // The game's own folders too: the install, the Workshop items, the local mods, the saves.
    let game = Path::new(pz_install_dir);
    let big: [(&str, &Path); 4] = [("game", game), ("workshop", workshop), ("mods", &user_zomboid_dir.join("mods")), ("saves", &user_zomboid_dir.join("Saves"))];
    for (kind, dir) in big {
        if dir.as_os_str().is_empty() || !dir.is_dir() {
            continue;
        }
        let bytes = size_of(dir).0;
        if bytes > 0 {
            folders.push(StudioFolder { name: dir.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), kind: kind.to_string(), path: dir.to_string_lossy().to_string(), bytes, disk: String::new() });
        }
    }
    // The kept versions of mods, when the player moved them to another folder.
    let store_root = crate::snapshots::store::Store::at(user_zomboid_dir).root;
    let store_outside = !store_root.starts_with(user_zomboid_dir);
    if store_root.is_dir() && !folders.iter().any(|f| Path::new(&f.path) == store_root || store_root.starts_with(&f.path)) {
        let bytes = size_of(&store_root).0;
        if bytes > 0 {
            let name = crate::snapshots::store::STORE_DIR.to_string();
            folders.push(StudioFolder { name: name.clone(), kind: name, path: store_root.to_string_lossy().to_string(), bytes, disk: String::new() });
        }
    }
    // Player 2's Zomboid folder of a multiplayer test, beside the player's (links not followed).
    let second = crate::server_manager::mp_test::second_dir(user_zomboid_dir);
    if second.is_dir() {
        let name = second.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        folders.push(StudioFolder { name, kind: "second".into(), path: second.to_string_lossy().to_string(), bytes: size_of(&second).0, disk: String::new() });
    }
    folders.sort_by(|a, b| b.bytes.cmp(&a.bytes));

    // The disks, each once, with what is on it.
    let mut disks: Vec<DiskSpace> = Vec::new();
    let no_store = PathBuf::new();
    let versions_dir: &Path = if store_outside { &store_root } else { &no_store };
    let second_dir: &Path = if second.is_dir() { &second } else { &no_store };
    for (what, dir) in [("game", game), ("workshop", workshop), ("zomboid", user_zomboid_dir), ("versions", versions_dir), ("second", second_dir)] {
        if dir.as_os_str().is_empty() {
            continue;
        }
        let name = reported_disk_name(dir);
        if let Some(d) = disks.iter_mut().find(|d| d.name.eq_ignore_ascii_case(&name)) {
            d.holds.push(what.to_string());
            continue;
        }
        if let Some((free, total)) = crate::save_backup::disk_space(dir) {
            disks.push(DiskSpace { name, free_bytes: free, total_bytes: total, holds: vec![what.to_string()] });
        }
    }

    for f in &mut folders {
        f.disk = reported_disk_name(Path::new(&f.path));
    }

    let space = crate::save_backup::disk_space(if workshop_dir.is_empty() { user_zomboid_dir } else { workshop });
    DiskReport {
        mods_bytes: units.iter().map(|u| u.bytes).sum(),
        unused_bytes: units.iter().filter(|u| u.unused).map(|u| u.bytes).sum(),
        unused_count: units.iter().filter(|u| u.unused).count(),
        idle_bytes: units.iter().filter(|u| u.idle).map(|u| u.bytes).sum(),
        idle_count: units.iter().filter(|u| u.idle).count(),
        units,
        folders,
        free_bytes: space.map(|s| s.0),
        total_bytes: space.map(|s| s.1),
        disks,
    }
}

/// Sends an unused or idle local mod folder, or a leftover Workshop folder, to the Recycle Bin.
/// Only a folder this report lists as such, of those two kinds, and never while the game runs.
pub fn recycle(report: &DiskReport, folder: &str, game_running: bool) -> Result<(), String> {
    if game_running {
        return Err("Close Project Zomboid first: the game may be reading that folder.".to_string());
    }
    let unit = report
        .units
        .iter()
        .find(|u| u.folder == folder)
        .ok_or_else(|| format!("{} is not a mod folder the Studio knows.", folder))?;
    if !(unit.unused || unit.idle) || !(unit.kind == "local" || unit.kind == "leftover") {
        return Err(format!("{} is in use or is not a folder the Studio removes.", unit.name));
    }
    to_recycle_bin(Path::new(&unit.folder))
}

/// A folder that is a link, or holds one: a junction to a mod in development must never be
/// followed by the shell's delete. Refused, the link and its target left as they are.
fn refuse_links(path: &Path) -> Result<(), String> {
    if crate::platform::is_reparse_point(path) {
        return Err(format!("{} is a link to a folder elsewhere (a mod in development?): the Studio does not remove it. Remove the link by hand if you mean to.", path.display()));
    }
    if let Some(inner) = walkdir::WalkDir::new(path).follow_links(false).into_iter().flatten().map(|e| e.into_path()).find(|p| crate::platform::is_reparse_point(p)) {
        return Err(format!("{} holds a link to a folder elsewhere ({}): the Studio does not remove it.", path.display(), inner.display()));
    }
    Ok(())
}

/// Whether the Recycle Bin of the folder's drive keeps `bytes` (it does not when switched off
/// for that drive, or the folder is larger than its size): Windows would delete it for good.
#[cfg(windows)]
pub(crate) fn bin_takes(path: &Path, bytes: u64) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{GetVolumeNameForVolumeMountPointW, GetVolumePathNameW};
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    let mut root = [0u16; 512];
    let mut volume = [0u16; 128];
    // SAFETY: NUL-ended input, output buffers with their lengths.
    let guid = unsafe {
        if GetVolumePathNameW(wide.as_ptr(), root.as_mut_ptr(), root.len() as u32) == 0 || GetVolumeNameForVolumeMountPointW(root.as_ptr(), volume.as_mut_ptr(), volume.len() as u32) == 0 {
            None
        } else {
            let name = String::from_utf16_lossy(&volume[..volume.iter().position(|&c| c == 0).unwrap_or(0)]);
            name.find('{').and_then(|a| name.find('}').map(|b| name[a..=b].to_string()))
        }
    };
    let read = |name: &str| -> Option<u32> {
        let key: Vec<u16> = format!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\BitBucket\Volume\{}", guid.as_deref()?).encode_utf16().chain([0]).collect();
        let value: Vec<u16> = name.encode_utf16().chain([0]).collect();
        let mut out: u32 = 0;
        let mut size = 4u32;
        // SAFETY: NUL-ended key and value names, a DWORD out with its size.
        let ok = unsafe { RegGetValueW(HKEY_CURRENT_USER, key.as_ptr(), value.as_ptr(), RRF_RT_REG_DWORD, std::ptr::null_mut(), (&mut out as *mut u32).cast(), &mut size) } == 0;
        ok.then_some(out)
    };
    let refused = |why: &str| Err(format!("{} was not removed: {}, so Windows would delete it for good. Delete it by hand if you mean to.", path.display(), why));
    if read("NukeOnDelete") == Some(1) {
        return refused("the Recycle Bin is switched off for that drive");
    }
    // Without a setting of its own, a drive's bin is 5% of the drive (Windows' default).
    let capacity = match read("MaxCapacity") {
        Some(mb) => mb as u64 * 1024 * 1024,
        None => crate::save_backup::disk_space(path).map(|(_, total)| total / 20).unwrap_or(u64::MAX),
    };
    if bytes > capacity {
        return refused("it is larger than the Recycle Bin of that drive");
    }
    Ok(())
}

/// Linux's trash has no size limit of its own.
#[cfg(not(windows))]
pub(crate) fn bin_takes(_path: &Path, _bytes: u64) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
pub(crate) fn to_recycle_bin(path: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::{SHFileOperationW, FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, FOF_WANTNUKEWARNING, FO_DELETE, SHFILEOPSTRUCTW};
    if !path.is_dir() {
        return Err(format!("{} is not there any more.", path.display()));
    }
    refuse_links(path)?;
    bin_takes(path, size_of(path).0)?;
    // A list of paths, each ended by a NUL, the list by another.
    let mut from: Vec<u16> = path.as_os_str().encode_wide().collect();
    from.push(0);
    from.push(0);
    let mut op: SHFILEOPSTRUCTW = unsafe { std::mem::zeroed() };
    op.wFunc = FO_DELETE;
    op.pFrom = from.as_ptr();
    // Should Windows still mean to delete it for good, it asks first (and No leaves it).
    op.fFlags = (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT | FOF_WANTNUKEWARNING) as u16;
    let result = unsafe { SHFileOperationW(&mut op) };
    if result != 0 || op.fAnyOperationsAborted != 0 {
        return Err(format!("Windows could not move {} to the Recycle Bin (code {}).", path.display(), result));
    }
    Ok(())
}

/// Linux: the desktop's trash (the freedesktop.org layout in `~/.local/share/Trash`, which file
/// managers show and restore from). Only a folder on the same drive as the home folder can be
/// moved there; any other is left where it is, with the reason.
#[cfg(not(windows))]
pub(crate) fn to_recycle_bin(path: &Path) -> Result<(), String> {
    if !path.is_dir() {
        return Err(format!("{} is not there any more.", path.display()));
    }
    refuse_links(path)?;
    let trash = std::env::var_os("XDG_DATA_HOME")
        .map(std::path::PathBuf::from)
        .or_else(|| dirs_next::home_dir().map(|h| h.join(".local").join("share")))
        .ok_or("No home folder for the trash.")?
        .join("Trash");
    let (files, info) = (trash.join("files"), trash.join("info"));
    std::fs::create_dir_all(&files).and_then(|_| std::fs::create_dir_all(&info)).map_err(|e| format!("Cannot make the trash folder: {}", e))?;
    let base = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "folder".into());
    let mut name = base.clone();
    let mut n = 1;
    while files.join(&name).exists() || info.join(format!("{}.trashinfo", name)).exists() {
        n += 1;
        name = format!("{}.{}", base, n);
    }
    let original = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    // The path is written percent-encoded, as the specification asks.
    let encoded: String = original
        .to_string_lossy()
        .bytes()
        .map(|b| if b.is_ascii_alphanumeric() || b"/-_.~".contains(&b) { (b as char).to_string() } else { format!("%{:02X}", b) })
        .collect();
    let when = chrono::Local::now().format("%Y-%m-%dT%H:%M:%S");
    let info_file = info.join(format!("{}.trashinfo", name));
    std::fs::write(&info_file, format!("[Trash Info]\nPath={}\nDeletionDate={}\n", encoded, when)).map_err(|e| format!("Cannot write to the trash: {}", e))?;
    if let Err(e) = std::fs::rename(path, files.join(&name)) {
        let _ = std::fs::remove_file(&info_file);
        return Err(format!("Could not move {} to the trash (it is on another drive than the home folder?): {}", path.display(), e));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_size_is_written_in_the_largest_unit_under_1024_with_one_decimal() {
        for (bytes, text) in [(0, "0 B"), (1023, "1023 B"), (1024, "1.0 KB"), (1536, "1.5 KB"), (10 << 20, "10.0 MB"), (5 << 30, "5.0 GB"), (3 << 40, "3.0 TB"), (u64::MAX, "16777216.0 TB")] {
            assert_eq!(size_text(bytes), text, "{}", bytes);
        }
    }

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-disk-{}-{}", name, std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_disk_is_named_by_its_root() {
        #[cfg(windows)]
        assert_eq!(disk_name(Path::new("D:\\Users\\x\\Zomboid")), "D:");
        assert_eq!(disk_name(Path::new("/home/x/Zomboid")), "/");
    }

    #[test]
    fn a_mod_nothing_uses_is_unused_and_one_a_save_or_profile_names_is_not() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = temp("uses");
        let workshop = z.join("steamapps").join("workshop").join("content").join("108600");
        for (item, id) in [("111", "Used"), ("222", "Spare"), ("333", "InSave"), ("555", "KeptOff")] {
            let dir = workshop.join(item).join("mods").join(id);
            std::fs::create_dir_all(&dir).unwrap();
            std::fs::write(dir.join("mod.info"), format!("name={}\nid={}\n", id, id)).unwrap();
            std::fs::write(dir.join("big.bin"), vec![0u8; 1000]).unwrap();
        }
        // Steam's record of subscriptions: 444 is a folder left after an unsubscribe.
        std::fs::create_dir_all(workshop.join("444").join("mods")).unwrap();
        std::fs::write(workshop.join("444").join("x.bin"), vec![0u8; 50]).unwrap();
        std::fs::write(
            workshop.parent().unwrap().parent().unwrap().join("appworkshop_108600.acf"),
            "\"AppWorkshop\"\n{\n\t\"WorkshopItemsInstalled\"\n\t{\n\t\t\"111\"\n\t\t{\n\t\t}\n\t\t\"222\"\n\t\t{\n\t\t}\n\t\t\"333\"\n\t\t{\n\t\t}\n\t\t\"555\"\n\t\t{\n\t\t}\n\t}\n}\n",
        )
        .unwrap();
        let zomboid = z.join("Zomboid");
        std::fs::create_dir_all(zomboid.join("PZModStudio_Instances")).unwrap();
        std::fs::write(
            zomboid.join("PZModStudio_Instances").join("inst_1.json"),
            r#"{"id":"inst_1","name":"Main","created_at":"0","is_active":true,"active_mod_ids":["Used"],"load_order":["Used"],"members":["Used","KeptOff"]}"#,
        )
        .unwrap();
        let save = zomboid.join("Saves").join("Sandbox").join("W");
        std::fs::create_dir_all(&save).unwrap();
        std::fs::write(save.join("mods.txt"), "VERSION = 1,\nmods\n{\n    mod = 333/InSave,\n}\n").unwrap();
        let wd = workshop.to_string_lossy().to_string();
        let catalog = crate::catalog::build_catalog(&wd, &zomboid.to_string_lossy(), Some(42_021));
        let r = report("", &wd, &zomboid, &catalog);
        let unit = |id: &str| r.units.iter().find(|u| u.workshop_id.as_deref() == Some(id)).unwrap();
        assert!(!unit("111").unused);
        assert_eq!(unit("111").used_by.profiles, vec!["Main".to_string()]);
        assert!(unit("222").unused);
        assert!(!unit("333").unused);
        assert_eq!(unit("333").used_by.saves, vec!["Sandbox/W".to_string()]);
        assert_eq!(unit("444").kind, "leftover");
        assert!(unit("444").unused);
        assert_eq!(r.unused_count, 2);
        assert!(unit("555").idle && !unit("555").unused);
        assert_eq!(unit("555").used_by.profiles_off, vec!["Main".to_string()]);
        assert!(!unit("111").idle);
        assert_eq!(r.idle_count, 1);
        assert!(unit("222").bytes >= 1000);
        // The game's folders are listed by kind, and the disk is named.
        assert!(r.folders.iter().any(|f| f.kind == "workshop" && f.bytes > 0));
        assert!(r.folders.iter().any(|f| f.kind == "saves"));
        assert!(r.disks.iter().any(|d| d.holds.contains(&"zomboid".to_string()) && !d.name.is_empty()));
        // In use, or not a local/leftover folder: never removed.
        assert!(recycle(&r, &unit("111").folder, false).is_err());
        assert!(recycle(&r, &unit("222").folder, false).is_err());
        assert!(recycle(&r, &unit("444").folder, true).is_err());
        let _ = std::fs::remove_dir_all(&z);
    }

    /// Live, read only: `cargo test --lib -- --ignored live_disk_report --nocapture`.
    #[test]
    #[ignore]
    fn live_disk_report() {
        let paths = crate::vfs::studio_paths();
        let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).unwrap();
        let started = std::time::Instant::now();
        let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
        let r = report(&paths.pz_install_dir, &paths.workshop_dir, &z, &catalog);
        println!("{} units, {} MB, unused {} ({} MB), idle {} ({} MB) in {:?}", r.units.len(), r.mods_bytes >> 20, r.unused_count, r.unused_bytes >> 20, r.idle_count, r.idle_bytes >> 20, started.elapsed());
        for u in r.units.iter().filter(|u| u.unused || u.idle).take(25) {
            println!("  unused {:>8} MB {:9} {} {:?}", u.bytes >> 20, u.kind, u.name, u.workshop_id);
        }
        for f in &r.folders {
            println!("  folder {:>8} MB {}", f.bytes >> 20, f.name);
        }
    }
}

/// What the Settings-free cleanup can give back: the Studio's own cache (only what it builds again
/// by itself) and the second player's Zomboid folder a multiplayer test made.
#[derive(Debug, Clone, Serialize)]
pub struct Cleanup {
    pub cache_bytes: u64,
    pub second_dir: String,
    pub second_exists: bool,
    pub second_bytes: u64,
}

/// The parts of `PZModStudio_Cache` the Studio builds again when it needs them: the API check,
/// the Java patch and security readings, what it read of each mod, map pictures, Steam's answers
/// and translations. Not in the list, so never cleared: `mod_workshop_ids.json` (the Workshop item
/// of every mod id seen, which a renamed mod cannot give back), the Workshop upload records and
/// staging, and a copy under way (`copying`).
pub const CLEARABLE_CACHE: [&str; 7] = ["api", "java_patches", "maps", "mods", "security", "steam", "translate"];

pub fn cleanup_info(user_zomboid_dir: &Path) -> Cleanup {
    let cache = user_zomboid_dir.studio("PZModStudio_Cache");
    let cache_bytes = CLEARABLE_CACHE.iter().map(|n| size_of(&cache.join(n)).0).sum();
    let second = crate::server_manager::mp_test::second_dir(user_zomboid_dir);
    let second_exists = second.is_dir();
    // Linked mods (a mod in development) are not the folder's own: their size is left out.
    let second_bytes = if second_exists { size_of(&second).0 } else { 0 };
    Cleanup { cache_bytes, second_dir: second.to_string_lossy().to_string(), second_exists, second_bytes }
}

/// Deletes the clearable parts of the cache; returns the bytes it gave back.
pub fn clear_cache(user_zomboid_dir: &Path) -> Result<u64, String> {
    let cache = user_zomboid_dir.studio("PZModStudio_Cache");
    let mut freed = 0;
    for name in CLEARABLE_CACHE {
        let dir = cache.join(name);
        if !dir.exists() {
            continue;
        }
        let (bytes, _) = size_of(&dir);
        std::fs::remove_dir_all(&dir).map_err(|e| format!("Could not clear {}: {}", dir.display(), e))?;
        freed += bytes;
    }
    Ok(freed)
}

/// The second player's Zomboid folder to the Recycle Bin (it can be restored from there). The
/// links to mods in development in its `mods` folder are taken out first, so emptying the bin can
/// never reach a mod's real folder. Refused while a game or server uses the folder.
pub fn remove_second_player(user_zomboid_dir: &Path, in_use: bool) -> Result<(), String> {
    if in_use {
        return Err("A game or server is using the second player's folder: stop the multiplayer test first.".to_string());
    }
    let second = crate::server_manager::mp_test::second_dir(user_zomboid_dir);
    if !second.is_dir() {
        return Err(format!("There is no second player's folder at {}.", second.display()));
    }
    // Only ever the folder beside the player's own Zomboid folder, named like it with a 2.
    if second.parent() != user_zomboid_dir.parent() || second == user_zomboid_dir {
        return Err("That is not the second player's folder.".to_string());
    }
    if let Ok(entries) = std::fs::read_dir(second.join("mods")) {
        for entry in entries.flatten() {
            let p = entry.path();
            if crate::platform::is_reparse_point(&p) {
                // remove_dir takes a junction or directory symlink away without touching its target.
                std::fs::remove_dir(&p).or_else(|_| std::fs::remove_file(&p)).map_err(|e| format!("Could not unlink {}: {}", p.display(), e))?;
            }
        }
    }
    to_recycle_bin(&second)
}

#[cfg(test)]
mod cleanup_tests {
    #[test]
    fn a_link_to_a_dev_mod_is_never_recycled() {
        let base = std::env::temp_dir().join(format!("pzms_recycle_links_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let (dev, mods) = (base.join("dev").join("MyMod"), base.join("mods"));
        std::fs::create_dir_all(&dev).unwrap();
        std::fs::write(dev.join("mod.info"), "id=MyMod").unwrap();
        std::fs::create_dir_all(mods.join("Holder")).unwrap();
        if crate::platform::link_dir(&mods.join("MyMod"), &dev).is_err() || crate::platform::link_dir(&mods.join("Holder").join("inner"), &dev).is_err() {
            return;
        }
        assert!(super::to_recycle_bin(&mods.join("MyMod")).unwrap_err().contains("link"));
        assert!(super::to_recycle_bin(&mods.join("Holder")).unwrap_err().contains("link"));
        assert!(dev.join("mod.info").is_file(), "the mod in development is untouched");
        let _ = std::fs::remove_dir(mods.join("MyMod"));
        let _ = std::fs::remove_dir(mods.join("Holder").join("inner"));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn the_cache_size_counts_nested_clearable_folders_only() {
        let z = std::env::temp_dir().join(format!("pzms_cache_size_{}", std::process::id())).join("Zomboid");
        let cache = z.join("PZModStudio_Cache");
        std::fs::create_dir_all(cache.join("mods").join("scan").join("deep")).unwrap();
        std::fs::write(cache.join("mods").join("scan").join("deep").join("a.json"), "12345").unwrap();
        std::fs::write(cache.join("mods").join("b.json"), "123").unwrap();
        std::fs::create_dir_all(cache.join("copying")).unwrap();
        std::fs::write(cache.join("copying").join("c.bin"), "1234567890").unwrap();
        assert_eq!(super::cleanup_info(&z).cache_bytes, 8);
        assert_eq!(super::clear_cache(&z).unwrap(), 8);
        assert_eq!(super::cleanup_info(&z).cache_bytes, 0);
        assert!(cache.join("copying").join("c.bin").is_file());
        assert!(cache.is_dir());
        let _ = std::fs::remove_dir_all(z.parent().unwrap());
    }

    #[test]
    fn clearing_the_cache_keeps_what_cannot_be_built_again() {
        let z = std::env::temp_dir().join(format!("pzms_cleanup_{}", std::process::id())).join("Zomboid");
        let cache = z.join("PZModStudio_Cache");
        std::fs::create_dir_all(cache.join("security")).unwrap();
        std::fs::write(cache.join("security").join("a.json"), "1234").unwrap();
        std::fs::create_dir_all(cache.join("workshop_uploads")).unwrap();
        std::fs::write(cache.join("workshop_uploads").join("mine.json"), "keep").unwrap();
        std::fs::write(cache.join("mod_workshop_ids.json"), "{}").unwrap();
        assert_eq!(super::cleanup_info(&z).cache_bytes, 4);
        assert_eq!(super::clear_cache(&z).unwrap(), 4);
        assert!(!cache.join("security").exists());
        assert!(cache.join("workshop_uploads").join("mine.json").exists());
        assert!(cache.join("mod_workshop_ids.json").exists());
        assert!(super::remove_second_player(&z, true).is_err());
        let _ = std::fs::remove_dir_all(z.parent().unwrap());
    }
}
