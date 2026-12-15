//! What the game's own code changed between two archived builds (game_archive's zips): files
//! added, removed and changed, and in a changed Lua file the functions added, removed and
//! changed. Functions are found by their `function A.b:c(` / `A.b = function(` lines: approximate.

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::hash::{Hash, Hasher};
use std::io::Read;
use std::path::Path;

/// Each list is cut here; the counts stay whole.
const KEEP: usize = 300;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct FileChange {
    pub path: String,
    pub added: Vec<String>,
    pub removed: Vec<String>,
    pub changed: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct CodeDiff {
    pub from: String,
    pub to: String,
    pub files_added: Vec<String>,
    pub files_removed: Vec<String>,
    pub files_changed: Vec<FileChange>,
    pub counts: DiffCounts,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct DiffCounts {
    pub files_added: usize,
    pub files_removed: usize,
    pub files_changed: usize,
    pub functions_removed: usize,
    pub functions_changed: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModCopy {
    pub mod_id: String,
    pub file: String,
    /// "removed" or "changed": what the game did to its own file.
    pub change: String,
}

struct Entry {
    crc: u32,
    text: Option<String>,
}

fn read_zip(zip: &Path) -> Result<BTreeMap<String, Entry>, String> {
    let file = std::fs::File::open(zip).map_err(|e| format!("Cannot open {}: {}", zip.display(), e))?;
    let mut archive = zip::ZipArchive::new(std::io::BufReader::new(file)).map_err(|e| e.to_string())?;
    let mut out = BTreeMap::new();
    crate::jobs::totals(0, archive.len() as u64);
    for i in 0..archive.len() {
        crate::jobs::tick(0, 1);
        if crate::jobs::stop_asked() {
            return Err("cancelled".into());
        }
        let mut f = archive.by_index(i).map_err(|e| e.to_string())?;
        if f.is_dir() {
            continue;
        }
        let name = f.name().to_string();
        let crc = f.crc32();
        let text = if name.ends_with(".lua") {
            let mut bytes = Vec::new();
            f.read_to_end(&mut bytes).map_err(|e| e.to_string())?;
            Some(String::from_utf8_lossy(&bytes).into_owned())
        } else {
            None
        };
        out.insert(name, Entry { crc, text });
    }
    Ok(out)
}

fn header(line: &str) -> Option<String> {
    let l = line.trim_start();
    let l = l.strip_prefix("local ").unwrap_or(l).trim_start();
    if let Some(rest) = l.strip_prefix("function ") {
        let name: String = rest.trim_start().chars().take_while(|c| c.is_alphanumeric() || matches!(c, '_' | '.' | ':')).collect();
        return (!name.is_empty()).then_some(name);
    }
    let (left, right) = l.split_once('=')?;
    let name = left.trim();
    let is_name = !name.is_empty() && name.chars().all(|c| c.is_alphanumeric() || matches!(c, '_' | '.' | ':'));
    (is_name && right.trim_start().starts_with("function")).then(|| name.to_string())
}

/// Function name -> a hash of its lines (up to the next function).
pub fn functions(text: &str) -> BTreeMap<String, u64> {
    let mut out = BTreeMap::new();
    let mut current: Option<(String, std::collections::hash_map::DefaultHasher)> = None;
    for line in text.lines() {
        if let Some(name) = header(line) {
            if let Some((n, h)) = current.take() {
                out.insert(n, h.finish());
            }
            current = Some((name, Default::default()));
        }
        if let Some((_, h)) = current.as_mut() {
            line.trim().hash(h);
        }
    }
    if let Some((n, h)) = current {
        out.insert(n, h.finish());
    }
    out
}

fn cut<T>(mut v: Vec<T>) -> Vec<T> {
    v.truncate(KEEP);
    v
}

fn compare(from: &str, to: &str, old: &BTreeMap<String, Entry>, new: &BTreeMap<String, Entry>) -> CodeDiff {
    let added: Vec<String> = new.keys().filter(|k| !old.contains_key(*k)).cloned().collect();
    let removed: Vec<String> = old.keys().filter(|k| !new.contains_key(*k)).cloned().collect();
    let mut changed = Vec::new();
    let (mut f_removed, mut f_changed) = (0, 0);
    crate::jobs::totals(0, old.len() as u64);
    for (path, a) in old {
        crate::jobs::tick(0, 1);
        let Some(b) = new.get(path) else { continue };
        if a.crc == b.crc {
            continue;
        }
        let mut c = FileChange { path: path.clone(), ..Default::default() };
        if let (Some(ta), Some(tb)) = (&a.text, &b.text) {
            let (fa, fb) = (functions(ta), functions(tb));
            let names: BTreeSet<&String> = fa.keys().chain(fb.keys()).collect();
            for n in names {
                match (fa.get(n), fb.get(n)) {
                    (Some(_), None) => c.removed.push(n.clone()),
                    (None, Some(_)) => c.added.push(n.clone()),
                    (Some(x), Some(y)) if x != y => c.changed.push(n.clone()),
                    _ => {}
                }
            }
        }
        f_removed += c.removed.len();
        f_changed += c.changed.len();
        changed.push(c);
    }
    // Files that lost functions first: those are what a mod calling them trips over.
    changed.sort_by(|a, b| b.removed.len().cmp(&a.removed.len()).then(a.path.cmp(&b.path)));
    CodeDiff {
        from: from.into(),
        to: to.into(),
        counts: DiffCounts { files_added: added.len(), files_removed: removed.len(), files_changed: changed.len(), functions_removed: f_removed, functions_changed: f_changed },
        files_added: cut(added),
        files_removed: cut(removed),
        files_changed: cut(changed),
    }
}

/// The two kept builds compared (`from` -> `to`, folder names of the archive).
pub fn diff_builds(zomboid: &Path, from: &str, to: &str) -> Result<CodeDiff, String> {
    let root = crate::game_archive::archive_root(zomboid);
    crate::jobs::phase(1, "read_old");
    let old = read_zip(&root.join(from).join("game.zip"))?;
    crate::jobs::phase(2, "read_new");
    let new = read_zip(&root.join(to).join("game.zip"))?;
    crate::jobs::phase(3, "compare");
    Ok(compare(from, to, &old, &new))
}

/// Active mods that ship a copy of a game file the update removed or changed (`media/lua/...`).
pub fn mod_copies(diff: &CodeDiff, mods: &[(String, std::path::PathBuf)], game: Option<u32>) -> Vec<ModCopy> {
    let mut out = Vec::new();
    let lua = |p: &str| p.starts_with("media/lua/");
    let touched = diff.files_removed.iter().filter(|p| lua(p)).map(|p| (p, "removed")).chain(diff.files_changed.iter().map(|c| &c.path).filter(|p| lua(p)).map(|p| (p, "changed")));
    for (path, change) in touched {
        for (id, root) in mods {
            let has = crate::load_order::mod_info::media_layers_for_build(root, game).iter().any(|d| d.join(path).is_file());
            if has {
                out.push(ModCopy { mod_id: id.clone(), file: path.clone(), change: change.into() });
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn zip_at(dir: &Path, files: &[(&str, &str)]) {
        std::fs::create_dir_all(dir).unwrap();
        let mut z = zip::ZipWriter::new(std::fs::File::create(dir.join("game.zip")).unwrap());
        for (name, text) in files {
            z.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(text.as_bytes()).unwrap();
        }
        z.finish().unwrap();
    }

    #[test]
    fn functions_are_found_in_both_ways_of_writing_them() {
        let f = functions("local function a() end\nfunction ISButton:new(x)\n return x\nend\nISButton.render = function(self) end\nlocal x = 1\n");
        assert_eq!(f.keys().cloned().collect::<Vec<_>>(), ["ISButton.render", "ISButton:new", "a"]);
    }

    #[test]
    fn two_archived_builds_are_compared_file_by_file_and_function_by_function() {
        let t = std::env::temp_dir().join(format!("pzms_code_diff_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&t);
        let root = crate::game_archive::archive_root(&t);
        let ui = "media/lua/client/ISUI/ISButton.lua";
        zip_at(&root.join("42.23.1"), &[
            (ui, "function ISButton:new()\n return 1\nend\nfunction ISButton:old()\nend\nfunction ISButton:same()\n return 0\nend\n"),
            ("media/lua/shared/Gone.lua", "function Gone() end"),
            ("media/scripts/items.txt", "module Base {}"),
        ]);
        zip_at(&root.join("42.24.0"), &[
            (ui, "function ISButton:new()\n return 2\nend\nfunction ISButton:same()\n return 0\nend\nfunction ISButton:fresh()\nend\n"),
            ("media/lua/shared/New.lua", "function New() end"),
            ("media/scripts/items.txt", "module Base {}"),
        ]);
        let d = diff_builds(&t, "42.23.1", "42.24.0").unwrap();
        assert_eq!(d.files_added, ["media/lua/shared/New.lua"]);
        assert_eq!(d.files_removed, ["media/lua/shared/Gone.lua"]);
        assert_eq!(d.files_changed.len(), 1, "the scripts file did not change");
        let c = &d.files_changed[0];
        assert_eq!((c.path.as_str(), c.added.clone(), c.removed.clone(), c.changed.clone()), (ui, vec!["ISButton:fresh".to_string()], vec!["ISButton:old".to_string()], vec!["ISButton:new".to_string()]));
        assert_eq!((d.counts.functions_removed, d.counts.functions_changed), (1, 1));

        // A mod with its own copy of the changed file is named.
        let m = t.join("mods/Tweak/42");
        std::fs::create_dir_all(m.join("media/lua/client/ISUI")).unwrap();
        std::fs::write(m.join("mod.info"), "id=Tweak\n").unwrap();
        std::fs::write(m.join(ui), "x").unwrap();
        let copies = mod_copies(&d, &[("Tweak".into(), t.join("mods/Tweak"))], Some(42_024));
        assert_eq!(copies, vec![ModCopy { mod_id: "Tweak".into(), file: ui.into(), change: "changed".into() }]);
        assert!(diff_builds(&t, "42.22", "42.24.0").is_err());
        let _ = std::fs::remove_dir_all(&t);
    }
}
