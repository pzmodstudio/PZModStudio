use super::{freeze, game_dir, primary_dir};
use crate::{load_order::ini_parser, vfs::StudioPaths};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, AtomicU64, Ordering},
    time::UNIX_EPOCH,
};

static COPYING: AtomicBool = AtomicBool::new(false);
static CANCEL: AtomicBool = AtomicBool::new(false);
static DONE: AtomicU64 = AtomicU64::new(0);
static SIZE: AtomicU64 = AtomicU64::new(0);
static FILES: AtomicU64 = AtomicU64::new(0);
static COUNT: AtomicU64 = AtomicU64::new(0);

struct Slot;
impl Drop for Slot {
    fn drop(&mut self) {
        COPYING.store(false, Ordering::Release);
    }
}

#[tauri::command]
pub fn frozen_transfer_cmd(cancel: bool) -> (bool, u64, u64, u64, u64) {
    let active = COPYING.load(Ordering::Acquire);
    if active && cancel {
        CANCEL.store(true, Ordering::Release);
    }
    (
        active,
        DONE.load(Ordering::Relaxed),
        SIZE.load(Ordering::Relaxed),
        FILES.load(Ordering::Relaxed),
        COUNT.load(Ordering::Relaxed),
    )
}

type Result<T> = std::result::Result<T, String>;
fn io(_: std::io::Error) -> String {
    "io".into()
}
fn now() -> u128 {
    UNIX_EPOCH.elapsed().unwrap_or_default().as_millis()
}
fn sessions(game: &Path) -> PathBuf {
    let mut name = game.file_name().unwrap_or_default().to_os_string();
    name.push(".pzms-sessions");
    game.with_file_name(name)
}
pub fn has_sessions(game: &Path) -> bool {
    game.file_name().is_some()
        && (COPYING.load(Ordering::Acquire)
            || fs::read_dir(sessions(game)).is_ok_and(|iter| {
                iter.flatten()
                    .any(|e| e.file_name().to_string_lossy().parse::<u64>().is_ok())
            }))
}

fn plain(path: &Path) -> Result<()> {
    let m = fs::symlink_metadata(path).map_err(io)?;
    if m.is_symlink() {
        return Err("link".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return Err("link".into());
        }
    }
    Ok(())
}

fn child(root: &Path, id: &str) -> Result<PathBuf> {
    if id.len() < 10 || id.len() > 20 || !id.bytes().all(|b| b.is_ascii_digit()) {
        return Err("invalid".into());
    }
    plain(root)?;
    let path = root.join(id);
    plain(&path)?;
    Ok(path)
}

#[derive(Serialize, Deserialize, Default, Clone)]
struct Record {
    id: String,
    parent: String,
    profile: String,
    version: String,
    build: Option<String>,
    ids: Vec<String>,
    bytes: u64,
    saves: Vec<String>,
    stamps: BTreeMap<String, String>,
    previous_save: String,
    launched: bool,
    returned: Vec<String>,
}

fn read(dir: &Path) -> Result<Record> {
    plain(&dir.join("session.json"))?;
    let r: Record = serde_json::from_slice(&fs::read(dir.join("session.json")).map_err(io)?)
        .map_err(|_| "invalid")?;
    if dir.file_name() != Some(std::ffi::OsStr::new(&r.id)) {
        return Err("invalid".into());
    }
    Ok(r)
}

fn write(dir: &Path, r: &Record) -> Result<()> {
    ini_parser::atomic_write(
        dir.join("session.json"),
        serde_json::to_vec(r).map_err(|_| "invalid")?,
    )
    .map_err(io)
}

fn saves(dir: &Path) -> Result<Vec<String>> {
    let root = dir.join("Saves");
    if !root.exists() {
        return Ok(vec![]);
    }
    plain(&root)?;
    let mut out = Vec::new();
    for mode in fs::read_dir(&root).map_err(io)? {
        let mode = mode.map_err(io)?.path();
        if !mode.is_dir()
            || mode
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .eq_ignore_ascii_case("Multiplayer")
        {
            continue;
        }
        plain(&mode)?;
        for entry in fs::read_dir(&mode).map_err(io)? {
            let save = entry.map_err(io)?.path();
            if !save.is_dir() {
                continue;
            }
            plain(&save)?;
            if save.join("map_ver.bin").is_file() {
                out.push(
                    save.strip_prefix(&root)
                        .map_err(|_| "invalid")?
                        .to_str()
                        .ok_or("invalid")?
                        .replace('\\', "/"),
                );
            }
        }
    }
    out.sort();
    Ok(out)
}

