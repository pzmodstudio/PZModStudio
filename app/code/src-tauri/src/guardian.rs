use crate::{catalog::ModCatalog, platform::is_reparse_meta};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet, VecDeque},
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::Mutex,
};

mod scan;
mod inspect;
pub mod live;
pub mod observations;
mod trial;
#[cfg(test)]
mod tests;

static LOCK: Mutex<()> = Mutex::new(());
const LIMIT: u64 = 16 * 1024 * 1024;

#[derive(Clone, Serialize, Deserialize)]
struct Item {
    id: String,
    name: String,
    file: String,
    kind: String,
    chain: Vec<String>,
    hash: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct Baseline {
    schema: u8,
    profile: String,
    time: u64,
    nonce: u64,
    files: Vec<Item>,
}

fn digest(bytes: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(bytes))
}

fn bounded(path: &Path, max: u64) -> Option<Vec<u8>> {
    let meta = path.symlink_metadata().ok()?;
    if is_reparse_meta(&meta) || !meta.is_file() || meta.len() > max {
        return None;
    }
    let mut data = Vec::new();
    fs::File::open(path)
        .ok()?
        .take(max + 1)
        .read_to_end(&mut data)
        .ok()?;
    (data.len() as u64 == meta.len()).then_some(data)
}

fn collect(catalog: &ModCatalog, ids: &[String], game: &Path) -> Result<Vec<Item>, String> {
    let mut queue = VecDeque::new();
    let mut visited = BTreeSet::new();
    let mut inventory = scan::Inventory::default();
    inventory.install(game);
    let clean = |id: &String| id.trim().trim_start_matches('\\').to_owned();
    let mut roots = BTreeSet::new();
    let mut children = BTreeSet::new();
    for id in ids.iter().map(clean).filter(|s| !s.is_empty()) {
        if let Some(m) = catalog.resolve(&id) {
            children.extend(m.info.require.iter().map(clean));
            roots.insert(id);
        } else {
            roots.insert(id);
        }
    }
    let mut pending = roots
        .difference(&children)
        .cloned()
        .chain(roots.intersection(&children).cloned());
    loop {
        if queue.is_empty() {
            let Some(root) = pending.find(|id| !visited.contains(id)) else {
                break;
            };
            queue.push_back((root, Vec::new()));
        }
        let Some((id, mut chain)) = queue.pop_front() else {
            break;
        };
        let entry = catalog.resolve(&id);
        let id = entry.map(|m| m.id.clone()).unwrap_or(id);
        if !visited.insert(id.clone()) {
            continue;
        }
        if visited.len() > 8192 || chain.len() > 128 || queue.len() > 32768 {
            return Err("invalid".into());
        }
        chain.push(id.clone());
        if let Some(m) = entry {
            if m.info.require.len() > 4096 {
                return Err("invalid".into());
            }
            queue.extend(
                m.info
                    .require
                    .iter()
                    .map(clean)
                    .filter(|d| !d.is_empty())
                    .map(|d| (d, chain.clone())),
            );
            inventory.active(m, &chain);
        } else {
            inventory.missing(id, chain);
        }
    }
    Ok(inventory.files.into_values().collect())
}

fn read(path: &Path, profile: &str) -> Result<Option<Baseline>, String> {
    match path.symlink_metadata() {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Ok(m) if m.is_file() && !is_reparse_meta(&m) => (),
        _ => return Err("storage".into()),
    }
    let buf = bounded(path, LIMIT).ok_or("storage")?;
    let data: Baseline = serde_json::from_slice(&buf).map_err(|_| "storage")?;
    if data.schema != 1 || data.profile != profile || data.files.iter().any(|f| f.hash.is_none()) {
        return Err("storage".into());
    }
    Ok(Some(data))
}

