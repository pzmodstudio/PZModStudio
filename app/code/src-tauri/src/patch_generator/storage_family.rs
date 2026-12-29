use super::*;
use full_moon::node::Node;
use sha2::{Digest, Sha256};

fn digest(data: impl AsRef<[u8]>) -> String {
    format!("{:x}", Sha256::digest(data))
}

fn replacement(op: &str, arg: &str) -> Option<String> {
    match op {
        "reader" => Some(format!("getFileReader({arg}, false)")),
        "writer" => Some(format!("getFileWriter({arg}, true, false)")),
        "appender" => Some(format!("getFileWriter({arg}, true, true)")),
        _ => None,
    }
}

fn literal(value: &str, namespace: &str) -> Option<String> {
    let raw = value
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .or_else(|| value.strip_prefix('\'').and_then(|s| s.strip_suffix('\'')))?;
    if raw.len() > 100
        || raw.starts_with('.')
        || raw.contains("..")
        || !raw
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
    {
        return None;
    }
    let (stem, ext) = raw.rsplit_once('.')?;
    if stem.is_empty() || !matches!(ext, "txt" | "ini" | "csv" | "json" | "cfg") {
        return None;
    }
    Some(format!("\"PZMS_{namespace}_{raw}\""))
}

pub(super) fn rewrite(text: &str, namespace: &str, audited: bool) -> Option<String> {
    if text.len() > 512 * 1024 || !text.contains("getModStorage") {
        return None;
    }
    let tree = full_moon::parse(text).ok()?;
    let mut spans: Vec<_> = tree
        .nodes()
        .tokens()
        .map(|t| t.token().start_position().bytes()..t.token().end_position().bytes())
        .collect();
    spans.sort_unstable_by_key(|p| p.start);
    let t: Vec<_> = spans
        .iter()
        .map(|p| text.get(p.clone()))
        .collect::<Option<_>>()?;
    if !audited
        && t.iter().any(|s| {
            matches!(
                *s,
                "getFileReader"
                    | "getFileWriter"
                    | "getfenv"
                    | "setfenv"
                    | "loadstring"
                    | "rawset"
                    | "_G"
            )
        })
    {
        return None;
    }
    let mut edits = vec![];
    let mut alias = false;
    for (i, s) in t.iter().enumerate() {
        if *s == "getModStorage" {
            if audited
                && i >= 3
                && t[i - 3..i] == ["local", "storage", "="]
                && t.get(i + 1..i + 3) == Some(&["(", ")"][..])
            {
                edits.push((spans[i - 3].start..spans[i + 2].end, String::new()));
                alias = true;
                continue;
            }
            if i == 0
                || !matches!(t[i - 1], "=" | "return")
                || t.get(i + 1..i + 4) != Some(&["(", ")", ":"][..])
                || *t.get(i + 5)? != "("
            {
                return None;
            }
            let (arg, end) = if audited
                && t.get(i + 6..i + 12) == Some(&["CD", ".", "Settings", ".", "FILE", ")"][..])
            {
                ("CD.Settings.FILE".into(), i + 11)
            } else {
                if *t.get(i + 7)? != ")" {
                    return None;
                }
                (literal(t[i + 6], namespace)?, i + 7)
            };
            edits.push((spans[i].start..spans[end].end, replacement(t[i + 4], &arg)?));
        } else if alias && *s == "storage" && t.get(i + 1) == Some(&":") {
            if t.get(i + 3..i + 6) != Some(&["(", "name", ")"][..]) {
                return None;
            }
            edits.push((
                spans[i].start..spans[i + 5].end,
                replacement(t[i + 2], "name")?,
            ));
        }
    }
    if edits.is_empty() {
        return None;
    }
    let mut out = text.to_owned();
    for (range, value) in edits.into_iter().rev() {
        out.replace_range(range, &value)
    }
    full_moon::parse(&out).ok()?;
    Some(out)
}

