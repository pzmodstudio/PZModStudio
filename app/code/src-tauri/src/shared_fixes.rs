//! Fixes a shared mod list (`.pzpack`) carries to another player's PC, as recipes.
//!
//! A list says which mods to switch on. It does not say what this PC did to some of them so they
//! work: a compatible copy made for the installed build, or a mod's Java jar patched by hand. A
//! friend who gets only the list gets the mods as their authors published them, and the problems
//! those fixes solved come back for them.
//!
//! The mods themselves never travel (they are their authors' to publish). What travels is how to
//! repeat the fix on the friend's own copy:
//! - a compatible copy: just that one was made; the friend's Studio makes it from their copy;
//! - a patched jar: the bytes that were changed, never the author's own, with the SHA-256 of the
//!   jar it applies to and of every class before and after. The friend's jar must be exactly the
//!   one that was patched, or nothing is done (the author updated the mod: the fix may not fit).
//!
//! Jar patches made on this PC are kept in `Zomboid/PZModStudio_JarPatches.json`, so a pack made
//! later still has them; one applied from a pack is kept there too, so it can be passed on.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use crate::catalog::{ModCatalog, ModSource};
use crate::origins::{self, ModOrigin};

pub const REGISTRY_FILE: &str = "PZModStudio_JarPatches.json";
/// How a compatible copy that carries a shared jar patch says so in its changes.
const JAR_MARK: &str = "Shared fix applied to ";

/// Bytes `at..at+remove` of the original class replaced by `insert` (hex).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ByteEdit {
    pub at: usize,
    pub remove: usize,
    pub insert: String,
}

