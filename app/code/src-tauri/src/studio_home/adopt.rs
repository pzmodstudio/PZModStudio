use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use super::repoint;
use super::{folder_key_text, zomboid_key, zomboid_part, FOLDER_RECORD};

pub const LEGACY_RECORD: &str = "PZModStudio_Folder.json";

#[derive(Debug, Clone, Default)]
pub struct Ctx {
    pub home: Option<PathBuf>,
    pub config_dir: Option<PathBuf>,
    pub media: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Adoption {
    pub zomboid: String,
    pub from: String,
    pub to: String,
    pub records: usize,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Candidate {
    pub key: String,
    pub was: String,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Ambiguous {
    pub zomboid: String,
    pub candidates: Vec<Candidate>,
}

#[derive(Debug, Clone, Serialize, Default, PartialEq)]
pub struct Report {
    pub adopted: Vec<Adoption>,
    pub ambiguous: Vec<Ambiguous>,
}

static ADOPTED: Mutex<Vec<Adoption>> = Mutex::new(Vec::new());

#[derive(Debug, Clone, Default)]
struct Record {
    zomboid: Option<String>,
    resolved: Option<String>,
}

fn read_record(file: &Path) -> Option<Record> {
    let v: serde_json::Value = serde_json::from_str(fs::read_to_string(file).ok()?.trim_start_matches('\u{feff}')).ok()?;
    let get = |k: &str| v.get(k).and_then(|x| x.as_str()).filter(|x| !x.trim().is_empty()).map(str::to_string);
    Some(Record { zomboid: get("zomboid"), resolved: get("resolved") })
}

pub fn resolved_text(z: &Path) -> String {
    let s = crate::snapshots::place::normalized(z).to_string_lossy().to_string();
    let t = s.trim_end_matches(['\\', '/']);
    if t.ends_with(':') { s } else { t.to_string() }
}

pub fn record_json(z: &Path) -> String {
    serde_json::json!({ "zomboid": z.to_string_lossy(), "resolved": resolved_text(z) }).to_string()
}

fn stamp(file: &Path, z: &Path) {
    if let Err(e) = fs::write(file, record_json(z)) {
        crate::diagnostics::log("WARN", &format!("Zomboid folder record {}: {}", file.display(), e));
    }
}

fn has_data(dir: &Path) -> bool {
    fs::read_dir(dir).map(|it| it.flatten().any(|e| e.file_name() != FOLDER_RECORD && (!e.path().is_dir() || has_data(&e.path())))).unwrap_or(false)
}

fn name_part(key: &str) -> &str {
    key.rsplit_once('-').map(|(n, _)| n).unwrap_or(key)
}

fn gone(p: &str) -> bool {
    !Path::new(p).exists()
}

fn moved_away(p: &str) -> bool {
    let plain = p.replace('/', "\\").trim_end_matches('\\').to_string();
    let plain = if cfg!(windows) { plain.to_lowercase() } else { plain };
    gone(p) || folder_key_text(Path::new(p)) != plain
}

fn named_elsewhere(zomboid: Option<&str>, z: &Path) -> bool {
    zomboid.is_some_and(|o| !gone(o) && folder_key_text(Path::new(o)) != folder_key_text(z))
}

fn owned_by(rec: &Record, z: &Path) -> bool {
    rec.zomboid.as_deref().is_some_and(|o| folder_key_text(Path::new(o)) == folder_key_text(z))
}

fn owned_elsewhere(rec: &Record, z: &Path) -> bool {
    rec.zomboid.as_deref().is_some_and(|o| !owned_by(rec, z) && !gone(o))
}

fn settle(ctx: &Ctx, z: &Path, file: &Path, moved: bool) -> Option<Adoption> {
    let rec = read_record(file).unwrap_or_default();
    let now = resolved_text(z);
    let stale = rec.resolved.clone().filter(|r| folder_key_text(Path::new(r)) != folder_key_text(z) && gone(r));
    let records = stale.as_deref().map(|old| repoint::repoint_all(ctx, z, old, &now)).unwrap_or(0);
    if stale.is_some() || moved || rec.resolved.is_none() {
        stamp(file, z);
    }
    let from = stale.clone().unwrap_or_default();
    (stale.is_some() || moved).then(|| {
        let a = Adoption { zomboid: z.to_string_lossy().to_string(), from, to: now, records };
        crate::diagnostics::log("INFO", &format!("Zomboid folder moved: {} -> {}; part kept, {} records repointed", a.from, a.to, a.records));
        a
    })
}

fn candidates(home: &Path, z: &Path, taken: &[String]) -> Vec<(String, Option<String>)> {
    let new_key = zomboid_key(z);
    let Ok(entries) = fs::read_dir(home.join("zomboid")) else { return Vec::new() };
    let mut out = Vec::new();
    for e in entries.flatten() {
        let key = e.file_name().to_string_lossy().to_string();
        if key == new_key || !e.path().is_dir() || !has_data(&e.path()) {
            continue;
        }
        let rec = read_record(&e.path().join(FOLDER_RECORD));
        if taken.contains(&key) && !rec.as_ref().is_some_and(|r| owned_by(r, z)) {
            continue;
        }
        let same_name = name_part(&key) == name_part(&new_key);
        let pick = match rec {
            Some(Record { resolved: Some(r), zomboid }) => (moved_away(&r) && !named_elsewhere(zomboid.as_deref(), z)).then_some(Some(r)),
            Some(Record { zomboid: Some(zr), .. }) if folder_key_text(Path::new(&zr)) == folder_key_text(z) => Some(None),
            Some(Record { zomboid: Some(zr), .. }) => (gone(&zr) && same_name).then_some(Some(zr)),
            _ => same_name.then_some(None),
        };
        if let Some(old) = pick {
            out.push((key, old));
        }
    }
    out.sort();
    out
}

fn adopt_part(ctx: &Ctx, home: &Path, z: &Path, key: &str, old: Option<String>) -> Result<Option<Adoption>, String> {
    let root = home.join("zomboid");
    let from = root.join(key);
    let to = zomboid_part(home, z);
    let file = from.join(FOLDER_RECORD);
    if let Some(o) = &old {
        let mut v: serde_json::Value = fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_else(|| serde_json::json!({}));
        if v.get("resolved").is_none() {
            v["resolved"] = serde_json::Value::String(o.clone());
            fs::write(&file, v.to_string()).map_err(|e| format!("Cannot write {}: {}", file.display(), e))?;
        }
    }
    if to.exists() {
        if has_data(&to) {
            return Err(format!("{} already holds data.", to.display()));
        }
        fs::remove_dir_all(&to).map_err(|e| format!("Cannot clear {}: {}", to.display(), e))?;
    }
    fs::rename(&from, &to).map_err(|e| format!("Cannot rename {} to {}: {}", from.display(), to.display(), e))?;
    Ok(settle(ctx, z, &to.join(FOLDER_RECORD), true))
}

fn legacy_data(z: &Path) -> bool {
    super::moving::moving_roots().iter().any(|n| z.join(n).exists())
}

pub fn check_dirs(ctx: &Ctx, dirs: &[PathBuf]) -> Report {
    let mut report = Report::default();
    let taken: Vec<String> = dirs.iter().map(|z| zomboid_key(z)).collect();
    for z in dirs {
        let Some(home) = &ctx.home else {
            if !legacy_data(z) {
                continue;
            }
            report.adopted.extend(settle(ctx, z, &z.join(LEGACY_RECORD), false));
            continue;
        };
        let part = zomboid_part(home, z);
        if has_data(&part) {
            if owned_elsewhere(&read_record(&part.join(FOLDER_RECORD)).unwrap_or_default(), z) {
                crate::diagnostics::log("WARN", &format!("Zomboid folder {}: its Studio part belongs to another folder; left as it is", z.display()));
                continue;
            }
            report.adopted.extend(settle(ctx, z, &part.join(FOLDER_RECORD), false));
            continue;
        }
        let found = candidates(home, z, &taken);
        match found.len() {
            0 => {}
            1 => {
                let (key, old) = found.into_iter().next().unwrap_or_default();
                match adopt_part(ctx, home, z, &key, old) {
                    Ok(a) => report.adopted.extend(a),
                    Err(e) => crate::diagnostics::log("WARN", &format!("Zomboid folder moved: {}", e)),
                }
            }
            _ => {
                let candidates = found.into_iter().map(|(key, old)| Candidate { was: old.unwrap_or_default(), key }).collect();
                crate::diagnostics::log("INFO", &format!("Zomboid folder moved: {} has more than one possible part; the player picks", z.display()));
                report.ambiguous.push(Ambiguous { zomboid: z.to_string_lossy().to_string(), candidates });
            }
        }
    }
    report
}

pub fn pick_in(ctx: &Ctx, dirs: &[PathBuf], zomboid: &Path, key: &str) -> Result<Adoption, String> {
    let home = ctx.home.as_deref().ok_or("No Studio folder chosen.")?;
    let z = dirs.iter().find(|d| folder_key_text(d) == folder_key_text(zomboid)).ok_or("That Zomboid folder is not in use.")?;
    if has_data(&zomboid_part(home, z)) {
        return Err("That Zomboid folder already has its data.".into());
    }
    let taken: Vec<String> = dirs.iter().map(|d| zomboid_key(d)).collect();
    let (k, old) = candidates(home, z, &taken).into_iter().find(|(k, _)| k == key).ok_or("That part is not one of the choices.")?;
    adopt_part(ctx, home, z, &k, old)?.ok_or_else(|| "Nothing was adopted.".into())
}

fn ctx_now() -> Ctx {
    Ctx { home: super::home(), config_dir: super::legacy_config_dir(), media: crate::media::root_quiet() }
}

fn busy() -> bool {
    !super::answer(&super::env()).moving_to.is_empty()
}

pub fn at_start(dirs: &[PathBuf]) {
    if busy() {
        return;
    }
    let r = check_dirs(&ctx_now(), dirs);
    ADOPTED.lock().unwrap_or_else(|e| e.into_inner()).extend(r.adopted);
}

pub fn check(dirs: &[PathBuf]) -> Report {
    if busy() {
        return Report::default();
    }
    let mut r = check_dirs(&ctx_now(), dirs);
    let mut kept = ADOPTED.lock().unwrap_or_else(|e| e.into_inner());
    let mut all: Vec<Adoption> = kept.drain(..).collect();
    all.append(&mut r.adopted);
    r.adopted = all;
    r
}

pub fn pick(dirs: &[PathBuf], zomboid: &Path, key: &str) -> Result<Adoption, String> {
    pick_in(&ctx_now(), dirs, zomboid, key)
}