const PROBE: &str = r#"local function verify()
 local w = getModStorage():writer("probe.txt")
 if not w then return false end
 w:write("first\n")
 w:close()
 local a = getModStorage():appender("probe.txt")
 if not a then return false end
 a:write("second\n")
 a:close()
 local r = getModStorage():reader("probe.txt")
 if not r then return false end
 local ok = r:readLine()=="first" and r:readLine()=="second" and r:readLine()==nil
 r:close()
 return ok
end
local ok,done=pcall(verify)
print("PZMS_STORAGE_TRIAL_"..((ok and done) and "PASS" or "FAIL"))
"#;

fn probe(legacy: bool) -> Option<String> {
    if legacy {
        rewrite(PROBE, "trial", false)
    } else {
        Some(PROBE.to_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn two_mods_separate_and_guarded_code_untouched() {
        for ns in ["one", "two"] {
            let out=rewrite("-- getModStorage():appender('x.txt')\nlocal w = getModStorage() : writer('one.json')",ns,false).unwrap();
            assert!(out.contains(&format!(
                "getFileWriter(\"PZMS_{ns}_one.json\", true, false)"
            )));
            assert!(out.starts_with("-- getModStorage()"));
        }
        for name in [
            "'../a.ini'",
            "'file.exe'",
            "'X:/a.txt'",
            "a",
            "'a.txt' .. s",
            "'a.txt', other",
        ] {
            assert!(rewrite(
                &format!("return getModStorage():reader({name})"),
                "x",
                false
            )
            .is_none());
        }
        for s in [
            "local storage=getModStorage()",
            "return mod.getModStorage():reader('a.txt')",
            "if getModStorage then return getModStorage():reader('a.txt') end",
            "local getModStorage=function() end",
            "return getModStorage():delete('a.txt')",
            "--getModStorage()",
        ] {
            assert!(rewrite(s, "x", false).is_none());
        }
        assert!(probe(true).unwrap().contains("true, true"));
    }
    #[test]
    #[ignore]
    fn prepare_local_probe() {
        let dir = PathBuf::from(std::env::var("PZMS_PROBE_DIR").unwrap());
        assert_eq!(dir.file_name().unwrap(), "dogs-probe");
        fs::create_dir_all(&dir).unwrap();
        for legacy in [true, false] {
            fs::write(
                dir.join(if legacy { "legacy.lua" } else { "current.lua" }),
                probe(legacy).unwrap(),
            )
            .unwrap();
        }
    }
}

use crate::studio_home::StudioJoin;
use serde_json::{json, Value};

fn evidence(dir: &Path, legacy: bool) -> &'static str {
    let Ok(bytes) = fs::read(dir.join("console.txt")) else {
        return "pending";
    };
    let log = String::from_utf8_lossy(&bytes);
    let ver = if legacy { "42.22.2" } else { "42.23.0" };
    if !log.contains(&format!("version={ver} ")) {
        return "pending";
    }
    let mut reports = log
        .lines()
        .filter_map(|l| l.split_once("> PZMS_STORAGE_TRIAL_").map(|p| p.1.trim()));
    let Some(first) = reports.next() else {
        return "pending";
    };
    if first != "PASS" || reports.any(|r| r != "PASS") {
        return "failed";
    }
    let file = if legacy {
        "Lua/PZMS_trial_probe.txt"
    } else {
        "mod_storage/pzms_storageprobe/probe.txt"
    };
    if fs::read_to_string(dir.join(file))
        .unwrap_or_default()
        .replace("\r\n", "\n")
        == "first\nsecond\n"
    {
        "passed"
    } else {
        "failed"
    }
}

fn launch_trial(root: &Path, game: &Path, legacy: bool) -> Result<(), String> {
    if !game.is_absolute() || !crate::platform::game_launcher(game).is_file() {
        return Err("install".into());
    }
    refuse_package_change_while_game_runs()?;
    let cache = root.join(format!(
        "run-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(|_| "time")?
            .as_millis()
    ));
    fs::create_dir_all(root).map_err(|_| "folder")?;
    fs::create_dir(&cache).map_err(|_| "busy")?;
    let folder = cache.join("mods/PZMS_StorageProbe");
    fs::create_dir_all(folder.join("common")).map_err(|_| "folder")?;
    fs::create_dir_all(folder.join("42/media/lua/client")).map_err(|_| "folder")?;
    fs::write(
        folder.join("42/mod.info"),
        "name=Studio Storage Probe\nid=PZMS_StorageProbe\n",
    )
    .map_err(|_| "write")?;
    fs::write(
        folder.join("42/media/lua/client/PZMS_StorageProbe.lua"),
        probe(legacy).ok_or("recipe")?,
    )
    .map_err(|_| "write")?;
    fs::write(
        cache.join("mods/default.txt"),
        crate::load_order::ini_parser::build_default_txt(&["PZMS_StorageProbe".to_string()], &[]),
    )
    .map_err(|_| "write")?;
    fs::write(cache.join("mods/reset-mods-42_00.txt"), "initialized\n").map_err(|_| "write")?;
    let physical = crate::game_builds::data_dir::resolved(&cache);
    let mut child = std::process::Command::new(crate::platform::game_launcher(game))
        .current_dir(game)
        .args(["-windowed", "-nosteam", "-modfolders", "mods"])
        .arg(format!("-cachedir={}", physical.to_str().ok_or("path")?))
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|_| "launch")?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

fn outcome(root: &Path, legacy: bool) -> String {
    let Ok(entries) = fs::read_dir(root) else {
        return "unknown".into();
    };
    let Some(run) = entries
        .flatten()
        .filter(|e| {
            e.file_type().is_ok_and(|f| f.is_dir())
                && e.file_name().to_string_lossy().starts_with("run-")
        })
        .max_by_key(|e| e.file_name())
    else {
        return "unknown".into();
    };
    let folder = run.path();
    let result = folder.join("outcome.txt");
    if let Ok(s) = fs::read_to_string(&result) {
        if matches!(s.as_str(), "passed" | "failed") {
            return s;
        }
    }
    let state = evidence(&folder, legacy);
    if state != "pending" {
        let _ = fs::write(result, state);
    }
    state.into()
}

fn lab(z: &Path, game: &Path, legacy: bool) -> Result<PathBuf, String> {
    let api = crate::api_lint::game_api(game, z)?;
    if api.globals.contains("getModStorage") == legacy
        || (legacy
            && !["getFileWriter", "getFileReader"]
                .iter()
                .all(|s| api.globals.contains(*s)))
    {
        return Err("api".into());
    }
    let key = digest(format!(
        "storage-v1:{legacy}:{}:{}",
        api.jar_key,
        probe(legacy).ok_or("recipe")?
    ));
    Ok(z.studio("PZModStudio_Cache")
        .join("storage-trials")
        .join(key))
}

type Files = Vec<(String, String)>;
fn payload(root: &Path, id: &str, name: &str, paths: &[String]) -> Option<Files> {
    if paths.is_empty()
        || paths.len() > 16
        || id.is_empty()
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"_-.".contains(&b))
    {
        return None;
    }
    let mut files = vec![];
    for ver in ["42", "42.22", "42.23"] {
        files.push((
            format!("{ver}/mod.info"),
            format!("name=PZ Mod Studio - Storage (42.22) - {id}\nid={name}\nrequire={id}\n"),
        ));
    }
    let namespace = &digest(id)[..16];
    let mut seen = std::collections::HashSet::new();
    for path in paths {
        let (ver, rel) = path.split_once('/')?;
        if !matches!(ver, "42" | "42.22" | "common")
            || !rel.starts_with("media/lua/client/")
            || !rel.ends_with(".lua")
            || rel.split('/').any(|c| {
                c.is_empty()
                    || c.starts_with('.')
                    || c.ends_with('.')
                    || !c
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
            })
            || !seen.insert(rel.to_ascii_lowercase())
        {
            return None;
        }
        let p = root.join(path);
        if !p
            .canonicalize()
            .ok()?
            .starts_with(root.canonicalize().ok()?)
            || p.metadata().ok()?.len() > 524288
        {
            return None;
        }
        let src = fs::read_to_string(p).ok()?;
        files.push((format!("42.22/{rel}"), rewrite(&src, namespace, false)?));
    }
    Some(files)
}