/// One class (or any file) of the jar, before and after.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EntryPatch {
    pub name: String,
    pub before_sha256: String,
    pub after_sha256: String,
    pub edits: Vec<ByteEdit>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct JarPatch {
    pub mod_id: String,
    #[serde(default)]
    pub workshop_id: Option<String>,
    /// The jar inside the mod folder, as `42/media/java/x.jar`.
    pub jar: String,
    /// SHA-256 of the jar as its author published it.
    pub jar_sha256: String,
    /// What the patch does and why, in plain words.
    pub note: String,
    pub entries: Vec<EntryPatch>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SharedFix {
    /// The Studio made a compatible copy of this mod; make the same one from your copy.
    CompatibleCopy {
        mod_id: String,
        #[serde(default)]
        workshop_id: Option<String>,
        /// What the copy changed here, to show before applying.
        #[serde(default)]
        changes: Vec<String>,
    },
    JarPatch(JarPatch),
}

impl SharedFix {
    pub fn mod_id(&self) -> &str {
        match self {
            SharedFix::CompatibleCopy { mod_id, .. } => mod_id,
            SharedFix::JarPatch(p) => &p.mod_id,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FixOutcome {
    pub mod_id: String,
    /// `compatible_copy` or `jar_patch`.
    pub kind: String,
    /// `applied`, `already` (this PC has it), `skipped` (not possible here, with why) or `failed`.
    pub status: String,
    pub detail: String,
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    h.finalize().iter().map(|b| format!("{:02x}", b)).collect()
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

fn unhex(text: &str) -> Result<Vec<u8>, String> {
    let bytes = text.as_bytes();
    if bytes.len() % 2 != 0 || !text.is_ascii() {
        return Err("Invalid patch data.".to_string());
    }
    bytes
        .chunks(2)
        .map(|pair| std::str::from_utf8(pair).ok().and_then(|s| u8::from_str_radix(s, 16).ok()).ok_or_else(|| "Invalid patch data.".to_string()))
        .collect()
}

/// The edits that turn `before` into `after`: positions in `before`, new bytes only.
pub fn diff_bytes(before: &[u8], after: &[u8]) -> Vec<ByteEdit> {
    use similar::DiffOp;
    let mut edits: Vec<ByteEdit> = Vec::new();
    for op in similar::capture_diff_slices(similar::Algorithm::Myers, before, after) {
        let (at, remove, insert) = match op {
            DiffOp::Equal { .. } => continue,
            DiffOp::Delete { old_index, old_len, .. } => (old_index, old_len, &[][..]),
            DiffOp::Insert { old_index, new_index, new_len } => (old_index, 0, &after[new_index..new_index + new_len]),
            DiffOp::Replace { old_index, old_len, new_index, new_len } => (old_index, old_len, &after[new_index..new_index + new_len]),
        };
        // Touching edits become one.
        if let Some(last) = edits.last_mut() {
            if last.at + last.remove == at {
                last.remove += remove;
                last.insert.push_str(&hex(insert));
                continue;
            }
        }
        edits.push(ByteEdit { at, remove, insert: hex(insert) });
    }
    edits
}

/// `before` with the edits applied.
pub fn apply_edits(before: &[u8], edits: &[ByteEdit]) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(before.len() + 64);
    let mut pos = 0usize;
    for e in edits {
        let end = e.at.checked_add(e.remove).filter(|&end| e.at >= pos && end <= before.len()).ok_or("The patch does not fit this file.")?;
        out.extend_from_slice(&before[pos..e.at]);
        out.extend_from_slice(&unhex(&e.insert)?);
        pos = end;
    }
    out.extend_from_slice(&before[pos..]);
    Ok(out)
}

struct JarEntry {
    name: String,
    method: zip::CompressionMethod,
    data: Vec<u8>,
}

fn read_jar(path: &Path) -> Result<Vec<JarEntry>, String> {
    let file = fs::File::open(path).map_err(|e| format!("Cannot open {}: {}", path.display(), e))?;
    let mut zip = zip::ZipArchive::new(file).map_err(|e| format!("{} is not a jar: {}", path.display(), e))?;
    let mut out = Vec::with_capacity(zip.len());
    for i in 0..zip.len() {
        let mut f = zip.by_index(i).map_err(|e| format!("Cannot read {}: {}", path.display(), e))?;
        let mut data = Vec::with_capacity((f.size() as usize).min(64 << 20));
        f.read_to_end(&mut data).map_err(|e| format!("Cannot read {}: {}", path.display(), e))?;
        out.push(JarEntry { name: f.name().to_string(), method: f.compression(), data });
    }
    Ok(out)
}

fn write_jar(path: &Path, entries: &[JarEntry]) -> Result<(), String> {
    let tmp = path.with_extension("jar.pzms-tmp");
    {
        let file = fs::File::create(&tmp).map_err(|e| format!("Cannot write {}: {}", tmp.display(), e))?;
        let mut zip = zip::ZipWriter::new(std::io::BufWriter::new(file));
        for e in entries {
            let method = if e.method == zip::CompressionMethod::Stored { zip::CompressionMethod::Stored } else { zip::CompressionMethod::Deflated };
            let options = zip::write::SimpleFileOptions::default().compression_method(method);
            if e.name.ends_with('/') {
                zip.add_directory(e.name.trim_end_matches('/'), options).map_err(|x| x.to_string())?;
            } else {
                zip.start_file(e.name.as_str(), options).map_err(|x| x.to_string())?;
                zip.write_all(&e.data).map_err(|x| x.to_string())?;
            }
        }
        zip.finish().map_err(|e| format!("Cannot finish {}: {}", tmp.display(), e))?;
    }
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Cannot replace {}: {}", path.display(), e)
    })
}

/// The recipe that turns the jar `original` into `patched`. Both must hold the same files.
pub fn make_jar_patch(mod_id: &str, workshop_id: Option<String>, jar: &str, original: &Path, patched: &Path, note: &str) -> Result<JarPatch, String> {
    let a = read_jar(original)?;
    let b = read_jar(patched)?;
    let names = |v: &[JarEntry]| v.iter().map(|e| e.name.clone()).collect::<std::collections::BTreeSet<_>>();
    if names(&a) != names(&b) {
        return Err("The two jars do not hold the same files: only changes inside existing files can be shared.".to_string());
    }
    let mut entries = Vec::new();
    for old in &a {
        let new = b.iter().find(|e| e.name == old.name).expect("same names");
        if old.data != new.data {
            entries.push(EntryPatch {
                name: old.name.clone(),
                before_sha256: sha256_hex(&old.data),
                after_sha256: sha256_hex(&new.data),
                edits: diff_bytes(&old.data, &new.data),
            });
        }
    }
    if entries.is_empty() {
        return Err("The two jars are the same: nothing to share.".to_string());
    }
    let bytes = fs::read(original).map_err(|e| e.to_string())?;
    Ok(JarPatch { mod_id: mod_id.to_string(), workshop_id, jar: jar.replace('\\', "/"), jar_sha256: sha256_hex(&bytes), note: note.to_string(), entries })
}

/// Patches the jar at `path` in place. It must be the jar the patch was made for.
pub fn apply_jar_patch(path: &Path, patch: &JarPatch) -> Result<(), String> {
    let bytes = fs::read(path).map_err(|e| format!("Cannot read {}: {}", path.display(), e))?;
    if sha256_hex(&bytes) != patch.jar_sha256 {
        return Err("This jar is not the one the fix was made for (the mod was updated since).".to_string());
    }
    let mut entries = read_jar(path)?;
    for p in &patch.entries {
        let entry = entries.iter_mut().find(|e| e.name == p.name).ok_or_else(|| format!("{} is not in the jar.", p.name))?;
        if sha256_hex(&entry.data) != p.before_sha256 {
            return Err(format!("{} is not the file the fix was made for.", p.name));
        }
        let after = apply_edits(&entry.data, &p.edits)?;
        if sha256_hex(&after) != p.after_sha256 {
            return Err(format!("{} did not come out as it should; nothing was changed.", p.name));
        }
        entry.data = after;
    }
    write_jar(path, &entries)
}

/// Whether the jar at `path` already has the patch (every patched file as it comes out).
fn jar_has_patch(path: &Path, patch: &JarPatch) -> bool {
    let Ok(entries) = read_jar(path) else { return false };
    patch.entries.iter().all(|p| entries.iter().any(|e| e.name == p.name && sha256_hex(&e.data) == p.after_sha256))
}

/// The pack's `jar` as a file inside `root`: a relative `.jar` path with no `..`, drive or link
/// on the way, so a pack can never name a jar outside the mod folder.
pub fn resolve_jar(root: &Path, jar: &str) -> Result<PathBuf, String> {
    let refused = || format!("The fix names a jar outside the mod folder ({}): refused.", jar);
    check_jar_name(jar)?;
    let path = root.join(jar.trim());
    let mut walk = root.to_path_buf();
    for comp in Path::new(jar.trim()).components() {
        walk.push(comp);
        if crate::platform::is_reparse_point(&walk) {
            return Err(refused());
        }
    }
    if let (Ok(r), Ok(p)) = (root.canonicalize(), path.canonicalize()) {
        if !p.starts_with(&r) {
            return Err(refused());
        }
    }
    Ok(path)
}

fn check_jar_name(jar: &str) -> Result<(), String> {
    let refused = || format!("The fix names a jar outside the mod folder ({}): refused.", jar);
    if !jar.trim().to_ascii_lowercase().ends_with(".jar") || jar.contains(':') || jar.starts_with('/') || jar.starts_with('\\') {
        return Err(refused());
    }
    crate::patch_generator::safe_join(Path::new("x"), &jar.replace('\\', "/")).map(|_| ()).map_err(|_| refused())
}

fn zomboid(user_zomboid_dir: &str) -> Result<PathBuf, String> {
    Ok(crate::zomboid_folder::resolve(user_zomboid_dir)?)
}

pub fn load_registry(zomboid_dir: &Path) -> Vec<JarPatch> {
    fs::read_to_string(zomboid_dir.studio(REGISTRY_FILE)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

/// Keeps a jar patch (replacing an older one for the same mod and jar).
pub fn remember(zomboid_dir: &Path, patch: &JarPatch) -> Result<(), String> {
    let _held = crate::file_lock::hold_store(zomboid_dir, "jar_patches.lock")?;
    let mut all: Vec<JarPatch> = crate::load_order::ini_parser::read_json_for_write(&zomboid_dir.studio(REGISTRY_FILE))?;
    all.retain(|p| !(p.mod_id == patch.mod_id && p.jar == patch.jar));
    all.push(patch.clone());
    let text = serde_json::to_string_pretty(&all).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(zomboid_dir.studio(REGISTRY_FILE), text).map_err(|e| e.to_string())
}

/// Records a jar patch made on this PC from the original and the patched jar, so packs carry it.
pub fn record_jar_patch(user_zomboid_dir: &str, mod_id: &str, workshop_id: Option<String>, jar: &str, original: &Path, patched: &Path, note: &str) -> Result<JarPatch, String> {
    check_jar_name(jar)?;
    let patch = make_jar_patch(mod_id, workshop_id, jar, original, patched, note)?;
    remember(&zomboid(user_zomboid_dir)?, &patch)?;
    Ok(patch)
}

/// The fixes this PC has for these mods: its compatible copies and its jar patches.
pub fn collect(catalog: &ModCatalog, user_zomboid_dir: &str, mod_ids: &[String]) -> Vec<SharedFix> {
    let Ok(z) = zomboid(user_zomboid_dir) else { return Vec::new() };
    let wanted: std::collections::HashSet<&str> = mod_ids.iter().map(String::as_str).collect();
    let mut out = Vec::new();
    let records = origins::load(&z);
    for m in &catalog.mods {
        if m.source != ModSource::Local || !wanted.contains(m.id.as_str()) {
            continue;
        }
        let folder = Path::new(&m.root_dir).file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default();
        if let Some(ModOrigin::Compat { workshop_id, changes, .. }) = records.get(&folder).map(|r| &r.origin) {
            // A copy made only to carry a jar patch travels as that patch.
            let own: Vec<String> = changes.iter().filter(|c| !c.starts_with(JAR_MARK) && !c.starts_with("Nothing needed changing")).cloned().collect();
            // A copy made only so the mod loads is not needed once the original loads here.
            let outgrown = only_for_loading(&own) && workshop_original(catalog, &m.id).is_some_and(|o| matches!(o.loadability, crate::catalog::Loadability::Loadable));
            if !own.is_empty() && !outgrown {
                out.push(SharedFix::CompatibleCopy { mod_id: m.id.clone(), workshop_id: workshop_id.clone(), changes: own });
            }
        }
    }
    for p in load_registry(&z) {
        if wanted.contains(p.mod_id.as_str()) {
            out.push(SharedFix::JarPatch(p));
        }
    }
    out
}

/// Changes that only let the mod load on another build (its version range).
fn only_for_loading(changes: &[String]) -> bool {
    changes.iter().all(|c| c.contains("blocked build"))
}

/// The mod as Steam installed it (not a copy in Zomboid/mods).
fn workshop_original<'a>(catalog: &'a ModCatalog, mod_id: &str) -> Option<&'a crate::catalog::CatalogMod> {
    catalog.mods.iter().find(|m| m.id == mod_id && m.source != ModSource::Local)
}

fn local_copy<'a>(catalog: &'a ModCatalog, mod_id: &str) -> Option<&'a crate::catalog::CatalogMod> {
    catalog.mods.iter().find(|m| m.id == mod_id && m.source == ModSource::Local)
}

