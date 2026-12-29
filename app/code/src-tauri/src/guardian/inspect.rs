use super::*;
use crate::catalog::{CatalogMod, ModSource};
use crate::security::inspection;

static INSPECT: Mutex<()> = Mutex::new(());

#[derive(Serialize, Deserialize)]
struct Snapshot {
    time: u64,
    hash: String,
    capabilities: BTreeSet<String>,
}

#[derive(Serialize, Deserialize, Default)]
struct History {
    previous: Option<Snapshot>,
    current: Option<Snapshot>,
}

fn history(path: &Path, scan: &inspection::Scan) -> Result<History, String> {
    let mut h: History = match path.symlink_metadata() {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => History::default(),
        Ok(meta) if meta.is_file() && !is_reparse_meta(&meta) => {
            let data = bounded(path, 64 * 1024).ok_or("storage")?;
            serde_json::from_slice(&data).map_err(|_| "storage")?
        }
        _ => return Err("storage".into()),
    };
    if scan.complete && h.current.as_ref().is_none_or(|s| s.hash != scan.hash) {
        let parent = path.parent().ok_or("storage")?;
        fs::create_dir_all(parent).map_err(|_| "storage")?;
        if crate::platform::is_reparse_point_or_unreadable(parent) {
            return Err("storage".into());
        }
        h.previous = h.current.take();
        h.current = Some(Snapshot {
            time: crate::doctor_memory::now_secs(),
            hash: scan.hash.clone(),
            capabilities: scan.capabilities.clone(),
        });
        let data = serde_json::to_vec(&h).map_err(|_| "storage")?;
        crate::load_order::ini_parser::atomic_write(path, data).map_err(|_| "storage")?;
    }
    Ok(h)
}

fn item(m: &CatalogMod, game: Option<u32>, folder: &Path) -> Result<Value, String> {
    let (source, workshop) = match &m.source {
        ModSource::Workshop { workshop_id } => ("workshop", Some(workshop_id)),
        ModSource::WorkshopUpload { .. } => ("upload", None),
        ModSource::Local => ("local", None),
    };
    let engine = inspection::engine(game);
    let key = digest(
        serde_json::to_vec(&(&engine, &m.id, source, workshop, &m.root_dir))
            .map_err(|_| "storage")?,
    );
    let scan = inspection::inspect(m, game);
    let h = history(&folder.join(format!("{key}.json")), &scan)?;
    let previous = h.previous.filter(|_| scan.complete);
    let (mut added, mut removed): (Vec<&String>, Vec<&String>) = (Vec::new(), Vec::new());
    if let Some(v) = &previous {
        added.extend(scan.capabilities.difference(&v.capabilities));
        removed.extend(v.capabilities.difference(&scan.capabilities));
    }
    Ok(
        json!({"id":m.id,"name":m.name,"workshopId":workshop,"source":source,"shadowed":m.shadowed_by.is_some(),"complete":scan.complete,"truncated":scan.truncated,"files":scan.files,"engine":engine,"hash":scan.hash,"baseline":previous.as_ref().map(|p|p.time),"changed":previous.is_some(),"capabilities":scan.capabilities,"added":added,"removed":removed,"hosts":scan.hosts,"evidence":scan.evidence}),
    )
}

fn inspect_catalog(
    cat: &ModCatalog,
    folder: &Path,
    id: Option<&str>,
    workshop: Option<&str>,
) -> Result<Value, String> {
    let target = match id {
        Some(key) => Some(cat.resolve(key).ok_or("missing")?.id.as_str()),
        None => None,
    };
    if folder
        .symlink_metadata()
        .is_ok_and(|meta| is_reparse_meta(&meta) || !meta.is_dir())
    {
        return Err("storage".into());
    }
    let mut items = Vec::new();
    let mut complete = true;
    for m in &cat.mods {
        if let Some(key) = workshop {
            if !matches!(&m.source,ModSource::Workshop{workshop_id} if workshop_id==key) {
                continue;
            }
        } else if Some(m.id.as_str()) != target {
            continue;
        }
        let report = item(m, cat.game_version_int(), folder)?;
        complete &= report["complete"] == true;
        items.push(report);
    }
    if items.is_empty() {
        return Err("missing".into());
    }
    Ok(json!({"complete":complete,"mods":items}))
}

