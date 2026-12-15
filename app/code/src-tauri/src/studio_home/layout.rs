use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

use super::moving::{self, StayItem};
use super::{legacy_join, parts, zomboid_key, zomboid_rel, FALLBACK_FILE, FOLDER_RECORD, ZOMBOID_ITEMS};

pub const STANDARD_JOURNAL: &str = "standard-journal.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LeftPart {
    pub key: String,
    pub path: String,
    pub zomboid: Option<String>,
    pub bytes: u64,
    pub why: String,
}

#[derive(Debug, Clone, Default)]
pub struct Unit {
    pub from: PathBuf,
    pub to: PathBuf,
    pub group: String,
    pub zomboid: Option<PathBuf>,
}

#[derive(Debug, Clone, Default)]
pub struct Layout {
    pub kind: String,
    pub from_home: PathBuf,
    pub to: PathBuf,
    pub units: Vec<Unit>,
    pub stays: Vec<StayItem>,
    pub left: Vec<LeftPart>,
    pub webview: Option<(PathBuf, PathBuf)>,
    pub repoint: Vec<(PathBuf, PathBuf, Vec<PathBuf>)>,
    pub parts: Vec<PathBuf>,
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

fn entries(dir: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path()).collect();
    out.sort();
    out
}

fn name(p: &Path) -> String {
    p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()
}

fn stay(out: &mut Vec<StayItem>, what: &str, p: &Path, why: &str) {
    out.push(StayItem { what: what.into(), path: s(p), why: why.into() });
}

pub fn record_zomboid(part: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(part.join(FOLDER_RECORD)).ok()?;
    let v: serde_json::Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    v.get("zomboid").and_then(|z| z.as_str()).filter(|z| !z.trim().is_empty()).map(PathBuf::from)
}

pub fn folder_layout(a: &Path, b: &Path) -> Layout {
    let mut l = Layout { kind: "folder".into(), from_home: a.to_path_buf(), to: b.to_path_buf(), ..Default::default() };
    for e in entries(a) {
        let n = name(&e);
        match n.as_str() {
            moving::JOURNAL => {}
            "webview" => l.webview = Some((e.join("EBWebView"), b.join("webview").join("EBWebView"))).filter(|w| w.0.is_dir()),
            "data" => stay(&mut l.stays, "data", &e, "data_folder"),
            "game" => stay(&mut l.stays, "game", &e, "bridge"),
            "settings" | "zomboid" => {
                for c in entries(&e) {
                    let z = if n == "zomboid" { record_zomboid(&c) } else { None };
                    l.units.push(Unit { to: b.join(&n).join(name(&c)), from: c, group: n.clone(), zomboid: z });
                }
            }
            _ => l.units.push(Unit { from: e.clone(), to: b.join(&n), group: n.clone(), zomboid: None }),
        }
    }
    let dirs: Vec<PathBuf> = ["settings", "zomboid", "media"].iter().map(|d| b.join(d)).collect();
    for sub in ["settings", "zomboid", "media"] {
        l.repoint.push((a.join(sub), b.join(sub), dirs.clone()));
    }
    l
}

fn legacy_of(rel: &str) -> Option<String> {
    let p = parts(rel);
    let mut best: Option<(usize, &str)> = None;
    for (legacy, to) in ZOMBOID_ITEMS {
        let t = parts(to);
        if !to.is_empty() && t.len() <= p.len() && t.iter().zip(&p).all(|(a, b)| a == b) && best.is_none_or(|(n, _)| t.len() > n) {
            best = Some((t.len(), legacy));
        }
    }
    let (n, legacy) = best?;
    let out = parts(legacy).into_iter().chain(p[n..].iter().copied()).collect::<Vec<_>>().join("/");
    let back = zomboid_rel(&out)?;
    let back: Vec<String> = back.components().map(|c| c.as_os_str().to_string_lossy().to_string()).collect();
    (back.iter().map(String::as_str).eq(p.iter().copied())).then_some(out)
}

fn deeper(rel: &str) -> bool {
    let p = parts(rel);
    ZOMBOID_ITEMS.iter().any(|(_, to)| {
        let t = parts(to);
        t.len() > p.len() && t.iter().zip(&p).all(|(a, b)| a == b)
    })
}

fn group_of(rel: &str) -> String {
    let g = parts(rel).first().map(|g| g.to_string()).unwrap_or_default();
    if g.contains('.') {
        "versions".into()
    } else {
        g
    }
}

fn part_units(part: &Path, z: &Path, rel: &str, l: &mut Layout) {
    for e in entries(&if rel.is_empty() { part.to_path_buf() } else { part.join(rel) }) {
        let r = if rel.is_empty() { name(&e) } else { format!("{}/{}", rel, name(&e)) };
        if r == FOLDER_RECORD {
            continue;
        }
        match legacy_of(&r).filter(|_| !deeper(&r)) {
            Some(legacy) => l.units.push(Unit { from: e.clone(), to: legacy_join(z, &legacy), group: group_of(&r), zomboid: Some(z.to_path_buf()) }),
            None if e.is_dir() && !moving::skipped(&r) => part_units(part, z, &r, l),
            None => stay(&mut l.stays, &r, &e, "unknown"),
        }
    }
}

fn has_data(dir: &Path) -> bool {
    entries(dir).iter().any(|e| name(e) != FOLDER_RECORD && (!e.is_dir() || has_data(e)))
}

pub fn standard_layout(home: &Path, config: &Path, local: Option<&Path>) -> Layout {
    let mut l = Layout { kind: "standard".into(), from_home: home.to_path_buf(), to: config.to_path_buf(), ..Default::default() };
    let settings = home.join("settings");
    for e in entries(&settings) {
        let n = name(&e);
        if n != FALLBACK_FILE && n != STANDARD_JOURNAL {
            l.units.push(Unit { from: e.clone(), to: config.join(&n), group: "settings".into(), zomboid: None });
        }
    }
    for e in entries(home) {
        match name(&e).as_str() {
            "settings" | "zomboid" | moving::JOURNAL => {}
            "media" if moving::media_is_default(&settings) => {
                l.units.push(Unit { from: e.clone(), to: config.join("media"), group: "media".into(), zomboid: None });
                l.repoint.push((e.clone(), config.join("media"), vec![config.to_path_buf()]));
            }
            "webview" => l.webview = local.map(|d| (e.join("EBWebView"), d.join("EBWebView"))).filter(|w| w.0.is_dir()),
            "data" => stay(&mut l.stays, "data", &e, "data_folder"),
            "game" => stay(&mut l.stays, "game", &e, "bridge"),
            n => stay(&mut l.stays, n, &e, "unknown"),
        }
    }
    for part in entries(&home.join("zomboid")) {
        let key = name(&part);
        if !part.is_dir() || !has_data(&part) {
            continue;
        }
        let z = record_zomboid(&part);
        let why = match &z {
            None => "no_record",
            Some(z) if !z.is_dir() => "missing",
            Some(z) if zomboid_key(z) != key => "other_key",
            _ => "",
        };
        if !why.is_empty() {
            let bytes = crate::disk_usage::size_of(&part).0;
            l.left.push(LeftPart { key, path: s(&part), zomboid: z.as_deref().map(s), bytes, why: why.into() });
            continue;
        }
        let z = z.unwrap_or_default();
        part_units(&part, &z, "", &mut l);
        let store = part.join("versions");
        l.repoint.push((store, z.join(crate::snapshots::store::STORE_DIR), vec![config.to_path_buf(), z.clone()]));
        l.parts.push(part);
    }
    l
}
