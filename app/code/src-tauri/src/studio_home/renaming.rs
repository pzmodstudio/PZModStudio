use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

use super::moving::{self, read_journal, write_journal, Journal, Pairs, Sources};
use super::{resolve, Env};
use crate::snapshots::place::{normalized, same_path};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct JRename {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub done: bool,
}

#[cfg(test)]
thread_local! {
    static COPY_ONLY: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

#[cfg(test)]
pub fn copy_only(on: bool) {
    COPY_ONLY.with(|c| c.set(on));
}

fn renames_allowed() -> bool {
    #[cfg(test)]
    {
        !COPY_ONLY.with(|c| c.get())
    }
    #[cfg(not(test))]
    {
        true
    }
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

pub fn same_volume(a: &Path, b: &Path) -> bool {
    let name = |p: &Path| crate::disk_usage::disk_name(&normalized(p));
    renames_allowed() && name(a).eq_ignore_ascii_case(&name(b))
}

pub fn units(src: &Sources, home: &Path) -> Vec<(PathBuf, PathBuf)> {
    let mut out = Vec::new();
    if let Some(config) = &src.config_dir {
        for name in super::SETTINGS_ITEMS {
            let from = config.join(name);
            if from.exists() {
                out.push((from, home.join("settings").join(name)));
            }
        }
        if config.join("media").is_dir() && moving::media_is_default(config) {
            out.push((config.join("media"), home.join("media")));
        }
    }
    for z in &src.zomboid_dirs {
        for first in moving::moving_roots() {
            zomboid_units(z, home, first, &mut out);
        }
    }
    out.retain(|(from, _)| !moving::transient(from));
    out
}

fn zomboid_units(z: &Path, home: &Path, rel: &str, out: &mut Vec<(PathBuf, PathBuf)>) {
    if moving::skipped(rel) || super::zomboid_rel(rel).is_none() {
        return;
    }
    let from = rel.split('/').fold(z.to_path_buf(), |p, c| p.join(c));
    if !from.exists() {
        return;
    }
    let prefix = format!("{}/", rel);
    if from.is_file() || !super::ZOMBOID_ITEMS.iter().any(|(l, _)| l.starts_with(&prefix)) {
        out.push((from, super::zfile_in(Some(home), z, rel)));
        return;
    }
    for e in fs::read_dir(&from).into_iter().flatten().flatten() {
        zomboid_units(z, home, &format!("{}{}", prefix, e.file_name().to_string_lossy()), out);
    }
}

pub(super) fn settle(j: &mut Journal) {
    for r in j.renames.iter_mut().filter(|r| !r.done) {
        r.done = !Path::new(&r.from).exists() && Path::new(&r.to).exists();
    }
    j.renames.retain(|r| r.done);
}

pub fn rename_all(src: &Sources, home: &Path, j: &mut Journal, stop: &dyn Fn() -> bool) -> Result<(), String> {
    settle(j);
    for (from, to) in units(src, home) {
        let f = s(&from);
        if j.renames.iter().any(|r| r.from == f) || to.exists() || !same_volume(&from, home) {
            continue;
        }
        if stop() {
            write_journal(home, j)?;
            return Err(moving::STOPPED.into());
        }
        j.renames.push(JRename { from: f, to: s(&to), done: false });
        write_journal(home, j)?;
        if rename_one(&from, &to) {
            if let Some(r) = j.renames.last_mut() {
                r.done = true;
            }
        } else {
            j.renames.pop();
        }
        write_journal(home, j)?;
    }
    Ok(())
}

pub(super) fn rename_one(from: &Path, to: &Path) -> bool {
    let store = from.file_name().is_some_and(|n| n == crate::snapshots::store::STORE_DIR || n == "versions") && from.is_dir();
    let lock = match store.then(|| crate::snapshots::store::Store::in_dir(from).lock(0)) {
        Some(Err(_)) => return false,
        other => other.and_then(Result::ok),
    };
    let ok = move_path(from, to).is_ok();
    if ok && lock.is_some() {
        let _ = fs::remove_file(to.join(crate::snapshots::store::LOCK_FILE));
    }
    drop(lock);
    ok
}

fn move_path(from: &Path, to: &Path) -> std::io::Result<()> {
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::rename(normalized(from), normalized(to))
}

pub fn drop_renamed(pairs: &mut Pairs, j: &mut Journal) -> (u64, u64) {
    let done: Vec<PathBuf> = j.renames.iter().filter(|r| r.done).map(|r| PathBuf::from(&r.from)).collect();
    let under = |p: &Path| done.iter().any(|d| p.starts_with(d));
    let (mut bytes, mut files) = (0, 0);
    pairs.retain(|(from, _, size)| {
        let renamed = under(from);
        if renamed {
            bytes += size;
            files += 1;
        }
        !renamed
    });
    j.files.retain(|f| !under(Path::new(&f.from)));
    (bytes, files)
}

pub fn store_renamed(j: &Journal, old: &Path) -> bool {
    j.renames.iter().any(|r| r.done && Path::new(&r.from) == old)
}

pub fn put_back(home: &Path) -> Result<u64, String> {
    let Some(mut j) = read_journal(home) else { return Ok(0) };
    if j.phase == "done" || j.renames.is_empty() {
        return Ok(0);
    }
    let out = put_back_journal(&mut j);
    write_journal(home, &j)?;
    out
}

pub fn put_back_journal(j: &mut Journal) -> Result<u64, String> {
    settle(j);
    let mut back = 0;
    let mut failed: Vec<String> = Vec::new();
    for r in j.renames.iter_mut().rev() {
        let (from, to) = (Path::new(&r.from), Path::new(&r.to));
        if !to.exists() {
            r.done = false;
        } else if from.exists() {
            failed.push(format!("{} (something new is in its old place)", r.to));
        } else {
            match move_path(to, from) {
                Ok(()) => {
                    r.done = false;
                    back += 1;
                }
                Err(e) => failed.push(format!("{} ({})", r.to, e)),
            }
        }
    }
    j.renames.retain(|r| r.done);
    for (old, new) in std::mem::take(&mut j.store_moves) {
        if let Some(z) = Path::new(&old).parent() {
            let origins = z.join("PZModStudio_Origins.json");
            if origins.is_file() {
                let _ = moving::repoint_file(&origins, Path::new(&new), Path::new(&old));
            }
        }
    }
    j.phase = "copying".into();
    if failed.is_empty() {
        Ok(back)
    } else {
        Err(format!("These could not be put back in their old place: {}", failed.join(", ")))
    }
}

pub fn back_again(j: &Journal) -> Vec<String> {
    j.renames.iter().filter(|r| r.done && Path::new(&r.from).exists()).map(|r| r.from.clone()).collect()
}

pub struct Guard {
    env: Env,
    home: PathBuf,
    pub armed: bool,
}

impl Guard {
    pub fn new(env: &Env, home: &Path) -> Guard {
        Guard { env: env.clone(), home: home.to_path_buf(), armed: true }
    }
}

impl Drop for Guard {
    fn drop(&mut self) {
        if self.armed && !resolve(&self.env).home.is_some_and(|h| same_path(&h, &self.home)) {
            if let Err(e) = put_back(&self.home) {
                crate::diagnostics::log("WARN", &format!("Studio folder: {}", e));
            }
        }
    }
}