#[tauri::command]
pub fn storage_family_cmd(
    profile: String,
    action: String,
    target: Option<String>,
    stamp: Option<String>,
) -> Result<Value, String> {
    run(&profile, &action, target.as_deref(), stamp.as_deref())
}
fn run(
    profile: &str,
    action: &str,
    target: Option<&str>,
    stamp: Option<&str>,
) -> Result<Value, String> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _lock = LOCK.try_lock().map_err(|_| "busy")?;
    let paths = crate::vfs::studio_paths();
    let z = &paths.user_zomboid_dir;
    let list = &paths.mod_list_ini_path;
    let current = || crate::instance_manager::active_profile(z).map(|p| p.0);
    if profile.is_empty() || current().as_deref() != Some(profile) {
        return Err("profile".into());
    }
    let ids = read_mod_list_ini(list)?.active_mods;
    let write = |next: &[String]| -> Result<Value, String> {
        refuse_package_change_while_game_runs()?;
        if current().as_deref() != Some(profile) || read_mod_list_ini(list)?.active_mods != ids {
            return Err("changed".into());
        }
        crate::instance_manager::write_game_list(list, next)?;
        Ok(json!({}))
    };
    let prefix = format!("PZMS_Storage_{}_", &digest(profile)[..12]);
    if action == "disable" {
        let name = target.ok_or("id")?;
        if !name
            .strip_prefix(&prefix)
            .is_some_and(|v| v.len() == 16 && v.bytes().all(|c| c.is_ascii_hexdigit()))
            || !ids.iter().any(|v| v == name)
        {
            return Err("id".into());
        }
        return write(
            &ids.iter()
                .filter(|s| s.as_str() != name)
                .cloned()
                .collect::<Vec<_>>(),
        );
    }
    let view = crate::game_builds::view(&paths)?;
    let mut states = vec![];
    let mut keys = String::new();
    for (legacy, ver, key) in [(true, "42.22.2", "legacy"), (false, "42.23.0", "current")] {
        let Some(choice) = view.choices.iter().find(|c| {
            c.version.as_deref() == Some(ver) && c.problem.is_none() && c.data == "normal"
        }) else {
            states.push("missing".into());
            continue;
        };
        let game = Path::new(&choice.dir);
        let Ok(root) = lab(Path::new(z), game, legacy) else {
            states.push("missing".into());
            continue;
        };
        if action == key {
            launch_trial(&root, game, legacy)?;
            return Ok(json!({}));
        }
        keys.push_str(&root.to_string_lossy());
        states.push(outcome(&root, legacy));
    }
    if !matches!(action, "scan" | "enable") {
        return Err("action".into());
    }
    let mut rows = vec![];
    let mut remaining: Vec<_> = ids
        .iter()
        .filter(|s| s.starts_with(&prefix))
        .cloned()
        .collect();
    if states[0] != "missing" {
        let cat = crate::catalog::build_catalog(&paths.workshop_dir, z, Some(42_022));
        let mut todo = ids.clone();
        let mut seen = std::collections::HashSet::new();
        let mut mods = vec![];
        let mut shadow = false;
        while let Some(id) = todo.pop() {
            if !seen.insert(id.clone()) || id.starts_with(&prefix) {
                continue;
            }
            let Some(m) = cat.resolve(&id) else { continue };
            todo.extend(m.info.require.iter().cloned());
            let lua = crate::api_lint::read_mod(
                Path::new(z),
                &m.id,
                Path::new(&m.root_dir),
                Some(42_022),
            );
            shadow |= ["getModStorage", "getFileReader", "getFileWriter"]
                .iter()
                .any(|k| lua.defs.globals.contains(*k));
            mods.push((m, lua));
        }

        for (m, lua) in &mods {
            let id = &m.id;
            let name = format!("{prefix}{}", &digest(id)[..16]);
            let active = ids.contains(&name);
            let mut blocked = shadow
                || !ids.contains(id)
                || ["getModStorage", "getFileReader", "getFileWriter"]
                    .iter()
                    .any(|k| lua.defs.locals.contains(*k));
            let mut inputs = vec![];
            for (path, calls) in &lua.calls {
                let mut found = false;
                for c in calls
                    .iter()
                    .filter(|c| c.kind == "global" && c.name == "getModStorage")
                {
                    found = true;
                    blocked |= c.guarded || !c.when.is_empty() || !c.unless.is_empty();
                }
                if found {
                    inputs.push(path.clone())
                }
            }
            if inputs.is_empty() {
                continue;
            }
            let dir = Path::new(z).join("mods").join(&name);
            let root = Path::new(&m.root_dir);
            let mut status = if id == "CompanionDogs" {
                "special"
            } else {
                "review"
            };
            let mut preview = String::new();
            if !blocked
                && status != "special"
                && !walkdir::WalkDir::new(root).into_iter().any(|e| {
                    e.map_or(true, |e| {
                        e.file_type().is_symlink()
                            || e.path()
                                .extension()
                                .is_some_and(|s| s.eq_ignore_ascii_case("jar"))
                    })
                })
            {
                if let Some(files) = payload(root, id, &name, &inputs) {
                    let collision = mods.iter().any(|(other, _)| {
                        if other.id == *id {
                            return false;
                        }
                        let base = Path::new(&other.root_dir);
                        files.iter().skip(3).any(|(file, _)| {
                            ["", "common", "42", "42.22"]
                                .iter()
                                .any(|v| base.join(v).join(&file[6..]).try_exists().unwrap_or(true))
                        })
                    }) || cat.get(&name).is_some_and(|x| {
                        Path::new(&x.root_dir).canonicalize().ok() != dir.canonicalize().ok()
                    });
                    if !collision
                        && (super::companion::exact(&dir, &files)
                            || (!active && dir.symlink_metadata().is_err()))
                    {
                        preview = digest(
                            serde_json::to_vec(&(&keys, &files, &ids, &lua.fingerprint))
                                .map_err(|_| "hash")?,
                        );
                        status = if active {
                            "on"
                        } else if states == ["passed", "passed"] {
                            "ready"
                        } else {
                            "wait"
                        };
                        if action == "enable"
                            && target == Some(id.as_str())
                            && status == "ready"
                            && stamp == Some(preview.as_str())
                        {
                            refuse_package_change_while_game_runs()?;
                            super::companion::install(&dir, &files)?;
                            let mut next = ids.clone();
                            next.push(name);
                            return write(&next);
                        }
                    }
                }
            }
            if active && status != "on" {
                status = "stale"
            }
            remaining.retain(|v| v != &name);
            rows.push(json!({"id":id,"name":name,"state":status,"files":inputs,"stamp":preview}));
        }
    }
    for name in remaining {
        rows.push(json!({"id":name,"name":name,"state":"stale","files":[]}))
    }
    if action != "scan" {
        return Err("changed".into());
    }
    Ok(json!({"states":states,"rows":rows}))
}

