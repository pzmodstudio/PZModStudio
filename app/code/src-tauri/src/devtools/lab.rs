use super::{lab_files, project, NewMod, ProjectFile};
use crate::load_order::ini_parser::atomic_write;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};

static LOCK: Mutex<()> = Mutex::new(());

mod workspace;

fn regular(path: &Path) -> bool {
    let Ok(m) = path.symlink_metadata() else {
        return false;
    };
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    !m.is_symlink()
}

fn folder(p: &Path) -> Result<(), String> {
    if !p.exists() {
        fs::create_dir(p).map_err(|_| "io")?;
    }
    if !p.is_dir() || !regular(p) {
        return Err("path".into());
    }
    Ok(())
}

fn write(path: &Path, bytes: impl AsRef<[u8]>) -> Result<(), String> {
    if path.symlink_metadata().is_ok() && !regular(path) {
        return Err("path".into());
    }
    atomic_write(path, bytes).map_err(|_| "io".into())
}

fn digest(files: &[ProjectFile]) -> String {
    format!("{:x}", Sha256::digest(serde_json::to_vec(files).unwrap()))
}

fn issues(files: &[ProjectFile]) -> Result<Vec<Value>, String> {
    let mut out = Vec::new();
    for (f, msg) in files.iter().zip(project::check(files)?) {
        if !msg.is_empty() {
            out.push(json!({"path":f.path,"message":msg}));
        }
        if f.path.starts_with("42/media/scripts/") && f.path.ends_with(".txt") {
            for e in super::script_problems(&f.path, &f.content) {
                out.push(json!(e));
            }
        }
    }
    Ok(out)
}
struct Lab {
    root: PathBuf,
    dir: PathBuf,
    id: String,
}
impl Lab {
    fn at(z: &Path, id: &str) -> Result<Self, String> {
        if id.is_empty()
            || project::reserved(id)
            || !id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
        {
            return Err("path".into());
        }
        let root = z.join("mods").join(id);
        if !regular(&z.join("mods")) {
            return Err("path".into());
        }
        if !regular(&root) || !regular(&root.join("42")) || !regular(&root.join("42/mod.info")) {
            return Err("path".into());
        }
        let base = crate::studio_home::data_folder("DoctorLab")
            .unwrap_or_else(|| z.join("PZModStudio_DoctorLab"));
        let dir = base.join(crate::studio_home::zomboid_key(z)).join(id);
        for p in [base.as_path(), dir.parent().unwrap(), dir.as_path()] {
            if p.symlink_metadata().is_ok() && !regular(p) {
                return Err("path".into());
            }
        }
        Ok(Self {
            root,
            dir,
            id: id.to_owned(),
        })
    }
    fn info(&self) -> Result<String, String> {
        let f = self.root.join("42/mod.info");
        if f.metadata().map_err(|_| "io")?.len() > 65536 {
            return Err("path".into());
        }
        Ok(format!(
            "{:x}",
            Sha256::digest(fs::read(f).map_err(|_| "io")?)
        ))
    }
    fn save(&self, name: &str, data: Value) -> Result<(), String> {
        write(&self.dir.join(name), data.to_string())
    }
    fn data(&self, name: &str) -> Value {
        let path = self.dir.join(name);
        if !regular(&path) {
            return Value::Null;
        }
        fs::read(path)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default()
    }
    fn files(&self) -> Result<Vec<ProjectFile>, String> {
        let reg = self.data("project.json");
        if reg["info"] != self.info()? {
            return Err("changed".into());
        }
        let names: Vec<String> =
            serde_json::from_value(reg["paths"].clone()).map_err(|_| "path")?;
        lab_files::read(&self.root, &names)
    }
    fn prepare(&self, files: &[ProjectFile], z: &Path, deps: &[String]) -> Result<PathBuf, String> {
        if !issues(files)?.is_empty() {
            return Err("invalid".into());
        }
        let cache = self.cache(deps)?;
        folder(&cache)?;
        let mods = cache.join("mods");
        folder(&mods)?;
        self.dependencies(z, deps, &mods)
            .map_err(|_| "dependency")?;
        let live = mods.join(&self.id);
        let old = self.dir.join(format!(
            "previous-{:016x}",
            getrandom::u64().map_err(|_| "io")?
        ));
        if live.exists() {
            if !regular(&live) {
                return Err("path".into());
            }
            fs::rename(&live, &old).map_err(|_| "io")?;
        }
        let tag = format!("PZMS_WORLD_{:016x}", getrandom::u64().map_err(|_| "io")?);
        let template = NewMod {
            id: self.id.clone(),
            name: self.id.clone(),
            description: String::new(),
            author: String::new(),
            builds: vec!["42".into()],
            client_lua: String::new(),
            project_files: files.to_owned(),
        };
        let result = project::stage(&live, |dir| {
            super::write_template(dir, &template)?;
            fs::copy(self.root.join("42/mod.info"), dir.join("42/mod.info")).map_err(|_| "io")?;
            let probe = dir.join(format!("42/media/lua/client/{tag}.lua"));
            fs::create_dir_all(probe.parent().unwrap()).map_err(|_| "io")?;
            let code = format!("Events.OnGameStart.Add(function() print(\"{tag}\") end)\n");
            if !crate::diff_engine::lua::validate_lua_syntax(&code).is_valid {
                return Err("invalid".into());
            }
            fs::write(probe, code).map_err(|_| "io".to_string())
        });
        if let Err(e) = result {
            if old.exists() {
                let _ = fs::rename(old, &live);
            }
            return Err(e);
        }

        write(&mods.join("reset-mods-42_00.txt"), "initialized\n")?;
        write(
            &mods.join("default.txt"),
            format!(
                "VERSION = 1,\nmods\n{{\n{}    mod = {},\n}}\nmaps\n{{\n}}\n",
                deps.iter()
                    .map(|id| format!("    mod = {id},\n"))
                    .collect::<String>(),
                self.id
            ),
        )?;
        let log = cache.join("console.txt");
        if log.exists() {
            fs::rename(log, self.dir.join("previous.log")).map_err(|_| "io")?;
        }
        self.save(
            "run.json",
            json!({"tag":tag,"digest":digest(files),"dependencies":deps}),
        )?;
        Ok(cache)
    }
    fn report(&self, files: &[ProjectFile]) -> Value {
        let run = self.data("run.json");
        let Some(tag) = run["tag"].as_str() else {
            return Value::Null;
        };
        if run["digest"] != digest(files) {
            return json!({"state":"changed","errors":[]});
        }
        let deps: Vec<String> =
            serde_json::from_value(run["dependencies"].clone()).unwrap_or_default();
        let Ok(cache) = self.cache(&deps) else {
            return Value::Null;
        };
        let log = cache.join("console.txt");
        let bytes = if regular(&log) {
            fs::read(log).ok()
        } else {
            None
        };
        let Some(bytes) = bytes else {
            return json!({"state":"waiting","errors":[]});
        };
        let marker = format!("> {tag}");
        let lines = String::from_utf8_lossy(&bytes);
        let world = lines.lines().any(|l| l.ends_with(&marker))
            && deps.iter().all(|d| {
                let loaded = format!("> loading {d}");
                lines.lines().any(|l| l.ends_with(&loaded))
            });
        let cards = crate::mcp::log_cards::cards_of(bytes.as_slice());
        let info = fs::read_to_string(self.root.join("42/mod.info")).unwrap_or_default();
        let name = info
            .lines()
            .find_map(|s| s.strip_prefix("name="))
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&self.id);
        let errors: Vec<_> = cards["diagnosed_error_cards"].as_array().into_iter().flatten()
            .filter(|c| c["severity"] == "EXCEPTION" && (c["mod_name"] == self.id || c["mod_name"] == name))
            .map(|c| json!({"file":c["source_file"],"line":c["line_number"],"error":c["title"],"count":c["occurrences"]}))
            .collect();
        json!({"state":if !errors.is_empty(){"errors"}else if world{"world"}else{"waiting"},"errors":errors})
    }
}

