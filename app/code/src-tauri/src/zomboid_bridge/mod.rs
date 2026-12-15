use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub mod app;
pub mod back;
mod steps;
pub mod tree;
#[cfg(test)]
mod back_tests;
#[cfg(test)]
mod tests;

pub use steps::{finish, undo};
use steps::copy_into;
use tree::{is_link, link_target, make_link, Link};

pub const JOURNAL: &str = "zomboid-bridge.json";
pub(super) const PARTIAL: &str = ".pzms-partial";
pub(super) const OLD: &str = ".pzms-old";
pub(super) const MARGIN: u64 = 256 * 1024 * 1024;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Journal {
    pub from: String,
    pub to: String,
    pub phase: String,
    pub copy: bool,
    pub back: bool,
    pub started_at: u64,
}

pub struct Ctx<'a> {
    pub journal: PathBuf,
    pub game_running: bool,
    pub space: &'a dyn Fn(&Path) -> Option<(u64, u64)>,
    pub tick: &'a dyn Fn(u64, u64),
    pub stop: &'a dyn Fn() -> bool,
    pub force_copy: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Plan {
    pub from: String,
    pub to: String,
    pub bytes: u64,
    pub files: u64,
    pub links: Vec<Link>,
    pub same_drive: bool,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub problem: Option<String>,
}

pub(super) fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

pub(super) fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn with_suffix(p: &Path, suffix: &str) -> PathBuf {
    let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    p.with_file_name(format!("{}{}", name, suffix))
}

pub(super) fn existing(p: &Path) -> PathBuf {
    p.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| p.to_path_buf())
}

pub(super) fn drive_of(p: &Path) -> String {
    crate::disk_usage::disk_name(&crate::snapshots::place::normalized(&existing(p)))
}

pub fn same_drive(a: &Path, b: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        fs::metadata(existing(a)).ok().zip(fs::metadata(existing(b)).ok()).is_some_and(|(x, y)| x.dev() == y.dev())
    }
    #[cfg(not(unix))]
    {
        drive_of(a).eq_ignore_ascii_case(&drive_of(b))
    }
}

pub fn target_in(base: &Path, studio_home: Option<&Path>, from: &Path) -> PathBuf {
    let name = from.file_name().map(|n| n.to_os_string()).unwrap_or_else(|| "Zomboid".into());
    if studio_home.is_some_and(|h| crate::snapshots::place::same_path(h, base)) {
        base.join("game").join(name)
    } else {
        base.join(name)
    }
}

pub fn read_journal(file: &Path) -> Option<Journal> {
    serde_json::from_str(&fs::read_to_string(file).ok()?).ok()
}

pub(super) fn write_journal(file: &Path, j: &Journal) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let text = serde_json::to_string_pretty(j).map_err(|e| e.to_string())?;
    fs::write(file, text).map_err(|e| format!("Cannot write {}: {}", file.display(), e))
}

pub(super) fn forget(file: &Path) {
    let _ = fs::remove_file(file);
}

fn overlap(a: &Path, b: &Path) -> bool {
    use crate::snapshots::place::inside;
    inside(a, b) || inside(b, a)
}

fn problem(ctx: &Ctx, from: &Path, to: &Path, bytes: u64, copy: bool) -> Option<String> {
    if ctx.game_running {
        return Some("game_running: The game is open. Close it first.".into());
    }
    if read_journal(&ctx.journal).is_some_and(|j| j.phase != "done") {
        return Some("unfinished: A move of the game's folder is not finished. Finish it or undo it first.".into());
    }
    if is_link(from) {
        let target = link_target(from).map(|t| s(&t)).unwrap_or_default();
        return Some(format!("bridged: The game's folder is already a bridge to {}.", target));
    }
    if !from.is_dir() {
        return Some(format!("missing: The game's folder {} is not there.", from.display()));
    }
    if fs::symlink_metadata(to).is_ok() || fs::symlink_metadata(with_suffix(to, PARTIAL)).is_ok() {
        return Some(format!("exists: There is already a folder at {}. Studio never mixes two game folders: choose another place, or move that folder away first.", to.display()));
    }
    if overlap(from, to) {
        return Some("inside: The new place cannot be inside the game's folder, or the other way round.".into());
    }
    let free = (ctx.space)(&existing(to)).map(|x| x.0);
    if copy && free.is_some_and(|f| f < bytes + MARGIN) {
        return Some(format!("space: {} has {} MB free; the game's folder needs {} MB.", drive_of(to), free.unwrap_or(0) >> 20, (bytes + MARGIN) >> 20));
    }
    None
}

pub fn plan(ctx: &Ctx, from: &Path, to: &Path) -> Plan {
    let size = if is_link(from) { tree::Size::default() } else { tree::measure(from) };
    let same = !ctx.force_copy && same_drive(from, to);
    Plan {
        from: s(from),
        to: s(to),
        bytes: size.bytes,
        files: size.files,
        links: size.links,
        same_drive: same,
        drive: drive_of(to),
        free_bytes: (ctx.space)(&existing(to)).map(|x| x.0),
        problem: problem(ctx, from, to, size.bytes, !same),
    }
}

fn mkparent(p: &Path) -> Result<(), String> {
    match p.parent() {
        Some(d) => fs::create_dir_all(d).map_err(|e| format!("Cannot create {}: {}", d.display(), e)),
        None => Ok(()),
    }
}

pub(super) fn rename(a: &Path, b: &Path) -> Result<(), String> {
    fs::rename(a, b).map_err(|e| format!("in_use: Cannot move {} to {} ({}). Close what uses it (the game, a file window, an editor) and try again.", a.display(), b.display(), e))
}

pub fn move_now(ctx: &Ctx, from: &Path, to: &Path) -> Result<Journal, String> {
    let p = plan(ctx, from, to);
    if let Some(problem) = p.problem {
        return Err(problem);
    }
    let mut j = Journal { from: s(from), to: s(to), phase: "copying".into(), copy: !p.same_drive, back: false, started_at: now() };
    write_journal(&ctx.journal, &j)?;
    mkparent(to)?;
    if !j.copy {
        if let Err(e) = rename(from, to) {
            forget(&ctx.journal);
            return Err(e);
        }
        if let Err(e) = make_link(from, to) {
            let _ = fs::rename(to, from);
            forget(&ctx.journal);
            return Err(e);
        }
        j.phase = "done".into();
        write_journal(&ctx.journal, &j)?;
        return Ok(j);
    }
    copy_into(ctx, &mut j, from, to)?;
    finish(ctx)
}