#[derive(Default)]
struct Plan {
    files: Vec<(PathBuf, PathBuf, u64, u128)>,
    bytes: u64,
    stamps: BTreeMap<String, String>,
}

fn meta(path: &Path) -> Result<(u64, u128)> {
    let m = fs::metadata(path).map_err(io)?;
    Ok((
        m.len(),
        m.modified()
            .map_err(io)?
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos(),
    ))
}

fn running() -> Result<()> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        Err("running".into())
    } else {
        Ok(())
    }
}

impl Plan {
    fn add(&mut self, from: &Path, to: &Path, label: &str) -> Result<()> {
        let mut hash = Sha256::new();
        for entry in walkdir::WalkDir::new(from)
            .sort_by_file_name()
            .follow_links(false)
        {
            if CANCEL.load(Ordering::Relaxed) {
                return Err("cancelled".into());
            }
            let entry = entry.map_err(|_| "io")?;
            let src = entry.path();
            plain(src)?;
            let name = entry.file_name().to_string_lossy();
            if name.eq_ignore_ascii_case("private") || name.eq_ignore_ascii_case("token.txt") {
                return Err("private".into());
            }
            if entry.file_type().is_dir() {
                continue;
            }
            if !entry.file_type().is_file() {
                return Err("link".into());
            }
            let rel = src.strip_prefix(from).map_err(|_| "invalid")?;
            let dest = if rel.as_os_str().is_empty() {
                to.to_owned()
            } else {
                to.join(rel)
            };
            let (size, time) = meta(src)?;
            hash.update(dest.to_string_lossy().as_bytes());
            hash.update(size.to_le_bytes());
            hash.update(time.to_le_bytes());
            self.bytes += size;
            self.files.push((src.into(), dest, size, time));
        }
        self.stamps
            .insert(label.into(), format!("{:x}", hash.finalize()));
        Ok(())
    }

    fn copy(&self, dest: &Path) -> Result<()> {
        let free = crate::save_backup::disk_space(dest).ok_or("space")?.0;
        if self.bytes + (1 << 30) > free {
            return Err("space".into());
        }
        COUNT.store(self.files.len() as u64, Ordering::Release);
        SIZE.store(self.bytes, Ordering::Release);
        let pending = std::sync::Mutex::new(self.files.chunks(16));
        let worker = || -> Result<()> {
            let mut previous = PathBuf::new();
            loop {
                let Some(batch) = pending.lock().map_err(|_| "io")?.next() else {
                    break;
                };
                for (src, rel, size, time) in batch {
                    if CANCEL.load(Ordering::Acquire) {
                        return Err("cancelled".into());
                    }
                    let file = dest.join(rel);
                    let parent = file.parent().ok_or("invalid")?;
                    if previous != parent {
                        fs::create_dir_all(parent).map_err(io)?;
                        previous = parent.into();
                    }
                    if file.exists() {
                        return Err("duplicate".into());
                    }
                    plain(src)?;
                    let mut input = fs::File::open(src).map_err(io)?;
                    let mut output = fs::File::create_new(&file).map_err(io)?;
                    if std::io::copy(&mut input, &mut output).map_err(io)? != *size
                        || meta(src)? != (*size, *time)
                    {
                        return Err("changed".into());
                    }
                    DONE.fetch_add(*size, Ordering::Relaxed);
                    FILES.fetch_add(1, Ordering::Relaxed);
                }
            }
            Ok(())
        };
        std::thread::scope(|scope| -> Result<()> {
            let workers = (0..6).map(|_| scope.spawn(worker)).collect::<Vec<_>>();
            for task in workers {
                task.join().map_err(|_| "io")??;
            }
            Ok(())
        })?;
        running()
    }
}

fn stage<T>(target: &Path, work: impl FnOnce(&Path) -> Result<T>) -> Result<T> {
    if target.exists() {
        return Err("duplicate".into());
    }
    let parent = target.parent().ok_or("invalid")?;
    plain(parent)?;
    let temp = parent.join(format!(".pzms-{}-{}", std::process::id(), now()));
    fs::create_dir(&temp).map_err(io)?;
    let result = work(&temp).and_then(|value| {
        if CANCEL.load(Ordering::Acquire) {
            return Err("cancelled".into());
        }
        if target.exists() {
            return Err("duplicate".into());
        }
        fs::rename(&temp, target).map_err(io)?;
        Ok(value)
    });
    if result.is_err() && plain(&temp).is_ok() {
        let _ = fs::remove_dir_all(&temp);
    }
    result
}