pub(super) fn run(z: &str, id: Option<&str>, workshop: Option<&str>) -> Result<Value, String> {
    let id = id
        .map(|s| s.trim().trim_start_matches('\\'))
        .filter(|s| !s.is_empty());
    let workshop = workshop.map(str::trim).filter(|s| !s.is_empty());
    if id.is_some() == workshop.is_some()
        || id.is_some_and(|s| s.len() > 1024)
        || workshop.is_some_and(|s| s.len() > 20 || !s.bytes().all(|b| b.is_ascii_digit()))
    {
        return Err("invalid".into());
    }
    with_catalog(z, |cat, folder| inspect_catalog(cat, folder, id, workshop))
}

pub(super) fn batch(z: &str, ids: &[String]) -> Result<Value, String> {
    if ids.is_empty() || ids.len() > 16 || ids.iter().any(|id| id.is_empty() || id.len() > 20 || !id.bytes().all(|b| b.is_ascii_digit())) {
        return Err("invalid".into());
    }
    with_catalog(z, |cat, folder| {
        let mut results = serde_json::Map::new();
        for id in ids {
            results.entry(id.clone()).or_insert_with(|| {
                inspect_catalog(cat, folder, None, Some(id)).unwrap_or_else(Value::String)
            });
        }
        Ok(Value::Object(results))
    })
}

fn with_catalog(z: &str, inspect: impl FnOnce(&ModCatalog, &Path) -> Result<Value, String>) -> Result<Value, String> {
    let _lock = INSPECT.try_lock().map_err(|_| "busy")?;
    let dir = crate::zomboid_folder::resolve(z).map_err(|_| "invalid")?;
    let paths = crate::vfs::studio_paths();
    let cat =
        crate::catalog::build_catalog_readonly(&paths.workshop_dir, &dir.to_string_lossy(), None);
    let folder = crate::studio_home::zfile_in(
        crate::studio_home::home().as_deref(),
        &dir,
        "PZModStudio_GuardianHistory",
    );
    inspect(&cat, &folder)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::guardian::tests::Fixture;
    #[test]
    fn compares_complete_versions_without_confusing_workshop_with_local() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = Fixture::fresh();
        let lua = f.add("Same", "").join("media/lua");
        fs::create_dir_all(&lua).unwrap();
        let script = lua.join("read.lua");
        fs::write(&script, "loadstring(x)").unwrap();
        let w = f.0.join("108600");
        for id in ["Same", "Other"] {
            let dir = w.join("998/mods").join(id).join("42");
            fs::create_dir_all(&dir).unwrap();
            fs::write(dir.join("mod.info"), format!("name={id}\nid={id}\n")).unwrap();
        }
        let cat = crate::catalog::build_catalog_readonly(
            &w.to_string_lossy(),
            &f.0.to_string_lossy(),
            None,
        );
        let folder = f.0.join("history");
        let workshop = inspect_catalog(&cat, &folder, None, Some("998")).unwrap();
        assert_eq!(workshop["mods"].as_array().unwrap().len(), 2);
        assert!(workshop["mods"]
            .as_array()
            .unwrap()
            .iter()
            .all(|m| m["source"] == "workshop"
                && m["workshopId"] == "998"
                && m["capabilities"] == json!([])));
        let local = || {
            let report = inspect_catalog(&cat, &folder, Some("Same"), None).unwrap();
            assert_eq!(report["mods"].as_array().unwrap().len(), 2);
            report["mods"]
                .as_array()
                .unwrap()
                .iter()
                .find(|m| m["source"] == "local")
                .unwrap()
                .clone()
        };
        assert_eq!(local()["capabilities"], json!(["lua_loadstring"]));
        fs::write(
            &script,
            "http.get('https://user:token@abc.example/path?key=x')",
        )
        .unwrap();
        let newer = local();
        assert_eq!(newer["added"], json!(["lua_http"]));
        assert_eq!(newer["removed"], json!(["lua_loadstring"]));
        assert_eq!(newer["hosts"], json!(["abc.example"]));
        assert!(!newer.to_string().contains("token"));
        assert_eq!(local(), newer);
        fs::write(lua.join("broken.jar"), "broken").unwrap();
        let damaged = local();
        assert_eq!(damaged["complete"], false);
        assert_eq!(damaged["removed"], json!([]));
        fs::remove_file(lua.join("broken.jar")).unwrap();
        assert_eq!(local(), newer);
    }
}
