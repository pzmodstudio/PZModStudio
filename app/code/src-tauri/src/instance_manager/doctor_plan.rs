use super::*;
use crate::catalog::{self, SuggestedFix};
use crate::load_order::ini_parser::{
    atomic_write, build_default_txt, read_existing_maps, try_parse_default_txt,
};
use std::path::{Path, PathBuf};

const STALE: &str = "plan_changed";

fn require(ok: bool) -> Result<(), String> {
    if ok {
        Ok(())
    } else {
        Err(STALE.into())
    }
}

struct Change {
    path: PathBuf,
    old: Option<Vec<u8>>,
    new: Option<Vec<u8>>,
}

fn read(path: &Path) -> Result<Vec<u8>, String> {
    fs::read(path).map_err(|e| e.to_string())
}

fn maybe_read(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn put(path: &Path, content: &Option<Vec<u8>>) -> std::io::Result<()> {
    match content {
        Some(bytes) => atomic_write(path, bytes),
        None => fs::remove_file(path),
    }
}

fn commit(root: &Path, changes: &[Change], ready: impl Fn() -> bool) -> Result<String, String> {
    commit_at(root, &timestamp()?, changes, ready)
}

fn timestamp() -> Result<String, String> {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    Ok(stamp.to_string())
}

fn commit_at(
    root: &Path,
    stamp: &str,
    changes: &[Change],
    ready: impl Fn() -> bool,
) -> Result<String, String> {
    let folder = root.join(stamp);
    fs::create_dir_all(root)
        .and_then(|_| fs::create_dir(&folder))
        .map_err(|e| e.to_string())?;
    for c in changes {
        let copy = folder.join(c.path.file_name().ok_or(STALE)?);
        if let Some(bytes) = &c.old {
            fs::write(&copy, bytes).map_err(|e| e.to_string())?;
            require(read(&copy)? == *bytes)?;
        } else {
            let marker = copy.with_extension("absent");
            fs::write(&marker, b"absent").map_err(|e| e.to_string())?;
            require(read(&marker)? == b"absent")?;
        }
    }
    require(
        ready()
            && changes
                .iter()
                .all(|c| maybe_read(&c.path).as_ref().ok() == Some(&c.old)),
    )?;
    for (i, c) in changes.iter().enumerate() {
        let unchanged = maybe_read(&c.path).as_ref().ok() == Some(&c.old);
        if !unchanged
            || put(&c.path, &c.new).is_err()
            || maybe_read(&c.path).as_ref().ok() != Some(&c.new)
        {
            let mut restored = true;
            for old in changes[..i + usize::from(unchanged)].iter().rev() {
                if maybe_read(&old.path).as_ref().ok() == Some(&old.new) {
                    let _ = put(&old.path, &old.old);
                }
                restored &= maybe_read(&old.path).as_ref().ok() == Some(&old.old);
            }
            return Err(format!(
                "{} {}",
                if restored {
                    "restored"
                } else {
                    "inspect_backup"
                },
                folder.display()
            ));
        }
    }
    Ok(folder.display().to_string())
}

fn simulate(
    inst: &mut AppInstance,
    fixes: &[SuggestedFix],
    expected: &[String],
) -> Result<(), String> {
    let mut members = inst.member_ids();
    for fix in fixes {
        match fix {
            SuggestedFix::EnableMod { mod_id } => {
                require(!inst.active_mod_ids.contains(mod_id) && inst.load_order.contains(mod_id))?;
                inst.active_mod_ids.push(mod_id.clone());
                if !members.contains(mod_id) {
                    members.push(mod_id.clone());
                }
            }
            SuggestedFix::MoveBefore { mod_id, before } => {
                require(
                    inst.active_mod_ids.contains(mod_id) && inst.active_mod_ids.contains(before),
                )?;
                let from = inst
                    .load_order
                    .iter()
                    .position(|x| x == mod_id)
                    .ok_or(STALE)?;
                let to = inst
                    .load_order
                    .iter()
                    .position(|x| x == before)
                    .ok_or(STALE)?;
                require(from > to)?;
                let moved = inst.load_order.remove(from);
                inst.load_order.insert(to, moved);
            }
            _ => return Err(STALE.into()),
        }
    }
    let active: Vec<_> = inst
        .load_order
        .iter()
        .filter(|id| inst.active_mod_ids.contains(id))
        .cloned()
        .collect();
    require(
        active == expected
            && inst.active_mod_ids.len() == active.len()
            && inst.active_mod_ids.iter().all(|id| active.contains(id)),
    )?;
    inst.active_mod_ids = active;
    inst.members = Some(members);
    Ok(())
}

#[tauri::command]
pub fn apply_doctor_plan_cmd(
    profile: String,
    label: String,
    current: Vec<String>,
    expected: Vec<String>,
    fixes: Vec<SuggestedFix>,
) -> Result<String, String> {
    let paths = crate::vfs::studio_paths();
    require(crate::sandbox::find_running_pz_pid().is_none())?;
    let catalog_now = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    apply_at(
        &paths,
        &label,
        &catalog_now,
        profile,
        current,
        expected,
        fixes,
        || crate::sandbox::find_running_pz_pid().is_none(),
    )
}

fn apply_at(
    paths: &crate::vfs::StudioPaths,
    label: &str,
    cat: &catalog::ModCatalog,
    profile: String,
    current: Vec<String>,
    expected: Vec<String>,
    fixes: Vec<SuggestedFix>,
    ready: impl Fn() -> bool,
) -> Result<String, String> {
    require(
        !fixes.is_empty()
            && !current.is_empty()
            && current != expected
            && expected
                .iter()
                .all(|s| !s.is_empty() && s.trim() == s && !s.contains([',', '\n', '\r'])),
    )?;

    let before = catalog::health_report(cat, &current);
    let after = catalog::health_report(cat, &expected);
    for fix in &fixes {
        let id = match fix {
            SuggestedFix::EnableMod { mod_id } | SuggestedFix::MoveBefore { mod_id, .. } => mod_id,
            _ => return Err(STALE.into()),
        };
        require(
            !id.starts_with("Z_PZModStudio_")
                && !matches!(
                    id.as_str(),
                    "ZombieBuddy" | "Z_ClaudeAgent" | "PZModStudio_Profiler"
                ),
        )?;
        let m = cat
            .mods
            .iter()
            .find(|m| &m.id == id && m.shadowed_by.is_none())
            .ok_or(STALE)?;
        require(crate::java_patches::jar_of(m, cat.game_version_int()).is_none())?;
        require(before.issues.iter().any(|i| {
            matches!(
                i.code.as_str(),
                "dependency_not_enabled" | "load_after_order" | "load_before_order"
            ) && i.class().auto_fix
                && i.fixes.contains(fix)
        }))?;
        require(!after.issues.iter().any(|i| i.fixes.contains(fix)))?;
    }
    require(!after.issues.iter().any(|i| {
        matches!(i.state, catalog::IssueState::Act)
            && !before
                .issues
                .iter()
                .any(|b| b.code == i.code && b.mod_id == i.mod_id && b.related == i.related)
    }))?;
    save_list(paths, label, profile, current, expected, Some(fixes), ready)
}

fn save_list(
    paths: &crate::vfs::StudioPaths,
    label: &str,
    profile: String,
    current: Vec<String>,
    expected: Vec<String>,
    fixes: Option<Vec<SuggestedFix>>,
    ready: impl Fn() -> bool,
) -> Result<String, String> {
    let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    let _held = lock_profiles(&z)?;
    let _list = crate::file_lock::hold_store(&z, "mod_list.lock")?;
    let dir = get_instances_dir(&paths.user_zomboid_dir)?;
    let (path, mut inst) = find_active(&dir).ok_or(STALE)?;
    require(inst.id == profile && inst.active_mod_ids == current && !hunt_running(&z))?;
    let master = z.studio("PZModStudio_MasterLoadOrder.json");
    let game = z.join("mods/default.txt");
    let link = z.join("Lua").join(crate::studio_link::LINK_FILE);
    let old = read(&path)?;
    let mut data: serde_json::Value = serde_json::from_slice(&old).map_err(|_| STALE)?;
    let master_old = read(&master)?;
    let mut saved: serde_json::Value = serde_json::from_slice(&master_old).map_err(|_| STALE)?;
    let game_old = read(&game)?;
    require(
        saved["active_profile_id"] == profile
            && saved["active_mod_ids"] == serde_json::json!(current)
            && data["active_mod_ids"] == saved["active_mod_ids"]
            && data["load_order"] == serde_json::json!(inst.load_order)
            && try_parse_default_txt(&game).as_ref() == Some(&current),
    )?;
    if let Some(fixes) = fixes {
        simulate(&mut inst, &fixes, &expected)?;
    } else {
        let mut members = inst.member_ids();
        for id in &expected {
            require(inst.load_order.contains(id))?;
            if !members.contains(id) {
                members.push(id.clone());
            }
        }
        let mut ordered = expected.iter();
        for id in &mut inst.load_order {
            if expected.contains(id) {
                *id = ordered.next().ok_or(STALE)?.clone();
            }
        }
        require(ordered.next().is_none())?;
        inst.members = Some(members);
        inst.active_mod_ids = expected.clone();
    }
    for obj in [&mut data, &mut saved] {
        obj["active_mod_ids"] = serde_json::json!(expected);
        obj["load_order"] = serde_json::json!(inst.load_order);
    }
    data["members"] = serde_json::json!(inst.member_ids());
    let mut others = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let p = entry.map_err(|e| e.to_string())?.path();
        if p != path && p.extension().is_some_and(|e| e == "json") {
            let other = read_instance(&p).ok_or(STALE)?;
            require(!other.is_active)?;
            for id in other.member_ids() {
                if !others.contains(&id) {
                    others.push(id);
                }
            }
        }
    }
    let text =
        crate::studio_link::link_file_text(&profile, &inst.name, &inst.member_ids(), &others);
    let game_text = build_default_txt(&expected, &read_existing_maps(&game));
    let changes = [
        Change {
            path,
            old: Some(old),
            new: Some(serde_json::to_vec_pretty(&data).map_err(|_| STALE)?),
        },
        Change {
            path: master,
            old: Some(master_old),
            new: Some(serde_json::to_vec_pretty(&saved).map_err(|_| STALE)?),
        },
        Change {
            old: Some(read(&link)?),
            path: link,
            new: Some(text.into_bytes()),
        },
        Change {
            path: game,
            old: Some(game_old),
            new: Some(game_text.into_bytes()),
        },
    ];
    remember(&z, &profile, label, changes.into(), || {
        ready() && !hunt_running(&z)
    })
}