fn paths_for(game: &str) -> Result<(PathBuf, PathBuf)> {
    let dir = super::load_config()
        .frozen
        .into_iter()
        .find(|d| d.eq_ignore_ascii_case(game))
        .map(PathBuf::from)
        .ok_or("invalid")?;
    if !dir.is_absolute() || dir.file_name().is_none() {
        return Err("invalid".into());
    }
    plain(&dir)?;
    let root = sessions(&dir);
    if root.exists() {
        plain(&root)?;
    }
    Ok((dir, root))
}

fn stable(paths: &StudioPaths) -> Result<(String, Option<String>)> {
    let v = super::view(paths).map_err(|_| "invalid")?;
    let steam = v.steam.ok_or("stable")?;
    if v.pre_release_active || steam.mounted_branch != "public" || (!steam.ready && !steam.queued) {
        return Err("stable".into());
    }
    Ok((v.installed_version.ok_or("stable")?, steam.build_id))
}

fn add_mods(
    plan: &mut Plan,
    paths: &StudioPaths,
    dir: &Path,
    ids: &[String],
    version: &str,
) -> Result<Vec<crate::catalog::HealthIssue>> {
    let cat = crate::catalog::build_catalog(
        &paths.workshop_dir,
        &dir.to_string_lossy(),
        crate::load_order::mod_info::version_dir_int(version),
    );
    let mut pending = ids.to_vec();
    let mut seen = HashSet::new();
    let mut names = HashSet::new();
    let mut missing = Vec::new();
    while let Some(id) = pending.pop() {
        let key = id.trim().trim_start_matches('\\');
        let Some(m) = cat.resolve(key) else {
            if ids.contains(&id) {
                missing.push(key.to_string());
            }
            continue;
        };
        if !seen.insert(m.id.clone()) {
            continue;
        }
        pending.extend(m.info.require.iter().cloned());
        let src = Path::new(&m.root_dir);
        let name = src.file_name().ok_or("invalid")?;
        if !names.insert(name.to_string_lossy().to_lowercase()) {
            return Err(format!("duplicate:{}", m.id));
        }
        plan.add(src, &Path::new("mods").join(name), &m.id)?;
    }
    if !missing.is_empty() {
        return Err(format!("missing:{}", missing.join(", ")));
    }
    let mut report = crate::catalog::health_report(&cat, ids);
    crate::catalog::add_package_file_issues(&mut report, &cat, ids);
    Ok(report
        .issues
        .into_iter()
        .filter(|i| i.severity == crate::catalog::Severity::Error || i.code.starts_with("package_"))
        .collect())
}

fn check_game(game: &Path) -> Result<freeze::BuildRecord> {
    let rec = freeze::read_record(game).ok_or("invalid")?;
    if !freeze::quick_check(game, &rec).is_empty() {
        return Err("changed".into());
    }
    Ok(rec)
}

fn save_plan(source: &Path, save: &str) -> Result<Plan> {
    if !saves(source)?.iter().any(|s| s == save) {
        return Err("save".into());
    }
    let mut plan = Plan::default();
    plan.add(&source.join("Saves").join(save), Path::new(""), "save")?;
    Ok(plan)
}

fn space(dir: &Path) -> serde_json::Value {
    let target = super::data_dir::resolved(dir);
    let (free, total) = crate::save_backup::disk_space(&target).unwrap_or_default();
    serde_json::json!({"path":target,"free":free,"total":total})
}

fn check_profile(dir: &Path, rec: &Record) -> Result<()> {
    let (profile, ids) = super::active_list(dir);
    if ids != rec.ids || profile != rec.profile {
        return Err("profile".into());
    }
    Ok(())
}

fn verify_source(paths: &StudioPaths, dir: &Path, rec: &Record) -> Result<()> {
    check_profile(dir, rec)?;
    if stable(paths)? != (rec.version.clone(), rec.build.clone()) {
        return Err("changed".into());
    }
    let mut p = Plan::default();
    add_mods(&mut p, paths, dir, &rec.ids, &rec.version)?;
    if p.stamps != rec.stamps {
        return Err("changed".into());
    }
    Ok(())
}