/// Applies the fixes of a pack on this PC. Refused while the game runs (it holds the files).
pub fn apply(paths: &crate::vfs::StudioPaths, fixes: &[SharedFix]) -> Result<Vec<FixOutcome>, String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("Close Project Zomboid first: it holds the mods' files.".to_string());
    }
    let z = zomboid(&paths.user_zomboid_dir)?;
    let game = crate::load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir)
        .ok_or("The installed game version is unknown: start Project Zomboid once so Zomboid/version.txt exists.")?;
    let mut catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, Some(game));
    let active: Vec<String> = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    let mut out = Vec::new();
    for fix in fixes {
        let outcome = match fix {
            SharedFix::CompatibleCopy { mod_id, changes, .. } => apply_copy(paths, &z, &catalog, &active, game, mod_id, changes),
            SharedFix::JarPatch(p) => apply_patch(paths, &z, &catalog, &active, game, p),
        };
        out.push(outcome);
        // A copy made now changes what the next fix finds.
        catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, Some(game));
    }
    Ok(out)
}

fn outcome(mod_id: &str, kind: &str, status: &str, detail: impl Into<String>) -> FixOutcome {
    FixOutcome { mod_id: mod_id.to_string(), kind: kind.to_string(), status: status.to_string(), detail: detail.into() }
}

