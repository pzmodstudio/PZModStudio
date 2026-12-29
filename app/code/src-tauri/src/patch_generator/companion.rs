use super::*;
use crate::load_order::mod_info::select_mod_info_for_build;
use sha2::{Digest, Sha256};

const DOG: &str = "CompanionDogs";
const FILES: [&str; 2] = [
    "media/lua/client/CompanionDogs_Settings.lua",
    "media/lua/shared/CompanionDogs/PerfReport.lua",
];
const HASH: [&str; 2] = [
    "919bbeabeca79f0a5dd75eb6e2cc71439e979b830d3dde6e346d469291b2f94d",
    "820a12b2b60d3f95af50c0b86a796c3f61dd6edb362d750a4d24bf895e93a715",
];

fn patch(i: usize, text: &str) -> Option<String> {
    if format!("{:x}", Sha256::digest(text.as_bytes())) != HASH[i] {
        return None;
    }
    super::storage_family::rewrite(text, "dogs", true)
}

fn payload(root: &Path, name: &str) -> Option<Vec<(String, String)>> {
    let mut files = Vec::new();
    for ver in ["42", "42.22", "42.23"] {
        files.push((
            format!("{ver}/mod.info"),
            format!(
                "name=PZ Mod Studio - Companion Dogs (42.22)\nid={name}\nrequire=CompanionDogs\n"
            ),
        ));
    }
    for (i, file) in FILES.iter().enumerate() {
        let s = fs::read_to_string(root.join(file)).ok()?;
        files.push((format!("42.22/{file}"), patch(i, &s)?));
    }
    Some(files)
}

pub(super) fn exact(dir: &Path, files: &[(String, String)]) -> bool {
    let mut count = 0;
    for entry in walkdir::WalkDir::new(dir).follow_root_links(false) {
        let Ok(e) = entry else { return false };
        if e.file_type().is_dir() {
            continue;
        }
        if !e.file_type().is_file() {
            return false;
        }
        count += 1;
    }
    count == files.len()
        && files
            .iter()
            .all(|(p, v)| fs::read_to_string(dir.join(p)).is_ok_and(|s| s == *v))
}

pub(super) fn install(dir: &Path, files: &[(String, String)]) -> Result<(), String> {
    if dir.try_exists().map_err(|_| "read")? {
        return if exact(dir, files) {
            Ok(())
        } else {
            Err("conflict".into())
        };
    }
    let stage = dir.with_extension(format!("{}.tmp", std::process::id()));
    fs::create_dir(&stage).map_err(|_| "stage")?;
    let result = (|| {
        for (path, text) in files {
            let p = stage.join(path);
            fs::create_dir_all(p.parent().ok_or("path")?).map_err(|_| "mkdir")?;
            fs::write(p, text).map_err(|_| "write")?;
        }
        if !exact(&stage, files) {
            return Err("verify".to_string());
        }
        fs::rename(&stage, dir).map_err(|_| "rename".to_string())
    })();
    if result.is_err() {
        let _ = fs::remove_dir_all(stage);
    }
    result
}