#[cfg(test)]
mod learning {
    use super::*;
    fn scratch(label: &str) -> PathBuf {
        let path = std::env::temp_dir().join(format!(
            "pzms-storage-{label}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&path).unwrap();
        path
    }
    #[test]
    fn proof_requires_data_and_right_version() {
        let d = &scratch("proof");
        fs::write(
            d.join("console.txt"),
            "version=42.22.2 test\nf:0> PZMS_STORAGE_TRIAL_PASS\n",
        )
        .unwrap();
        assert_eq!(evidence(d, false), "pending");
        assert_eq!(evidence(d, true), "failed");
        fs::create_dir(d.join("Lua")).unwrap();
        fs::write(d.join("Lua/PZMS_trial_probe.txt"), "first\nsecond\n").unwrap();
        assert_eq!(evidence(d, true), "passed");
        fs::write(
            d.join("console.txt"),
            "version=42.22.2 test\nf:0> PZMS_STORAGE_TRIAL_PASS\nf:0> PZMS_STORAGE_TRIAL_FAIL\n",
        )
        .unwrap();
        assert_eq!(evidence(d, true), "failed");
        fs::remove_dir_all(d).unwrap();
    }
    #[test]
    fn generated_copy_is_version_scoped() {
        let root = &scratch("copy");
        let path = "42/media/lua/client/newmod.lua";
        let original = "local f=getModStorage():reader('data.cfg')";
        fs::create_dir_all(root.join("42/media/lua/client")).unwrap();
        fs::write(root.join(path), original).unwrap();
        let files = payload(root, "Example", "Local", &[path.into()]).unwrap();
        let overlay = root.join("Local");
        super::super::companion::install(&overlay, &files).unwrap();
        assert!(overlay.join("42.22/media/lua/client/newmod.lua").is_file());
        assert!(!overlay.join("42.23/media").exists());
        assert_eq!(fs::read_to_string(root.join(path)).unwrap(), original);
        assert!(payload(
            root,
            "Example",
            "Local",
            &["42/media/lua/client/../file.lua".into()]
        )
        .is_none());
        fs::remove_dir_all(root).unwrap();
    }
}

#[cfg(test)]
#[test]
#[ignore]
fn verify_real_trials() {
    let base = PathBuf::from(std::env::var("PZMS_TRIAL_BASE").unwrap());
    let exe_dir = Some(PathBuf::from(std::env::var("PZMS_OWNER_DIR").unwrap()));
    crate::studio_home::with_test_env(
        crate::studio_home::Env {
            exe_dir,
            ..Default::default()
        },
        || {
            let user = std::env::var("PZMS_TRIAL_USER").unwrap();
            let z = Path::new(&user);
            assert!(z.is_absolute() && z.join("mods/default.txt").is_file());
            let profile = crate::instance_manager::active_profile(&user).unwrap().0;
            assert!(z
                .join("mods")
                .join(format!("PZMS_Dogs4222_{}", &digest(&profile)[..12]))
                .is_dir());
            let mut roots = vec![];
            for (legacy, ver, env, script, log) in [
                (
                    true,
                    "42.22",
                    "PZMS_OLD_GAME",
                    "legacy.lua",
                    "family4222.log",
                ),
                (
                    false,
                    "42.23",
                    "PZMS_NEW_GAME",
                    "current.lua",
                    "family4223.log",
                ),
            ] {
                let game = PathBuf::from(std::env::var(env).unwrap());
                let actual = fs::read_to_string(base.join(format!(
                    "mods/PZMS_StorageProbe/{ver}/media/lua/client/PZMS_StorageProbe.lua"
                )))
                .unwrap();
                assert_eq!(actual, probe(legacy).unwrap(), "{script}");
                let root = lab(z, &game, legacy).unwrap();
                let proof = PathBuf::from(std::env::var("PZMS_PROBE_DIR").unwrap()).join(ver);
                fs::create_dir_all(&proof).unwrap();
                let relative = if legacy {
                    "Lua/PZMS_trial_probe.txt"
                } else {
                    "mod_storage/pzms_storageprobe/probe.txt"
                };
                fs::create_dir_all(proof.join(relative).parent().unwrap()).unwrap();
                fs::copy(base.join(relative), proof.join(relative)).unwrap();
                let lines = fs::read(base.join(log)).unwrap();
                let report = String::from_utf8_lossy(&lines)
                    .lines()
                    .filter(|s| s.contains("> version=42.") || s.contains("> PZMS_STORAGE_TRIAL_"))
                    .collect::<Vec<_>>()
                    .join("\n");
                fs::write(proof.join("console.txt"), report).unwrap();
                assert_eq!(evidence(&proof, legacy), "passed");
                roots.push((root, legacy, proof, relative));
            }
            for (root, legacy, proof, relative) in roots {
                let run = root.join("run-0000000000000-verified");
                if !run.exists() {
                    fs::create_dir_all(run.join(relative).parent().unwrap()).unwrap();
                    fs::copy(proof.join(relative), run.join(relative)).unwrap();
                    fs::copy(proof.join("console.txt"), run.join("console.txt")).unwrap();
                }
                assert_eq!(outcome(&root, legacy), "passed");
            }
        },
    );
}
