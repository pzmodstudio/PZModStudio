//! The Studio's media folder: every picture, sound and look file the player adds, copied into one
//! ordered folder. The file the player picked is only read, never changed or moved.
//!
//! The folder is `%APPDATA%/PZModStudio/media` (`~/.config/PZModStudio/media` on Linux) unless the
//! player moved it; the choice is kept outside it, in `%APPDATA%/PZModStudio/media_folder.json`.
//! It is per PC, not per Zomboid folder: every Zomboid folder the Studio is pointed at (player 2's,
//! the pre-release's) uses the same pictures, and a group's picture is found whichever of them
//! the profile lives in. That folder held most of the media already (the appearance pictures) and
//! is left alone by reinstalling the app or the game.
//!
//! ```text
//! <root>/backgrounds          the app's background picture
//! <root>/pictures/modules     the side bar's module tiles
//! <root>/pictures/screens     a module screen's own picture
//! <root>/pictures/windows     a window's own picture
//! <root>/pictures/groups      the Mod List's group pictures
//! <root>/sounds               the player's own interface sounds
//! <root>/fonts                fonts the player adds for the app's text (WOFF2, TTF, OTF; 2 MB)
//! <root>/themes               looks the player keeps or brings (later)
//! <root>/kits                 interface kits the player adds (later)
//! <root>/exports              what the Studio writes out for the player
//! <root>/bin                  what the player removed here (put back or emptied)
//! <root>/media.json           what the Studio copied in, and what uses it
//! ```
//!
//! A copy is named after its content (`<sha-256, 16 hex>.<ext>`): the same file picked twice is
//! kept once, and what was picked before stays for reuse until the player removes it. Only files
//! the Studio copied in (listed in `media.json`) are ever moved to the bin or tidied up; anything
//! the player puts in these folders by hand is left alone.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::snapshots::place as fsx;

/// The folder made inside a chosen folder that already holds other things.
pub const DIR_NAME: &str = "PZModStudio_Media";
pub(crate) const MANIFEST: &str = "media.json";
const BIN: &str = "bin";
const PLACE_FILE: &str = "media_folder.json";

const PICTURES: &[&str] = &["png", "jpg", "jpeg", "webp", "gif"];
const SOUNDS: &[&str] = &["wav", "ogg", "mp3"];
const FONTS: &[&str] = &["woff2", "ttf", "otf"];

/// One kind of media: its folder and what it takes.
pub struct Kind {
    pub id: &'static str,
    pub dir: &'static str,
    exts: &'static [&'static str],
    max: u64,
}

const MB: u64 = 1024 * 1024;

pub const KINDS: &[Kind] = &[
    Kind { id: "backgrounds", dir: "backgrounds", exts: PICTURES, max: 25 * MB },
    Kind { id: "modules", dir: "pictures/modules", exts: PICTURES, max: 8 * MB },
    Kind { id: "screens", dir: "pictures/screens", exts: PICTURES, max: 25 * MB },
    Kind { id: "windows", dir: "pictures/windows", exts: PICTURES, max: 25 * MB },
    Kind { id: "groups", dir: "pictures/groups", exts: PICTURES, max: 5 * MB },
    Kind { id: "sounds", dir: "sounds", exts: SOUNDS, max: MB },
    Kind { id: "fonts", dir: "fonts", exts: FONTS, max: 2 * MB },
    Kind { id: "themes", dir: "themes", exts: &[], max: 0 },
    Kind { id: "kits", dir: "kits", exts: &[], max: 0 },
    Kind { id: "exports", dir: "exports", exts: &[], max: 0 },
];

/// The interface sounds a file of the player's may replace (uiSound.ts's kinds).
pub const SOUND_SLOTS: &[&str] = &["hover", "click", "danger", "open", "close", "subIn", "subOut"];

pub fn kind(id: &str) -> Result<&'static Kind, String> {
    KINDS.iter().find(|k| k.id == id).ok_or_else(|| format!("{} is not a kind of media of the Studio.", id))
}

/// One write at a time to `media.json` (commands run on several threads).
static LOCK: Mutex<()> = Mutex::new(());

fn lock() -> std::sync::MutexGuard<'static, ()> {
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

// ---------------------------------------------------------------------------------------------
// Where it is
// ---------------------------------------------------------------------------------------------

#[cfg(not(test))]
pub fn default_root() -> Result<PathBuf, String> {
    crate::studio_home::media_default_in(crate::studio_home::home().as_deref(), crate::studio_home::legacy_config_dir().as_deref()).ok_or_else(|| "No configuration folder for the media folder.".to_string())
}

/// In tests: a folder of the test's own thread, never the player's.
#[cfg(test)]
pub fn default_root() -> Result<PathBuf, String> {
    Ok(test_home().join("media"))
}

#[cfg(test)]
pub(crate) fn test_home() -> PathBuf {
    let id = format!("{:?}", std::thread::current().id()).chars().filter(char::is_ascii_digit).collect::<String>();
    std::env::temp_dir().join(format!("pzms-media-{}-{}", std::process::id(), id))
}