pub(super) fn register(z: &Path, m: &NewMod) -> Result<(), String> {
    let lab = Lab::at(z, m.id.trim())?;
    let paths = if m.project_files.is_empty() {
        vec![format!("42/media/lua/client/{}_Client.lua", lab.id)]
    } else {
        m.project_files.iter().map(|f| f.path.clone()).collect()
    };
    fs::create_dir_all(&lab.dir).map_err(|_| "io")?;
    lab.save("project.json", json!({"paths":paths,"info":lab.info()?}))?;
    lab.save("undo.json", Value::Null)?;
    lab.save("run.json", Value::Null)
}

fn launch(cache: &Path) -> Result<(), String> {
    let game = PathBuf::from(crate::vfs::studio_paths().pz_install_dir);
    let exe = crate::platform::game_launcher(&game);
    if !game.is_absolute() || !exe.is_file() {
        return Err("install".into());
    }
    let physical = crate::game_builds::data_dir::resolved(cache);
    let mut child = std::process::Command::new(exe)
        .current_dir(game)
        .args(["-windowed", "-nosteam", "-modfolders", "mods"])
        .arg(format!("-cachedir={}", physical.to_str().ok_or("path")?))
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|_| "install")?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

fn run(
    z: &Path,
    id: &str,
    action: &str,
    before: Vec<ProjectFile>,
    after: Vec<ProjectFile>,
    backup: Option<String>,
    options: (Option<Vec<String>>, Option<String>),
) -> Result<Value, String> {
    let _guard = LOCK.try_lock().map_err(|_| "busy")?;
    let mut lab = Lab::at(z, id)?;
    let running = crate::sandbox::find_running_pz_pid().is_some();
    if !lab.dir.join("project.json").is_file() {
        if action != "import" {
            return Err("unknown".into());
        }
        if running {
            return Err("busy".into());
        }
        lab.import_local()?;
    } else if action == "import" {
        return Err("changed".into());
    }
    let reg = lab.data("project.json");
    let sandbox = reg["sandbox"] == true;
    if sandbox {
        lab.root = lab.dir.join("working");
        if !regular(&lab.root)
            || !regular(&lab.root.join("42"))
            || !regular(&lab.root.join("42/mod.info"))
        {
            return Err("path".into());
        }
    }
    let files = lab.files()?;
    let undo = reg
        .get("backup")
        .cloned()
        .unwrap_or_else(|| lab.data("undo.json"));
    if action == "note" {
        let note = options.1.ok_or("invalid")?;
        if note.encode_utf16().count() > 2000 {
            return Err("invalid".into());
        }
        lab.save("note.json", json!(note))?;
    } else if action != "open" && action != "import" {
        if running {
            return Err("busy".into());
        }
        if digest(&before) != digest(&files) {
            return Err("changed".into());
        }
        let backups = lab.dir.join("backups");
        folder(&backups)?;
        match action {
            "test" => {
                let cache = lab.prepare(&files, z, &options.0.unwrap_or_default())?;
                launch(&cache)?;
            }
            "apply" => {
                if !issues(&after)?.is_empty() {
                    return Err("invalid".into());
                }
                let key = lab_files::replace(&lab.root, &backups, &before, &after)?;
                if lab
                    .persist(after.iter().map(|f| f.path.clone()).collect(), Some(&key))
                    .is_err()
                {
                    lab_files::undo(&lab.root, &backups, &key).map_err(|_| "rollback")?;
                    return Err("backup".into());
                }
            }
            "undo" => {
                let key = backup.ok_or("backup")?;
                if undo != key {
                    return Err("changed".into());
                }
                let paths = lab_files::before_paths(&backups, &key)?;
                lab.persist(paths, None)?;
                if let Err(e) = lab_files::undo(&lab.root, &backups, &key) {
                    lab.save("project.json", reg).map_err(|_| "rollback")?;
                    return Err(e);
                }
            }
            _ => return Err("invalid".into()),
        }
    }
    let files = lab.files()?;
    let issues = issues(&files)?;
    Ok(
        json!({"running":crate::sandbox::find_running_pz_pid().is_some(),"dir":lab.dir,"root":lab.root,"sandbox":sandbox,"note":lab.data("note.json").as_str().unwrap_or(""),"dependencies":lab.data("run.json")["dependencies"].as_array().cloned().unwrap_or_default(),"files":files,"issues":issues,"report":lab.report(&files),"backup":lab.data("project.json").get("backup").cloned().unwrap_or(undo)}),
    )
}

