use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use super::layout::has_data;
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

fn name_part(key: &str) -> &str {
    key.rsplit_once('-').map(|(n, _)| n).unwrap_or(key)
}

fn gone(p: &str) -> bool {
    matches!(Path::new(p).try_exists(), Ok(false))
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
    let records = stale.as_deref().map(|old| repoint_all(ctx, z, old, &now)).unwrap_or(0);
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
        if key == new_key || !e.path().is_dir() || crate::platform::is_reparse_point_or_unreadable(&e.path()) || !has_data(&e.path()) {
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
    if !z.is_dir() || !home.is_dir() || crate::platform::is_reparse_point_or_unreadable(&from) {
        return Err("recovery: missing".into());
    }
    if let Some(o) = &old {
        let mut v: serde_json::Value = fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(t.trim_start_matches('\u{feff}')).ok()).filter(serde_json::Value::is_object).ok_or("recovery: records")?;
        if v.get("resolved").is_none() {
            v["resolved"] = serde_json::Value::String(o.clone());
            crate::load_order::ini_parser::atomic_write(&file, v.to_string()).map_err(|_| "recovery: records")?;
        }
    }
    if to.try_exists().map_err(|_| "recovery: missing")? {
        if walkdir::WalkDir::new(&to).follow_root_links(false).into_iter().any(|item| match item {
            Ok(e) => e.path_is_symlink() || crate::platform::is_reparse_point_or_unreadable(e.path()) ||
                (!e.file_type().is_dir() && e.path() != to.join(FOLDER_RECORD)),
            Err(_) => true,
        }) {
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
        if !z.is_dir() { continue; }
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
            1 if read_record(&home.join("zomboid").join(&found[0].0).join(FOLDER_RECORD)).is_some_and(|r| owned_by(&r,z)) => {
                let (key, old) = found.into_iter().next().unwrap_or_default();
                match adopt_part(ctx, home, z, &key, old) {
                    Ok(a) => report.adopted.extend(a),
                    Err(e) => crate::diagnostics::log("WARN", &format!("Zomboid folder moved: {}", e)),
                }
            }
            _ => {
                let candidates = found.into_iter().map(|(key, old)| Candidate { was: old.unwrap_or_default(), key }).collect();
                crate::diagnostics::log("INFO", &format!("Zomboid folder: {} needs confirmation before adoption", z.display()));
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
    super::recovery::problem(&super::env()).is_some() || !super::answer(&super::env()).moving_to.is_empty()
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
    super::recovery::require(&super::env())?;
    if busy() {return Err("recovery: conflict".into());}
    pick_in(&ctx_now(), dirs, zomboid, key)
}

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

fn prepare(file: &Path, pairs: &[(&Path, &Path)]) -> Result<Option<(String,String,usize)>, String> {
    let problem = || {
        crate::diagnostics::log("WARN", &format!("Studio folder: could not verify {}", file.display()));
        "recovery: records".to_string()
    };
    if fs::metadata(file).map(|m| m.len() > LIMIT).unwrap_or(true) {
        return Err(problem());
    }
    let text = fs::read_to_string(file).map_err(|_| problem())?;
    let mut v = serde_json::from_str::<serde_json::Value>(text.trim_start_matches('\u{feff}')).map_err(|_| problem())?;
    let n = pairs.iter().map(|(old,new)| walk_value(&mut v,&old.to_string_lossy(),&new.to_string_lossy())).sum::<usize>();
    if n == 0 {
        return Ok(None);
    }
    let out = serde_json::to_string_pretty(&v).map_err(|_| problem())?;
    Ok(Some((text,out,n)))
}

pub(super) fn checked_move(l: &super::layout::Layout, switch: impl FnOnce()->Result<(),String>) -> Result<(),String> {
    let mut roots = std::collections::BTreeMap::<&Path,Vec<(&Path,&Path)>>::new();
    for (from,to,dirs) in &l.repoint {
        for dir in dirs {
            roots.entry(dir.as_path()).or_default().push((from,to));
        }
    }
    let mut changes = Vec::new();
    for (root,pairs) in roots {
        if !root.try_exists().map_err(|_|"recovery: records")? {continue}
        let game = l.units.iter().any(|u|u.zomboid.as_deref()==Some(root));
        let walk = walkdir::WalkDir::new(root).max_depth(13).into_iter().filter_entry(|e| {
            if e.depth()==0 {return true}
            let name=e.file_name().to_string_lossy();
            if game && e.depth()==1 && !name.starts_with("PZModStudio_") && name!="pz_server_state.json" {return false}
            !SKIP.contains(&name.as_ref()) && !crate::platform::is_reparse_point(e.path())
        });
        for entry in walk {
            let e=entry.map_err(|_| "recovery: records")?;
            if !e.file_type().is_file() || !e.file_name().to_string_lossy().to_lowercase().ends_with(".json") {continue}
            if let Some((before,after,_))=prepare(e.path(),&pairs)? {
                changes.push((e.into_path(),before,after));
            }
        }
    }
    let mut written=0;
    let result=(|| {
        for (file,before,after) in &changes {
            if fs::read_to_string(file).as_ref().ok()!=Some(before) {return Err("recovery: records".into())}
            crate::load_order::ini_parser::atomic_write(file,after).map_err(|_|"recovery: records")?;
            written+=1;
            if fs::read_to_string(file).as_ref().ok()!=Some(after) {return Err("recovery: records".into())}
        }
        switch()
    })();
    if result.is_err() {
        for (file,before,after) in changes.iter().take(written).rev() {
            if fs::read_to_string(file).as_ref().ok()!=Some(after) || crate::load_order::ini_parser::atomic_write(file,before).is_err() {
                crate::diagnostics::log("WARN", &format!("Studio folder: could not restore {}", file.display()));
            }
        }
    }
    result
}

pub fn repoint_json(file: &Path, old: &str, new: &str) -> usize {
    let Ok(Some((_,out,n))) = prepare(file,&[(Path::new(old),Path::new(new))]) else { return 0 };
    match crate::load_order::ini_parser::atomic_write(file, out) {
        Ok(()) => n,
        Err(e) => {
            crate::diagnostics::log("WARN", &format!("Zomboid folder moved: cannot rewrite {}: {}", file.display(), e));
            0
        }
    }
}

fn walk_dir(dir: &Path, old: &str, new: &str, depth: usize) -> usize {
    let Ok(entries) = fs::read_dir(dir) else { return 0 };
    let mut n = 0;
    for e in entries.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if crate::platform::is_reparse_point_or_unreadable(&p) {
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
        if !(name.starts_with("PZModStudio_") || name == "pz_server_state.json") || crate::platform::is_reparse_point_or_unreadable(&p) {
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

pub fn repoint_all(ctx: &Ctx, z: &Path, old: &str, new: &str) -> usize {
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio_home::tests::{put, tmp};
    use crate::studio_home::{write_folder_record, zfile_in};

    fn origin(source: &Path) -> String {
        serde_json::json!({ "X": { "origin": { "Compat": { "source_dir": source.join("mods").join("X").to_string_lossy() } } } }).to_string()
    }

    fn source_of(file: &Path) -> String {
        let v: serde_json::Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
        v["X"]["origin"]["Compat"]["source_dir"].as_str().unwrap().to_string()
    }

    fn studio_pc(home: &Path, z: &Path) {
        fs::create_dir_all(z.join("mods")).unwrap();
        write_folder_record(home, z).unwrap();
        let real = PathBuf::from(resolved_text(z));
        put(&zfile_in(Some(home), z, "PZModStudio_Origins.json"), &origin(&real));
        put(&zfile_in(Some(home), z, "PZModStudio_Instances").join("inst_1.json"), r#"{"id":"inst_1"}"#);
        let builds = serde_json::json!({ "frozen": [real.join("builds").join("42").to_string_lossy()], "other": "C:\\Games\\Elsewhere" });
        put(&home.join("settings/game_builds.json"), &builds.to_string());
    }

    fn seen(home: &Path, z: &Path) {
        let new = PathBuf::from(resolved_text(z));
        assert_eq!(source_of(&zfile_in(Some(home), z, "PZModStudio_Origins.json")), new.join("mods").join("X").to_string_lossy());
        let inst = zfile_in(Some(home), z, "PZModStudio_Instances").join("inst_1.json");
        assert_eq!(fs::read_to_string(inst).unwrap(), r#"{"id":"inst_1"}"#);
        let b: serde_json::Value = serde_json::from_str(&fs::read_to_string(home.join("settings/game_builds.json")).unwrap()).unwrap();
        assert_eq!(b["frozen"][0].as_str().unwrap(), new.join("builds").join("42").to_string_lossy());
        assert_eq!(b["other"].as_str().unwrap(), "C:\\Games\\Elsewhere");
    }

    #[test]
    fn rebase_only_matches_the_folder_itself() {
        assert_eq!(rebase("D:\\Zomboid\\mods\\a", "D:\\Zomboid", "E:\\Datos").as_deref(), Some("E:\\Datos\\mods\\a"));
        assert_eq!(rebase("D:\\Zomboid", "D:\\Zomboid", "E:\\Datos").as_deref(), Some("E:\\Datos"));
        assert_eq!(rebase("D:\\Zomboid2\\mods", "D:\\Zomboid", "E:\\Datos"), None);
        assert_eq!(rebase("D:\\Zomboid\\x", "D:\\Zomboid", "D:\\Zomboid\\x"), None);
        if cfg!(windows) {
            assert_eq!(rebase("d:/zomboid/mods", "D:\\Zomboid", "E:\\Datos").as_deref(), Some("E:\\Datos/mods"));
        }
    }

    #[test]
    fn invalid_or_oversized_records_cannot_switch_the_home() {
        let t = tmp("records-verify");
        let a = t.0.join("a");
        let b = t.0.join("b");
        let json = b.join("settings/paths.json");
        let bad = b.join("settings/other.json");
        let original = serde_json::json!({"media":a.join("media")}).to_string();
        put(&json,&original);
        put(&bad,"{");
        let layout = crate::studio_home::layout::folder_layout(&a,&b);
        assert!(checked_move(&layout, || panic!("invalid record")).is_err());
        assert_eq!(fs::read_to_string(&json).unwrap(),original);
        fs::File::create(&bad).unwrap().set_len(LIMIT+1).unwrap();
        assert!(checked_move(&layout, || panic!("large record")).is_err());
        put(&bad,"{}");
        let result = checked_move(&layout, || {
            let value: serde_json::Value=serde_json::from_str(&fs::read_to_string(&json).unwrap()).unwrap();
            assert_eq!(value["media"],serde_json::json!(b.join("media")));
            Err("switch failed".into())
        });
        assert!(result.is_err());
        assert_eq!(fs::read_to_string(&json).unwrap(),original);
    }

    #[test]
    fn a_moved_folder_keeps_its_part_and_records() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-moved");
        let home = t.0.join("home");
        let old = t.0.join("old").join("Zomboid");
        studio_pc(&home, &old);
        let old_part = zomboid_part(&home, &old);
        let new = t.0.join("new").join("Datos");
        fs::create_dir_all(new.parent().unwrap()).unwrap();
        fs::rename(&old, &new).unwrap();
        let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
        let r = check_dirs(&ctx, std::slice::from_ref(&new));
        assert!(r.adopted.is_empty());
        assert_eq!(r.ambiguous[0].candidates.len(), 1);
        assert!(old_part.exists());
        let picked = pick_in(&ctx, std::slice::from_ref(&new), &new, &r.ambiguous[0].candidates[0].key).unwrap();
        assert!(picked.records >= 2);
        assert!(!old_part.exists());
        seen(&home, &new);
        assert!(check_dirs(&ctx, std::slice::from_ref(&new)).adopted.is_empty(), "nothing left to do");
    }

    #[test]
    fn an_empty_new_part_does_not_block_the_adoption() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-emptypart");
        let home = t.0.join("home");
        let old = t.0.join("old").join("Zomboid");
        studio_pc(&home, &old);
        let new = t.0.join("Zomboid");
        fs::rename(&old, &new).unwrap();
        write_folder_record(&home, &new).unwrap();
        fs::create_dir_all(zomboid_part(&home, &new).join("profiles")).unwrap();
        let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
        let r = check_dirs(&ctx, std::slice::from_ref(&new));
        assert!(r.adopted.is_empty());
        pick_in(&ctx, std::slice::from_ref(&new), &new, &r.ambiguous[0].candidates[0].key).unwrap();
        seen(&home, &new);
    }

    #[test]
    fn the_legacy_layout_repoints_its_records() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-legacy");
        let config = t.0.join("appdata");
        let old = t.0.join("old").join("Zomboid");
        fs::create_dir_all(old.join("mods")).unwrap();
        let real = PathBuf::from(resolved_text(&old));
        put(&old.join("PZModStudio_Origins.json"), &origin(&real));
        put(&old.join("PZModStudio_Instances/inst_1.json"), r#"{"id":"inst_1"}"#);
        put(&config.join("paths.json"), &serde_json::json!({ "user_zomboid_dir": real.to_string_lossy() }).to_string());
        let ctx = Ctx { home: None, config_dir: Some(config.clone()), media: None };
        assert!(check_dirs(&ctx, std::slice::from_ref(&old)).adopted.is_empty());
        assert!(old.join(LEGACY_RECORD).is_file());
        let new = t.0.join("Datos");
        fs::rename(&old, &new).unwrap();
        let r = check_dirs(&ctx, std::slice::from_ref(&new));
        assert_eq!(r.adopted.len(), 1);
        let now = PathBuf::from(resolved_text(&new));
        assert_eq!(source_of(&new.join("PZModStudio_Origins.json")), now.join("mods").join("X").to_string_lossy());
        let p: serde_json::Value = serde_json::from_str(&fs::read_to_string(config.join("paths.json")).unwrap()).unwrap();
        assert_eq!(p["user_zomboid_dir"].as_str().unwrap(), now.to_string_lossy());
        assert!(check_dirs(&ctx, std::slice::from_ref(&new)).adopted.is_empty());
    }

    #[cfg(windows)]
    #[test]
    fn a_retargeted_junction_is_followed() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-junction");
        let home = t.0.join("home");
        let real_a = t.0.join("realA").join("Zomboid");
        fs::create_dir_all(&real_a).unwrap();
        let link = t.0.join("link");
        let mk = |target: &Path| std::process::Command::new("cmd").args(["/c", "mklink", "/J"]).arg(&link).arg(target).output().unwrap();
        assert!(mk(&real_a).status.success());
        studio_pc(&home, &link);
        let real_b = t.0.join("realB").join("Project Zomboid - Datos");
        fs::create_dir_all(real_b.parent().unwrap()).unwrap();
        fs::rename(&real_a, &real_b).unwrap();
        std::process::Command::new("cmd").args(["/c", "rmdir"]).arg(&link).output().unwrap();
        assert!(mk(&real_b).status.success());
        let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&link));
        std::process::Command::new("cmd").args(["/c", "rmdir"]).arg(&link).output().unwrap();
        assert_eq!(r.adopted.len(), 1, "{:?}", r);
        assert!(zfile_in(Some(&home), &real_b, "PZModStudio_Instances").join("inst_1.json").is_file());
        seen(&home, &real_b);
    }

    #[test]
    fn two_candidates_wait_for_the_player() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-two");
        let home = t.0.join("home");
        let a = t.0.join("a").join("Zomboid");
        let b = t.0.join("b").join("Zomboid");
        studio_pc(&home, &a);
        fs::create_dir_all(&b).unwrap();
        write_folder_record(&home, &b).unwrap();
        put(&zfile_in(Some(&home), &b, "PZModStudio_ModMeta.json"), "{}");
        let (pa, pb) = (zomboid_part(&home, &a), zomboid_part(&home, &b));
        let new = t.0.join("new").join("Zomboid");
        fs::create_dir_all(new.parent().unwrap()).unwrap();
        fs::rename(&a, &new).unwrap();
        fs::remove_dir_all(t.0.join("b")).unwrap();
        let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
        let r = check_dirs(&ctx, std::slice::from_ref(&new));
        assert!(r.adopted.is_empty());
        assert_eq!(r.ambiguous.len(), 1);
        assert_eq!(r.ambiguous[0].candidates.len(), 2);
        assert!(pa.is_dir() && pb.is_dir() && !zomboid_part(&home, &new).exists());
        let key = pa.file_name().unwrap().to_string_lossy().to_string();
        let picked = pick_in(&ctx, std::slice::from_ref(&new), &new, &key).unwrap();
        assert!(picked.records >= 2);
        assert!(pb.is_dir() && !pa.exists());
        seen(&home, &new);
    }

    #[test]
    fn a_move_cut_short_is_finished_on_the_next_start() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-crash");
        let home = t.0.join("home");
        let old = t.0.join("old").join("Zomboid");
        studio_pc(&home, &old);
        let new = t.0.join("Datos");
        let old_part = zomboid_part(&home, &old);
        fs::rename(&old, &new).unwrap();
        fs::rename(&old_part, zomboid_part(&home, &new)).unwrap();
        let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
        let r = check_dirs(&ctx, std::slice::from_ref(&new));
        assert_eq!(r.adopted.len(), 1);
        assert!(r.ambiguous.is_empty());
        assert!(r.adopted[0].records >= 2);
        seen(&home, &new);
    }

    #[test]
    fn an_old_part_without_its_resolved_path_is_found_by_name() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-oldrecord");
        let home = t.0.join("home");
        let old = t.0.join("old").join("Zomboid");
        studio_pc(&home, &old);
        let part = zomboid_part(&home, &old);
        fs::write(part.join(FOLDER_RECORD), serde_json::json!({ "zomboid": old.to_string_lossy() }).to_string()).unwrap();
        let new = t.0.join("Zomboid");
        fs::rename(&old, &new).unwrap();
        let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
        let r = check_dirs(&ctx, std::slice::from_ref(&new));
        assert!(r.adopted.is_empty());
        assert!(part.exists());
        assert_eq!(r.ambiguous[0].candidates.len(), 1);
        pick_in(&ctx, std::slice::from_ref(&new), &new, &r.ambiguous[0].candidates[0].key).unwrap();
        seen(&home, &new);
        let rec = fs::read_to_string(zomboid_part(&home, &new).join(FOLDER_RECORD)).unwrap();
        assert!(rec.contains("resolved"));
    }

    #[test]
    fn a_sibling_folder_never_takes_the_main_folders_part() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-sibling");
        let home = t.0.join("home");
        let main = t.0.join("Zomboid");
        let sibling = t.0.join("Zomboid2");
        fs::create_dir_all(main.join("mods")).unwrap();
        fs::create_dir_all(sibling.join("mods")).unwrap();
        let held = zomboid_part(&home, &sibling);
        put(&held.join("profiles").join("p.json"), "{}");
        let gone = t.0.join("gone").join("Zomboid");
        let rec = serde_json::json!({ "zomboid": main.to_string_lossy(), "resolved": gone.to_string_lossy() });
        put(&held.join(FOLDER_RECORD), &rec.to_string());
        let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
        let r = check_dirs(&ctx, &[main.clone(), sibling.clone()]);
        assert_eq!(r.adopted.len(), 1);
        assert_eq!(r.adopted[0].zomboid, main.to_string_lossy());
        assert!(zomboid_part(&home, &main).join("profiles").join("p.json").exists());
        assert!(!held.exists());
        assert!(check_dirs(&ctx, &[main, sibling]).adopted.is_empty());
    }

    #[test]
    fn a_part_owned_by_a_live_folder_is_left_alone() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = tmp("adopt-owned");
        let home = t.0.join("home");
        let main = t.0.join("Zomboid");
        let other = t.0.join("Zomboid2");
        fs::create_dir_all(main.join("mods")).unwrap();
        fs::create_dir_all(other.join("mods")).unwrap();
        let held = zomboid_part(&home, &other);
        put(&held.join("profiles").join("p.json"), "{}");
        let rec = serde_json::json!({ "zomboid": main.to_string_lossy(), "resolved": t.0.join("gone").to_string_lossy() });
        put(&held.join(FOLDER_RECORD), &rec.to_string());
        let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&other));
        assert!(r.adopted.is_empty());
        assert_eq!(fs::read_to_string(held.join(FOLDER_RECORD)).unwrap(), rec.to_string());
    }
}
