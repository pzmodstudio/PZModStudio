use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{fs, path::Path};

use crate::load_order::ini_parser::atomic_write;
use crate::server_manager::java_mods::has_zb_argument;

#[derive(Serialize, Deserialize, Default)]
struct Watch {
    install: String,
    buddy: bool,
    shenandoah: bool,
    memory: bool,
}

#[derive(Serialize)]
pub struct Review {
    enabled: bool,
    changes: Vec<(String, String)>,
    stamp: String,
    missing: bool,
    backup: Option<String>,
    install: String,
}

fn plain(p: &Path) -> bool {
    fs::symlink_metadata(p).is_ok_and(|m| m.is_file() && m.len() > 0)
}

fn plan(
    root: &Path,
    doc: &mut Value,
    watch: &Watch,
    active: bool,
    mb: Option<u64>,
) -> Result<Review, String> {
    let mut changes = vec![];
    let mut missing = false;
    let mut heap = Vec::new();
    let mut collector = Vec::new();
    let mut buddy = false;
    for (scope, ptr) in ["/vmArgs", "/windows/10.0.17134/vmArgs"]
        .into_iter()
        .enumerate()
    {
        let Some(list) = doc.pointer(ptr) else {
            if scope == 0 {
                return Err("format".into());
            }
            continue;
        };
        for (i, item) in list.as_array().ok_or("format")?.iter().enumerate() {
            let arg = item.as_str().ok_or("format")?;
            let key = format!("{ptr}/{i}");
            if arg.starts_with("-Xmx") {
                heap.push((key.clone(), arg.to_owned()));
            }
            if arg.starts_with("-XX:+Use") && arg.ends_with("GC") {
                collector.push((key, arg.to_owned()));
            }
            buddy |= has_zb_argument(arg);
        }
    }
    let install = root.to_string_lossy().into_owned();
    let enabled = watch.install == install;
    if enabled && watch.memory {
        if let Some(n) = mb.filter(|n| (1024..=131072).contains(n)) {
            let target = format!("-Xmx{n}m");
            match &heap[..] {
                [] => {
                    changes.push((String::new(), target.clone()));
                    doc["vmArgs"].as_array_mut().unwrap().push(json!(target));
                }
                [(key, value)] => {
                    if value.len() > 16 {
                        return Err("format".into());
                    }
                    if crate::game_memory::parse_xmx(value).ok_or("format")? != n {
                        changes.push((value.clone(), target.clone()));
                        *doc.pointer_mut(key).unwrap() = json!(target);
                    }
                }
                _ => return Err("format".into()),
            }
        }
    }
    if enabled && watch.shenandoah {
        let target = "-XX:+UseShenandoahGC";
        match &collector[..] {
            [] => {
                changes.push((String::new(), target.into()));
                doc["vmArgs"].as_array_mut().unwrap().push(json!(target));
            }
            [(key, value)]
                if matches!(
                    value.as_str(),
                    "-XX:+UseZGC" | "-XX:+UseG1GC" | "-XX:+UseParallelGC" | "-XX:+UseSerialGC"
                ) =>
            {
                changes.push((value.clone(), target.into()));
                *doc.pointer_mut(key).unwrap() = json!(target);
            }
            [(_, value)] if value == target => (),
            _ => return Err("format".into()),
        }
    }
    if enabled && active && watch.buddy {
        missing = ["zbNative.dll", "ZombieBuddy.jar"]
            .iter()
            .any(|p| !plain(&root.join(p)));
        if !buddy {
            changes.push((String::new(), "-agentlib:zbNative".into()));
            doc["vmArgs"]
                .as_array_mut()
                .unwrap()
                .push(json!("-agentlib:zbNative"));
        }
    }
    Ok(Review {
        enabled,
        changes,
        missing,
        install,
        backup: None,
        stamp: String::new(),
    })
}

fn run(
    root: &Path,
    config: &Path,
    active: bool,
    mb: Option<u64>,
    action: &str,
    expected: &str,
    confirmed: bool,
) -> Result<Review, String> {
    let file = root.join("ProjectZomboid64.json");
    if !plain(&file) {
        return Err("missing".into());
    }
    let raw = fs::read(&file).map_err(|_| "read")?;
    let mut doc: Value = serde_json::from_slice(&raw).map_err(|_| "format")?;
    let saved = match fs::read(config) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => b"{}".to_vec(),
        Err(_) => return Err("read".into()),
    };
    let mut watch: Watch = if saved == b"{}" {
        Watch::default()
    } else {
        serde_json::from_slice(&saved).map_err(|_| "format")?
    };
    let mut review = plan(root, &mut doc, &watch, active, mb)?;
    let mut hash = Sha256::new();
    hash.update(&raw);
    hash.update(saved);
    hash.update([active as u8]);
    hash.update(mb.unwrap_or_default().to_le_bytes());
    hash.update(serde_json::to_vec(&review).map_err(|_| "format")?);
    review.stamp = format!("{:x}", hash.finalize());
    if action == "check" {
        return Ok(review);
    }
    if !confirmed || review.stamp != expected {
        return Err("changed".into());
    }
    if action == "remember" && !review.enabled {
        let args = ["/vmArgs", "/windows/10.0.17134/vmArgs"]
            .into_iter()
            .filter_map(|ptr| doc.pointer(ptr)?.as_array())
            .flatten()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>();
        watch = Watch {
            install: review.install.clone(),
            buddy: active && args.contains(&"-agentlib:zbNative"),
            shenandoah: args.contains(&"-XX:+UseShenandoahGC"),
            memory: mb.is_some(),
        };
        if !watch.buddy && !watch.shenandoah && !watch.memory {
            return Err("missing".into());
        }
    } else if action == "forget" && review.enabled {
        watch = Watch::default();
    } else if action == "restore" && review.enabled && !review.missing && !review.changes.is_empty()
    {
        let backup = crate::server_manager::java_mods::write_launcher(root, &raw, &doc)?;
        let mut result = run(root, config, active, mb, "check", "", false)?;
        result.backup = Some(backup.to_string_lossy().into_owned());
        return Ok(result);
    } else {
        return Err("invalid".into());
    }
    atomic_write(
        config,
        serde_json::to_vec_pretty(&watch).map_err(|_| "format")?,
    )
    .map_err(|_| "write")?;
    run(root, config, active, mb, "check", "", false)
}

