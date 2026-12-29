use super::*;
struct Stage(PathBuf);
impl Drop for Stage {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn io(e: std::io::Error) -> String {
    e.to_string()
}

fn check_path(z: &Path, path: &Path) -> Result<(), String> {
    let mut current = z.to_path_buf();
    for part in path.strip_prefix(z).map_err(|_| "path")?.components() {
        if !matches!(part, std::path::Component::Normal(_)) {
            return Err("path".into());
        }
        current.push(part);
        if crate::platform::is_link(&current) {
            return Err("link".into());
        }
    }
    Ok(())
}

fn copy_checked(src: &Path, dst: &Path) -> Result<(), String> {
    if crate::platform::is_link(src) || dst.exists() {
        return Err("link".into());
    }
    if src.is_dir() {
        fs::create_dir_all(dst).map_err(io)?;
        for entry in fs::read_dir(src).map_err(io)? {
            let entry = entry.map_err(io)?;
            copy_checked(&entry.path(), &dst.join(entry.file_name()))?;
        }
    } else {
        if !src.is_file() {
            return Err("missing".into());
        }
        fs::create_dir_all(dst.parent().ok_or("path")?).map_err(io)?;
        let n = fs::copy(src, dst).map_err(io)?;
        if n != fs::metadata(src).map_err(io)?.len() || n != fs::metadata(dst).map_err(io)?.len() {
            return Err("copy".into());
        }
    }
    Ok(())
}

pub(crate) fn empty(z: &Path, id: &str) -> Result<(), String> {
    let dir = store_of(z, id)?;
    check_path(z, &dir)?;
    if dir.exists() {
        return Err("occupied".into());
    }
    fs::create_dir_all(dir.join(SETTINGS)).map_err(io)?;
    seed(&dir.join(SETTINGS))
}

fn seed(dir: &Path) -> Result<(), String> {
    let path = dir.join("options.ini");
    if !path.try_exists().map_err(io)? {
        fs::write(path, b"version=8\r\n").map_err(io)?;
    }
    Ok(())
}

fn source(z: &Path, set: &str) -> Result<(PathBuf, PathBuf), String> {
    if state(z).current == set {
        return Ok((z.to_path_buf(), z.join("Saves")));
    }
    let dir = store_of(z, set)?;
    check_path(z, &dir)?;
    Ok((dir.join(SETTINGS), dir.join("Saves")))
}

fn snapshot(
    z: &Path,
    set: &str,
    out: &Path,
    settings: bool,
    worlds: &[String],
) -> Result<(), String> {
    let (options, saves) = source(z, set)?;
    check_path(z, out)?;
    fs::create_dir_all(out).map_err(io)?;
    if settings {
        check_path(z, &options)?;
        if !options.is_dir() {
            return Err("missing".into());
        }
        let dest = out.join(SETTINGS);
        fs::create_dir(&dest).map_err(io)?;
        for folder in [&options, &options.join(LUA)] {
            if folder.try_exists().map_err(io)? && folder.is_dir() && !crate::platform::is_link(folder) {
                for entry in fs::read_dir(folder).map_err(io)? {
                    entry.map_err(io)?;
                }
            }
        }
        for (rel, shared) in entries(z, &options) {
            if !shared {
                check_path(z, &options.join(&rel))?;
                copy_checked(&options.join(&rel), &dest.join(&rel))?;
            }
        }
    }
    if worlds.is_empty() {
        return Ok(());
    }
    let available = worlds_of(z, set);
    for id in worlds {
        if !available.contains(id) || id.contains(['\\', ':']) || id.split('/').count() != 2 {
            return Err("world".into());
        }
        let src = saves.join(id);
        check_path(z, &src)?;
        copy_checked(&src, &out.join("Saves").join(id))?;
    }
    Ok(())
}

pub(crate) fn backup(z: &Path, id: &str, profile: &Path) -> Result<PathBuf, String> {
    refuse_if_busy()?;
    recover_now(z)?;
    let out = settings_backups(z).join(safe(id)?).join(format!(
        "migration-{}",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%f")
    ));
    snapshot(z, SHARED, &out, true, &worlds_of(z, SHARED))?;
    copy_checked(profile, &out.join("profile.json"))?;
    let (_, saves) = source(z, SHARED)?;
    let latest = saves.parent().ok_or("path")?.join(LATEST);
    if latest.is_file() {
        copy_checked(&latest, &out.join(LATEST))?;
    }
    Ok(out)
}

pub(crate) fn transfer(
    z: &Path,
    from: &str,
    to: &str,
    settings: bool,
    worlds: &[String],
) -> Result<Option<PathBuf>, String> {
    refuse_if_busy()?;
    recover_now(z)?;
    if from == to || to == SHARED || state(z).current == to || (!settings && worlds.is_empty()) {
        return Err("target".into());
    }
    let target = store_of(z, to)?;
    check_path(z, &target.join(SETTINGS))?;
    let staging = z.join(STORE).join(format!(
        "transfer-{}",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%f")
    ));
    fs::create_dir_all(&target).map_err(io)?;
    fs::create_dir(&staging).map_err(io)?;
    let stage = Stage(staging);
    snapshot(z, from, &stage.0, settings, worlds)?;
    let mut pairs = vec![];
    for id in worlds {
        let (mode, name) = id.split_once('/').ok_or("world")?;
        let dest = target.join("Saves").join(mode);
        check_path(z, &dest)?;
        fs::create_dir_all(&dest).map_err(io)?;
        let mut next = free_name(&dest, name);
        while pairs.iter().any(|(_, p): &(PathBuf, PathBuf)| p == &next) {
            next = free_name(
                &dest,
                &format!("{}_2", next.file_name().ok_or("world")?.to_string_lossy()),
            );
        }
        pairs.push((stage.0.join("Saves").join(id), next));
    }
    let mut backup = None;
    let opts = target.join(SETTINGS);
    if settings {
        seed(&stage.0.join(SETTINGS))?;
        if opts.exists() {
            let prior = settings_backups(z).join(to).join(format!(
                "transfer-{}",
                chrono::Local::now().format("%Y%m%d-%H%M%S-%f")
            ));
            check_path(z, &prior)?;
            fs::create_dir_all(prior.parent().ok_or("path")?).map_err(io)?;
            fs::rename(&opts, &prior).map_err(io)?;
            backup = Some(prior);
        }
        pairs.push((stage.0.join(SETTINGS), opts.clone()));
    }
    for (i, (src, dest)) in pairs.iter().enumerate() {
        if let Err(e) = fs::rename(src, dest) {
            for (s, d) in pairs[..i].iter().rev() {
                let _ = fs::rename(d, s);
            }
            if let Some(b) = &backup {
                fs::rename(b, &opts).map_err(io)?;
            }
            return Err(io(e));
        }
    }
    Ok(backup)
}
