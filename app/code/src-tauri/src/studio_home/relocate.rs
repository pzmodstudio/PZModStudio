use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use super::layout::{Layout, LeftPart};
use super::moving::{transient, JFile, Pairs, PlanItem, StayItem};
use super::renaming::same_volume;
use crate::snapshots::place::{hash_file, normalized};

pub const MARGIN: u64 = 512 * 1024 * 1024;

#[derive(Debug, Clone, Default)]
pub struct Walk {
    pub renames: Vec<(PathBuf, PathBuf, u64, u64)>,
    pub copies: Pairs,
    pub already: Vec<JFile>,
    pub conflicts: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct BackPlan {
    pub kind: String,
    pub from_home: String,
    pub to: String,
    pub items: Vec<PlanItem>,
    pub bytes: u64,
    pub files: u64,
    pub copy_bytes: u64,
    pub same_drive: bool,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub problem: Option<String>,
    pub stays: Vec<StayItem>,
    pub left_behind: Vec<LeftPart>,
    pub conflicts: Vec<String>,
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

fn hot(p: &Path) -> bool {
    transient(p) || p.file_name().is_some_and(|n| n == "logs")
}

fn skip(p: &Path) -> bool {
    let n = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    n.ends_with(".tmp") || n.ends_with(".part") || n == "versions_moving.lock" || n == "PZModStudio_VersionsMoving.lock" || (n == "lock" && p.parent().is_some_and(|d| d.ends_with("versions")))
}

fn is_link(p: &Path) -> bool {
    fs::symlink_metadata(p).is_ok_and(|m| m.file_type().is_symlink() || crate::vfs::is_reparse_point(&m))
}

fn files(root: &Path) -> Vec<(PathBuf, u64)> {
    walkdir::WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file() && !skip(e.path()))
        .map(|e| (e.path().to_path_buf(), e.metadata().map(|m| m.len()).unwrap_or(0)))
        .collect()
}

fn has_hot(dir: &Path) -> bool {
    walkdir::WalkDir::new(dir).follow_links(false).into_iter().flatten().any(|e| hot(e.path()) || skip(e.path()))
}

pub fn walk(from: &Path, to: &Path, w: &mut Walk) {
    let Ok(m) = fs::symlink_metadata(from) else { return };
    if is_link(from) || skip(from) {
        return;
    }
    if m.is_file() {
        if to.exists() {
            let hash = hash_file(from).unwrap_or_default();
            if to.is_file() && !hash.is_empty() && hash_file(to).is_ok_and(|h| h == hash) {
                w.already.push(JFile { from: s(from), to: s(to), hash: hash.clone(), dest_hash: hash, size: m.len() });
            } else {
                w.conflicts.push(s(to));
            }
        } else if !hot(from) && same_volume(from, to) {
            w.renames.push((from.to_path_buf(), to.to_path_buf(), m.len(), 1));
        } else {
            w.copies.push((from.to_path_buf(), to.to_path_buf(), m.len()));
        }
        return;
    }
    if to.exists() && !to.is_dir() {
        w.conflicts.push(s(to));
    } else if to.is_dir() || (same_volume(from, to) && has_hot(from)) {
        for e in fs::read_dir(from).into_iter().flatten().flatten() {
            walk(&e.path(), &to.join(e.file_name()), w);
        }
    } else if same_volume(from, to) {
        let f = files(from);
        w.renames.push((from.to_path_buf(), to.to_path_buf(), f.iter().map(|x| x.1).sum(), f.len() as u64));
    } else {
        for (file, size) in files(from) {
            if let Ok(rel) = file.strip_prefix(from) {
                w.copies.push((file.clone(), to.join(rel), size));
            }
        }
    }
}

fn drive(p: &Path) -> String {
    let probe = p.ancestors().find(|a| a.exists()).unwrap_or(p);
    crate::disk_usage::disk_name(&normalized(probe))
}

pub type Space<'a> = &'a dyn Fn(&Path) -> Option<(u64, u64)>;

pub fn plan(l: &Layout, problem: Option<String>, space: Space) -> (BackPlan, Walk) {
    let mut all = Walk::default();
    let mut items: BTreeMap<(String, Option<String>), PlanItem> = BTreeMap::new();
    let mut need: BTreeMap<String, (u64, PathBuf)> = BTreeMap::new();
    for u in &l.units {
        let mut w = Walk::default();
        walk(&u.from, &u.to, &mut w);
        let bytes: u64 = w.renames.iter().map(|r| r.2).chain(w.copies.iter().map(|c| c.2)).chain(w.already.iter().map(|a| a.size)).sum();
        let count: u64 = w.renames.iter().map(|r| r.3).sum::<u64>() + (w.copies.len() + w.already.len()) as u64;
        for c in &w.copies {
            let e = need.entry(drive(&c.1)).or_insert((0, c.1.clone()));
            e.0 += c.2;
        }
        let key = (u.group.clone(), u.zomboid.as_deref().map(s));
        let item = items.entry(key.clone()).or_insert_with(|| PlanItem { group: key.0.clone(), zomboid: key.1.clone(), from: Vec::new(), to: s(u.to.parent().unwrap_or(&u.to)), bytes: 0, files: 0, later: false });
        item.bytes += bytes;
        item.files += count;
        item.from.push(s(&u.from));
        all.renames.extend(w.renames);
        all.copies.extend(w.copies);
        all.already.extend(w.already);
        all.conflicts.extend(w.conflicts);
    }
    let mut items: Vec<PlanItem> = items.into_values().collect();
    if let Some((from, to)) = &l.webview {
        let (bytes, files) = crate::disk_usage::size_of(from);
        items.push(PlanItem { group: "webview".into(), zomboid: None, from: vec![s(from)], to: s(to), bytes, files, later: true });
    }
    let probe = l.to.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| l.to.clone());
    let main = space(&probe);
    let mut p = BackPlan {
        kind: l.kind.clone(),
        from_home: s(&l.from_home),
        to: s(&l.to),
        bytes: items.iter().map(|i| i.bytes).sum(),
        files: items.iter().map(|i| i.files).sum(),
        items,
        copy_bytes: all.copies.iter().map(|c| c.2).sum(),
        same_drive: drive(&l.from_home).eq_ignore_ascii_case(&drive(&l.to)) && same_volume(&l.from_home, &l.to),
        drive: drive(&l.to),
        free_bytes: main.map(|x| x.0),
        total_bytes: main.map(|x| x.1),
        problem,
        stays: l.stays.clone(),
        left_behind: l.left.clone(),
        conflicts: all.conflicts.clone(),
    };
    if p.problem.is_none() && !p.conflicts.is_empty() {
        p.problem = Some(format!("occupied: {} files are already in the new places with other content, like {}. Move them away first.", p.conflicts.len(), p.conflicts[0]));
    }
    if p.problem.is_none() {
        for (d, (bytes, at)) in &need {
            let probe = at.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| at.clone());
            if let Some((free, _)) = space(&probe).filter(|x| x.0 < bytes + MARGIN) {
                p.problem = Some(format!("no_room: {} has {} MB free; {} MB must be copied there.", d, free >> 20, bytes >> 20));
                break;
            }
        }
    }
    (p, all)
}