#[tauri::command]
pub fn launcher_review_cmd(
    action: String,
    expected: String,
    confirmed: bool,
) -> Result<Option<Review>, String> {
    if !cfg!(windows) {
        return Ok(None);
    }
    let _guard = crate::server_manager::java_mods::LAUNCH_LOCK
        .try_lock()
        .map_err(|_| "busy")?;
    if action == "restore" && crate::sandbox::find_running_pz_pid().is_some() {
        return Err("busy".into());
    }
    let paths = crate::vfs::studio_paths();
    let root = Path::new(&paths.pz_install_dir);
    if !root.is_absolute() || !plain(&root.join("ProjectZomboid64.exe")) {
        return Ok(None);
    }
    let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).map_err(|_| "missing")?;
    let active = crate::load_order::ini_parser::try_parse_default_txt(&z.join("mods/default.txt"))
        .is_some_and(|ids| {
            ids.iter().any(|id| {
                id.rsplit('/')
                    .next()
                    .unwrap_or(id)
                    .eq_ignore_ascii_case("ZombieBuddy")
            })
        });
    let config = crate::studio_home::settings_path("launcher-watch.json").ok_or("missing")?;
    run(
        root,
        &config,
        active,
        crate::game_memory::read_chosen(&z),
        &action,
        &expected,
        confirmed,
    )
    .map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn restore_requires_consent_and_fresh_preview() {
        let root = std::env::temp_dir().join(format!(
            "pz-review-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&root).unwrap();
        let config = root.join("watch.json");
        let file = root.join("ProjectZomboid64.json");
        let check = |action, stamp, confirmed| {
            run(&root, &config, true, Some(12288), action, stamp, confirmed)
        };
        let good = json!({"vmArgs":["-agentlib:zbNative","-Xmx12g"],"windows":{"10.0.17134":{"vmArgs":["-XX:+UseShenandoahGC"]}}});
        fs::write(&file, good.to_string()).unwrap();
        let before = check("check", "", false).unwrap();
        assert!(!before.enabled);
        assert!(!config.exists());
        let remembered = check("remember", &before.stamp, true).unwrap();
        assert!(remembered.enabled && remembered.missing);
        for name in ["ZombieBuddy.jar", "zbNative.dll"] {
            fs::write(root.join(name), "fixture").unwrap();
        }
        let reset = json!({"vmArgs":["-Xmx3072m","-Dnew=1"],"windows":{"10.0.17134":{"vmArgs":["-XX:+UseZGC"]},"6.1":{"vmArgs":["-XX:+UseG1GC"]}}});
        fs::write(&file, reset.to_string()).unwrap();
        let preview = check("check", "", false).unwrap();
        assert_eq!(preview.changes.len(), 3);
        assert!(check("restore", &preview.stamp, false).is_err());
        fs::write(&file, format!("{reset} ")).unwrap();
        assert!(check("restore", &preview.stamp, true).is_err());
        let now = check("check", "", false).unwrap();
        let done = check("restore", &now.stamp, true).unwrap();
        assert!(done.changes.is_empty());
        assert_eq!(
            fs::read_to_string(done.backup.unwrap()).unwrap(),
            format!("{reset} ")
        );
        let restored: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
        assert_eq!(restored["windows"]["6.1"], reset["windows"]["6.1"]);
        assert_eq!(
            restored["vmArgs"],
            json!(["-Xmx12288m", "-Dnew=1", "-agentlib:zbNative"])
        );
        assert!(!check("forget", &done.stamp, true).unwrap().enabled);
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn respects_inactive_mod_and_rejects_ambiguous_flags() {
        let root = Path::new("game");
        let watch = Watch {
            install: "game".into(),
            buddy: true,
            shenandoah: true,
            memory: true,
        };
        let mut doc = json!({"vmArgs":["-Xmx6G","-XX:+UseShenandoahGC"]});
        assert!(plan(root, &mut doc, &watch, false, Some(6144))
            .unwrap()
            .changes
            .is_empty());
        doc["vmArgs"]
            .as_array_mut()
            .unwrap()
            .push(json!("-XX:+UseZGC"));
        assert!(plan(root, &mut doc, &watch, true, None).is_err());
    }
}
