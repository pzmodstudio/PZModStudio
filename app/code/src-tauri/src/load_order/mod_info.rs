use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;
use crate::load_order::ini_parser::{read_mod_list_ini, write_mod_list_ini};
use crate::vfs::StudioPaths;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModManifest {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub workshop_id: Option<String>,
    pub author: Option<String>,
    pub version: Option<String>,
    pub pzversion: Option<String>,
    pub url: Option<String>,
    pub require: Vec<String>,
    pub load_mod_after: Vec<String>,
    pub incompatible: Vec<String>,
    pub icon_path: Option<String>,
    pub poster_url: Option<String>,
    pub is_library: bool,
    pub is_map_mod: bool,
    /// `category=` of its mod.info (map, vehicle, features, modpack), as the game's screen groups.
    #[serde(default)]
    pub category: Option<String>,
    pub enabled: bool,
    pub is_packaged: Option<bool>,
    /// Whether the installed game build can load this mod (None: build unknown).
    #[serde(default)]
    pub loadable_on_installed_build: Option<bool>,
    /// Switched on in the list the game reads, but no folder holds it (unsubscribed or deleted).
    /// The Mod List keeps it as a row so Mod Health can say so and the player can drop it.
    #[serde(default)]
    pub not_installed: bool,
    /// When it was installed (unix seconds): when its folder was made, the Workshop item's folder
    /// for a subscribed mod (Steam makes it at the first download and keeps it through updates),
    /// its own folder in Zomboid/mods otherwise. None when the disk does not say.
    #[serde(default)]
    pub installed_at: Option<u64>,
}

/// When `dir` was made (falling back to its last change on a file system without birth times).
fn secs(t: std::time::SystemTime) -> Option<u64> {
    t.duration_since(std::time::UNIX_EPOCH).ok().map(|d| d.as_secs())
}

pub fn folder_created(dir: &Path) -> Option<u64> {
    let meta = fs::metadata(dir).ok()?;
    let made = secs(meta.created().or_else(|_| meta.modified()).ok()?);
    let infos = WalkDir::new(dir)
        .max_depth(5)
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !e.file_type().is_dir() || !e.file_name().eq_ignore_ascii_case("media"))
        .flatten()
        .filter(|e| e.file_type().is_file() && e.file_name().eq_ignore_ascii_case("mod.info"))
        .filter_map(|e| e.metadata().ok()?.modified().ok().and_then(secs));
    made.into_iter().chain(infos).min()
}

/// A row for a mod the active list names but nothing installed provides.
pub(crate) fn not_installed_row(id: &str) -> ModManifest {
    ModManifest {
        id: id.to_string(),
        name: id.to_string(),
        description: None,
        workshop_id: None,
        author: None,
        version: None,
        pzversion: None,
        url: None,
        require: Vec::new(),
        load_mod_after: Vec::new(),
        incompatible: Vec::new(),
        icon_path: None,
        poster_url: None,
        is_library: false,
        is_map_mod: false,
        category: None,
        enabled: true,
        is_packaged: None,
        loadable_on_installed_build: None,
        not_installed: true,
        installed_at: None,
    }
}

/// Helper function to sanitize and clean raw mod ID strings.
pub fn sanitize_mod_id(raw: &str) -> String {
    raw.trim()
        .trim_matches('\\')
        .trim_matches('/')
        .trim_matches('"')
        .trim_matches('\'')
        .trim()
        .to_string()
}

pub fn identity_of(info: &crate::catalog::modinfo::GameModInfo) -> Option<(String, String)> {
    let id = sanitize_mod_id(info.id.as_deref()?);
    if id.is_empty() {
        return None;
    }
    let name = info.name.as_deref().map(|n| n.trim().to_string()).filter(|n| !n.is_empty()).unwrap_or_else(|| id.clone());
    Some((id, name))
}

pub fn read_identity(text: &str) -> Option<(String, String)> {
    identity_of(&crate::catalog::modinfo::parse_game_mod_info(text))
}

pub fn read_identity_file(path: &Path) -> Option<(String, String)> {
    read_identity(&String::from_utf8_lossy(&fs::read(path).ok()?))
}

/// Clean text encoding (fixes Windows-1252 / ANSI garbage characters like Ã±, Ã¡, etc.)
fn clean_text_encoding(text: &str) -> String {
    if text.is_ascii() && !text.bytes().any(|b| b.is_ascii_control() && b != b'\n' && b != b'\t') {
        return text.to_owned();
    }
    let mut cleaned = text.to_string();
    
    // Common UTF-8 misdecoded in Windows-1252 / Latin-1 replacements
    let replacements = [
        ("Ã¡", "á"), ("Ã©", "é"), ("Ã*", "í"), ("Ã³", "ó"), ("Ãº", "ú"),
        ("Ã±", "ñ"), ("Ã‘", "Ñ"), ("Ã?", "Á"), ("Ã‰", "É"), ("Ã?", "Í"),
        ("Ã“", "Ó"), ("Ãš", "Ú"), ("â€™", "'"), ("â€œ", "\""), ("â€", "\""),
        ("â€“", "-"), ("â€”", "—"), ("Â°", "°"), ("ï»¿", ""),
    ];

    for (from, to) in replacements {
        cleaned = cleaned.replace(from, to);
    }

    // Strip unprintable control characters
    cleaned.chars().filter(|c| !c.is_control() || *c == '\n' || *c == '\t').collect()
}

fn display_text(bytes: &[u8]) -> String {
    let bytes = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    String::from_utf8(bytes.to_vec()).unwrap_or_else(|_| bytes.iter().map(|&b| b as char).collect())
}