mod history;
use history::{remember, restore};

#[tauri::command]
pub fn doctor_history_cmd(profile: String) -> Result<Option<history::Ticket>, String> {
    let z = crate::zomboid_folder::chosen()?;
    let _held = lock_profiles(&z)?;
    let (_, inst) = find_active(&z.studio("PZModStudio_Instances")).ok_or(STALE)?;
    require(inst.id == profile)?;
    history::latest(&z, &profile)
}

#[tauri::command]
pub fn undo_doctor_change_cmd(profile: String, folder: String) -> Result<String, String> {
    let z = crate::zomboid_folder::chosen()?;
    restore(&z, &profile, &folder, || {
        crate::sandbox::find_running_pz_pid().is_none()
    })
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Annotation {
    Notes {
        entries: Vec<(String, String, String)>,
    },
    Group {
        name: String,
        ids: Vec<String>,
    },
}

#[tauri::command]
pub fn doctor_annotation_cmd(
    profile: String,
    label: String,
    annotation: Annotation,
) -> Result<String, String> {
    let z = crate::zomboid_folder::chosen()?;
    annotate(&z, &profile, &label, annotation, || {
        crate::sandbox::find_running_pz_pid().is_none()
    })
}

fn annotate(
    z: &Path,
    profile: &str,
    label: &str,
    annotation: Annotation,
    ready: impl Fn() -> bool,
) -> Result<String, String> {
    use crate::mod_meta::{self, ModGroup, ModMeta};
    let _held = lock_profiles(z)?;
    let _meta = crate::file_lock::hold_store(z, "mod_meta.lock")?;
    let (_, inst) = find_active(&z.studio("PZModStudio_Instances")).ok_or(STALE)?;
    require(inst.id == profile && !hunt_running(z))?;
    let path = z.studio(mod_meta::META_FILE);
    let link = z.join("Lua").join(mod_meta::LINK_META_FILE);
    let old = maybe_read(&path)?;
    let mut all: ModMeta =
        serde_json::from_slice(old.as_deref().unwrap_or(b"{}")).map_err(|_| STALE)?;
    match annotation {
        Annotation::Notes { entries } => {
            require(!entries.is_empty())?;
            for (id, was, text) in entries {
                require(
                    !id.is_empty()
                        && !text.trim().is_empty()
                        && crate::studio_mods::note(&id).is_none()
                        && all.studio_notes.get(&id).map(String::as_str).unwrap_or("") == was
                        && was != text.trim(),
                )?;
                all.studio_notes.insert(id, text.trim().into());
            }
        }
        Annotation::Group { name, ids } => {
            let name = name.trim();
            require(
                !name.is_empty()
                    && !name.eq_ignore_ascii_case(crate::studio_mods::GROUP)
                    && !ids.is_empty()
                    && ids.iter().collect::<std::collections::HashSet<_>>().len() == ids.len()
                    && ids.iter().all(|id| inst.active_mod_ids.contains(id)),
            )?;
            require(!all.groups.iter().any(|g| {
                g.profile.as_deref() == Some(profile)
                    && (g.name.trim().to_lowercase() == name.to_lowercase()
                        || g.mods.iter().any(|id| ids.contains(id)))
            }))?;
            all.groups.push(ModGroup {
                name: name.into(),
                profile: Some(profile.into()),
                mods: ids,
                by_studio: true,
                ..Default::default()
            });
            all.groups.sort_by_key(|g| g.name.to_lowercase());
        }
    }
    let changes = [
        Change {
            path,
            old,
            new: Some(serde_json::to_vec_pretty(&all).map_err(|_| STALE)?),
        },
        Change {
            old: maybe_read(&link)?,
            path: link,
            new: Some(mod_meta::link_text(&mod_meta::scoped(&all, Some(profile))).into_bytes()),
        },
    ];
    remember(z, profile, label, changes.into(), ready)
}
#[tauri::command]
pub fn doctor_toggle_cmd(
    profile: String,
    label: String,
    current: Vec<String>,
    expected: Vec<String>,
    target: String,
) -> Result<String, String> {
    let paths = crate::vfs::studio_paths();
    require(crate::sandbox::find_running_pz_pid().is_none())?;
    let cat = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    validate_toggle(&cat, &target, &current, &expected)?;
    save_list(&paths, &label, profile, current, expected, None, || {
        crate::sandbox::find_running_pz_pid().is_none()
    })
}

fn validate_toggle(
    cat: &catalog::ModCatalog,
    target: &str,
    current: &[String],
    expected: &[String],
) -> Result<(), String> {
    let on = !current.iter().any(|id| id == target);
    require(
        on == expected.iter().any(|id| id == target)
            && expected
                .iter()
                .collect::<std::collections::HashSet<_>>()
                .len()
                == expected.len(),
    )?;
    for id in current.iter().chain(expected) {
        let was = current.contains(id);
        let now = expected.contains(id);
        if was == now {
            continue;
        }
        require(
            now == on
                && !id.starts_with("Z_PZModStudio_")
                && !id.is_empty()
                && id.trim() == id
                && !id.contains([',', '\r', '\n']),
        )?;
        require(
            id == target
                || if on {
                    catalog::requires_reach(cat, target, id)
                } else {
                    catalog::requires_reach(cat, id, target)
                },
        )?;
        if on {
            require(cat.get(id).is_some())?;
        }
    }
    require(
        current
            .iter()
            .filter(|id| expected.contains(id))
            .eq(expected.iter().filter(|id| current.contains(id))),
    )?;
    let before = catalog::health_report(cat, current);
    let after = catalog::health_report(cat, expected);
    require(!after.issues.iter().any(|i| {
        matches!(i.state, catalog::IssueState::Act)
            && !before
                .issues
                .iter()
                .any(|b| b.code == i.code && b.mod_id == i.mod_id && b.related == i.related)
    }))?;
    require(!after.issues.iter().any(|i| {
        i.code == "dependency_not_enabled"
            && i.fixes
                .iter()
                .any(|f| matches!(f,SuggestedFix::EnableMod{mod_id} if current.contains(mod_id)))
    }))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore]
    fn undo_after_restart() {
        let Some(z) = crate::file_lock::race::dir() else {
            return;
        };
        let _home = crate::zomboid_folder::empty_test_home();
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let ticket = doctor_history_cmd("p".into()).unwrap().unwrap();
        assert_eq!(ticket.label, "Pair");
        assert!(ticket.metadata);
        assert!(doctor_history_cmd("other".into()).is_err());
        restore(&z, "p", &ticket.folder, || true).unwrap();
        assert_eq!(
            doctor_history_cmd("p".into()).unwrap().unwrap().label,
            "Note"
        );
    }

    #[test]
    fn full_plan_checks_fresh_requirements_and_backs_up_all_four_files() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!(
            "pzms-exec-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let z = root.join("Zomboid");
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let paths = crate::vfs::StudioPaths {
            user_zomboid_dir: z.to_string_lossy().into_owned(),
            workshop_dir: root.join("Workshop").to_string_lossy().into_owned(),
            ..Default::default()
        };
        for (id, extra) in [("A", "require=B"), ("B", "")] {
            let place = z.join("mods").join(id).join("42");
            fs::create_dir_all(&place).unwrap();
            fs::write(
                place.join("mod.info"),
                format!("id={id}\nname={id}\n{extra}\n"),
            )
            .unwrap();
        }
        let profile: AppInstance = serde_json::from_value(serde_json::json!({"id":"p","name":"test","created_at":"","is_active":true,"load_order":["B","A"],"active_mod_ids":["A"],"members":["A"]})).unwrap();
        let path = dir.join("p.json");
        write_instance(&path, &profile).unwrap();
        write_master(&z, &profile);
        crate::studio_link::write_link_file(&z, "p", "test", &profile.member_ids(), &[]).unwrap();
        let game = z.join("mods/default.txt");
        fs::write(
            &game,
            build_default_txt(&profile.active_mod_ids, &["Map1".into()]),
        )
        .unwrap();
        let originals = [
            path.clone(),
            game.clone(),
            z.join("PZModStudio_MasterLoadOrder.json"),
            z.join("Lua").join(crate::studio_link::LINK_FILE),
        ]
        .map(|p| (p.clone(), read(&p).unwrap()));
        let cat =
            catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, Some(42_023));
        let expected = vec!["B".to_owned(), "A".to_owned()];
        let run = |id: &str| {
            apply_at(
                &paths,
                "Enable B",
                &cat,
                id.into(),
                profile.active_mod_ids.clone(),
                expected.clone(),
                vec![SuggestedFix::EnableMod { mod_id: "B".into() }],
                || true,
            )
        };
        assert!(run("wrong").is_err());
        let backup = run("p").unwrap();
        assert!(run("p").is_err());
        assert_eq!(try_parse_default_txt(&game), Some(expected.clone()));
        assert_eq!(read_existing_maps(&game), ["Map1"]);
        assert_eq!(read_instance(&path).unwrap().active_mod_ids, expected);
        for (file, bytes) in originals.clone() {
            assert_eq!(
                read(&Path::new(&backup).join(file.file_name().unwrap())).unwrap(),
                bytes
            );
        }
        assert!(restore(&z, "wrong", &backup, || true).is_err());
        assert!(restore(&z, "p", &backup, || false).is_err());
        let saved = read(&game).unwrap();
        fs::write(&game, b"external").unwrap();
        assert!(restore(&z, "p", &backup, || true).is_err());
        assert_eq!(read(&game).unwrap(), b"external");
        fs::write(&game, &saved).unwrap();
        let undo = restore(&z, "p", &backup, || true).unwrap();
        assert_eq!(read(&Path::new(&undo).join("default.txt")).unwrap(), saved);
        for (file, bytes) in originals {
            assert_eq!(read(&file).unwrap(), bytes);
        }
        assert!(restore(&z, "p", &backup, || true).is_err());
        assert!(validate_toggle(&cat, "B", &expected, &["A".into()]).is_err());
        validate_toggle(&cat, "B", &expected, &[]).unwrap();
        let toggle = save_list(
            &paths,
            "Switch B on",
            "p".into(),
            vec!["A".into()],
            expected.clone(),
            None,
            || true,
        )
        .unwrap();
        let meta = z.studio(crate::mod_meta::META_FILE);
        let notes = || Annotation::Notes {
            entries: vec![("A".into(), "".into(), "test".into())],
        };
        let add = annotate(&z, "p", "Note", notes(), || true).unwrap();
        assert!(annotate(&z, "p", "Note", notes(), || true).is_err());
        let group = annotate(
            &z,
            "p",
            "Pair",
            Annotation::Group {
                name: "Pair".into(),
                ids: expected.clone(),
            },
            || true,
        )
        .unwrap();
        assert!(restore(&z, "p", &add, || true).is_err());
        let backup_meta = Path::new(&group).join(meta.file_name().unwrap());
        let good = read(&backup_meta).unwrap();
        let current = read(&meta).unwrap();
        fs::remove_file(&backup_meta).unwrap();
        assert!(restore(&z, "p", &group, || true).is_err());
        fs::write(&backup_meta, b"broken").unwrap();
        assert!(restore(&z, "p", &group, || true).is_err());
        assert_eq!(read(&meta).unwrap(), current);
        fs::write(&backup_meta, good).unwrap();
        let output = crate::file_lock::race::child(
            "instance_manager::doctor_plan::tests::undo_after_restart",
            &z,
        )
        .output()
        .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stdout)
        );
        assert_eq!(history::latest(&z, "p").unwrap().unwrap().folder, add);
        assert!(history::latest(&z, "other").unwrap().is_none());
        let restored: crate::mod_meta::ModMeta =
            serde_json::from_slice(&read(&meta).unwrap()).unwrap();
        assert!(restored.groups.is_empty());
        assert_eq!(restored.studio_notes["A"], "test");
        restore(&z, "p", &add, || true).unwrap();
        assert!(!meta.exists());
        restore(&z, "p", &toggle, || true).unwrap();
        assert!(history::latest(&z, "p").unwrap().is_none());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn preview_must_match_and_preserve_inactive_members() {
        let mut profile: AppInstance = serde_json::from_value(serde_json::json!({"id":"A","name":"A","is_active":true,"created_at":"","active_mod_ids":["A","B"],"load_order":["C","D","A","B"],"members":["D","A","B"]})).unwrap();
        let steps = [
            SuggestedFix::EnableMod { mod_id: "C".into() },
            SuggestedFix::MoveBefore {
                mod_id: "B".into(),
                before: "A".into(),
            },
        ];
        assert!(simulate(&mut profile.clone(), &steps, &["C".into()]).is_err());
        simulate(&mut profile, &steps, &["C".into(), "B".into(), "A".into()]).unwrap();
        assert_eq!(profile.member_ids(), ["C", "D", "B", "A"]);
        assert!(simulate(
            &mut profile,
            &[SuggestedFix::DisableMod { mod_id: "A".into() }],
            &[]
        )
        .is_err());
    }

    #[test]
    fn backup_before_writing_and_refuse_stale_or_busy() {
        let dir = std::env::temp_dir().join(format!(
            "doctor-plan-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&dir).unwrap();
        let path = dir.join("profile.json");
        fs::write(&path, b"old").unwrap();
        let changes = [Change {
            path: path.clone(),
            old: Some(b"old".to_vec()),
            new: Some(b"new".to_vec()),
        }];
        assert!(commit(&path, &changes, || true).is_err());
        assert!(commit(&dir, &changes, || false).is_err());
        assert_eq!(read(&path).unwrap(), b"old");
        let backup = commit(&dir, &changes, || true).unwrap();
        assert_eq!(
            read(&Path::new(&backup).join("profile.json")).unwrap(),
            b"old"
        );
        assert!(commit(&dir, &changes, || true).is_err());
        assert_eq!(read(&path).unwrap(), b"new");
        fs::remove_dir_all(dir).unwrap();
    }
}