#[tauri::command]
pub fn doctor_lab_cmd(
    id: String,
    action: String,
    before: Option<Vec<ProjectFile>>,
    after: Option<Vec<ProjectFile>>,
    backup: Option<String>,
    dependencies: Option<Vec<String>>,
    note: Option<String>,
) -> Result<Value, String> {
    let z = crate::zomboid_folder::chosen()?;
    run(
        &z,
        &id,
        &action,
        before.unwrap_or_default(),
        after.unwrap_or_default(),
        backup,
        (dependencies, note),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn owned_copy_and_dependency_sets_are_separate() {
        let z = std::env::temp_dir().join(format!("pzms-lab-{}", getrandom::u64().unwrap()));
        for id in ["Sample", "Helper"] {
            let root = z.join("mods").join(id).join("42");
            fs::create_dir_all(root.join("media/lua/shared")).unwrap();
            fs::write(root.join("mod.info"), format!("id={id}\nname={id}\n")).unwrap();
            fs::write(root.join(format!("media/lua/shared/{id}.lua")), "print(7)").unwrap();
        }
        let mut lab = Lab::at(&z, "Sample").unwrap();
        lab.import_local().unwrap();
        let files = lab.files().unwrap();
        let deps = vec![String::from("Helper")];
        let cache = lab.prepare(&files, &z, &deps).unwrap();
        assert_ne!(cache, lab.cache(&[]).unwrap());
        assert!(cache
            .join("mods/Helper/42/media/lua/shared/Helper.lua")
            .is_file());
        let marker = format!(
            "LOG : Lua f:0> {}\n",
            lab.data("run.json")["tag"].as_str().unwrap()
        );
        fs::write(cache.join("console.txt"), &marker).unwrap();
        assert_eq!(lab.report(&files)["state"], "waiting");
        fs::write(
            cache.join("console.txt"),
            format!("LOG : Mod f:0> loading Helper\n{marker}"),
        )
        .unwrap();
        assert_eq!(lab.report(&files)["state"], "world");
        assert!(lab.prepare(&files, &z, &["../Helper".to_string()]).is_err());
        fs::write(z.join("mods/Helper/42/java.jar"), "test").unwrap();
        assert!(lab.prepare(&files, &z, &deps).is_err());
        let changes = vec![ProjectFile {
            path: "42/media/lua/shared/New.lua".into(),
            content: "print(9)".into(),
        }];
        let backups = lab.dir.join("backups");
        let key = lab_files::replace(&lab.root, &backups, &files, &changes).unwrap();
        lab.persist(vec![changes[0].path.clone()], Some(&key))
            .unwrap();
        assert_eq!(lab.files().unwrap()[0].content, "print(9)");
        assert_eq!(
            fs::read_to_string(z.join("mods/Sample").join(&files[0].path)).unwrap(),
            "print(7)"
        );
        let orig = lab_files::before_paths(&backups, &key).unwrap();
        lab_files::undo(&lab.root, &backups, &key).unwrap();
        lab.persist(orig, None).unwrap();
        assert_eq!(lab.files().unwrap()[0].content, "print(7)");
        fs::remove_dir_all(z).unwrap();
    }
    #[test]
    fn trial_log_and_retest() {
        let dir = std::env::temp_dir().join(format!("pzms-test-{}", getrandom::u64().unwrap()));
        let lab = Lab {
            root: dir.join("source"),
            dir: dir.clone(),
            id: "StudioBeaconTrial".into(),
        };
        fs::create_dir_all(lab.root.join("42")).unwrap();
        fs::write(
            lab.root.join("42/mod.info"),
            "name=My Beacon\nid=StudioBeaconTrial\n",
        )
        .unwrap();
        let mut files = vec![ProjectFile {
            path: "42/media/lua/client/StudioBeaconClient.lua".into(),
            content: "print(1)".into(),
        }];
        let cache = lab.prepare(&files, &dir, &[]).unwrap();
        assert_eq!(lab.report(&files)["state"], "waiting");
        let tag = lab.data("run.json")["tag"].as_str().unwrap().to_owned();
        let probe = cache.join(format!(
            "mods/StudioBeaconTrial/42/media/lua/client/{tag}.lua"
        ));
        let code = fs::read_to_string(probe).unwrap();
        assert!(crate::diff_engine::lua::validate_lua_syntax(&code).is_valid);
        assert!(code.contains(&format!("print(\"{tag}\")")));
        let sample="ERROR: General      f:0> Lua((MOD:StudioBeaconTrial)).onGameStart> Exception thrown\n\tjava.lang.RuntimeException: Object tried to call nil in onGameStart at KahluaUtil.fail(KahluaUtil.java:100).\n\tStack trace:\n\t\tse.krka.kahlua.vm.KahluaUtil.fail(KahluaUtil.java:100)\n\t\tLua((MOD:StudioBeaconTrial)).onGameStart(StudioBeaconClient.lua:2)\n";
        let log = cache.join("console.txt");
        fs::write(&log, format!("LOG  : Lua          f:0> {tag}\n{sample}")).unwrap();
        let report = lab.report(&files);
        assert_eq!(report["state"], "errors", "{report}");
        assert_eq!(report["errors"][0]["line"], 2, "{report}");
        fs::write(&log, sample.replace("StudioBeaconTrial", "My Beacon")).unwrap();
        assert_eq!(lab.report(&files)["errors"][0]["line"], 2);
        if let Ok(real) = std::env::var("PZMS_LAB_LOG") {
            fs::copy(real, &log).unwrap();
            let report = lab.report(&files);
            assert_eq!(report["errors"][0]["line"], 2, "{report}");
        }
        files[0].content = "print(2)".into();
        assert_eq!(lab.report(&files)["state"], "changed");
        lab.prepare(&files, &dir, &[]).unwrap();
        let next = lab.data("run.json")["tag"].as_str().unwrap().to_owned();
        fs::write(
            &log,
            format!(
                "LOG  : Lua          f:0> {tag}\n{}",
                sample.replace("StudioBeaconTrial", "Other")
            ),
        )
        .unwrap();
        assert_eq!(lab.report(&files)["state"], "waiting");
        fs::write(&log, format!("LOG  : Lua          f:0> {next}\n")).unwrap();
        assert_eq!(lab.report(&files)["state"], "world");
        assert_eq!(
            fs::read_to_string(cache.join("mods/StudioBeaconTrial").join(&files[0].path)).unwrap(),
            "print(2)"
        );
        fs::remove_dir_all(dir).unwrap();
    }
}