#[tauri::command]
pub fn companion_dogs_cmd(profile: String, action: String) -> Result<String, String> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _lock = LOCK.lock().map_err(|_| "busy")?;
    let paths = crate::vfs::studio_paths();
    let z = &paths.user_zomboid_dir;
    let list = &paths.mod_list_ini_path;
    let current = || crate::instance_manager::active_profile(z).map(|x| x.0);
    if profile.is_empty() || current().as_ref() != Some(&profile) {
        return Err("profile".into());
    }
    let name = format!(
        "PZMS_Dogs4222_{}",
        &format!("{:x}", Sha256::digest(profile.as_bytes()))[..12]
    );
    let dir = Path::new(z).join("mods").join(&name);
    let ids = read_mod_list_ini(list)?.active_mods;
    let enabled = ids.contains(&name);
    let write = |next: &[String]| -> Result<(), String> {
        refuse_package_change_while_game_runs()?;
        if current().as_ref() != Some(&profile) || read_mod_list_ini(list)?.active_mods != ids {
            return Err("changed".into());
        }
        crate::instance_manager::write_game_list(list, next)
    };
    if action == "disable" && enabled {
        write(
            &ids.iter()
                .filter(|x| *x != &name)
                .cloned()
                .collect::<Vec<_>>(),
        )?;
        return Ok("off".into());
    }
    if !ids.iter().any(|s| s == DOG) {
        return Ok(if enabled { "stale" } else { "" }.into());
    }
    let view = crate::game_builds::view(&paths)?;
    if !view
        .choices
        .iter()
        .any(|v| v.version.as_deref() == Some("42.22.2"))
        && !enabled
    {
        return Ok(String::new());
    }
    let cat = crate::catalog::build_catalog(&paths.workshop_dir, z, Some(42_022));
    let files = cat
        .get(DOG)
        .and_then(|m| m.mod_info_path.as_ref())
        .and_then(|p| Path::new(p).parent())
        .and_then(|root| payload(root, &name));
    let Some(files) = files else {
        return Ok(if enabled { "stale" } else { "" }.into());
    };
    if enabled && !exact(&dir, &files) {
        return Ok("stale".into());
    }
    if let Some(existing) = cat.get(&name) {
        if Path::new(&existing.root_dir).canonicalize().ok() != dir.canonicalize().ok() {
            return Ok(if enabled { "stale" } else { "conflict" }.into());
        }
    }
    let mut seen = std::collections::HashSet::new();
    let mut todo = ids.clone();
    while let Some(id) = todo.pop() {
        if id == name || !seen.insert(id.clone()) {
            continue;
        }
        let Some(m) = cat.resolve(&id) else { continue };
        todo.extend(m.info.require.iter().cloned());
        if m.id == DOG {
            continue;
        }
        let root = Path::new(&m.root_dir);
        let info = select_mod_info_for_build(root, Some(42_022));
        if [
            Some(root),
            Some(&root.join("common")),
            info.as_deref().and_then(Path::parent),
        ]
        .into_iter()
        .flatten()
        .any(|d| FILES.iter().any(|p| d.join(p).try_exists().unwrap_or(true)))
        {
            return Ok(if enabled { "stale" } else { "conflict" }.into());
        }
    }
    if enabled {
        return Ok("on".into());
    }
    if dir.symlink_metadata().is_ok() && !exact(&dir, &files) {
        return Ok("conflict".into());
    }
    if action == "check" {
        return Ok("ready".into());
    }
    if action != "enable" {
        return Err("action".into());
    }
    refuse_package_change_while_game_runs()?;
    install(&dir, &files)?;
    let mut next = ids.clone();
    next.push(name);
    write(&next)?;
    Ok("on".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn unknown_inputs_are_refused() {
        assert!(patch(0, "getModStorage():reader(CD.Settings.FILE)").is_none());
        assert!(patch(1, "local storage = getModStorage()").is_none());
    }

    #[test]
    #[ignore]
    fn local_compatibility() {
        let root = PathBuf::from(std::env::var("PZMS_DOG_42").unwrap());
        let files = payload(&root, "TestDogs").unwrap();
        if let Ok(old)=std::env::var("PZMS_DOG_PREVIOUS"){
            for (path,value) in &files{
                if path.ends_with(".lua"){assert_eq!(&fs::read_to_string(Path::new(&old).join(path)).unwrap(),value)}
            }
        }
        let dir = std::env::temp_dir().join(format!("pzms-dogs-{}", std::process::id()));
        assert!(!dir.exists());
        install(&dir, &files).unwrap();
        assert!(exact(&dir, &files));
        for v in [42021, 42022, 42023, 42024] {
            let info = select_mod_info_for_build(&dir, Some(v)).unwrap();
            for file in FILES {
                assert_eq!(info.parent().unwrap().join(file).exists(), v == 42022)
            }
        }
        fs::write(dir.join("42.22").join(FILES[0]), "changed").unwrap();
        assert!(install(&dir, &files).is_err());
        fs::remove_dir_all(dir).unwrap();
    }
}