fn prepare(
    paths: &StudioPaths,
    game: &Path,
    root: &Path,
    parent: &str,
    preview: bool,
    expected: Option<String>,
) -> Result<serde_json::Value> {
    let dir = primary_dir(paths).map_err(|_| "invalid")?;
    let rec = check_game(game)?;
    if rec.branch != "public" {
        return Err("stable".into());
    }
    let (profile, ids) = super::active_list(&dir);
    let (source, version, build) = if parent.is_empty() {
        if stable(paths)? != (rec.version.clone(), rec.build_id.clone()) {
            return Err("changed".into());
        }
        (dir.clone(), rec.version.clone(), rec.build_id.clone())
    } else {
        let old = child(root, parent)?;
        let prev = read(&old)?;
        if !prev.parent.is_empty() {
            return Err("invalid".into());
        }
        check_profile(&dir, &prev)?;
        let (v, b) = stable(paths)?;
        (old, v, b)
    };
    let mut plan = Plan::default();
    let issues = add_mods(&mut plan, paths, &dir, &ids, &version)?;
    let stamps = plan.stamps.clone();
    let changes: Vec<_> = if parent.is_empty() {
        Vec::new()
    } else {
        let before = read(&source)?;
        stamps
            .keys()
            .chain(before.stamps.keys())
            .filter(|k| stamps.get(*k) != before.stamps.get(*k))
            .cloned()
            .collect::<std::collections::BTreeSet<_>>()
            .into_iter()
            .collect()
    };
    let mod_bytes = plan.bytes;
    let names = saves(&source)?;
    for name in &names {
        let rel = Path::new("Saves").join(name);
        plan.add(&source.join(&rel), &rel, &format!("save/{name}"))?;
    }
    let save_bytes = plan.bytes - mod_bytes;
    for item in ["options.ini", "Lua", "Sandbox Presets", "mod_storage"] {
        let path = source.join(item);
        if path.exists() {
            plan.add(&path, Path::new(item), &format!("settings/{item}"))?;
        }
    }
    let maps = ini_parser::read_existing_maps(&source.join("mods/default.txt"));
    let default = ini_parser::build_default_txt(&ids, &maps);
    let fingerprint = format!(
        "{:x}",
        Sha256::digest(
            serde_json::to_vec(&(&profile, &version, &build, &default, &plan.stamps))
                .map_err(|_| "invalid")?
        )
    );
    let previous_save = format!(
        "{:x}",
        Sha256::digest(
            serde_json::to_vec(
                &plan
                    .stamps
                    .iter()
                    .filter(|(k, _)| k.starts_with("save/"))
                    .collect::<Vec<_>>()
            )
            .map_err(|_| "invalid")?
        )
    );
    if preview {
        let mut outside = BTreeMap::new();
        let mut different = Vec::new();
        for name in &names {
            let mods = ini_parser::try_parse_default_txt(&source.join("Saves").join(name).join("mods.txt"));
            if mods.as_ref() == Some(&ids) { continue; }
            different.push(name);
            let absent = mods.unwrap_or_default().into_iter().filter(|id| !ids.contains(id) && !stamps.contains_key(id)).collect::<Vec<_>>();
            if !absent.is_empty() { outside.insert(name, absent); }
        }
        return Ok(
            serde_json::json!({"profile":profile,"mods":ids.len(),"bytes":plan.bytes,"mod_bytes":mod_bytes,"save_bytes":save_bytes,"saves":names,"different":different,"outside":outside,"issues":issues,"changes":changes,"space":space(root),"stamp":fingerprint,"version":version,"parent":parent}),
        );
    }
    if expected.as_deref() != Some(&fingerprint) {
        return Err("changed".into());
    }
    let id = now().to_string();
    if !root.exists() {
        fs::create_dir(root).map_err(io)?;
    }
    let target = root.join(&id);
    let record = Record {
        id,
        parent: parent.into(),
        profile,
        version,
        build,
        ids,
        bytes: plan.bytes,
        saves: names,
        stamps,
        previous_save,
        ..Default::default()
    };
    stage(&target, |stage| {
        plan.copy(stage)?;
        fs::create_dir_all(stage.join("mods")).map_err(io)?;
        ini_parser::atomic_write(stage.join("mods/default.txt"), &default).map_err(io)?;
        fs::write(stage.join("mods/reset-mods-42_00.txt"), "initialized\n").map_err(io)?;
        for f in [
            "Lua/PZModStudio_MpLogin.txt",
            "Lua/PZModStudio_MpAuto.txt",
            "mod_storage/z_studiolink/PZModStudio_MpLogin.txt",
            "mod_storage/z_studiolink/PZModStudio_MpAuto.txt",
        ] {
            if stage.join(f).is_file() {
                fs::remove_file(stage.join(f)).map_err(io)?;
            }
        }
        verify_source(paths, &dir, &record)?;
        if !freeze::quick_check(game, &rec).is_empty() {
            return Err("changed".into());
        }
        write(stage, &record)
    })?;
    Ok(serde_json::json!(record.id))
}