fn place_file() -> Option<PathBuf> {
    #[cfg(test)]
    {
        Some(test_home().join(PLACE_FILE))
    }
    #[cfg(not(test))]
    {
        crate::studio_home::settings_path(PLACE_FILE)
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Place {
    dir: String,
}

fn chosen_root() -> Option<PathBuf> {
    let text = fs::read_to_string(place_file()?).ok()?;
    let p: Place = serde_json::from_str(&text).ok()?;
    let d = p.dir.trim();
    (!d.is_empty()).then(|| PathBuf::from(d))
}

/// The media folder now (made with its subfolders), today's media moved in the first time.
pub(crate) fn root_quiet() -> Option<PathBuf> {
    chosen_root().or_else(|| default_root().ok())
}

pub fn root() -> Result<PathBuf, String> {
    let root = match chosen_root() {
        Some(r) => r,
        None => default_root()?,
    };
    ensure_dirs(&root)?;
    migrate_appearance_once(&root);
    Ok(root)
}

fn ensure_dirs(root: &Path) -> Result<(), String> {
    for k in KINDS {
        let d = dir_in(root, k);
        fs::create_dir_all(&d).map_err(|e| format!("Cannot make {}: {}", d.display(), e))?;
    }
    Ok(())
}

fn dir_in(root: &Path, k: &Kind) -> PathBuf {
    k.dir.split('/').fold(root.to_path_buf(), |p, c| p.join(c))
}

/// A kind's folder in the media folder.
pub fn kind_dir(root: &Path, kind_id: &str) -> Result<PathBuf, String> {
    Ok(dir_in(root, kind(kind_id)?))
}

fn rel_of(k: &Kind, name: &str) -> String {
    format!("{}/{}", k.dir, name)
}

fn path_of(root: &Path, rel: &str) -> PathBuf {
    rel.split('/').fold(root.to_path_buf(), |p, c| p.join(c))
}

/// A file name in one folder, never a path out of it.
pub fn valid_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 128 && !name.starts_with('.') && !name.contains(['/', '\\', ':']) && !name.contains("..")
}

// ---------------------------------------------------------------------------------------------
// The record
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct FileRec {
    pub kind: String,
    pub sha256: String,
    pub bytes: u64,
    /// The name of the file the player picked (only its name).
    pub original: String,
    pub added_at: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct BinRec {
    /// Where it was in the media folder.
    pub from: String,
    pub rec: FileRec,
    pub at: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Manifest {
    /// Every file the Studio copied in, by its place in the media folder (`pictures/groups/x.png`).
    pub files: BTreeMap<String, FileRec>,
    /// What uses which file: `background`, `modules/<ID>`, `screens/<key>`, `windows/<key>`,
    /// `sounds/<kind>`. Groups name their picture in each Zomboid folder's notes file instead.
    pub slots: BTreeMap<String, String>,
    /// The Zomboid folders whose groups have pictures here (read before tidying group pictures).
    pub zomboid_dirs: Vec<String>,
    /// The bin: its place in `bin/` -> where it was.
    pub bin: BTreeMap<String, BinRec>,
}

fn read_manifest(root: &Path) -> Manifest {
    fs::read_to_string(root.join(MANIFEST)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn write_manifest(root: &Path, m: &Manifest) -> Result<(), String> {
    let text = serde_json::to_string_pretty(m).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(root.join(MANIFEST), text).map_err(|e| format!("Cannot write the media record: {}", e))
}

fn sha_hex(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

// ---------------------------------------------------------------------------------------------
// Copying in
// ---------------------------------------------------------------------------------------------

/// The extension a kept copy gets.
fn ext_of(path: &Path) -> String {
    let e = path.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
    if e == "jpeg" { "jpg".into() } else { e }
}

/// The file's first bytes say it is what its extension says.
fn sniff(bytes: &[u8], ext: &str) -> bool {
    let riff = |tag: &[u8]| bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == tag;
    match ext {
        "png" => bytes.starts_with(&[0x89, b'P', b'N', b'G']),
        "jpg" => bytes.starts_with(&[0xFF, 0xD8, 0xFF]),
        "gif" => bytes.starts_with(b"GIF8"),
        "webp" => riff(b"WEBP"),
        "wav" => riff(b"WAVE"),
        "ogg" => bytes.starts_with(b"OggS"),
        "woff2" => bytes.starts_with(b"wOF2"),
        "ttf" => bytes.starts_with(&[0, 1, 0, 0]) || bytes.starts_with(b"true"),
        "otf" => bytes.starts_with(b"OTTO") || bytes.starts_with(&[0, 1, 0, 0]),
        "mp3" => bytes.starts_with(b"ID3") || (bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] & 0xE0 == 0xE0),
        _ => false,
    }
}

fn what_it_takes(k: &Kind) -> String {
    if k.exts == SOUNDS {
        "a sound (WAV, OGG or MP3)".into()
    } else if k.exts == FONTS {
        "a font (WOFF2, TTF or OTF)".into()
    } else {
        "a picture (PNG, JPG, WebP or GIF)".into()
    }
}

/// Checks `source` for `kind` and returns its bytes and the extension its copy gets.
fn checked(k: &Kind, source: &Path) -> Result<(Vec<u8>, String), String> {
    if k.exts.is_empty() {
        return Err(format!("Nothing is copied into {} yet.", k.dir));
    }
    let ext = ext_of(source);
    if !k.exts.contains(&ext.as_str()) && !(ext == "jpg" && k.exts.contains(&"jpeg")) {
        return Err(format!("Not {}.", what_it_takes(k)));
    }
    let meta = fs::metadata(source).map_err(|e| format!("Could not read {}: {}", source.display(), e))?;
    if !meta.is_file() {
        return Err(format!("{} is not a file.", source.display()));
    }
    if meta.len() > k.max {
        return Err(format!("The file is {}; up to {} is taken here.", crate::disk_usage::size_text(meta.len()), crate::disk_usage::size_text(k.max)));
    }
    let bytes = fs::read(source).map_err(|e| format!("Could not read {}: {}", source.display(), e))?;
    if !sniff(&bytes, &ext) {
        return Err(format!("The file does not look like {} inside, whatever its name says.", what_it_takes(k)));
    }
    Ok((bytes, ext))
}

/// Copies `source` into the folder of `kind` (the source is only read) and returns the kept
/// file's name. The same content picked again is the same file.
pub fn copy_in(root: &Path, kind_id: &str, source: &Path) -> Result<String, String> {
    let k = kind(kind_id)?;
    let (bytes, ext) = checked(k, source)?;
    let _g = lock();
    copy_bytes_in(root, k, &bytes, &ext, source.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default())
}

fn copy_bytes_in(root: &Path, k: &Kind, bytes: &[u8], ext: &str, original: String) -> Result<String, String> {
    let sha = sha_hex(bytes);
    let mut m = read_manifest(root);
    // Kept already (under any name): that one.
    if let Some((rel, _)) = m.files.iter().find(|(rel, r)| r.kind == k.id && r.sha256 == sha && path_of(root, rel).is_file()) {
        return Ok(rel.rsplit('/').next().unwrap_or_default().to_string());
    }
    let dir = dir_in(root, k);
    fs::create_dir_all(&dir).map_err(|e| format!("Cannot make {}: {}", dir.display(), e))?;
    let name = free_name(&dir, &sha, ext, bytes);
    let dest = dir.join(&name);
    if !dest.is_file() {
        crate::load_order::ini_parser::atomic_write(&dest, bytes).map_err(|e| format!("Could not keep the copy: {}", e))?;
    }
    m.files.insert(rel_of(k, &name), FileRec { kind: k.id.into(), sha256: sha, bytes: bytes.len() as u64, original, added_at: now() });
    write_manifest(root, &m)?;
    Ok(name)
}

/// `<hash16>.<ext>`, or with a number when a file of the player's has that name already.
fn free_name(dir: &Path, sha: &str, ext: &str, bytes: &[u8]) -> String {
    let base = &sha[..16];
    let mut name = format!("{}.{}", base, ext);
    let mut n = 2;
    while let Ok(there) = fs::read(dir.join(&name)) {
        if there == bytes {
            break;
        }
        name = format!("{}-{}.{}", base, n, ext);
        n += 1;
    }
    name
}

// ---------------------------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------------------------

/// Points `slot` at a kept file of `kind_id` (none: the slot is free again; the file stays for reuse).
pub fn set_slot(root: &Path, slot: &str, kind_id: &str, name: Option<&str>) -> Result<(), String> {
    let k = kind(kind_id)?;
    let _g = lock();
    let mut m = read_manifest(root);
    match name {
        Some(n) => {
            if !valid_name(n) {
                return Err("Not a file of the media folder.".into());
            }
            m.slots.insert(slot.to_string(), rel_of(k, n));
        }
        None => {
            if m.slots.remove(slot).is_none() {
                return Ok(());
            }
        }
    }
    write_manifest(root, &m)
}

/// The file `slot` uses, when it is there.
pub fn slot_file(root: &Path, slot: &str) -> Option<PathBuf> {
    let m = read_manifest(root);
    let p = path_of(root, m.slots.get(slot)?);
    p.is_file().then_some(p)
}

/// The kept file's media type, for a `data:` URL.
fn media_type(path: &Path) -> Option<&'static str> {
    match ext_of(path).as_str() {
        "wav" => Some("audio/wav"),
        "ogg" => Some("audio/ogg"),
        "mp3" => Some("audio/mpeg"),
        "woff2" => Some("font/woff2"),
        "ttf" => Some("font/ttf"),
        "otf" => Some("font/otf"),
        _ => crate::images::media_type(path),
    }
}

pub fn data_url_of(path: &Path) -> Result<String, String> {
    let media = media_type(path).ok_or("Not a picture or a sound.")?;
    let bytes = fs::read(path).map_err(|e| format!("Could not read {}: {}", path.display(), e))?;
    Ok(format!("data:{};base64,{}", media, crate::images::base64(&bytes)))
}

/// A file of the media folder as a `data:` URL (only from its kind's folder).
pub fn data_url(root: &Path, kind_id: &str, name: &str) -> Result<String, String> {
    if !valid_name(name) {
        return Err("Not a file of the media folder.".into());
    }
    data_url_of(&kind_dir(root, kind_id)?.join(name))
}

// ---------------------------------------------------------------------------------------------
// Listing, removing, the bin, tidying
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MediaFile {
    pub name: String,
    pub path: String,
    pub bytes: u64,
    /// The Studio copied it in (only those can be removed here).
    pub studio_made: bool,
    pub original: String,
    pub added_at: u64,
    /// What uses it: slots (`background`, `windows/<key>`...) and `group:<name>`.
    pub used_by: Vec<String>,
}

/// Group pictures in use in each Zomboid folder recorded (`None`: one could not be read, so
/// every group picture counts as used).
fn group_uses(m: &Manifest) -> Option<HashMap<String, Vec<String>>> {
    let mut out: HashMap<String, Vec<String>> = HashMap::new();
    for z in &m.zomboid_dirs {
        let z = Path::new(z);
        if !z.is_dir() {
            return None;
        }
        for (file, group) in crate::mod_meta::group_images(z).ok()? {
            out.entry(file).or_default().push(format!("group:{}", group));
        }
    }
    Some(out)
}

/// What is in a kind's folder, newest first.
pub fn list(root: &Path, kind_id: &str) -> Result<Vec<MediaFile>, String> {
    let k = kind(kind_id)?;
    let dir = dir_in(root, k);
    let m = read_manifest(root);
    let groups = if k.id == "groups" { group_uses(&m) } else { Some(HashMap::new()) };
    let mut out = Vec::new();
    for e in fs::read_dir(&dir).into_iter().flatten().flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if !p.is_file() || name.starts_with('.') {
            continue;
        }
        let rel = rel_of(k, &name);
        let rec = m.files.get(&rel);
        let mut used_by: Vec<String> = m.slots.iter().filter(|(_, r)| **r == rel).map(|(s, _)| s.clone()).collect();
        match &groups {
            Some(g) => used_by.extend(g.get(&name).cloned().unwrap_or_default()),
            None => used_by.push("group:?".into()),
        }
        out.push(MediaFile {
            name,
            path: p.to_string_lossy().to_string(),
            bytes: e.metadata().map(|x| x.len()).unwrap_or(0),
            studio_made: rec.is_some(),
            original: rec.map(|r| r.original.clone()).unwrap_or_default(),
            added_at: rec.map(|r| r.added_at).unwrap_or(0),
            used_by,
        });
    }
    out.sort_by(|a, b| b.added_at.cmp(&a.added_at).then(a.name.cmp(&b.name)));
    Ok(out)
}

fn to_bin(root: &Path, m: &mut Manifest, rel: &str) -> Result<(), String> {
    let rec = m.files.get(rel).cloned().ok_or("Only what the Studio copied in can be removed here.")?;
    let from = path_of(root, rel);
    let mut bin_rel = format!("{}/{}", BIN, rel);
    let mut n = 2;
    while path_of(root, &bin_rel).exists() {
        bin_rel = format!("{}/{}-{}", BIN, rel, n);
        n += 1;
    }
    let to = path_of(root, &bin_rel);
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(&from, &to).map_err(|e| format!("Could not move {} to the bin: {}", from.display(), e))?;
    m.files.remove(rel);
    m.bin.insert(bin_rel, BinRec { from: rel.to_string(), rec, at: now() });
    Ok(())
}

/// Moves a file the Studio copied in to the media folder's bin. Refused while something uses it.
pub fn remove(root: &Path, kind_id: &str, name: &str) -> Result<(), String> {
    let k = kind(kind_id)?;
    if !valid_name(name) {
        return Err("Not a file of the media folder.".into());
    }
    let item = list(root, kind_id)?.into_iter().find(|f| f.name == name).ok_or("That file is not there any more.")?;
    if !item.used_by.is_empty() {
        return Err(format!("in_use: {} is in use ({}); choose another first.", name, item.used_by.join(", ")));
    }
    let _g = lock();
    let mut m = read_manifest(root);
    to_bin(root, &mut m, &rel_of(k, name))?;
    write_manifest(root, &m)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BinFile {
    pub id: String,
    pub kind: String,
    pub name: String,
    pub bytes: u64,
    pub at: u64,
}

pub fn bin_list(root: &Path) -> Vec<BinFile> {
    let m = read_manifest(root);
    let mut out: Vec<BinFile> = m
        .bin
        .iter()
        .filter(|(id, _)| path_of(root, id).is_file())
        .map(|(id, b)| BinFile { id: id.clone(), kind: b.rec.kind.clone(), name: b.from.rsplit('/').next().unwrap_or_default().into(), bytes: b.rec.bytes, at: b.at })
        .collect();
    out.sort_by_key(|b| std::cmp::Reverse(b.at));
    out
}

/// Puts a file of the bin back where it was.
pub fn restore(root: &Path, id: &str) -> Result<(), String> {
    let _g = lock();
    let mut m = read_manifest(root);
    let b = m.bin.get(id).cloned().ok_or("That is not in the bin.")?;
    let to = path_of(root, &b.from);
    if to.exists() {
        return Err(format!("taken: {} is there again.", b.from));
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::rename(path_of(root, id), &to).map_err(|e| format!("Could not put it back: {}", e))?;
    m.bin.remove(id);
    m.files.insert(b.from, b.rec);
    write_manifest(root, &m)
}

/// Deletes what is in the bin for good; returns how many files went.
pub fn empty_bin(root: &Path) -> Result<usize, String> {
    let _g = lock();
    let mut m = read_manifest(root);
    let mut n = 0;
    for id in m.bin.keys().cloned().collect::<Vec<_>>() {
        let p = path_of(root, &id);
        if !p.exists() || fs::remove_file(&p).is_ok() {
            n += 1;
            m.bin.remove(&id);
        }
    }
    write_manifest(root, &m)?;
    Ok(n)
}

/// The files the Studio copied in that nothing uses now (a group picture counts as used while a
/// Zomboid folder that had group pictures cannot be read).
pub fn unused(root: &Path) -> Vec<String> {
    let m = read_manifest(root);
    let groups = group_uses(&m);
    let used: HashSet<&String> = m.slots.values().collect();
    m.files
        .iter()
        .filter(|(rel, r)| {
            if used.contains(rel) || !path_of(root, rel).is_file() {
                return false;
            }
            if r.kind == "groups" {
                let name = rel.rsplit('/').next().unwrap_or_default();
                return groups.as_ref().is_some_and(|g| !g.contains_key(name));
            }
            true
        })
        .map(|(rel, _)| rel.clone())
        .collect()
}

/// Moves every unused file the Studio copied in to the bin; returns how many.
pub fn tidy(root: &Path) -> Result<usize, String> {
    let gone = unused(root);
    let _g = lock();
    let mut m = read_manifest(root);
    let mut n = 0;
    for rel in gone {
        if to_bin(root, &mut m, &rel).is_ok() {
            n += 1;
        }
    }
    write_manifest(root, &m)?;
    Ok(n)
}

/// A Zomboid folder whose groups have pictures here.
pub fn note_zomboid_dir(root: &Path, zomboid: &Path) -> Result<(), String> {
    let _g = lock();
    let mut m = read_manifest(root);
    let s = zomboid.to_string_lossy().to_string();
    if m.zomboid_dirs.iter().any(|z| fsx::same_path(Path::new(z), zomboid)) {
        return Ok(());
    }
    m.zomboid_dirs.push(s);
    write_manifest(root, &m)
}

// ---------------------------------------------------------------------------------------------
// What is there
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct KindInfo {
    pub kind: String,
    pub dir: String,
    pub files: usize,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MediaInfo {
    pub folder: String,
    pub default_folder: String,
    pub chosen: bool,
    pub files: usize,
    pub bytes: u64,
    pub kinds: Vec<KindInfo>,
    pub bin_files: usize,
    pub bin_bytes: u64,
    /// Files the Studio copied in that nothing uses (Tidy up moves them to the bin).
    pub unused: usize,
}

fn size_of(dir: &Path) -> (usize, u64) {
    walkdir::WalkDir::new(dir)
        .follow_links(false)
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file())
        .fold((0, 0), |(n, b), e| (n + 1, b + e.metadata().map(|m| m.len()).unwrap_or(0)))
}

pub fn info(root: &Path) -> MediaInfo {
    let kinds: Vec<KindInfo> = KINDS
        .iter()
        .map(|k| {
            let d = dir_in(root, k);
            let (files, bytes) = fs::read_dir(&d)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|e| e.path().is_file() && !e.file_name().to_string_lossy().starts_with('.'))
                .fold((0, 0), |(n, b), e| (n + 1, b + e.metadata().map(|m| m.len()).unwrap_or(0)));
            KindInfo { kind: k.id.into(), dir: d.to_string_lossy().to_string(), files, bytes }
        })
        .collect();
    let (files, bytes) = size_of(root);
    let (bin_files, bin_bytes) = size_of(&root.join(BIN));
    let default = default_root().unwrap_or_default();
    MediaInfo {
        folder: root.to_string_lossy().to_string(),
        default_folder: default.to_string_lossy().to_string(),
        chosen: !fsx::same_path(root, &default),
        files,
        bytes,
        kinds,
        bin_files,
        bin_bytes,
        unused: unused(root).len(),
    }
}

// ---------------------------------------------------------------------------------------------
// Moving the folder
// ---------------------------------------------------------------------------------------------

/// Where a chosen folder puts the media: itself when empty or new, else `PZModStudio_Media` in it.
pub fn target_for(chosen: &Path) -> PathBuf {
    if fsx::is_drive_root(chosen) || (chosen.exists() && !fsx::is_empty_dir(chosen)) {
        chosen.join(DIR_NAME)
    } else {
        chosen.to_path_buf()
    }
}

fn check_target(target: &Path, current: &Path, forbidden: &[(PathBuf, &'static str)]) -> Result<(), String> {
    if !target.is_absolute() {
        return Err(format!("{} is not a full path (it needs its drive, like D:\\Media).", target.display()));
    }
    if fsx::is_drive_root(target) {
        return Err(format!("The root of a drive ({}) cannot hold the media folder: choose a folder.", target.display()));
    }
    for (dir, name) in forbidden {
        if fsx::inside(target, dir) {
            return Err(format!("{} is inside {} ({}); the media folder goes elsewhere.", target.display(), name, dir.display()));
        }
    }
    if fsx::inside(target, current) {
        return Err(format!("{} is inside the media folder itself.", target.display()));
    }
    if target.exists() && !(target.is_dir() && fsx::is_empty_dir(target)) {
        return Err(format!("{} already has files in it; choose an empty folder.", target.display()));
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MovePlan {
    pub from: String,
    pub to: String,
    pub files: usize,
    pub bytes: u64,
    pub free_bytes: Option<u64>,
    pub unchanged: bool,
    /// Why it cannot go there (nothing is moved then).
    pub refused: Option<String>,
}

pub fn plan_move(current: &Path, chosen: &Path, forbidden: &[(PathBuf, &'static str)]) -> MovePlan {
    let target = if fsx::same_path(chosen, current) { current.to_path_buf() } else { target_for(chosen) };
    let (files, bytes) = size_of(current);
    let unchanged = fsx::same_path(&target, current);
    let mut refused = if unchanged { None } else { check_target(&target, current, forbidden).err() };
    let probe = target.ancestors().find(|p| p.exists()).map(Path::to_path_buf).unwrap_or_else(|| target.clone());
    let free_bytes = crate::save_backup::disk_space(&probe).map(|s| s.0);
    if refused.is_none() && !unchanged {
        if let Some(free) = free_bytes {
            if free < bytes + 64 * MB {
                refused = Some(format!("{} has {} free; the media takes {}.", crate::disk_usage::disk_name(&fsx::normalized(&target)), crate::disk_usage::size_text(free), crate::disk_usage::size_text(bytes)));
            }
        }
    }
    MovePlan { from: current.to_string_lossy().to_string(), to: target.to_string_lossy().to_string(), files, bytes, free_bytes, unchanged, refused }
}

fn write_place(root: &Path) -> Result<(), String> {
    let file = place_file().ok_or("No configuration folder for the media folder.")?;
    if default_root().is_ok_and(|d| fsx::same_path(&d, root)) {
        return match fs::remove_file(&file) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("Cannot write {}: {}", file.display(), e)),
            _ => Ok(()),
        };
    }
    if let Some(parent) = file.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(&Place { dir: root.to_string_lossy().to_string() }).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(&file, text).map_err(|e| format!("Cannot write {}: {}", file.display(), e))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MoveOutcome {
    pub from: String,
    pub to: String,
    pub files: usize,
    pub bytes: u64,
    pub unchanged: bool,
    /// The old folder could not be removed completely (the Studio uses the new one).
    pub old_left: Option<String>,
}

/// Moves the media folder: every file copied and read back against its hash, then the Studio
/// pointed at the new folder, then the old one removed. Any failure before that leaves
/// everything as it was.
pub fn move_root(current: &Path, chosen: &Path, forbidden: &[(PathBuf, &'static str)]) -> Result<MoveOutcome, String> {
    let _g = lock();
    let plan = plan_move(current, chosen, forbidden);
    let mut out = MoveOutcome { from: plan.from.clone(), to: plan.to.clone(), files: 0, bytes: plan.bytes, unchanged: plan.unchanged, old_left: None };
    if plan.unchanged {
        return Ok(out);
    }
    if let Some(why) = plan.refused {
        return Err(why);
    }
    let target = PathBuf::from(&plan.to);
    let existed = target.exists();
    let undo = |why: String| -> String {
        if existed {
            for e in fs::read_dir(&target).into_iter().flatten().flatten() {
                let p = e.path();
                let _ = if p.is_dir() { fs::remove_dir_all(&p) } else { fs::remove_file(&p) };
            }
        } else {
            let _ = fs::remove_dir_all(&target);
        }
        why
    };
    fs::create_dir_all(&target).map_err(|e| format!("Cannot make {}: {}", target.display(), e))?;
    let mut copied = Vec::new();
    for e in walkdir::WalkDir::new(current).follow_links(false) {
        let e = match e {
            Ok(e) => e,
            Err(err) => return Err(undo(format!("Reading {} failed: {}. Nothing was moved.", current.display(), err))),
        };
        if !e.file_type().is_file() {
            continue;
        }
        let rel = e.path().strip_prefix(current).map_err(|x| x.to_string())?.to_path_buf();
        let dest = target.join(&rel);
        match fsx::copy_hashed(e.path(), &dest) {
            Ok(h) => copied.push((dest, h)),
            Err(err) => return Err(undo(format!("Copying {} failed: {}. Nothing was moved.", rel.display(), err))),
        }
    }
    for (dest, h) in &copied {
        if fsx::hash_file(dest).map(|x| &x != h).unwrap_or(true) {
            return Err(undo(format!("The copy of {} does not match the original. Nothing was moved.", dest.display())));
        }
    }
    ensure_dirs(&target).map_err(&undo)?;
    write_place(&target).map_err(&undo)?;
    out.files = copied.len();
    if let Err(e) = fs::remove_dir_all(current) {
        out.old_left = Some(format!("{} could not be removed completely ({}); the Studio no longer uses it.", current.display(), e));
    }
    Ok(out)
}

// ---------------------------------------------------------------------------------------------
// Moving today's media in (once; again for whatever could not move the time before)
// ---------------------------------------------------------------------------------------------

/// Where the appearance pictures were before the media folder.
fn legacy_appearance_dir() -> Option<PathBuf> {
    #[cfg(test)]
    {
        Some(test_home().join("appearance"))
    }
    #[cfg(not(test))]
    {
        crate::studio_home::settings_path("appearance")
    }
}

static APPEARANCE_DONE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn migrate_appearance_once(root: &Path) {
    if cfg!(test) || APPEARANCE_DONE.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return;
    }
    if let Some(legacy) = legacy_appearance_dir() {
        let _ = migrate_appearance(root, &legacy);
    }
}

/// What a migration did.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Migrated {
    pub moved: usize,
    /// Files that stay where they were (and are still used from there), with why.
    pub left: Vec<String>,
    /// Old name -> new name, where a name was taken by another file.
    pub renamed: Vec<(String, String)>,
}

/// Copies one old file into `k`'s folder under `want` (or a hash name when that name holds other
/// bytes), read back against its hash, and records it. Returns the kept name.
fn bring_in(root: &Path, m: &mut Manifest, k: &Kind, old: &Path, want: &str) -> Result<String, String> {
    let bytes = fs::read(old).map_err(|e| format!("{}: {}", old.display(), e))?;
    let sha = sha_hex(&bytes);
    if let Some((rel, _)) = m.files.iter().find(|(rel, r)| r.kind == k.id && r.sha256 == sha && path_of(root, rel).is_file() && rel.ends_with(&format!("/{}", want))) {
        return Ok(rel.rsplit('/').next().unwrap_or_default().to_string());
    }
    let dir = dir_in(root, k);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let name = match fs::read(dir.join(want)) {
        Ok(there) if there != bytes => free_name(&dir, &sha, &ext_of(old), &bytes),
        _ => want.to_string(),
    };
    let dest = dir.join(&name);
    if !dest.is_file() {
        crate::load_order::ini_parser::atomic_write(&dest, &bytes).map_err(|e| format!("{}: {}", dest.display(), e))?;
    }
    if fsx::hash_file(&dest).map(|h| h != sha).unwrap_or(true) {
        let _ = fs::remove_file(&dest);
        return Err(format!("The copy of {} did not read back the same.", old.display()));
    }
    let original = old.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    m.files.insert(rel_of(k, &name), FileRec { kind: k.id.into(), sha256: sha, bytes: bytes.len() as u64, original, added_at: now() });
    Ok(name)
}

/// The appearance pictures (`appearance/background.*`, `modules/<ID>.*`, `screens/<key>.*`,
/// `windows/<key>.*`) into the media folder, keeping their names, so what the app keeps about
/// them stays right; each slot points at its file. Only files named as the Studio names them;
/// anything else there stays. An old file goes only once its copy is recorded.
pub fn migrate_appearance(root: &Path, legacy: &Path) -> Result<Migrated, String> {
    let mut out = Migrated::default();
    if !legacy.is_dir() {
        return Ok(out);
    }
    let _g = lock();
    let mut m = read_manifest(root);
    let mut todo: Vec<(PathBuf, &'static Kind, String, String)> = Vec::new();
    let pics = |dir: &Path| -> Vec<PathBuf> {
        fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.is_file() && crate::images::media_type(p).is_some()).collect()
    };
    for p in pics(legacy) {
        if p.file_stem().and_then(|s| s.to_str()) == Some("background") {
            let name = p.file_name().unwrap_or_default().to_string_lossy().to_string();
            todo.push((p, kind("backgrounds")?, name, "background".into()));
        }
    }
    for place in ["modules", "screens", "windows"] {
        for p in pics(&legacy.join(place)) {
            let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or_default().to_string();
            if stem.is_empty() || stem.len() > 64 || !stem.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') {
                continue;
            }
            let name = p.file_name().unwrap_or_default().to_string_lossy().to_string();
            todo.push((p, kind(place)?, name, format!("{}/{}", place, stem)));
        }
    }
    let mut done: Vec<PathBuf> = Vec::new();
    for (old, k, want, slot) in todo {
        match bring_in(root, &mut m, k, &old, &want) {
            Ok(name) => {
                // A slot the player set since (in the new folder) is theirs; the old file is kept for reuse.
                m.slots.entry(slot).or_insert_with(|| rel_of(k, &name));
                if name != want {
                    out.renamed.push((want, name));
                }
                done.push(old);
            }
            Err(e) => out.left.push(e),
        }
    }
    write_manifest(root, &m)?;
    for old in done {
        if fs::remove_file(&old).is_ok() {
            out.moved += 1;
        }
    }
    for place in ["modules", "screens", "windows"] {
        let _ = fs::remove_dir(legacy.join(place));
    }
    let _ = fs::remove_dir(legacy);
    Ok(out)
}

/// Where a Zomboid folder's group pictures were before the media folder.
pub const LEGACY_GROUP_DIR: &str = "PZModStudio_GroupImages";

/// A Zomboid folder's group pictures (`<Zomboid>/PZModStudio_GroupImages`) into
/// `pictures/groups`. Only files a group names; each keeps its name unless another picture has it
/// there, then the groups naming it are pointed at the new name first. An old file goes only once
/// its copy is recorded and every group naming it names the copy.
pub fn migrate_groups(root: &Path, zomboid: &Path) -> Result<Migrated, String> {
    let mut out = Migrated::default();
    let legacy = zomboid.join(LEGACY_GROUP_DIR);
    if !legacy.is_dir() {
        return Ok(out);
    }
    let named: HashSet<String> = crate::mod_meta::group_images(zomboid)?.into_iter().map(|(f, _)| f).collect();
    let k = kind("groups")?;
    let mut brought: Vec<(PathBuf, String, String)> = Vec::new();
    {
        let _g = lock();
        let mut m = read_manifest(root);
        for e in fs::read_dir(&legacy).into_iter().flatten().flatten() {
            let p = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if !p.is_file() || !named.contains(&name) || crate::images::media_type(&p).is_none() {
                continue;
            }
            match bring_in(root, &mut m, k, &p, &name) {
                Ok(kept) => brought.push((p, name, kept)),
                Err(e) => out.left.push(e),
            }
        }
        if !brought.is_empty() && !m.zomboid_dirs.iter().any(|z| fsx::same_path(Path::new(z), zomboid)) {
            m.zomboid_dirs.push(zomboid.to_string_lossy().to_string());
        }
        write_manifest(root, &m)?;
    }
    let renames: BTreeMap<String, String> = brought.iter().filter(|(_, a, b)| a != b).map(|(_, a, b)| (a.clone(), b.clone())).collect();
    let renamed_ok = renames.is_empty() || crate::mod_meta::rename_group_images(zomboid, &renames).is_ok();
    for (old, was, kept) in brought {
        if was != kept {
            if !renamed_ok {
                out.left.push(format!("{}: the groups naming it could not be updated; it is still used from {}.", was, legacy.display()));
                continue;
            }
            out.renamed.push((was, kept));
        }
        if fs::remove_file(&old).is_ok() {
            out.moved += 1;
        }
    }
    let _ = fs::remove_dir(&legacy);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 13, 10, 26, 10, 1, 2, 3];
    const PNG2: &[u8] = &[0x89, b'P', b'N', b'G', 13, 10, 26, 10, 9, 9, 9];
    const WAV: &[u8] = b"RIFF\x24\0\0\0WAVEfmt ";

    struct Tmp(PathBuf);
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn tmp(tag: &str) -> Tmp {
        let t = Tmp(std::env::temp_dir().join(format!("pzms-mediat-{}-{}", tag, std::process::id())));
        let _ = fs::remove_dir_all(&t.0);
        fs::create_dir_all(&t.0).unwrap();
        t
    }

    #[test]
    fn copy_in_checks_the_file_and_names_it_by_content() {
        let t = tmp("copy");
        let root = t.0.join("media");
        ensure_dirs(&root).unwrap();
        let src = t.0.join("My Pic.PNG");
        fs::write(&src, PNG).unwrap();
        let name = copy_in(&root, "backgrounds", &src).unwrap();
        assert_eq!(name, format!("{}.png", &sha_hex(PNG)[..16]));
        assert_eq!(fs::read(&src).unwrap(), PNG, "the source is untouched");
        assert_eq!(copy_in(&root, "modules", &src).unwrap(), name, "same name in another kind");
        // Same content again: the same file, nothing new.
        let again = t.0.join("again.png");
        fs::write(&again, PNG).unwrap();
        assert_eq!(copy_in(&root, "backgrounds", &again).unwrap(), name);
        assert_eq!(fs::read_dir(kind_dir(&root, "backgrounds").unwrap()).unwrap().count(), 1);
        // Picked from the media folder itself (reuse): the same file.
        assert_eq!(copy_in(&root, "backgrounds", &kind_dir(&root, "backgrounds").unwrap().join(&name)).unwrap(), name);
        // Refused: wrong type, lying extension, too big, a sound as a picture, a kind that takes nothing yet.
        let txt = t.0.join("a.txt");
        fs::write(&txt, "x").unwrap();
        assert!(copy_in(&root, "backgrounds", &txt).is_err());
        let fake = t.0.join("fake.png");
        fs::write(&fake, b"not a png").unwrap();
        assert!(copy_in(&root, "backgrounds", &fake).unwrap_err().contains("inside"));
        let big = t.0.join("big.png");
        let mut b = PNG.to_vec();
        b.resize(5 * MB as usize + 1, 0);
        fs::write(&big, &b).unwrap();
        assert!(copy_in(&root, "groups", &big).unwrap_err().contains("up to 5.0 MB"));
        assert!(copy_in(&root, "backgrounds", &big).is_ok(), "25 MB for a background");
        let wav = t.0.join("tick.wav");
        fs::write(&wav, WAV).unwrap();
        assert!(copy_in(&root, "backgrounds", &wav).is_err());
        assert!(copy_in(&root, "sounds", &wav).unwrap().ends_with(".wav"));
        assert!(copy_in(&root, "themes", &src).is_err());
        assert!(kind("../x").is_err());
    }

    #[test]
    fn a_player_s_file_of_the_same_name_is_never_overwritten() {
        let t = tmp("taken");
        let root = t.0.join("media");
        ensure_dirs(&root).unwrap();
        let dir = kind_dir(&root, "groups").unwrap();
        let theirs = dir.join(format!("{}.png", &sha_hex(PNG)[..16]));
        fs::write(&theirs, b"theirs").unwrap();
        let src = t.0.join("a.png");
        fs::write(&src, PNG).unwrap();
        let name = copy_in(&root, "groups", &src).unwrap();
        assert!(name.ends_with("-2.png"), "{}", name);
        assert_eq!(fs::read(&theirs).unwrap(), b"theirs");
    }

    #[test]
    fn slots_removal_bin_and_tidy_touch_only_studio_files() {
        let t = tmp("tidy");
        let root = t.0.join("media");
        ensure_dirs(&root).unwrap();
        let (a, b) = (t.0.join("a.png"), t.0.join("b.png"));
        fs::write(&a, PNG).unwrap();
        fs::write(&b, PNG2).unwrap();
        let na = copy_in(&root, "windows", &a).unwrap();
        let nb = copy_in(&root, "windows", &b).unwrap();
        set_slot(&root, "windows/kind-mod", "windows", Some(&na)).unwrap();
        assert!(slot_file(&root, "windows/kind-mod").unwrap().ends_with(&na));
        // The player's own file in the folder.
        let own = kind_dir(&root, "windows").unwrap().join("mine.png");
        fs::write(&own, PNG2).unwrap();
        let listed = list(&root, "windows").unwrap();
        assert_eq!(listed.len(), 3);
        assert!(listed.iter().find(|f| f.name == na).unwrap().used_by == vec!["windows/kind-mod".to_string()]);
        assert!(!listed.iter().find(|f| f.name == "mine.png").unwrap().studio_made);
        // In use: refused; the player's own: refused.
        assert!(remove(&root, "windows", &na).unwrap_err().starts_with("in_use"));
        assert!(remove(&root, "windows", "mine.png").is_err());
        assert!(remove(&root, "windows", "../media.json").is_err());
        // Tidy: only the Studio's unused one goes, to the bin.
        assert_eq!(unused(&root), vec![format!("pictures/windows/{}", nb)]);
        assert_eq!(tidy(&root).unwrap(), 1);
        assert!(own.is_file() && kind_dir(&root, "windows").unwrap().join(&na).is_file());
        let bin = bin_list(&root);
        assert_eq!(bin.len(), 1);
        assert_eq!(bin[0].name, nb);
        // Put back, then removed by hand, then the bin emptied.
        restore(&root, &bin[0].id).unwrap();
        assert!(kind_dir(&root, "windows").unwrap().join(&nb).is_file());
        set_slot(&root, "windows/kind-mod", "windows", None).unwrap();
        remove(&root, "windows", &na).unwrap();
        assert_eq!(bin_list(&root).len(), 1);
        assert_eq!(empty_bin(&root).unwrap(), 1);
        assert!(bin_list(&root).is_empty());
        let i = info(&root);
        assert_eq!(i.kinds.iter().find(|k| k.kind == "windows").unwrap().files, 2);
    }

    #[test]
    fn group_pictures_count_as_used_while_a_zomboid_folder_cannot_be_read() {
        let t = tmp("groupuse");
        let root = t.0.join("media");
        ensure_dirs(&root).unwrap();
        let src = t.0.join("a.png");
        fs::write(&src, PNG).unwrap();
        copy_in(&root, "groups", &src).unwrap();
        note_zomboid_dir(&root, &t.0.join("GoneZomboid")).unwrap();
        assert!(unused(&root).is_empty(), "a Zomboid folder not there: nothing tidied");
    }

    #[test]
    fn moving_refuses_forbidden_places_and_copies_then_removes() {
        let t = tmp("move");
        let root = t.0.join("media");
        ensure_dirs(&root).unwrap();
        let src = t.0.join("a.png");
        fs::write(&src, PNG).unwrap();
        let name = copy_in(&root, "backgrounds", &src).unwrap();
        let game = t.0.join("game");
        fs::create_dir_all(&game).unwrap();
        let forbidden = vec![(game.clone(), "the game's folder")];
        assert!(plan_move(&root, &game.join("x"), &forbidden).refused.unwrap().contains("the game's folder"));
        assert!(plan_move(&root, &root.join("sub"), &forbidden).refused.unwrap().contains("itself"));
        assert!(plan_move(&root, Path::new("relative"), &forbidden).refused.is_some());
        assert!(move_root(&root, &game.join("x"), &forbidden).is_err());
        assert!(root.join(MANIFEST).is_file(), "refused: nothing moved");
        // A folder with other things: a PZModStudio_Media inside it.
        let other = t.0.join("other");
        fs::create_dir_all(&other).unwrap();
        fs::write(other.join("keep.txt"), "x").unwrap();
        let plan = plan_move(&root, &other, &forbidden);
        assert!(plan.refused.is_none(), "{:?}", plan.refused);
        assert!(plan.to.ends_with(DIR_NAME) && plan.bytes > 0);
        let out = move_root(&root, &other, &forbidden).unwrap();
        let to = PathBuf::from(&out.to);
        assert!(to.join("backgrounds").join(&name).is_file());
        assert!(!root.exists(), "the old folder goes once the copy is read back");
        assert!(other.join("keep.txt").is_file());
        assert_eq!(chosen_root().unwrap(), to);
        assert!(read_manifest(&to).files.contains_key(&format!("backgrounds/{}", name)));
        // Back to the default: the choice goes.
        let back = move_root(&to, &default_root().unwrap(), &forbidden).unwrap();
        assert!(!back.unchanged);
        assert!(chosen_root().is_none());
        let _ = fs::remove_dir_all(test_home());
    }

    #[test]
    fn appearance_pictures_move_in_with_their_names_once() {
        let t = tmp("mig");
        let root = t.0.join("media");
        let legacy = t.0.join("appearance");
        fs::create_dir_all(legacy.join("modules")).unwrap();
        fs::create_dir_all(legacy.join("windows")).unwrap();
        fs::write(legacy.join("background.jpg"), [0xFF, 0xD8, 0xFF, 1]).unwrap();
        fs::write(legacy.join("modules/MOD_LIST.png"), PNG).unwrap();
        fs::write(legacy.join("windows/kind-mod.png"), PNG2).unwrap();
        fs::write(legacy.join("notes.txt"), "the player's").unwrap();
        ensure_dirs(&root).unwrap();
        // The player chose another window picture in the new folder already: that stays the slot's.
        let newer = t.0.join("n.png");
        fs::write(&newer, PNG).unwrap();
        let n = copy_in(&root, "windows", &newer).unwrap();
        set_slot(&root, "windows/kind-mod", "windows", Some(&n)).unwrap();

        let out = migrate_appearance(&root, &legacy).unwrap();
        assert_eq!(out.moved, 3, "{:?}", out);
        let m = read_manifest(&root);
        assert_eq!(m.slots["background"], "backgrounds/background.jpg");
        assert_eq!(m.slots["modules/MOD_LIST"], "pictures/modules/MOD_LIST.png");
        assert_eq!(m.slots["windows/kind-mod"], format!("pictures/windows/{}", n));
        assert!(root.join("pictures/windows/kind-mod.png").is_file(), "kept for reuse");
        assert!(legacy.join("notes.txt").is_file() && !legacy.join("background.jpg").exists());
        // Again: nothing to do, nothing changes.
        let again = migrate_appearance(&root, &legacy).unwrap();
        assert_eq!(again, Migrated::default());
        assert_eq!(read_manifest(&root), m);
    }

    #[test]
    fn a_failed_copy_leaves_the_old_file_where_it_is() {
        let t = tmp("migfail");
        let root = t.0.join("media");
        let legacy = t.0.join("appearance");
        fs::create_dir_all(legacy.join("modules")).unwrap();
        fs::write(legacy.join("modules/MAPS.png"), PNG).unwrap();
        ensure_dirs(&root).unwrap();
        // Where the copy should go is a folder: the copy cannot be made.
        fs::create_dir_all(root.join("pictures/modules/MAPS.png")).unwrap();
        fs::write(root.join("pictures/modules/MAPS.png/x"), "x").unwrap();
        let out = migrate_appearance(&root, &legacy).unwrap();
        assert_eq!(out.moved, 0);
        assert_eq!(out.left.len(), 1);
        assert!(legacy.join("modules/MAPS.png").is_file(), "still there, still used from there");
        assert!(!read_manifest(&root).slots.contains_key("modules/MAPS"));
    }

    #[test]
    fn fonts_are_checked_inside_capped_at_2_mb_and_read_as_data_urls() {
        let t = tmp("fonts");
        let root = t.0.join("media");
        ensure_dirs(&root).unwrap();
        assert!(kind_dir(&root, "fonts").unwrap().is_dir());
        let w2 = t.0.join("Nice Font.WOFF2");
        fs::write(&w2, b"wOF2\0\x01\0\0rest").unwrap();
        let name = copy_in(&root, "fonts", &w2).unwrap();
        assert!(name.ends_with(".woff2"));
        assert!(data_url(&root, "fonts", &name).unwrap().starts_with("data:font/woff2;base64,"));
        let ttf = t.0.join("a.ttf");
        fs::write(&ttf, [0u8, 1, 0, 0, 0, 9]).unwrap();
        assert!(copy_in(&root, "fonts", &ttf).unwrap().ends_with(".ttf"));
        let otf = t.0.join("b.otf");
        fs::write(&otf, b"OTTO\0\x09").unwrap();
        assert!(data_url(&root, "fonts", &copy_in(&root, "fonts", &otf).unwrap()).unwrap().starts_with("data:font/otf;base64,"));
        // A picture called a font, a font called a picture, a font of another format, too big.
        let fake = t.0.join("fake.ttf");
        fs::write(&fake, PNG).unwrap();
        assert!(copy_in(&root, "fonts", &fake).unwrap_err().contains("font"));
        assert!(copy_in(&root, "backgrounds", &w2).is_err());
        let woff = t.0.join("old.woff");
        fs::write(&woff, b"wOFF0000").unwrap();
        assert!(copy_in(&root, "fonts", &woff).is_err());
        let big = t.0.join("big.woff2");
        let mut b = b"wOF2".to_vec();
        b.resize(2 * MB as usize + 1, 0);
        fs::write(&big, &b).unwrap();
        assert!(copy_in(&root, "fonts", &big).unwrap_err().contains("up to 2.0 MB"));
    }
}
