use serde::Serialize;
use std::path::{Path, PathBuf};

use super::{read_journal, s, target_in, tree, Ctx, Journal, Plan, JOURNAL};
use crate::vfs::StudioPaths;

fn journal_file() -> PathBuf {
    crate::studio_home::settings_path(JOURNAL).unwrap_or_else(|| std::env::temp_dir().join(JOURNAL))
}

fn source(paths: &StudioPaths) -> Option<PathBuf> {
    crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next()
}

fn game_running() -> bool {
    crate::sandbox::find_running_pz_pid().is_some()
}

fn quiet() -> bool {
    false
}

fn ctx<'a>(tick: &'a dyn Fn(u64, u64), stop: &'a dyn Fn() -> bool) -> Ctx<'a> {
    Ctx { journal: journal_file(), game_running: game_running(), space: &crate::save_backup::disk_space, tick, stop, force_copy: false }
}

#[derive(Debug, Clone, Serialize)]
pub struct Status {
    pub zomboid: Option<String>,
    pub real: Option<String>,
    pub is_link: bool,
    pub target: Option<String>,
    pub journal: Option<Journal>,
    pub game_running: bool,
    pub studio_home: Option<String>,
    pub mods_links: Vec<tree::Link>,
}

fn mods_links(z: &Path) -> Vec<tree::Link> {
    let Ok(entries) = std::fs::read_dir(z.join("mods")) else { return Vec::new() };
    let mut out: Vec<tree::Link> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| tree::is_link(p))
        .map(|p| tree::Link { target: tree::link_target(&p).map(|t| s(&t)).unwrap_or_default(), path: s(&p) })
        .collect();
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out
}

pub fn status(paths: &StudioPaths) -> Status {
    let z = source(paths);
    Status {
        zomboid: z.as_deref().map(s),
        real: z.as_deref().map(|p| s(&crate::snapshots::place::normalized(p))),
        is_link: z.as_deref().is_some_and(tree::is_link),
        target: z.as_deref().and_then(tree::link_target).map(|t| s(&t)),
        journal: read_journal(&journal_file()),
        game_running: game_running(),
        studio_home: crate::studio_home::home().as_deref().map(s),
        mods_links: z.as_deref().map(mods_links).unwrap_or_default(),
    }
}

fn target(paths: &StudioPaths, base: &str) -> Result<(PathBuf, PathBuf), String> {
    let from = source(paths).ok_or("missing: The game's folder was not found.")?;
    let base = base.trim();
    if base.is_empty() {
        return Err("missing: Choose a place first.".into());
    }
    let to = target_in(Path::new(base), crate::studio_home::home().as_deref(), &from);
    Ok((from, to))
}

pub fn plan(paths: &StudioPaths, base: &str) -> Result<Plan, String> {
    let (from, to) = target(paths, base)?;
    Ok(super::plan(&ctx(&|_, _| {}, &quiet), &from, &to))
}

fn settle(paths: &StudioPaths) {
    let r = crate::studio_home::adopt::check(&crate::studio_home::app::zomboid_dirs(paths));
    crate::diagnostics::log("INFO", &format!("Game folder bridge: {} Studio parts settled, {} to pick", r.adopted.len(), r.ambiguous.len()));
}

fn as_job(title: &str, from: &Path, to: &Path, bytes: u64, files: u64, work: impl FnOnce(&Ctx) -> Result<Journal, String>) -> Result<Journal, String> {
    let spec = crate::jobs::Spec::new("zomboid_bridge", title).from_to(from, to).totals(bytes, files).cancellable("nothing");
    crate::jobs::run(spec, |job| {
        let tick = |b: u64, f: u64| job.add(b, f);
        let stop = || job.cancelled();
        work(&ctx(&tick, &stop))
    })
}

pub fn move_now(paths: &StudioPaths, base: &str) -> Result<Journal, String> {
    let (from, to) = target(paths, base)?;
    let p = super::plan(&ctx(&|_, _| {}, &quiet), &from, &to);
    if let Some(problem) = p.problem {
        return Err(problem);
    }
    let out = as_job(&s(&to), &from, &to, p.bytes, p.files, |c| super::move_now(c, &from, &to))?;
    crate::diagnostics::log("INFO", &format!("Game folder bridge: {} moved to {} ({} MB, copied: {})", out.from, out.to, p.bytes >> 20, out.copy));
    settle(paths);
    Ok(out)
}

pub fn finish(paths: &StudioPaths) -> Result<Journal, String> {
    let out = super::finish(&ctx(&|_, _| {}, &quiet))?;
    settle(paths);
    Ok(out)
}

pub fn undo(paths: &StudioPaths) -> Result<Journal, String> {
    let j = read_journal(&journal_file()).ok_or("nothing: There is no move to undo.")?;
    let size = if j.phase == "done" && j.copy { tree::measure(Path::new(&j.to)) } else { tree::Size::default() };
    let out = as_job(&j.from, Path::new(&j.to), Path::new(&j.from), size.bytes, size.files, super::undo)?;
    crate::diagnostics::log("INFO", &format!("Game folder bridge: undone, {} is back at {}", out.to, out.from));
    settle(paths);
    Ok(out)
}

pub fn back_plan(paths: &StudioPaths) -> Result<super::back::BackPlan, String> {
    let z = source(paths).ok_or("missing: The game's folder was not found.")?;
    Ok(super::back::plan(&ctx(&|_, _| {}, &quiet), &z))
}

pub fn bring_back(paths: &StudioPaths) -> Result<Journal, String> {
    let z = source(paths).ok_or("missing: The game's folder was not found.")?;
    let p = super::back::plan(&ctx(&|_, _| {}, &quiet), &z);
    if let Some(problem) = p.problem {
        return Err(problem);
    }
    let out = as_job(&p.place, Path::new(&p.data), Path::new(&p.place), p.bytes, p.files, |c| super::back::bring_back(c, &z))?;
    crate::diagnostics::log("INFO", &format!("Game folder bridge: brought back, {} is a real folder again ({} MB, copied: {})", p.place, p.bytes >> 20, !p.same_drive));
    settle(paths);
    Ok(out)
}

pub fn at_start() {
    if read_journal(&journal_file()).is_some_and(|j| j.phase == "linked" && !j.back) && !game_running() {
        std::thread::spawn(|| {
            if let Err(e) = super::finish(&ctx(&|_, _| {}, &quiet)) {
                crate::diagnostics::log("WARN", &format!("Game folder bridge: {}", e));
            }
        });
    }
}