fn is_compat_copy(z: &Path, m: &crate::catalog::CatalogMod) -> bool {
    let folder = Path::new(&m.root_dir).file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default();
    matches!(origins::load(z).get(&folder).map(|r| &r.origin), Some(ModOrigin::Compat { .. }))
}

fn make_copy(paths: &crate::vfs::StudioPaths, catalog: &ModCatalog, active: &[String], game: u32, original: &crate::catalog::CatalogMod) -> Result<crate::compat::CompatResult, String> {
    let workshop_id = match &original.source {
        ModSource::Workshop { workshop_id } => Some(workshop_id.clone()),
        _ => None,
    };
    let index = crate::sandbox::requires::index_modules(paths, catalog, active);
    crate::compat::make_compatible_copy_with_index(Path::new(&original.root_dir), &paths.user_zomboid_dir, game, workshop_id, true, &index)
}

fn apply_copy(paths: &crate::vfs::StudioPaths, z: &Path, catalog: &ModCatalog, active: &[String], game: u32, mod_id: &str, changes: &[String]) -> FixOutcome {
    const KIND: &str = "compatible_copy";
    if local_copy(catalog, mod_id).is_some_and(|m| is_compat_copy(z, m)) {
        return outcome(mod_id, KIND, "already", "This PC already has a fixed copy of it.");
    }
    let Some(original) = workshop_original(catalog, mod_id) else {
        return outcome(mod_id, KIND, "skipped", "The mod is not installed: subscribe to it, then apply again.");
    };
    if !changes.is_empty() && only_for_loading(changes) && matches!(original.loadability, crate::catalog::Loadability::Loadable) {
        return outcome(mod_id, KIND, "already", "Your copy of the mod already loads on this build: no copy is needed.");
    }
    match make_copy(paths, catalog, active, game, original) {
        Ok(r) => outcome(mod_id, KIND, "applied", r.changes.join(" ")),
        Err(e) => outcome(mod_id, KIND, "failed", e),
    }
}