fn trimmed(value: Option<String>) -> Option<String> {
    value.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

fn shown(value: Option<String>) -> Option<String> {
    trimmed(value.map(|v| clean_text_encoding(&v)))
}

fn distinct(ids: Vec<String>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for id in ids {
        if !out.contains(&id) {
            out.push(id);
        }
    }
    out
}

const PROSE_IN_REQUIRE: &[&str] = &[
    "please", "update", "to", "b42", "version", "of", "the", "game", "read", "mod", "page", "for", "help", "visit", "steam", "link", "download", "notice",
    "warning",
];

fn not_prose(ids: Vec<String>) -> Vec<String> {
    ids.into_iter().filter(|id| !PROSE_IN_REQUIRE.contains(&id.to_lowercase().as_str())).collect()
}

pub fn parse_mod_info(path: &Path) -> Option<ModManifest> {
    let bytes = fs::read(path).ok()?;
    let raw = String::from_utf8_lossy(&bytes);
    let info = crate::catalog::modinfo::parse_game_mod_info(&raw);
    let id = info.id.clone()?;
    let display = display_text(&bytes);
    let (title, body, by) = if display == raw {
        (info.name, info.description, info.author)
    } else {
        let words = crate::catalog::modinfo::parse_game_mod_info(&display);
        (words.name, words.description, words.author)
    };
    let mut name = shown(title).unwrap_or_default();
    let description = shown(Some(body));
    let author = shown(by);
    let category = trimmed(info.category).map(|c| c.to_lowercase());
    let version = trimmed(info.mod_version);
    let pzversion = info.version_min.map(crate::catalog::modinfo::format_game_version);
    let url = trimmed(info.url);
    let require = not_prose(distinct(info.require));
    let load_mod_after = distinct(info.load_after);
    let incompatible = info.incompatible;
    let poster_file = info.poster.unwrap_or_default();
    let icon_file = info.icon.unwrap_or_default();
    let has_tiles = !info.packs.is_empty() || !info.tiledefs.is_empty();

    let (poster_url, icon_path) = mod_images(path, &poster_file, &icon_file);


    // A package's name is the same everywhere (Mod List, Merger, game): "PZ Mod Studio - Merged Package - <name>".
    if crate::studio_mods::is_package(&id) && !id.contains("Carrier") {
        name = crate::studio_mods::package_title(&id["Z_PZModStudio_".len()..].replace('_', " "));
    }

    let lower_id = id.to_lowercase();
    let is_addon_or_patch = lower_id.contains("addon") || lower_id.contains("patch") || lower_id.contains("compat") || lower_id.contains("ext");
    let is_library = !is_addon_or_patch && (
        lower_id.contains("lib") ||
        lower_id.contains("manager") ||
        lower_id.contains("framework") ||
        lower_id.contains("api") ||
        lower_id.contains("core")
    );
    let is_map_mod = has_tiles || lower_id.contains("map");

    let mut workshop_id = extract_workshop_id_from_path(path);
    if workshop_id.is_none() {
        if let Some(ref u) = url {
            if let Some(pos) = u.find("id=") {
                let rest = &u[pos + 3..];
                let w_id: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                if !w_id.is_empty() {
                    workshop_id = Some(w_id);
                }
            }
        }
    }

    let mut manifest = ModManifest {
        id,
        name: if name.is_empty() { "Unnamed Mod".to_string() } else { name },
        description,
        workshop_id,
        author,
        version,
        pzversion,
        url,
        require,
        load_mod_after,
        incompatible,
        icon_path,
        poster_url,
        is_library,
        is_map_mod,
        category,
        enabled: false,
        is_packaged: None,
        loadable_on_installed_build: None,
        not_installed: false,
        installed_at: None,
    };

    apply_known_dependency_heuristics(&mut manifest);
    Some(manifest)
}


/// A few popular mods need another mod but do not say so in their own `mod.info`, which leaves
/// the player with a crash and no clue. Those are listed here by Workshop id or exact mod id.
///
/// Matching on *part* of a name is deliberately not done: a rule like "any id containing tsar
/// needs Tsarslib" invents requirements for unrelated mods and fills Mod Health with errors that
/// are not real. If a mod is not listed here, its own `mod.info` is taken at its word.
pub fn apply_known_dependency_heuristics(manifest: &mut ModManifest) {
    let lower_id = manifest.id.to_lowercase();
    let w_id = manifest.workshop_id.clone().unwrap_or_default();

    fn needs(manifest: &mut ModManifest, dependency: &str) {
        if !manifest.require.iter().any(|r| r.eq_ignore_ascii_case(dependency)) {
            manifest.require.push(dependency.to_string());
        }
    }

    // Brita's Weapon Pack
    if lower_id == "brita" || w_id == "2200148440" {
        needs(manifest, "Arsenal(26)GunFighter[MAIN MOD 2.0]");
        needs(manifest, "modoptions");
    }
    // Arsenal(26) GunFighter
    if w_id == "2297098490" {
        needs(manifest, "modoptions");
    }
    // Brita's Armor Pack
    if lower_id == "brita_armor" || w_id == "2460154811" {
        needs(manifest, "modoptions");
    }

    // A mod with no requirements of its own is usually a library other mods build on.
    manifest.is_library = manifest.require.is_empty()
        && (lower_id.ends_with("lib") || lower_id.contains("library") || lower_id.contains("framework"));
}

pub fn get_subscribed_workshop_ids(workshop_dir: &Path) -> Option<HashSet<String>> {
    let mut candidates = Vec::new();
    if let Some(parent) = workshop_dir.parent().and_then(|p| p.parent()) {
        candidates.push(parent.join("appworkshop_108600.acf"));
        candidates.push(parent.join("appworkshop_108600.vdf"));
    }

    for candidate in candidates {
        if candidate.exists() {
            if let Ok(content) = fs::read_to_string(&candidate) {
                let mut subscribed_ids = HashSet::new();

                // 1. Try parsing WorkshopItemDetails first (most authoritative for active subscriptions)
                if content.contains("\"WorkshopItemDetails\"") {
                    let mut in_details = false;
                    let mut current_id = String::new();
                    let mut has_subscriber = false;
                    let mut brace_depth = 0;

                    for line in content.lines() {
                        let trimmed = line.trim();
                        if trimmed.contains("\"WorkshopItemDetails\"") {
                            in_details = true;
                            continue;
                        }
                        if in_details {
                            if trimmed.starts_with('{') {
                                brace_depth += 1;
                            } else if trimmed.starts_with('}') {
                                if brace_depth == 2 {
                                    if !current_id.is_empty() && has_subscriber {
                                        subscribed_ids.insert(current_id.clone());
                                    }
                                    current_id.clear();
                                    has_subscriber = false;
                                }
                                brace_depth -= 1;
                                if brace_depth <= 0 {
                                    break;
                                }
                            } else if brace_depth == 1 {
                                let clean = trimmed.trim_matches('"').trim();
                                if clean.chars().all(|c| c.is_numeric()) && !clean.is_empty() {
                                    current_id = clean.to_string();
                                    has_subscriber = false;
                                }
                            } else if brace_depth == 2 {
                                if trimmed.contains("\"subscribedby\"") {
                                    let parts: Vec<&str> = trimmed.split_whitespace().collect();
                                    if let Some(val) = parts.last() {
                                        let sub_id = val.trim_matches('"').trim();
                                        if sub_id != "0" && !sub_id.is_empty() {
                                            has_subscriber = true;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if !subscribed_ids.is_empty() {
                    return Some(subscribed_ids);
                }

                // 2. Fallback to WorkshopItemsInstalled
                let mut installed_ids = HashSet::new();
                let mut in_installed = false;
                let mut brace_depth = 0;

                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.contains("\"WorkshopItemsInstalled\"") {
                        in_installed = true;
                        continue;
                    }
                    if in_installed {
                        if trimmed.starts_with('{') {
                            brace_depth += 1;
                        } else if trimmed.starts_with('}') {
                            brace_depth -= 1;
                            if brace_depth <= 0 {
                                break;
                            }
                        } else if brace_depth == 1 {
                            let clean = trimmed.trim_matches('"').trim();
                            if clean.chars().all(|c| c.is_numeric()) && !clean.is_empty() {
                                installed_ids.insert(clean.to_string());
                            }
                        }
                    }
                }

                if !installed_ids.is_empty() {
                    return Some(installed_ids);
                }
            }
        }
    }
    None
}

/// Lowest version folder Build 42 reads (ChooseGameInfo.minRequiredVersion).
const MIN_VERSION_DIR: u32 = 42_000;

/// A version folder name as the game reads it (ZomboidFileSystem.getGameVersionIntFromName):
/// only major.minor count, so "42" -> 42000 and "42.13" / "42.13.1" -> 42013.
pub fn version_dir_int(name: &str) -> Option<u32> {
    let mut parts = name.trim().split('.');
    let major: u32 = parts.next()?.parse().ok()?;
    let minor = parts.next().map_or(0, |m| m.parse::<u32>().unwrap_or(0).min(999));
    major.checked_mul(1000)?.checked_add(minor)
}

/// The game build last run from this Zomboid folder, from `Zomboid/version.txt` ("42.21.0 <rev>").
/// The game writes it when it starts, so after a Steam update it names the old build until the
/// game is run once: `read_installed_game_version` asks the installed jar first.
pub fn read_last_run_game_version(user_zomboid_dir: &str) -> Option<u32> {
    let dir = crate::zomboid_folder::resolve(user_zomboid_dir).ok()?;
    fs::read_to_string(dir.join("version.txt"))
        .ok()
        .and_then(|text| text.split_whitespace().next().and_then(version_dir_int))
}

/// The build the installed game starts as: what its `projectzomboid.jar` says (right after a
/// Steam update too), else `Zomboid/version.txt` (the build last run).
/// With a frozen stable beside Steam's pre-release, the build that data folder plays.
pub fn read_installed_game_version(user_zomboid_dir: &str) -> Option<u32> {
    crate::game_builds::judged::for_folder(user_zomboid_dir)
        .and_then(|j| j.version_int())
        .or_else(installed_jar_game_version)
        .or_else(|| read_last_run_game_version(user_zomboid_dir))
}

/// The version of the game in the folder the Studio saved or detected, from its jar.
pub fn installed_jar_game_version() -> Option<u32> {
    if cfg!(test) {
        return None; // never the real game of the PC running the tests
    }
    let dir = crate::vfs::trusted_install_dir();
    if dir.is_empty() {
        return None;
    }
    jar_game_version(&Path::new(&dir).join("projectzomboid.jar"))
}

/// `GameVersion(major, minor)` as `zombie/core/Core` builds it in its static init, read from the
/// jar; cached per jar path, size and date (one class out of the jar, read once per game update).
/// A few jars are kept: the game's and a dedicated server's are asked for one after the other.
pub fn jar_game_version(jar: &Path) -> Option<u32> {
    jar_build(jar).map(|(build, _)| build)
}

pub(crate) fn catalog_patch(folder: &str, build: u32) -> Option<u32> {
    if build < 42_023 {
        return None;
    }
    let judged = crate::game_builds::judged::for_folder(folder);
    if !cfg!(test) {
        let dir = judged.as_ref().map(|j| j.build.dir.clone()).unwrap_or_else(crate::vfs::trusted_install_dir);
        if !dir.is_empty() {
            if let Some((version, Some(patch))) = jar_build(&Path::new(&dir).join("projectzomboid.jar")) {
                if version == build {
                    return Some(patch);
                }
            }
        }
    }
    let extract = |s: &str| crate::catalog::modinfo::version_parts(s).filter(|p| p.0 == build).and_then(|p| p.1);
    if let Some(patch) = judged.as_ref().and_then(|j| j.build.version.as_deref()).and_then(extract) {
        return Some(patch);
    }
    let dir = crate::zomboid_folder::resolve(folder).ok()?;
    let text = fs::read_to_string(dir.join("version.txt")).ok()?;
    extract(text.split_whitespace().next()?)
}

fn jar_build(jar: &Path) -> Option<(u32, Option<u32>)> {
    use std::sync::Mutex;
    type Entry = (PathBuf, u64, std::time::SystemTime, Option<(u32, Option<u32>)>);
    static CACHE: Mutex<Vec<Entry>> = Mutex::new(Vec::new());
    let meta = fs::metadata(jar).ok()?;
    let (len, modified) = (meta.len(), meta.modified().ok()?);
    if let Ok(cache) = CACHE.lock() {
        if let Some((_, _, _, v)) = cache.iter().find(|(path, l, m, _)| path == jar && *l == len && *m == modified) {
            return *v;
        }
    }
    let version = (|| {
        let mut archive = zip::ZipArchive::new(fs::File::open(jar).ok()?).ok()?;
        let mut entry = archive.by_name("zombie/core/Core.class").ok()?;
        let mut bytes = Vec::new();
        std::io::Read::read_to_end(&mut entry, &mut bytes).ok()?;
        core_class_build(&bytes)
    })();
    if let Ok(mut cache) = CACHE.lock() {
        cache.retain(|(path, ..)| path != jar);
        if cache.len() >= 4 {
            cache.remove(0);
        }
        cache.push((jar.to_path_buf(), len, modified, version));
    }
    version
}

/// An int pushed by one JVM instruction at `i`: (value, instruction length).
fn pushed_int(b: &[u8], i: usize) -> Option<(u32, usize)> {
    match *b.get(i)? {
        op @ 0x03..=0x08 => Some(((op - 0x03) as u32, 1)),        // iconst_0..5
        0x10 => {
            // bipush
            let v = *b.get(i + 1)? as i8;
            (v >= 0).then_some((v as u32, 2))
        }
        0x11 => {
            // sipush
            let v = i16::from_be_bytes([*b.get(i + 1)?, *b.get(i + 2)?]);
            (v >= 0).then_some((v as u32, 3))
        }
        _ => None,
    }
}

/// Finds `new GameVersion; dup; <major>; <minor>; ...; invokespecial` in Core's bytecode: the
/// `new` must name the class `zombie/core/GameVersion` of the constant pool.
/// Core builds more than one (`VERSION_BUILD_42` is 42.0): the one taken is the one stored with
/// `putstatic` into the field named `gameVersion`, within a few bytes after the `new`.
fn core_class_build(b: &[u8]) -> Option<(u32, Option<u32>)> {
    let pool = ConstantPool::read(b)?;
    let class_index = pool.class_named("zombie/core/GameVersion")?;
    let [hi, lo] = class_index.to_be_bytes();
    (0..b.len().saturating_sub(8)).find_map(|i| {
        if b[i] != 0xbb || b[i + 1] != hi || b[i + 2] != lo || b[i + 3] != 0x59 {
            return None;
        }
        let (major, n) = pushed_int(b, i + 4)?;
        let (minor, m) = pushed_int(b, i + 4 + n)?;
        let patch = pushed_int(b, i + 4 + n + m).map(|p| p.0).filter(|p| *p <= 999);
        // invokespecial <init> then putstatic gameVersion, after the constructor's other arguments.
        let stored = (i + 4..(i + 24).min(b.len().saturating_sub(2))).any(|j| {
            b[j] == 0xb3 && pool.field_name(u16::from_be_bytes([b[j + 1], b[j + 2]])) == Some("gameVersion")
        });
        (stored && (41..=99).contains(&major) && minor <= 999).then_some((major * 1000 + minor, patch))
    })
}

#[cfg(test)]
fn core_class_game_version(b: &[u8]) -> Option<u32> {
    core_class_build(b).map(|p| p.0)
}

/// The parts of a class file's constant pool needed above: Utf8 texts, Class and Fieldref
/// entries, NameAndType pairs (by pool index).
#[derive(Default)]
struct ConstantPool {
    utf8: HashMap<u16, String>,
    classes: HashMap<u16, u16>,
    fieldrefs: HashMap<u16, u16>,
    names_and_types: HashMap<u16, u16>,
}

impl ConstantPool {
    fn read(b: &[u8]) -> Option<ConstantPool> {
        if b.get(0..4)? != [0xca, 0xfe, 0xba, 0xbe] {
            return None;
        }
        let u16_at = |i: usize| -> Option<u16> { Some(u16::from_be_bytes([*b.get(i)?, *b.get(i + 1)?])) };
        let count = u16_at(8)?;
        let mut pool = ConstantPool::default();
        let mut i = 10usize;
        let mut index = 1u16;
        while index < count {
            let tag = *b.get(i)?;
            let len = match tag {
                1 => {
                    let n = u16_at(i + 1)? as usize;
                    pool.utf8.insert(index, String::from_utf8_lossy(b.get(i + 3..i + 3 + n)?).into_owned());
                    3 + n
                }
                7 => {
                    pool.classes.insert(index, u16_at(i + 1)?);
                    3
                }
                9 => {
                    pool.fieldrefs.insert(index, u16_at(i + 3)?);
                    5
                }
                12 => {
                    pool.names_and_types.insert(index, u16_at(i + 1)?);
                    5
                }
                8 | 16 | 19 | 20 => 3,
                15 => 4,
                3 | 4 | 10 | 11 | 17 | 18 => 5,
                5 | 6 => 9,
                _ => return None,
            };
            i += len;
            index += if tag == 5 || tag == 6 { 2 } else { 1 };
        }
        Some(pool)
    }

    fn class_named(&self, name: &str) -> Option<u16> {
        self.classes.iter().find(|(_, n)| self.utf8.get(n).map(String::as_str) == Some(name)).map(|(c, _)| *c)
    }

    fn field_name(&self, fieldref: u16) -> Option<&str> {
        let nat = self.fieldrefs.get(&fieldref)?;
        self.utf8.get(self.names_and_types.get(nat)?).map(String::as_str)
    }
}

/// The mod.info the game reads for the mod folder `mod_root` (e.g. `.../mods/MyMod`) on build
/// `game_version`, following ZomboidFileSystem.getModVersionDirName + ChooseGameInfo:
/// B42 picks the highest version folder between 42.0 and the installed build (default "42.0")
/// and reads its mod.info, falling back to `common/mod.info`; the mod root is never read.
/// Build 41 reads only the root mod.info. An unknown build behaves like the newest one.
pub fn select_mod_info_for_build(mod_root: &Path, game_version: Option<u32>) -> Option<PathBuf> {
    select_mod_info_from_entries(mod_root, game_version, None)
}

pub(crate) fn select_mod_info_from_entries(mod_root: &Path, game_version: Option<u32>, names: Option<&[String]>) -> Option<PathBuf> {
    let game = game_version.unwrap_or(u32::MAX);
    if game < MIN_VERSION_DIR {
        let root = mod_root.join("mod.info");
        return root.is_file().then_some(root);
    }
    let version_dir = version_dir_for_build(mod_root, game, names);
    [version_dir.join("mod.info"), mod_root.join("common").join("mod.info")]
        .into_iter()
        .find(|p| p.is_file())
}

/// The folders whose `media/` the game loads for this mod, lowest priority first: Build 42 reads
/// `common/` and then the version folder (which overrides it); Build 41 reads the mod root.
pub fn media_layers_for_build(mod_root: &Path, game_version: Option<u32>) -> Vec<PathBuf> {
    let game = game_version.unwrap_or(u32::MAX);
    if game < MIN_VERSION_DIR {
        return vec![mod_root.to_path_buf()];
    }
    vec![mod_root.join("common"), version_dir_for_build(mod_root, game, None)]
        .into_iter()
        .filter(|d| d.is_dir())
        .collect()
}

/// ZomboidFileSystem.getModVersionDirName: the highest version folder between 42.0 and the build
/// (default "42.0"), whether or not it holds a mod.info.
fn version_dir_for_build(mod_root: &Path, game: u32, names: Option<&[String]>) -> PathBuf {
    let mut best_name = "42.0".to_string();
    let mut best = MIN_VERSION_DIR;
    let mut consider = |name: &str| {
        if let Some(v) = version_dir_int(name) {
            if v >= best && v <= game {
                best = v;
                best_name.clear();
                best_name.push_str(name);
            }
        }
    };
    if let Some(names) = names {
        for name in names {
            consider(name);
        }
    } else if let Ok(entries) = fs::read_dir(mod_root) {
        for entry in entries.flatten() {
            consider(&entry.file_name().to_string_lossy());
        }
    }
    mod_root.join(best_name)
}

/// The mod folder (the direct child of a `mods` folder) that a mod.info belongs to.
fn mod_root_of(mod_info: &Path) -> Option<&Path> {
    let mut dir = mod_info.parent()?;
    loop {
        let parent = dir.parent()?;
        if parent.file_name().is_some_and(|n| n.eq_ignore_ascii_case("mods")) {
            return Some(dir);
        }
        dir = parent;
    }
}

/// How a scanned mod.info relates to what the game loads on the installed build:
/// Some(2) = this is the mod.info the game reads; Some(1) = the mod cannot load on this build
/// (B41-only, or only folders newer than the build) and this is the mod.info kept so the mod is
/// still listed: its newest one, else its root one; None = skip (another copy of the same mod
/// is the one that counts).
fn mod_info_rank(mod_info: &Path, game_version: Option<u32>) -> Option<(u8, Option<bool>)> {
    let root = mod_root_of(mod_info)?;
    match select_mod_info_for_build(root, game_version) {
        Some(selected) if selected == mod_info => Some((2, game_version.map(|_| true))),
        Some(_) => None,
        None => {
            let listed = select_mod_info_for_build(root, None).or_else(|| {
                let root_info = root.join("mod.info");
                root_info.is_file().then_some(root_info)
            });
            (listed.as_deref() == Some(mod_info)).then_some((1, game_version.map(|_| false)))
        }
    }
}

/// Scans all subscribed Workshop & local mods recursively without depth limits.
/// Preserves exact ModListData.ini load order for active mods, and sorts remaining mods deterministically.
/// The installed mod a list entry means: the exact id first (the game matches ids exactly), then
/// the same id in another case, then the same letters and digits -- each looser step only when
/// it names a single mod, so `Mod_A` never switches on `ModA` beside it.
pub(crate) fn match_installed_key<V>(installed: &std::collections::HashMap<String, V>, wanted: &str) -> Option<String> {
    let wanted = wanted.trim();
    if installed.contains_key(wanted) {
        return Some(wanted.to_string());
    }
    let unique = |keys: Vec<&String>| if keys.len() == 1 { Some(keys[0].clone()) } else { None };
    let lower = wanted.to_lowercase();
    let by_case: Vec<&String> = installed.keys().filter(|k| k.trim().to_lowercase() == lower).collect();
    if !by_case.is_empty() {
        return unique(by_case);
    }
    let alnum = |s: &str| s.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect::<String>();
    let wanted_alnum = alnum(wanted);
    if wanted_alnum.is_empty() {
        return None;
    }
    unique(installed.keys().filter(|k| alnum(k) == wanted_alnum).collect())
}

fn mod_images(path: &Path, poster: &str, icon: &str) -> (Option<String>, Option<String>) {
    let mut cover = None;
    let mut badge = None;
    for dir in path.ancestors().skip(1).take(3) {
        let mut checked: Vec<(PathBuf, bool)> = Vec::with_capacity(10);
        let mut find = |names: &[&str]| names.iter().filter(|name| !name.is_empty()).find_map(|name| {
            let candidate = dir.join(name);
            if let Some((_, exists)) = checked.iter().find(|(p, _)| p.as_os_str() == candidate.as_os_str()) {
                return exists.then(|| candidate.to_string_lossy().into_owned());
            }
            let exists = candidate.exists();
            let result = exists.then(|| candidate.to_string_lossy().into_owned());
            checked.push((candidate, exists));
            result
        });
        if cover.is_none() {
            cover = find(&[poster, "poster.png", "Poster.png", "poster.jpg", "Poster.jpg", "preview.png", "preview.jpg", "icon.png"]);
        }
        if badge.is_none() {
            badge = find(&[icon, "icon.png", "Icon.png"]);
        }
        if cover.is_some() && badge.is_some() { break; }
    }
    (cover, badge)
}

fn workshop_manifest(root: &Path, game: Option<u32>) -> Option<(PathBuf, u8, Option<bool>)> {
    let (path, score) = match select_mod_info_for_build(root, game) {
        Some(p) => (p, 2),
        None => {
            let newer = game.and_then(|_| select_mod_info_for_build(root, None));
            let path = newer.or_else(|| {
                let legacy = root.join("mod.info");
                legacy.is_file().then_some(legacy)
            })?;
            (path, 1)
        }
    };
    if path.parent()? != root && !fs::symlink_metadata(path.parent()?).ok()?.is_dir() {
        return None;
    }
    Some((path, score, game.map(|_| score == 2)))
}

fn count_dirs(dir: &Path) -> usize {
    fs::read_dir(dir).map(|e| e.flatten().filter(|e| e.file_type().map(|t| t.is_dir() || (t.is_symlink() && e.path().is_dir())).unwrap_or(false)).count()).unwrap_or(0)
}

fn ordered_reads<T: Sync, R: Send>(items: &[T], read: impl Fn(&T) -> R + Sync, mut accept: impl FnMut(R)) {
    if items.len() < 16 {
        for item in items {
            accept(read(item));
        }
        return;
    }
    let next = std::sync::atomic::AtomicUsize::new(0);
    std::thread::scope(|scope| {
        let (tx, rx) = std::sync::mpsc::channel();
        let mut pending = std::collections::BTreeMap::new();
        let mut cursor = 0;
        for _ in 0..4 {
            let tx = tx.clone();
            let read = &read;
            let next = &next;
            scope.spawn(move || loop {
                let index = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let Some(item) = items.get(index) else { break };
                if tx.send((index, read(item))).is_err() { break; }
            });
        }
        drop(tx);
        for (index, batch) in rx {
            pending.insert(index, batch);
            while let Some(batch) = pending.remove(&cursor) {
                accept(batch);
                cursor += 1;
            }
        }
    });
}

pub fn scan_all_installed_mods(paths: &StudioPaths) -> Vec<ModManifest> {
    let mut all_mods_map: std::collections::HashMap<String, ModManifest> = std::collections::HashMap::new();
    let mut mod_scores: std::collections::HashMap<String, u8> = std::collections::HashMap::new();
    let game_version = read_installed_game_version(&paths.user_zomboid_dir);


    let workshop_path = Path::new(&paths.workshop_dir);
    let subscribed_ids = get_subscribed_workshop_ids(workshop_path);
    // Items the player unsubscribed from whose folders Steam has not deleted yet.
    let unsubscribed = crate::instance_manager::unsubscribed::pending(paths);

    let local_roots = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).into_iter().map(|d| count_dirs(&d.join("mods"))).sum::<usize>();
    let items: Vec<_> = WalkDir::new(workshop_path).min_depth(1).max_depth(1).into_iter().flatten()
        .filter(|item| item.file_type().is_dir()).map(|item| item.into_path()).collect();
    super::scan_progress::add_total(items.len() + local_roots);

    ordered_reads(&items, |item| {
        let mut batch = Vec::new();
        let mut created = None;
        let roots = WalkDir::new(item).max_depth(2).into_iter()
            .filter_entry(|e| e.depth() != 1 || e.file_name() == "mods");
        for entry in roots.flatten().filter(|e| e.depth() == 2 && e.file_type().is_dir()) {
            let workshop_id = extract_workshop_id_from_path(entry.path());
            if workshop_id.as_ref().is_some_and(|id| unsubscribed.contains(id) || subscribed_ids.as_ref().is_some_and(|ids| !ids.contains(id))) {
                continue;
            }
            let Some((path, score, loadable)) = workshop_manifest(entry.path(), game_version) else { continue };
            let Some(mut manifest) = parse_mod_info(&path) else { continue };
            if manifest.id == "PZModStudioCarrier" { continue; }
            manifest.installed_at = workshop_id.as_ref().and_then(|id| *created.get_or_insert_with(|| folder_created(&workshop_path.join(id))));
            manifest.workshop_id = workshop_id;
            manifest.loadable_on_installed_build = loadable;
            apply_known_dependency_heuristics(&mut manifest);
            batch.push((manifest, score));
        }
        batch
    }, |batch| {
        super::scan_progress::step();
        for (manifest, score) in batch {
            super::scan_progress::read(&manifest.name);
            if mod_scores.get(&manifest.id).is_some_and(|existing| score <= *existing) { continue; }
            mod_scores.insert(manifest.id.clone(), score);
            all_mods_map.insert(manifest.id.clone(), manifest);
        }
    });

    let active_from_disk = crate::patch_generator::get_active_mod_ids_from_disk(&paths.user_zomboid_dir, &paths.mod_list_ini_path);

    // 3. Scan Zomboid/mods of the Zomboid folder the game uses. Other candidate folders (e.g.
    //    Documents/Zomboid) are not read by the game; old Studio versions left stale copies there.
    let game_user_dirs: Vec<PathBuf> = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).into_iter().collect();
    for user_dir in &game_user_dirs {
        let user_mods_path = user_dir.join("mods");
        if user_mods_path.exists() {
            // One walk per mod folder: a folder linked into Zomboid/mods (a junction to a mod in
            // development, as the game reads it) is followed as a root, which one walk of
            // Zomboid/mods would not enter.
            let mod_roots: Vec<PathBuf> = fs::read_dir(&user_mods_path)
                .map(|entries| entries.flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect())
                .unwrap_or_default();
            // The game reads <folder>/mod.info or one folder in (common/, 42/...): no deeper.
            let entries = mod_roots.into_iter().flat_map(|root| {
                super::scan_progress::step();
                WalkDir::new(root).max_depth(2).into_iter().filter_map(|e| e.ok())
            });
            for entry in entries {
                // The game refuses to list its example mod (ZomboidFileSystem.getAllModFoldersAux).
                if entry.path().components().any(|c| c.as_os_str().eq_ignore_ascii_case("examplemod")) {
                    continue;
                }
                // A hidden folder inside a mod (.git, .claude/worktrees, .vscode) is the author's
                // tooling: a mod.info there is a working copy, never what the game loads.
                let inside = entry.path().strip_prefix(&user_mods_path).unwrap_or(entry.path());
                if inside.components().skip(1).any(|c| c.as_os_str().to_string_lossy().starts_with('.')) {
                    continue;
                }
                if entry.file_name() == "mod.info" {
                    let Some((_, loadable)) = mod_info_rank(entry.path(), game_version) else {
                        continue;
                    };
                    if let Some(mut manifest) = parse_mod_info(entry.path()) {
                        if manifest.id == "PZModStudioCarrier" {
                            continue;
                        }
                        manifest.loadable_on_installed_build = loadable;
                        super::scan_progress::read(&manifest.name);
                        // Its own folder: the first one under Zomboid/mods.
                        manifest.installed_at = entry
                            .path()
                            .strip_prefix(&user_mods_path)
                            .ok()
                            .and_then(|rel| rel.components().next())
                            .and_then(|first| folder_created(&user_mods_path.join(first.as_os_str())));

                        // Check visibility for synthetic fusion packages and Live Bridge
                        if manifest.id.starts_with("Z_PZModStudio_") {
                            let mut mod_root = entry.path().parent().unwrap_or(entry.path());
                            while let Some(parent) = mod_root.parent() {
                                let folder_name = mod_root.file_name().unwrap_or_default().to_string_lossy();
                                if folder_name.starts_with("Z_PZModStudio_") {
                                    break;
                                }
                                if folder_name == "mods" || folder_name.is_empty() {
                                    break;
                                }
                                mod_root = parent;
                            }

                            let meta_path = mod_root.join("patch_metadata.json");
                            let is_active = active_from_disk.contains(&manifest.id);
                            let mut is_visible = is_active;
                            let mut is_pkg = false;

                            if meta_path.exists() {
                                if let Ok(meta_str) = fs::read_to_string(&meta_path) {
                                    if let Ok(meta_json) = serde_json::from_str::<serde_json::Value>(&meta_str) {
                                        if meta_json["is_packaged"].as_bool() == Some(true) {
                                            is_visible = true;
                                            is_pkg = true;
                                        }
                                        if let Some(vis) = meta_json["is_visible_in_modlist"].as_bool() {
                                            is_visible = vis;
                                        }
                                    }
                                }
                            } else if manifest.id == "Z_PZModStudio_Bridge" {
                                is_visible = true;
                                is_pkg = true;
                            }

                            manifest.is_packaged = Some(is_pkg);

                            if !is_visible && !is_active {
                                continue; // Skip hidden package
                            }
                        }

                        // Preserve workshop_id, poster, and icon if previously scanned from Steam Workshop
                        if let Some(existing) = all_mods_map.get(&manifest.id) {
                            if manifest.workshop_id.is_none() {
                                manifest.workshop_id = existing.workshop_id.clone();
                            }
                            if manifest.poster_url.is_none() {
                                manifest.poster_url = existing.poster_url.clone();
                            }
                            if manifest.icon_path.is_none() {
                                manifest.icon_path = existing.icon_path.clone();
                            }
                        }

                        all_mods_map.insert(manifest.id.clone(), manifest);
                    }
                }
            }
        }
    }

    // 3. Check for Active Profile or PZModStudio_MasterLoadOrder.json to restore exact absolute load order
    let mut saved_load_order: Option<Vec<String>> = None;
    let mut saved_active_ids: Option<HashSet<String>> = None;
    let mut saved_in: Option<(std::path::PathBuf, bool)> = None;

    let ini_home = Path::new(&paths.mod_list_ini_path).parent().and_then(|p| p.parent()).map(|p| p.to_string_lossy().to_lowercase().replace('/', "\\"));
    let same_folder = |u: &std::path::PathBuf| ini_home.as_deref() == Some(u.to_string_lossy().to_lowercase().replace('/', "\\").trim_end_matches('\\'));
    let user_dirs: Vec<PathBuf> = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).into_iter().collect();
    for u_dir in &user_dirs {
        // A) Check PZModStudio_Instances/ for an active profile
        let inst_dir = u_dir.studio("PZModStudio_Instances");
        if inst_dir.exists() {
            if let Ok(entries) = fs::read_dir(&inst_dir) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json") {
                        if let Ok(c) = fs::read_to_string(&path) {
                            if let Ok(inst) = serde_json::from_str::<crate::instance_manager::AppInstance>(&c) {
                                if inst.is_active && !inst.load_order.is_empty() {
                                    saved_load_order = Some(inst.load_order);
                                    saved_active_ids = Some(inst.active_mod_ids.into_iter().collect());
                                    saved_in = Some((u_dir.clone(), true));
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }
        if saved_load_order.is_some() {
            break;
        }

        // B) Check PZModStudio_MasterLoadOrder.json
        let master_path = u_dir.studio("PZModStudio_MasterLoadOrder.json");
        if master_path.exists() {
            if let Ok(c) = fs::read_to_string(&master_path) {
                if let Ok(json_val) = serde_json::from_str::<serde_json::Value>(&c) {
                    if let Some(arr) = json_val["load_order"].as_array() {
                        let order: Vec<String> = arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect();
                        if !order.is_empty() {
                            saved_load_order = Some(order);
                            let active: HashSet<String> = json_val["active_mod_ids"]
                                .as_array()
                                .map(|a| a.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
                                .unwrap_or_default();
                            saved_active_ids = Some(active);
                            saved_in = Some((u_dir.clone(), false));
                            break;
                        }
                    }
                }
            }
        }
    }

    // default.txt is what the game loads. When it no longer says what the Studio saved -- the
    // game's own Mods screen, an earlier list restored, another tool -- it wins, and the saved list
    // takes it, so the next save does not put the old list back. A bisect trial is shown, not taken.
    // Only the Zomboid folder that holds this default.txt takes it: a list found in another
    // folder (the user's real one, while a test reads a temporary one) is never rewritten from it.
    if let (Some(order), Some(active), Some((u_dir, is_profile))) = (&saved_load_order, &saved_active_ids, &saved_in) {
        if !same_folder(u_dir) {
            // Read only: what the other folder saved still orders the rows below.
        } else if let Some(game_active) = game_list_now(&paths.mod_list_ini_path) {
            let installed = |id: &String| all_mods_map.contains_key(id);
            let in_game: HashSet<&String> = game_active.iter().filter(|id| installed(id)).collect();
            let in_saved: HashSet<&String> = active.iter().filter(|id| installed(id)).collect();
            if !game_active.is_empty() && in_game != in_saved {
                if crate::bisect::running(u_dir).is_some() {
                    // A search for the guilty mod is on: the game loads its trial, and the list
                    // shows it as it is, but nothing saved takes it. The profile keeps the
                    // player's own list, which the search puts back when it ends.
                    saved_active_ids = Some(game_active.into_iter().collect());
                } else if *is_profile {
                    if let Ok(Some(inst)) = crate::instance_manager::take_mod_list_if_current(u_dir, &game_active, || game_list_now(&paths.mod_list_ini_path)) {
                        saved_load_order = Some(inst.load_order);
                        saved_active_ids = Some(inst.active_mod_ids.into_iter().collect());
                    }
                } else {
                    let merged = crate::studio_link::merge_game_order(order, &game_active);
                    let master = serde_json::json!({ "load_order": merged, "active_mod_ids": game_active });
                    let _ = crate::load_order::ini_parser::write_file_with_backup(
                        &u_dir.studio("PZModStudio_MasterLoadOrder.json"),
                        &serde_json::to_string_pretty(&master).unwrap_or_default(),
                        &u_dir.studio("PZModStudio_Backups"),
                    );
                    saved_load_order = Some(merged);
                    saved_active_ids = Some(game_active.into_iter().collect());
                }
            }
        }
    }

    let mut result_mods = Vec::new();
    let mut processed_ids = HashSet::new();
    let mut missing_seen: HashSet<String> = HashSet::new();

    if let Some(order) = saved_load_order {
        let active_set = saved_active_ids.unwrap_or_default();
        for raw_id in order {
            let clean_id = sanitize_mod_id(&raw_id);
            let matched_key = match_installed_key(&all_mods_map, &clean_id);

            if let Some(key) = matched_key {
                if let Some(mut manifest) = all_mods_map.remove(&key) {
                    manifest.enabled = active_set.contains(&raw_id) || active_set.contains(&manifest.id) || active_set.contains(&key);
                    result_mods.push(manifest);
                    processed_ids.insert(key);
                }
            } else if !clean_id.is_empty()
                // A Studio package with no folder shows too, as not installed: hidden, it stayed in
                // the list with no box to take it out (the next save of the list drops it).
                && (active_set.contains(&raw_id) || active_set.contains(&clean_id))
                && missing_seen.insert(clean_id.clone())
            {
                result_mods.push(not_installed_row(&clean_id));
            }
        }
    } else if let Ok(mut ini_data) = read_mod_list_ini(&paths.mod_list_ini_path) {
        let mut modified_ini = false;
        for raw_active_id in &ini_data.active_mods {
            let active_id = sanitize_mod_id(raw_active_id);

            let matched_key = match_installed_key(&all_mods_map, &active_id);

            if let Some(key) = matched_key {
                if let Some(mut manifest) = all_mods_map.remove(&key) {
                    // Open / Draft synthetic packages cannot be active in the game!
                    if manifest.id.starts_with("Z_PZModStudio_") && manifest.id != "Z_PZModStudio_Bridge" && manifest.is_packaged == Some(false) {
                        manifest.enabled = false;
                        all_mods_map.insert(key, manifest);
                        modified_ini = true;
                    } else {
                        manifest.enabled = true;
                        result_mods.push(manifest);
                        processed_ids.insert(key);
                    }
                }
            } else if active_id.starts_with("Z_PZModStudio_") {
                // This synthetic package is currently in DRAFT (is_packaged = false) or was deleted.
                // Do NOT include it in result_mods, and mark ini for pruning!
                modified_ini = true;
            } else if !active_id.is_empty() && missing_seen.insert(active_id.clone()) {
                // Unsubscribed or deleted but still switched on: the game skips it with a line in
                // console.txt. Keep it in the list so Mod Health reports it.
                result_mods.push(not_installed_row(&active_id));
            }
        }

        if modified_ini && !paths.mod_list_ini_path.is_empty() {
            ini_data.active_mods.retain(|id| !id.starts_with("Z_PZModStudio_") || processed_ids.contains(id));
            let _ = write_mod_list_ini(&paths.mod_list_ini_path, &ini_data.active_mods);
        }
    }

    // 4. Append remaining subscribed mods found on disk (disabled by default) in deterministic alphabetical order
    let mut remaining_mods: Vec<ModManifest> = all_mods_map
        .into_iter()
        .filter(|(id, _)| !processed_ids.contains(id))
        .map(|(_, mut manifest)| {
            manifest.enabled = false;
            manifest
        })
        .collect();

    // Sort remaining mods alphabetically by name and id so their position is 100% stable across refreshes!
    remaining_mods.sort_by_cached_key(|m| (m.name.to_lowercase(), m.id.clone()));

    result_mods.extend(remaining_mods);

    result_mods
}

fn game_list_now(mod_list_ini_path: &str) -> Option<Vec<String>> {
    let ini = read_mod_list_ini(mod_list_ini_path).ok()?;
    Some(ini.active_mods.iter().map(|s| sanitize_mod_id(s)).filter(|s| !s.is_empty()).collect())
}

pub fn extract_workshop_id_from_path(path: &Path) -> Option<String> {
    let path_str = path.to_string_lossy();
    let normalized = path_str.replace('/', "\\");

    // 1. Check path containing 108600\
    if let Some(idx) = normalized.find("108600\\") {
        let rest = &normalized[idx + 7..];
        let w_id = rest.split('\\').next().unwrap_or("").trim();
        if !w_id.is_empty() && w_id.chars().all(|c| c.is_ascii_digit()) {
            return Some(w_id.to_string());
        }
    }

    // 2. Check path containing content\108600\
    if let Some(idx) = normalized.to_lowercase().find("content\\108600\\") {
        let rest = &normalized[idx + 15..];
        let w_id = rest.split('\\').next().unwrap_or("").trim();
        if !w_id.is_empty() && w_id.chars().all(|c| c.is_ascii_digit()) {
            return Some(w_id.to_string());
        }
    }

    None
}


#[cfg(test)]
mod jar_version_tests {
    use super::*;

    fn utf8(b: &mut Vec<u8>, s: &str) {
        b.push(1);
        b.extend((s.len() as u16).to_be_bytes());
        b.extend(s.as_bytes());
    }

    /// A class file with a constant pool as Core.class has it, and the bytes after it:
    /// #1 Utf8 class name, #2 Class -> #1, #3 Utf8 "gameVersion", #4 NameAndType -> #3,
    /// #5 Fieldref gameVersion, #6 Utf8 "VERSION_BUILD_42", #7 NameAndType -> #6,
    /// #8 Fieldref VERSION_BUILD_42, #9-10 a Long (two slots).
    fn class_with(name: &str, code: &[u8]) -> Vec<u8> {
        let mut b = vec![0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 65, 0, 11];
        utf8(&mut b, name);
        b.extend([7, 0, 1]);
        utf8(&mut b, "gameVersion");
        b.extend([12, 0, 3, 0, 1]);
        b.extend([9, 0, 2, 0, 4]);
        utf8(&mut b, "VERSION_BUILD_42");
        b.extend([12, 0, 6, 0, 1]);
        b.extend([9, 0, 2, 0, 7]);
        b.extend([5, 0, 0, 0, 0, 0, 0, 0, 9]);
        b.extend([0; 6]);
        b.extend(code);
        b.extend([0; 8]);
        b
    }

    /// `new GameVersion; dup; <major>; <minor>; ldc_w ""; invokespecial; putstatic <field>`.
    fn build(major: &[u8], minor: &[u8], field: u8) -> Vec<u8> {
        let mut c = vec![0xbb, 0, 2, 0x59];
        c.extend(major);
        c.extend(minor);
        c.extend([0x13, 0, 9, 0xb7, 0, 1, 0xb3, 0, field]);
        c
    }

    #[test]
    fn the_jar_version_is_the_game_version_core_builds() {
        let patched = class_with("zombie/core/GameVersion", &build(&[0x10, 42], &[0x10, 23, 0x05], 5));
        assert_eq!(core_class_build(&patched), Some((42_023, Some(2))));
        // VERSION_BUILD_42 = 42.0 first, then gameVersion = 42.22: the second one counts.
        let mut code = build(&[0x10, 42], &[0x03], 8);
        code.extend(build(&[0x10, 42], &[0x10, 22], 5));
        assert_eq!(core_class_game_version(&class_with("zombie/core/GameVersion", &code)), Some(42_022));
        let sipush = class_with("zombie/core/GameVersion", &build(&[0x10, 42], &[0x11, 0, 200], 5));
        assert_eq!(core_class_game_version(&sipush), Some(42_200));
        let iconst = class_with("zombie/core/GameVersion", &build(&[0x10, 41], &[0x08], 5));
        assert_eq!(core_class_game_version(&iconst), Some(41_005));
        // Only VERSION_BUILD_42: not the game version.
        let only_constant = class_with("zombie/core/GameVersion", &build(&[0x10, 42], &[0x03], 8));
        assert_eq!(core_class_game_version(&only_constant), None);
        // Another class built the same way is not the game version.
        let other = class_with("zombie/core/Other", &build(&[0x10, 42], &[0x10, 22], 5));
        assert_eq!(core_class_game_version(&other), None);
        assert_eq!(core_class_game_version(b"not a class"), None);
    }

    /// The real jar of this PC, when there is one: `PZ_JAR=<projectzomboid.jar> cargo test -- --ignored real_game_jar`; skipped when not set.
    #[test]
    #[ignore]
    fn real_game_jar() {
        let Ok(jar) = std::env::var("PZ_JAR") else { return };
        let v = jar_game_version(Path::new(&jar));
        println!("jar version: {:?}", v);
        assert!(v.is_some());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mod_images_prefer_local_defaults_and_refresh_after_changes() {
        let dir = std::env::temp_dir().join(format!("studio-image-check-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let sub = dir.join("42");
        fs::create_dir(&sub).unwrap();
        let path = sub.join("mod.info");
        let icon = sub.join("icon.png");
        let custom = dir.join("custom.png");
        fs::write(&custom, []).unwrap();
        fs::write(&icon, []).unwrap();
        let image = Some(icon.to_string_lossy().into_owned());
        assert_eq!(mod_images(&path, "custom.png", "icon.png"), (image.clone(), image));
        fs::remove_file(icon).unwrap();
        let image = Some(custom.to_string_lossy().into_owned());
        assert_eq!(mod_images(&path, "custom.png", "custom.png"), (image.clone(), image));
        fs::remove_file(custom).unwrap();
        fs::remove_dir(sub).unwrap();
        fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn reads_keep_scan_order_on_the_calling_thread() {
        for count in [0, 1, 15, 16, 73] {
            let inputs: Vec<_> = (0..count).collect();
            let mut output = Vec::new();
            let caller = std::thread::current().id();
            ordered_reads(&inputs, |n| {
                if *n == 0 { std::thread::sleep(std::time::Duration::from_millis(3)); }
                *n
            }, |n| {
                assert_eq!(caller, std::thread::current().id());
                output.push(n);
            });
            assert_eq!(output, inputs);
        }
    }

    #[test]
    fn workshop_selection_matches_walk_for_multiple_builds() {
        let root = std::env::temp_dir().join(format!("pzms-fast-{}", std::process::id())).join("mods/Example");
        for rel in ["mod.info", "common/mod.info", "42/mod.info", "42.23/mod.info", "43/mod.info"] {
            let file = root.join(rel);
            fs::create_dir_all(file.parent().unwrap()).unwrap();
            fs::write(file, "id=Test").unwrap();
            for game in [None, Some(41000), Some(42000), Some(42023), Some(43000)] {
                let old = WalkDir::new(&root).max_depth(2).into_iter().flatten().filter(|e| e.file_name() == "mod.info")
                    .find_map(|e| mod_info_rank(e.path(), game).map(|(score, ok)| (e.into_path(), score, ok)));
                assert_eq!(workshop_manifest(&root, game), old);
            }
        }
        fs::remove_dir_all(root.parent().unwrap().parent().unwrap()).unwrap();
    }

    #[test]
    #[ignore]
    fn compare_workshop_discovery() {
        let dir = PathBuf::from(std::env::var("PZMS_WORKSHOP_DIR").unwrap());
        let game = Some(42023);
        let mut baseline = None;
        for fast in [false, true, true, false] {
            let now = std::time::Instant::now();
            let mut hits = Vec::new();
            let mut count = 0;
            for e in WalkDir::new(&dir).max_depth(if fast { 3 } else { 5 }).into_iter()
                .filter_entry(|e| e.depth() != 2 || e.file_name() == "mods").flatten() {
                count += 1;
                if fast && e.depth() == 3 && e.file_type().is_dir() {
                    hits.extend(workshop_manifest(e.path(), game));
                } else if !fast && e.depth() >= 4 && e.file_name() == "mod.info" {
                    hits.extend(mod_info_rank(e.path(), game).map(|(s,l)| (e.into_path(),s,l)));
                }
            }
            println!("fast={fast} entries={count} hits={} elapsed={:?}",hits.len(),now.elapsed());
            assert_eq!(baseline.get_or_insert_with(|| hits.clone()), &hits);
        }
    }

    fn manifest_of(tag: &str, text: &str) -> Option<ModManifest> {
        let dir = std::env::temp_dir().join(format!("pzms-modinfo-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("mod.info"), text).unwrap();
        let m = parse_mod_info(&dir.join("mod.info"));
        let _ = fs::remove_dir_all(&dir);
        m
    }

    #[test]
    fn the_mod_list_reads_mod_info_the_way_the_game_does() {
        let id = |t: &str, text: &str| manifest_of(t, text).map(|m| m.id);
        let require = |t: &str, text: &str| manifest_of(t, text).unwrap().require;
        assert_eq!(id("bom", "\u{feff}id=A\nname=N\n"), None, "a BOM hides id= from startsWith");
        assert_eq!(id("lead", " id=A\n"), None, "id= must start the line");
        assert_eq!(id("spaced", "id = A\n"), None);
        assert_eq!(id("quoted", "id=\"A\"\n").as_deref(), Some("\"A\""));
        assert_eq!(id("crlf", "id=A\r\nname=N\r\n").as_deref(), Some("A"));
        assert_eq!(require("crlf-req", "id=A\r\nrequire=B,C\r\n"), ["B", "C"]);
        assert_eq!(require("cr", "id=A\rrequire=B,C\r"), ["B", "C"], "a lone CR ends a line too");
        assert_eq!(require("dup", "id=A\nrequire=B\nrequire=C\n"), ["C"], "the last require= line wins");
        assert_eq!(require("multi", "id=A\nrequire=\\B, C,,D\n"), ["B", "C", "D"]);
        assert_eq!(require("slash", "id=A\nrequire=Lib\\Sub\n"), ["LibSub"], "every backslash is removed");
        assert_eq!(require("words", "id=A\nrequire=please,update,Mod,Lib\n"), ["Lib"], "prose words stay out: the window's requirement match takes any mod whose id starts with one of them");
        let m = manifest_of("after", "id=A\nloadAfter=B\nload_after=X\nloadModAfter=C\nincompatibleWith=D\n").unwrap();
        assert_eq!(m.load_mod_after, ["C"], "loadAfter= is not a key the game reads");
        assert!(m.incompatible.is_empty(), "incompatibleWith= is not a key the game reads");
        assert_eq!(manifest_of("named", "id=A\nname = X\n").unwrap().name, "Unnamed Mod");
        let bad = manifest_of("invalid", "id=A\nname=N\nversionMin=42\n").expect("a mod.info the game rejects keeps its row");
        assert_eq!(bad.id, "A");
        let full = manifest_of("full", "name= My Mod \nid=A\nauthor= Me \ncategory= Map \nmodversion= 1.2 \nversionMin=42.13.0\npack=tiles\nurl=https://x/?id=123\n").unwrap();
        assert_eq!((full.name.as_str(), full.author.as_deref(), full.category.as_deref(), full.version.as_deref()), ("My Mod", Some("Me"), Some("map"), Some("1.2")));
        assert_eq!(full.pzversion.as_deref(), Some("42.13"));
        assert!(full.is_map_mod);
        assert_eq!(full.workshop_id.as_deref(), Some("123"));
    }

    #[test]
    fn an_exact_id_wins_and_a_loose_match_must_be_the_only_one() {
        let installed: std::collections::HashMap<String, ()> =
            ["Mod_A", "ModA", "Other"].iter().map(|k| (k.to_string(), ())).collect();
        assert_eq!(match_installed_key(&installed, "Mod_A").as_deref(), Some("Mod_A"));
        assert_eq!(match_installed_key(&installed, "ModA").as_deref(), Some("ModA"));
        assert_eq!(match_installed_key(&installed, "other").as_deref(), Some("Other"));
        // "mod-a" is both of them by letters and digits: neither is guessed.
        assert_eq!(match_installed_key(&installed, "mod-a"), None);
    }

    /// The game's Mods screen (or an earlier list restored) changed default.txt while the Studio
    /// was closed: the Mod List shows that, and the saved order takes it.
    #[test]
    fn the_list_the_game_reads_wins_over_the_saved_one() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-scan-truth-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        for id in ["ModA", "ModB", "ModC"] {
            let dir = z.join("mods").join(id);
            fs::create_dir_all(&dir).unwrap();
            fs::write(dir.join("mod.info"), format!("name={}\nid={}\n", id, id)).unwrap();
        }
        fs::write(
            z.join("PZModStudio_MasterLoadOrder.json"),
            r#"{"load_order":["ModA","ModB","ModC"],"active_mod_ids":["ModA","ModB"]}"#,
        )
        .unwrap();
        fs::write(z.join("mods").join("default.txt"), "VERSION = 1,\nmods\n{\n    mod = ModC,\n}\n").unwrap();

        let paths = StudioPaths {
            pz_install_dir: String::new(),
            workshop_dir: z.join("no-workshop").to_string_lossy().to_string(),
            user_zomboid_dir: z.to_string_lossy().to_string(),
            mod_list_ini_path: z.join("mods").join("default.txt").to_string_lossy().to_string(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let mods = scan_all_installed_mods(&paths);
        let on: Vec<&str> = mods.iter().filter(|m| m.enabled).map(|m| m.id.as_str()).collect();
        assert_eq!(on, vec!["ModC"]);
        let saved = fs::read_to_string(z.join("PZModStudio_MasterLoadOrder.json")).unwrap();
        assert!(saved.contains("\"ModC\"") && !saved.contains("\"active_mod_ids\": [\n    \"ModA\""), "{}", saved);
        let _ = fs::remove_dir_all(&z);
    }

    /// A mod switched on in default.txt that nothing installed provides stays in the list, marked,
    /// so Mod Health's missing_mod reaches the Mod List. Studio packages that are gone do not.
    #[test]
    fn switched_on_but_not_installed_mods_stay_as_rows() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-scan-missing-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("mods").join("ModA");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("mod.info"), "name=ModA\nid=ModA\n").unwrap();
        fs::write(
            z.join("mods").join("default.txt"),
            "VERSION = 1,\nmods\n{\n    mod = ModA,\n    mod = Gone,\n    mod = Z_PZModStudio_Old,\n}\n",
        )
        .unwrap();
        let paths = StudioPaths {
            pz_install_dir: String::new(),
            workshop_dir: z.join("no-workshop").to_string_lossy().to_string(),
            user_zomboid_dir: z.to_string_lossy().to_string(),
            mod_list_ini_path: z.join("mods").join("default.txt").to_string_lossy().to_string(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let mods = scan_all_installed_mods(&paths);
        let rows: Vec<(&str, bool, bool)> = mods.iter().map(|m| (m.id.as_str(), m.enabled, m.not_installed)).collect();
        assert_eq!(rows, vec![("ModA", true, false), ("Gone", true, true)]);

        // The same through a saved order.
        fs::write(
            z.join("PZModStudio_MasterLoadOrder.json"),
            r#"{"load_order":["Gone","ModA"],"active_mod_ids":["Gone","ModA"]}"#,
        )
        .unwrap();
        fs::write(z.join("mods").join("default.txt"), "VERSION = 1,\nmods\n{\n    mod = Gone,\n    mod = ModA,\n}\n").unwrap();
        let mods = scan_all_installed_mods(&paths);
        let rows: Vec<(&str, bool, bool)> = mods.iter().map(|m| (m.id.as_str(), m.enabled, m.not_installed)).collect();
        assert_eq!(rows, vec![("Gone", true, true), ("ModA", true, false)]);
        let _ = fs::remove_dir_all(&z);
    }

    /// Reads a real Workshop folder when one is given: PZMS_WORKSHOP_DIR=... cargo test
    #[test]
    fn test_subscribed_workshop_ids_filtering() {
        let Ok(dir) = std::env::var("PZMS_WORKSHOP_DIR") else { return };
        let workshop_dir = Path::new(&dir);
        if workshop_dir.exists() {
            let subs = get_subscribed_workshop_ids(workshop_dir);
            assert!(subs.is_some());
            let ids = subs.unwrap();
            assert!(!ids.is_empty(), "Must find active subscribed mods");
        }
    }

    /// Read-only report over a real Workshop folder. Run with:
    /// PZMS_WORKSHOP_DIR=<steamapps/workshop/content/108600> PZMS_GAME_VERSION=42.21 cargo test version_report -- --ignored --nocapture
    #[test]
    #[ignore]
    fn version_report_for_real_workshop() {
        let Ok(dir) = std::env::var("PZMS_WORKSHOP_DIR") else { return };
        let game = std::env::var("PZMS_GAME_VERSION").ok().and_then(|v| version_dir_int(&v));
        let (mut loadable, mut not_loadable, mut changed) = (0, 0, Vec::new());
        for entry in WalkDir::new(&dir).max_depth(8).into_iter().filter_map(|e| e.ok()) {
            if entry.file_name() != "mod.info" {
                continue;
            }
            match mod_info_rank(entry.path(), game) {
                Some((2, _)) => {
                    loadable += 1;
                    // Would the old scorer (highest 42.x regardless of build) have picked another folder?
                    let root = mod_root_of(entry.path()).unwrap();
                    if let Some(newest) = select_mod_info_for_build(root, None) {
                        if newest != entry.path() {
                            changed.push(format!("{} -> now {}", newest.display(), entry.path().display()));
                        }
                    }
                }
                Some(_) => not_loadable += 1,
                None => {}
            }
        }
        println!("loadable: {loadable}, not loadable on this build: {not_loadable}");
        println!("mods whose mod.info changes vs. 'newest folder wins': {}", changed.len());
        for c in changed.iter().take(15) {
            println!("  {c}");
        }
    }

    /// Builds `<tmp>/mods/<name>/<dir>/mod.info` for each dir ("" = the mod root).
    fn fake_mod(tag: &str, dirs: &[&str]) -> PathBuf {
        let root = std::env::temp_dir().join(format!("pzms-vdir-{}-{}", tag, std::process::id())).join("mods").join("M");
        let _ = fs::remove_dir_all(root.parent().unwrap().parent().unwrap());
        for d in dirs {
            let dir = if d.is_empty() { root.clone() } else { root.join(d) };
            fs::create_dir_all(&dir).unwrap();
            fs::write(dir.join("mod.info"), format!("name=M\nid=M_{}\n", d.replace('.', "_"))).unwrap();
        }
        root
    }

    #[test]
    fn version_folder_selection_matches_the_game() {
        assert_eq!(version_dir_int("42"), Some(42_000));
        assert_eq!(version_dir_int("42.13.1"), Some(42_013));
        assert_eq!(version_dir_int("common"), None);

        // Same layout as Workshop item 2699828474: B41 root + common + several 42.x folders.
        let root = fake_mod("multi", &["", "common", "42.0", "42.13", "42.16", "42.21"]);
        let pick = |v: Option<u32>| select_mod_info_for_build(&root, v).map(|p| p.parent().unwrap().file_name().unwrap().to_string_lossy().to_string());
        assert_eq!(pick(Some(42_015)), Some("42.13".into()), "highest folder not newer than the build");
        assert_eq!(pick(Some(42_021)), Some("42.21".into()));
        assert_eq!(pick(Some(42_010)), Some("42.0".into()));
        assert_eq!(pick(None), Some("42.21".into()), "unknown build behaves like the newest");
        assert_eq!(pick(Some(41_078)), Some("M".into()), "Build 41 reads the root mod.info");

        // Version folder without its own mod.info falls back to common/, never to an older folder.
        let root2 = fake_mod("fallback", &["common", "42.13"]);
        fs::create_dir_all(root2.join("42.21")).unwrap();
        let chosen = select_mod_info_for_build(&root2, Some(42_021)).unwrap();
        assert_eq!(chosen.parent().unwrap().file_name().unwrap(), "common", "{:?}", chosen);

        // B41-only mod on B42: not loadable, but still listed through its root mod.info.
        let root3 = fake_mod("b41only", &[""]);
        assert_eq!(select_mod_info_for_build(&root3, Some(42_021)), None);
        assert_eq!(mod_info_rank(&root3.join("mod.info"), Some(42_021)), Some((1, Some(false))));
        assert_eq!(mod_info_rank(&root.join("42.13").join("mod.info"), Some(42_015)), Some((2, Some(true))));
        assert_eq!(mod_info_rank(&root.join("42.21").join("mod.info"), Some(42_015)), None);

        for r in [root, root2, root3] {
            let _ = fs::remove_dir_all(r.parent().unwrap().parent().unwrap());
        }
    }

    #[test]
    fn a_copied_folder_keeps_its_older_install_date() {
        let dir = std::env::temp_dir().join(format!("pzms-installdate-{}", std::process::id()));
        let info = dir.join("42").join("mod.info");
        fs::create_dir_all(info.parent().unwrap()).unwrap();
        fs::write(&info, "id=X").unwrap();
        let old = std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        fs::File::options().write(true).open(&info).unwrap().set_modified(old).unwrap();
        assert_eq!(folder_created(&dir), Some(1_700_000_000));
        let _ = fs::remove_dir_all(&dir);
    }

    /// Live, read only: `cargo test --lib -- --ignored live_install_dates --nocapture`.
    #[test]
    #[ignore]
    fn live_install_dates() {
        let mut mods = scan_all_installed_mods(&crate::vfs::studio_paths());
        let dated = mods.iter().filter(|m| m.installed_at.is_some()).count();
        mods.sort_by(|a, b| b.installed_at.cmp(&a.installed_at));
        println!("{} mods, {} with a date", mods.len(), dated);
        for m in mods.iter().take(5).chain(mods.iter().rev().take(3)) {
            println!("  {:?} {} {:?}", m.installed_at.map(|t| chrono::DateTime::from_timestamp(t as i64, 0).unwrap().format("%Y-%m-%d %H:%M").to_string()), m.name, m.workshop_id);
        }
    }

    #[test]
    fn the_id_and_name_are_read_the_way_the_game_reads_them() {
        let table: [(&str, Option<(&str, &str)>); 14] = [
            ("id=A\nname=N\n", Some(("A", "N"))),
            ("id=A\r\nname=N\r\n", Some(("A", "N"))),
            ("id=A\rname=N\r", Some(("A", "N"))),
            ("\u{feff}id=A\nname=N\n", None),
            (" id=A\n  name=N\n", None),
            ("\tid=A\r\nname=N\r\n", None),
            ("id=A\nid=B\nname=N\nname=M\n", Some(("B", "M"))),
            ("id=A\nname=N\nname=\n", Some(("A", "N"))),
            ("id=A\nname=\n", Some(("A", "A"))),
            ("id=\nname=N\n", None),
            ("id=A\nid=\n", Some(("A", "A"))),
            ("id=  A  \nname=  N  \n", Some(("A", "N"))),
            ("id=\"A\"\n", Some(("A", "A"))),
            ("ID=A\nName=N\n", None),
        ];
        for (text, want) in table {
            assert_eq!(read_identity(text), want.map(|(i, n)| (i.to_string(), n.to_string())), "{:?}", text);
        }
    }
}
