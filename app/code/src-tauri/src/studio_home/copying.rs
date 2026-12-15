use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use super::moving::{now, transient, JFile, Journal, Pairs, Tidied, STOPPED};
use crate::snapshots::place::{copy_hashed, copy_hashed_with, hash_file};

pub type Save<'a> = &'a dyn Fn(&Journal) -> Result<(), String>;

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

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
    if p.readonly() && !m.file_type().is_symlink() {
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
    let mut out = Tidied { left: super::renaming::back_again(j), ..Default::default() };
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
        if super::moving::read_journal(old).is_some_and(|o| o.phase == "done") {
            let _ = fs::remove_file(super::moving::journal_path(old));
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