#[tauri::command]
pub fn frozen_sessions_cmd<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    paths: StudioPaths,
    action: String,
    game: Option<String>,
    id: Option<String>,
    save: Option<String>,
    stamp: Option<String>,
) -> Result<serde_json::Value> {
    let dir = primary_dir(&paths).map_err(|_| "invalid")?;
    if action == "list" {
        let mut rows = Vec::new();
        for build in super::load_config().frozen {
            let Ok((_, root)) = paths_for(&build) else {
                continue;
            };
            let Ok(entries) = fs::read_dir(&root) else {
                continue;
            };
            for e in entries.flatten() {
                let Ok(path) = child(&root, &e.file_name().to_string_lossy()) else {
                    continue;
                };
                let Ok(mut r) = read(&path) else { continue };
                r.stamps.clear();
                r.saves = saves(&path).unwrap_or_default();
                rows.push(
                    serde_json::json!({"record":r,"game":build,"dir":path,"space":space(&path)}),
                );
            }
        }
        let mut places = vec![
            ("game", space(&game_dir(&paths))),
            ("data", space(&dir)),
            ("workshop", space(Path::new(&paths.workshop_dir))),
            ("temp", space(&std::env::temp_dir())),
        ];
        if let Some(home) = crate::studio_home::home() {
            places.push(("studio", space(&home)));
        }
        return Ok(serde_json::json!({"rows":rows,"places":places}));
    }
    let (game, root) = paths_for(game.as_deref().ok_or("invalid")?)?;
    let id = id.unwrap_or_default();
    running()?;
    if COPYING.swap(true, Ordering::AcqRel) {
        return Err("busy".into());
    }
    let _slot = Slot;
    CANCEL.store(false, Ordering::Release);
    DONE.store(0, Ordering::Relaxed);
    SIZE.store(0, Ordering::Relaxed);
    COUNT.store(0, Ordering::Relaxed);
    FILES.store(0, Ordering::Relaxed);
    let _freeze = freeze::claim().map_err(|_| "busy")?;
    if action == "plan" || action == "create" {
        return prepare(&paths, &game, &root, &id, action == "plan", stamp);
    }
    let current = child(&root, &id)?;
    let mut r = read(&current)?;
    let trial = !r.parent.is_empty();
    if action == "recycle" {
        for entry in fs::read_dir(&root).map_err(io)? {
            let name = entry.map_err(io)?.file_name();
            if name.to_string_lossy().parse::<u64>().is_err() {
                continue;
            }
            if read(&child(&root, &name.to_string_lossy())?)?.parent == id {
                return Err("busy".into());
            }
        }
        crate::studio_copies::bin::move_in(&dir, "session", &r.id, &[current]).map_err(|_| "io")?;
        return Ok(serde_json::Value::Null);
    }
    if action == "launch" {
        let install = if trial {
            verify_source(&paths, &dir, &r)?;
            game_dir(&paths)
        } else {
            check_game(&game)?;
            game.clone()
        };
        if !current.join("mods/default.txt").is_file() {
            return Err("invalid".into());
        }
        plain(&current.join("mods"))?;
        running()?;
        let mut args = super::launch::launch_args("session", &current);
        args.extend(["-nosteam".into(), "-modfolders".into(), "mods".into()]);
        let config = crate::sandbox::SandboxLaunchConfig {
            pz_install_dir: install.to_string_lossy().into_owned(),
            user_zomboid_dir: current.to_string_lossy().into_owned(),
            test_mode: "NORMAL_WINDOWED".into(),
            extra_args: args,
        };
        let pid = crate::sandbox::launch_session(app_handle, config, true).map_err(|_| "launch")?;
        r.launched = true;
        write(&current, &r)?;
        super::launch::watch(format!("session:{id}"), install, current);
        return Ok(serde_json::json!(pid));
    }
    if action == "return" && trial && r.launched {
        verify_source(&paths, &dir, &r)?;
        let save = save.ok_or("save")?;
        let old = child(&root, &r.parent)?;
        let mut origin = Plan::default();
        for name in saves(&old)? {
            let rel = Path::new("Saves").join(&name);
            origin.add(&old.join(&rel), &rel, &format!("save/{name}"))?;
        }
        if format!(
            "{:x}",
            Sha256::digest(
                serde_json::to_vec(&origin.stamps.iter().collect::<Vec<_>>())
                    .map_err(|_| "invalid")?
            )
        ) != r.previous_save
        {
            return Err("changed".into());
        }
        let plan = save_plan(&current, &save)?;
        let (mode, name) = save.split_once('/').ok_or("save")?;
        let saves_root = dir.join("Saves");
        let parent = saves_root.join(mode);
        for folder in [&saves_root, &parent] {
            if !folder.exists() {
                fs::create_dir(folder).map_err(io)?;
            }
            plain(folder)?;
        }
        let dest = parent.join(format!("{name}_Studio_{}", now()));
        stage(&dest, |stage| plan.copy(stage))?;
        r.returned.push(dest.to_string_lossy().into_owned());
        write(&current, &r)?;
        return Ok(serde_json::json!(dest));
    }
    Err("invalid".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn space_reports_the_destination_of_a_link_even_for_a_future_folder() {
        let root = std::env::temp_dir().join(format!("studio-space-{}-{}", std::process::id(), now()));
        let target = root.join("data");
        let link = root.join("Zomboid");
        fs::create_dir_all(&target).unwrap();
        crate::platform::link_dir(&link, &target).unwrap();
        let real = crate::game_builds::data_dir::resolved(&target);
        let total = crate::save_backup::disk_space(&target).unwrap().1;
        for suffix in ["", "Saves/Sandbox/future"] {
            let actual = space(&link.join(suffix));
            let shown = PathBuf::from(actual["path"].as_str().unwrap());
            assert_eq!(shown, real.join(suffix));
            assert_eq!(actual["total"], total);
            assert_eq!(crate::disk_usage::reported_disk_name(&link.join(suffix)), crate::disk_usage::disk_name(&real));
        }
        assert_eq!(space(Path::new(""))["path"], "");
        #[cfg(windows)]
        fs::remove_dir(&link).unwrap();
        #[cfg(not(windows))]
        fs::remove_file(&link).unwrap();
        fs::remove_dir(&target).unwrap();
        fs::remove_dir(&root).unwrap();
    }

    #[test]
    fn only_solo_worlds_and_registered_children() {
        let root =
            std::env::temp_dir().join(format!("studio-solo-{}-{}", std::process::id(), now()));
        for folder in ["Sandbox/World", "Multiplayer/server", "Sandbox/incomplete"] {
            let path = root.join("Saves").join(folder);
            fs::create_dir_all(&path).unwrap();
            if !folder.ends_with("incomplete") {
                fs::write(path.join("map_ver.bin"), b"v").unwrap();
            }
        }
        assert_eq!(saves(&root).unwrap(), ["Sandbox/World"]);
        assert!(save_plan(&root, "Sandbox/../Multiplayer/server").is_err());
        assert!(child(&root, "../1234567890123").is_err());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn failed_stage_never_replaces_a_save() {
        let root =
            std::env::temp_dir().join(format!("studio-stage-{}-{}", std::process::id(), now()));
        fs::create_dir(&root).unwrap();
        let dest = root.join("World");
        let result: Result<()> = stage(&dest, |tmp| {
            fs::write(tmp.join("data"), b"partial").unwrap();
            Err("changed".into())
        });
        assert!(result.is_err());
        assert_eq!(fs::read_dir(&root).unwrap().count(), 0);
        stage(&dest, |tmp| {
            fs::write(tmp.join("data"), b"original").map_err(io)
        })
        .unwrap();
        assert!(stage(&dest, |_| Ok(())).is_err());
        assert_eq!(fs::read(dest.join("data")).unwrap(), b"original");
        fs::remove_dir_all(root).unwrap();
    }
}
