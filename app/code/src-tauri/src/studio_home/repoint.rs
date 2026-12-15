use std::fs;
use std::path::{Path, PathBuf};

const LIMIT: u64 = 32 * 1024 * 1024;

const SKIP: &[&str] = &[
    "backups",
    "game-archive",
    "logs",
    "cache",
    "blobs",
    "webview",
    "PZModStudio_Backups",
    "PZModStudio_SaveBackups",
    "PZModStudio_GameArchive",
    "PZModStudio_Logs",
    "PZModStudio_Cache",
    "PZModStudio_ProfileSaves",
    "PZModStudio_Bin",
    "PZModStudio_Staging",
    "PZModStudio_Snapshots",
];

fn text_key(s: &str) -> String {
    let t = s.replace('/', "\\");
    let t = t.trim_end_matches('\\');
    if cfg!(windows) {
        t.to_lowercase()
    } else {
        t.to_string()
    }
}

pub fn rebase(s: &str, old: &str, new: &str) -> Option<String> {
    let old = old.trim_end_matches(['\\', '/']);
    let new = new.trim_end_matches(['\\', '/']);
    if old.is_empty() || text_key(old) == text_key(new) {
        return None;
    }
    let head = s.get(..old.len())?;
    if text_key(head) != text_key(old) {
        return None;
    }
    let rest = &s[old.len()..];
    if !(rest.is_empty() || rest.starts_with(['\\', '/'])) {
        return None;
    }
    let nk = text_key(new);
    let sk = text_key(s);
    if new.len() > old.len() && (sk == nk || sk.starts_with(&format!("{}\\", nk))) {
        return None;
    }
    Some(format!("{}{}", new, rest))
}

fn walk_value(v: &mut serde_json::Value, old: &str, new: &str) -> usize {
    match v {
        serde_json::Value::String(st) => match rebase(st, old, new) {
            Some(n) => {
                *st = n;
                1
            }
            None => 0,
        },
        serde_json::Value::Array(a) => a.iter_mut().map(|x| walk_value(x, old, new)).sum(),
        serde_json::Value::Object(o) => o.values_mut().map(|x| walk_value(x, old, new)).sum(),
        _ => 0,
    }
}

pub fn repoint_json(file: &Path, old: &str, new: &str) -> usize {
    if fs::metadata(file).map(|m| m.len() > LIMIT).unwrap_or(true) {
        return 0;
    }
    let Ok(text) = fs::read_to_string(file) else { return 0 };
    let Ok(mut v) = serde_json::from_str::<serde_json::Value>(text.trim_start_matches('\u{feff}')) else { return 0 };
    let n = walk_value(&mut v, old, new);
    if n == 0 {
        return 0;
    }
    let Ok(out) = serde_json::to_string_pretty(&v) else { return 0 };
    match crate::load_order::ini_parser::atomic_write(file, out) {
        Ok(()) => n,
        Err(e) => {
            crate::diagnostics::log("WARN", &format!("Zomboid folder moved: cannot rewrite {}: {}", file.display(), e));
            0
        }
    }
}

fn is_link(p: &Path) -> bool {
    fs::symlink_metadata(p).map(|m| m.file_type().is_symlink() || crate::vfs::is_reparse_point(&m)).unwrap_or(true)
}

fn walk_dir(dir: &Path, old: &str, new: &str, depth: usize) -> usize {
    let Ok(entries) = fs::read_dir(dir) else { return 0 };
    let mut n = 0;
    for e in entries.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if is_link(&p) {
            continue;
        }
        if p.is_dir() {
            if depth > 0 && !SKIP.contains(&name.as_str()) {
                n += walk_dir(&p, old, new, depth - 1);
            }
        } else if name.to_lowercase().ends_with(".json") {
            n += repoint_json(&p, old, new);
        }
    }
    n
}

pub fn repoint_tree(dir: &Path, old: &str, new: &str) -> usize {
    walk_dir(dir, old, new, 12)
}

pub fn repoint_zomboid(z: &Path, old: &str, new: &str) -> usize {
    let Ok(entries) = fs::read_dir(z) else { return 0 };
    let mut n = 0;
    for e in entries.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if !(name.starts_with("PZModStudio_") || name == "pz_server_state.json") || is_link(&p) {
            continue;
        }
        if p.is_dir() {
            if !SKIP.contains(&name.as_str()) {
                n += walk_dir(&p, old, new, 12);
            }
        } else if name.to_lowercase().ends_with(".json") {
            n += repoint_json(&p, old, new);
        }
    }
    n
}

pub fn versions_root(place_file: &Path) -> Option<PathBuf> {
    let v: serde_json::Value = serde_json::from_str(&fs::read_to_string(place_file).ok()?).ok()?;
    let d = v.get("dir")?.as_str()?.trim();
    (!d.is_empty()).then(|| PathBuf::from(d))
}

pub fn repoint_all(ctx: &super::adopt::Ctx, z: &Path, old: &str, new: &str) -> usize {
    let mut n = 0;
    let place = super::zfile_in(ctx.home.as_deref(), z, "PZModStudio_VersionsFolder.json");
    match &ctx.home {
        Some(h) => {
            n += repoint_tree(&super::zomboid_part(h, z), old, new);
            n += repoint_tree(&h.join("settings"), old, new);
        }
        None => {
            if let Some(c) = &ctx.config_dir {
                n += repoint_tree(c, old, new);
            }
        }
    }
    n += repoint_zomboid(z, old, new);
    if let Some(root) = versions_root(&place).filter(|r| r.is_dir()) {
        n += repoint_tree(&root, old, new);
    }
    if let Some(m) = &ctx.media {
        n += repoint_json(&m.join(crate::media::MANIFEST), old, new);
    }
    n
}