fn apply_patch(paths: &crate::vfs::StudioPaths, z: &Path, catalog: &ModCatalog, active: &[String], game: u32, patch: &JarPatch) -> FixOutcome {
    const KIND: &str = "jar_patch";
    let id = patch.mod_id.as_str();
    // The copy the game loads, when there is one, then the Workshop original.
    if let Err(e) = check_jar_name(&patch.jar) {
        return outcome(id, KIND, "failed", e);
    }
    if let Some(copy) = local_copy(catalog, id) {
        if resolve_jar(Path::new(&copy.root_dir), &patch.jar).is_ok_and(|jar| jar_has_patch(&jar, patch)) {
            let _ = remember(z, patch);
            return outcome(id, KIND, "already", "This PC already has this fix.");
        }
    }
    let Some(original) = workshop_original(catalog, id) else {
        return outcome(id, KIND, "skipped", "The mod is not installed: subscribe to it, then apply again.");
    };
    let source_jar = match resolve_jar(Path::new(&original.root_dir), &patch.jar) {
        Ok(p) => p,
        Err(e) => return outcome(id, KIND, "failed", e),
    };
    if !source_jar.is_file() {
        return outcome(id, KIND, "skipped", format!("The mod has no {} (it changed since the fix was made).", patch.jar));
    }
    if jar_has_patch(&source_jar, patch) {
        let _ = remember(z, patch);
        return outcome(id, KIND, "already", "This PC already has this fix.");
    }
    let Ok(bytes) = fs::read(&source_jar) else {
        return outcome(id, KIND, "failed", format!("Cannot read {}.", source_jar.display()));
    };
    if sha256_hex(&bytes) != patch.jar_sha256 {
        return outcome(id, KIND, "skipped", "Your copy of the mod is not the one the fix was made for (its author updated it since): it was left as it is.");
    }
    // The Workshop folder stays as Steam has it: the fix goes into a copy in Zomboid/mods.
    let copy = match make_copy(paths, catalog, active, game, original) {
        Ok(r) => r,
        Err(e) => return outcome(id, KIND, "failed", e),
    };
    let dest_root = PathBuf::from(&copy.destination);
    let in_mods = match (dest_root.canonicalize(), z.join("mods").canonicalize()) {
        (Ok(d), Ok(m)) => d.starts_with(&m) && !crate::platform::is_reparse_point(&dest_root),
        _ => false,
    };
    let target = match resolve_jar(&dest_root, &patch.jar) {
        Ok(p) if in_mods => Ok(p),
        Ok(_) => Err("The copy is not a folder of its own in Zomboid/mods: nothing was patched.".to_string()),
        Err(e) => Err(e),
    };
    if let Err(e) = target.and_then(|t| apply_jar_patch(&t, patch)) {
        let _ = crate::compat::remove_compatible_copy(&paths.user_zomboid_dir, &copy.folder);
        return outcome(id, KIND, "failed", e);
    }
    let mut changes: Vec<String> = copy.changes.into_iter().filter(|c| !c.starts_with("Nothing needed changing")).collect();
    changes.push(format!("{}{}: {}", JAR_MARK, patch.jar, patch.note));
    let workshop_id = match &original.source {
        ModSource::Workshop { workshop_id } => Some(workshop_id.clone()),
        _ => None,
    };
    let _ = origins::record(z, std::slice::from_ref(&copy.folder), &ModOrigin::Compat { workshop_id, source_dir: original.root_dir.clone(), changes });
    let _ = remember(z, patch);
    outcome(id, KIND, "applied", format!("{} patched in a copy in Zomboid/mods. ZombieBuddy will ask to approve the changed jar at the next start.", patch.jar))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jar_patches_kept_at_once_are_all_kept() {
        let z = std::env::temp_dir().join(format!("pzms-jar-race-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(&z).unwrap();
        let dir = z.clone();
        crate::file_lock::race::in_threads(4, 20, move |w, i| {
            let patch = JarPatch { mod_id: format!("Mod{}_{}", w, i), workshop_id: None, jar: "42/media/java/x.jar".into(), jar_sha256: String::new(), note: String::new(), entries: vec![] };
            remember(&dir, &patch).unwrap();
        });
        assert_eq!(load_registry(&z).len(), 80);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn patch_data_that_is_not_plain_hex_is_refused_without_a_panic() {
        assert_eq!(unhex("0aff"), Ok(vec![0x0a, 0xff]));
        assert!(unhex("aéa").is_err());
        assert!(unhex("0g").is_err());
        assert!(unhex("abc").is_err());
    }

    #[test]
    fn edits_turn_before_into_after_and_carry_only_new_bytes() {
        let before = b"Hello brave new world, hello again".to_vec();
        let after = b"Hello new world!, HELLO again and more".to_vec();
        let edits = diff_bytes(&before, &after);
        assert_eq!(apply_edits(&before, &edits).unwrap(), after);
        let carried: usize = edits.iter().map(|e| e.insert.len() / 2).sum();
        assert!(carried < after.len(), "{:?}", edits);
    }

    #[test]
    fn a_patch_does_not_fit_a_shorter_file() {
        let edits = vec![ByteEdit { at: 10, remove: 4, insert: "00".into() }];
        assert!(apply_edits(b"short", &edits).is_err());
    }

    fn jar(path: &Path, files: &[(&str, &[u8])]) {
        let mut zip = zip::ZipWriter::new(fs::File::create(path).unwrap());
        for (name, data) in files {
            zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
            zip.write_all(data).unwrap();
        }
        zip.finish().unwrap();
    }

    #[test]
    fn a_jar_patch_applies_only_to_the_jar_it_was_made_for() {
        let dir = std::env::temp_dir().join(format!("pzms-shared-fixes-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let (orig, fixed, target, other) = (dir.join("o.jar"), dir.join("f.jar"), dir.join("t.jar"), dir.join("x.jar"));
        jar(&orig, &[("a/A.class", b"\xca\xfe\xba\xbe original code here"), ("a/B.class", b"untouched")]);
        jar(&fixed, &[("a/A.class", b"\xca\xfe\xba\xbe patched code here!"), ("a/B.class", b"untouched")]);
        let patch = make_jar_patch("M", None, "42/media/java/m.jar", &orig, &fixed, "test").unwrap();
        assert_eq!(patch.entries.len(), 1);
        // The recipe has no copy of the author's file, only what changed.
        assert!(!serde_json::to_string(&patch).unwrap().contains(&hex(b"original code")));

        fs::copy(&orig, &target).unwrap();
        apply_jar_patch(&target, &patch).unwrap();
        assert!(jar_has_patch(&target, &patch));
        let read = read_jar(&target).unwrap();
        assert_eq!(read.iter().find(|e| e.name == "a/B.class").unwrap().data, b"untouched");

        jar(&other, &[("a/A.class", b"\xca\xfe\xba\xbe updated by author"), ("a/B.class", b"untouched")]);
        assert!(apply_jar_patch(&other, &patch).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn hostile_edits_do_not_panic() {
        let edits = vec![ByteEdit { at: usize::MAX - 1, remove: 3, insert: "00".into() }];
        assert!(apply_edits(b"0123456789", &edits).is_err());
        let edits = vec![ByteEdit { at: 4, remove: 1, insert: "00".into() }, ByteEdit { at: 2, remove: 1, insert: "".into() }];
        assert!(apply_edits(b"0123456789", &edits).is_err());
    }

    #[test]
    fn a_pack_cannot_name_a_jar_outside_the_mod_folder() {
        let dir = std::env::temp_dir().join(format!("pzms-shared-fixes-hostile-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let (root, outside) = (dir.join("mod"), dir.join("outside"));
        fs::create_dir_all(root.join("42/media/java")).unwrap();
        fs::create_dir_all(&outside).unwrap();
        fs::write(outside.join("game.jar"), b"x").unwrap();
        for bad in [
            "C:\\Program Files\\ProjectZomboid\\projectzomboid.jar",
            "C:projectzomboid.jar",
            "/etc/x.jar",
            "\\\\server\\share\\x.jar",
            "../outside/game.jar",
            "42/../../outside/game.jar",
            "42\\..\\..\\outside\\game.jar",
            "42/media/java/run.bat",
            "",
        ] {
            assert!(resolve_jar(&root, bad).is_err(), "{}", bad);
        }
        assert_eq!(resolve_jar(&root, "42/media/java/m.jar").unwrap(), root.join("42/media/java/m.jar"));
        // A link inside the mod folder that leads out is refused too.
        if crate::platform::link_dir(&root.join("42/link"), &outside).is_ok() {
            assert!(resolve_jar(&root, "42/link/game.jar").is_err());
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_registry_that_does_not_read_is_never_written_over() {
        let dir = std::env::temp_dir().join(format!("pzms-shared-fixes-reg-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(REGISTRY_FILE), "[ { broken").unwrap();
        let patch = JarPatch { mod_id: "M".into(), workshop_id: None, jar: "m.jar".into(), jar_sha256: "0".into(), note: String::new(), entries: Vec::new() };
        assert!(remember(&dir, &patch).is_err());
        assert_eq!(fs::read_to_string(dir.join(REGISTRY_FILE)).unwrap(), "[ { broken");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_fix_travels_as_tagged_json() {
        let fix = SharedFix::CompatibleCopy { mod_id: "M".into(), workshop_id: Some("1".into()), changes: vec!["x".into()] };
        let text = serde_json::to_string(&fix).unwrap();
        assert!(text.contains("\"kind\":\"compatible_copy\""), "{}", text);
        assert_eq!(serde_json::from_str::<SharedFix>(&text).unwrap(), fix);
    }
}