fn compare(
    profile: &str,
    mods: &[String],
    files: Vec<Item>,
    path: &Path,
    action: &str,
    expected: Option<&str>,
) -> Result<Value, String> {
    let mut prior = read(path, profile)?;
    let all_read = files.iter().all(|f| f.hash.is_some());
    let fingerprint = |prev: &Option<Baseline>| {
        serde_json::to_vec(&(profile, mods, &files, prev))
            .map(digest)
            .map_err(|_| "storage".to_string())
    };
    let mut token = fingerprint(&prior)?;
    if action == "forget" {
        if prior.is_none() || expected != Some(token.as_str()) {
            return Err("changed".into());
        }
        fs::remove_file(path).map_err(|_| "storage")?;
        prior = None;
        token = fingerprint(&prior)?;
    }
    if action == "remember" {
        if !all_read {
            return Err("incomplete".into());
        }
        if expected != Some(token.as_str()) {
            return Err("changed".into());
        }
        let next = Baseline {
            schema: 1,
            profile: profile.to_owned(),
            time: crate::doctor_memory::now_secs(),
            nonce: getrandom::u64().map_err(|_| "storage")?,
            files: files.clone(),
        };
        let bytes = serde_json::to_vec(&next).map_err(|_| "storage")?;
        if bytes.len() as u64 > LIMIT {
            return Err("storage".into());
        }
        let parent = path.parent().ok_or("storage")?;
        fs::create_dir_all(parent).map_err(|_| "storage")?;
        if parent
            .symlink_metadata()
            .map_or(true, |m| is_reparse_meta(&m))
        {
            return Err("storage".into());
        }
        crate::load_order::ini_parser::atomic_write(path, bytes).map_err(|_| "storage")?;
        prior = Some(next);
        token = fingerprint(&prior)?;
    }
    let key = |f: &Item| (f.id.clone(), f.kind.clone(), f.file.clone());
    let mut previous: BTreeMap<_, _> = prior
        .iter()
        .flat_map(|b| &b.files)
        .map(|f| (key(f), f))
        .collect();
    let mut rows = Vec::new();
    let mut add = |item: &Item, state: &str, old: Option<&Item>| {
        let mut row = json!(item);
        row["state"] = json!(state);
        row["previous"] = json!(old.and_then(|f| f.hash.as_ref()));
        if state == "removed" {
            row["hash"] = Value::Null;
        }
        rows.push(row);
    };
    for f in &files {
        let old = previous.remove(&key(f));
        let state = match (f.hash.as_ref(), old) {
            (None, _) => "unreadable",
            (_, None) if prior.is_none() => "initial",
            (_, None) => "new",
            (_, Some(p)) if p.hash == f.hash => "same",
            _ => "changed",
        };
        add(f, state, old);
    }
    for p in previous.into_values() {
        if all_read {
            add(p, "removed", Some(p))
        }
    }
    Ok(
        json!({"profile_id":profile,"fingerprint":token,"complete":all_read,"baseline":prior.map(|b|b.time),"rows":rows}),
    )
}

#[tauri::command]
pub fn guardian_changes_cmd(user_zomboid_dir: String, start: u64, end: u64) -> Result<Option<Value>, String> {
    let dir = crate::zomboid_folder::resolve(&user_zomboid_dir).map_err(|_| "invalid")?;
    let current = crate::zomboid_folder::chosen().map_err(|_| "invalid")?;
    if !crate::load_order::ini_parser::same_folder(&current, &dir) || end < start {
        return Err("invalid".into());
    }
    let history = crate::integrity::load(&dir);
    let Some(session) = history.last().filter(|s| {
        s.started >= start / 1000 && s.started <= end / 1000 &&
        s.ended.abs_diff(end / 1000) <= 15
    }) else { return Ok(None) };
    let count = |name: &str| session.places.iter().find(|p| p.place == name).map_or(0, |p| p.total);
    Ok(Some(json!({"game_files":count("game"),"data_files":count("zomboid"),"zb_files":count("zombiebuddy")})))
}

#[tauri::command]
pub fn guardian_downloads_cmd(user_zomboid_dir: String, workshop_ids: Vec<String>) -> Result<Value, String> {
    inspect::batch(&user_zomboid_dir, &workshop_ids)
}

#[tauri::command]
pub fn guardian_inspect_cmd(user_zomboid_dir:String, mod_id:Option<String>, workshop_id:Option<String>) -> Result<Value,String> {
    inspect::run(&user_zomboid_dir, mod_id.as_deref(), workshop_id.as_deref())
}

#[tauri::command]
pub fn guardian_review_cmd(
    user_zomboid_dir: String,
    profile_id: String,
    mods: Vec<String>,
    action: String,
    expected: Option<String>,
) -> Result<Value, String> {
    if !matches!(action.as_str(), "review" | "remember" | "preflight" | "forget")
        || profile_id.trim().is_empty()
        || profile_id.len() > 512
        || mods.len() > 8192
        || mods.iter().any(|m| m.len() > 1024)
    {
        return Err("invalid".into());
    }
    let _lock = if action == "preflight" {
        LOCK.lock().map_err(|_| "busy")?
    } else {
        LOCK.try_lock().map_err(|_| "busy")?
    };
    let z = crate::zomboid_folder::resolve(&user_zomboid_dir).map_err(|_| "invalid")?;
    let home = crate::studio_home::home();
    let folder = crate::studio_home::zfile_in(home.as_deref(), &z, "PZModStudio_Guardian");
    if folder.symlink_metadata().is_ok_and(|m| is_reparse_meta(&m)) {
        return Err("storage".into());
    }
    let path = folder.join(format!("{}.json", digest(profile_id.as_bytes())));
    if action == "preflight" && read(&path, &profile_id)?.is_none() {
        return Ok(Value::Null);
    }
    let paths = crate::vfs::studio_paths();
    let cat =
        crate::catalog::build_catalog_readonly(&paths.workshop_dir, &z.to_string_lossy(), None);
    let files = collect(&cat, &mods, Path::new(&paths.pz_install_dir))?;
    let mut report = compare(
        &profile_id,
        &mods,
        files,
        &path,
        &action,
        expected.as_deref(),
    )?;
    report["trialExcluded"] = json!(trial::excluded(&cat, &mods, &report));
    Ok(report)
}
