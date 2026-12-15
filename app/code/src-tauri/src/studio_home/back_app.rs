use serde::Serialize;
use std::path::{Path, PathBuf};

use super::layout::{self, Layout, STANDARD_JOURNAL};
use super::moving::{self, read_journal_file, Journal};
use super::relocate::{self, BackPlan};
use super::relocate_run::{self, Run};
use super::{env, resolve};
use crate::snapshots::place::{inside, same_path};
use crate::vfs::StudioPaths;

#[derive(Debug, Clone, Serialize)]
pub struct BackStatus {
    pub kind: String,
    pub phase: String,
    pub from_home: String,
    pub to: String,
    pub left: Vec<String>,
    pub left_behind: Vec<String>,
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

fn standard_file() -> Option<PathBuf> {
    super::legacy_config_dir().map(|c| c.join(STANDARD_JOURNAL))
}

fn running(paths: &StudioPaths) -> (bool, bool) {
    let srv = crate::server_manager::get_dedicated_server_status(paths.user_zomboid_dir.clone()).is_ok_and(|s| s.is_running);
    (crate::sandbox::find_running_pz_pid().is_some(), srv)
}

fn journal_at(target: &Path) -> Option<(PathBuf, Journal)> {
    [moving::journal_path(target), target.join(STANDARD_JOURNAL)].into_iter().find_map(|f| read_journal_file(&f).filter(|j| !j.kind.is_empty()).map(|j| (f, j)))
}

fn current() -> Option<(PathBuf, Journal)> {
    let e = env();
    let moving_to = super::answer(&e).moving_to;
    if let Some(found) = Some(moving_to).filter(|m| !m.is_empty()).and_then(|m| journal_at(Path::new(&m))).filter(|(_, j)| j.phase == "copying") {
        return Some(found);
    }
    match resolve(&e).home {
        Some(h) => journal_at(&h).filter(|(_, j)| j.kind == "folder"),
        None => standard_file().and_then(|f| read_journal_file(&f).map(|j| (f, j))),
    }
}

pub fn status() -> Option<BackStatus> {
    current().map(|(_, j)| BackStatus { kind: j.kind, phase: j.phase, from_home: j.from_home, to: j.home, left: j.left, left_behind: j.left_behind })
}

fn check(paths: &StudioPaths, home: &Path, target: &Path) -> Option<String> {
    let (game, server) = running(paths);
    if let Err(e) = moving::check(target, &super::app::forbidden(paths), game, server) {
        return Some(e);
    }
    if same_path(home, target) {
        return Some("same: The Studio already uses that folder.".into());
    }
    if inside(target, home) || inside(home, target) {
        return Some(format!("bad_folder: {} is inside the Studio folder, or holds it; choose a folder of its own.", target.display()));
    }
    let busy = |d: &str| std::fs::read_dir(target.join(d)).is_ok_and(|mut it| it.next().is_some());
    (busy("settings") || busy("zomboid")).then(|| format!("not_empty: {} already holds another Studio folder; choose an empty or new folder.", target.display()))
}

fn folder(paths: &StudioPaths, target: &Path) -> Result<(Layout, Option<String>), String> {
    let home = resolve(&env()).home.ok_or("standard: The Studio keeps its things in the usual places; there is no Studio folder to move.")?;
    let problem = check(paths, &home, target);
    Ok((layout::folder_layout(&home, target), problem))
}

fn standard(paths: &StudioPaths) -> Result<(Layout, Option<String>), String> {
    let e = env();
    let home = resolve(&e).home.ok_or("standard: The Studio already keeps its things in the usual places.")?;
    let config = super::legacy_config_dir().ok_or("No configuration folder.")?;
    let (game, server) = running(paths);
    let problem = moving::check(&config, &[], game, server).err();
    Ok((layout::standard_layout(&home, &config, e.local_dir.as_deref()), problem))
}

fn as_plan(r: Result<(Layout, Option<String>), String>) -> BackPlan {
    match r {
        Ok((l, problem)) => relocate::plan(&l, problem, &crate::save_backup::disk_space).0,
        Err(e) => BackPlan { problem: Some(e), ..Default::default() },
    }
}

pub fn plan_folder(paths: &StudioPaths, chosen: &str) -> BackPlan {
    as_plan(folder(paths, &moving::target_for(Path::new(chosen.trim()))))
}

pub fn plan_standard(paths: &StudioPaths) -> BackPlan {
    as_plan(standard(paths))
}

fn execute(kind: &str, l: Layout, problem: Option<String>) -> Result<Journal, String> {
    if let Some(p) = problem {
        return Err(p);
    }
    let e = env();
    let mut answer = super::answer(&e);
    answer.moving_to = s(&l.to);
    super::write_answer(&e, &answer)?;
    let spec = crate::jobs::Spec::new(kind, &s(&l.to)).from_to(&l.from_home, &l.to).cancellable("studio_home");
    let out = crate::jobs::run(spec, |job| {
        let tick = |b: u64, f: u64| job.add(b, f);
        let stop = || job.cancelled();
        relocate_run::run(&Run { env: &e, space: &crate::save_backup::disk_space, tick: &tick, stop: &stop }, &l, None)
    });
    if out.is_err() && !relocate_run::journal_for(&l).is_file() {
        let mut a = super::answer(&e);
        a.moving_to.clear();
        super::write_answer(&e, &a)?;
    }
    let j = out?;
    super::app::mark_switched();
    crate::diagnostics::log("INFO", &format!("Studio folder: {} -> {} ({}), {} files copied, {} renamed, {} parts left behind", j.from_home, j.home, j.kind, j.files.len(), j.renames.len(), j.left_behind.len()));
    Ok(j)
}

pub fn move_folder(paths: &StudioPaths, chosen: &str) -> Result<Journal, String> {
    let (l, problem) = folder(paths, &moving::target_for(Path::new(chosen.trim())))?;
    execute("studio_home", l, problem)
}

pub fn to_standard(paths: &StudioPaths) -> Result<Journal, String> {
    let (l, problem) = standard(paths)?;
    execute("studio_home_standard", l, problem)
}

pub fn undo(paths: &StudioPaths) -> Result<String, String> {
    let (file, j) = current().ok_or("nothing: There is nothing to undo.")?;
    if j.phase == "copying" {
        relocate_run::cancel(&file)?;
        let e = env();
        let mut a = super::answer(&e);
        a.moving_to.clear();
        super::write_answer(&e, &a)?;
        return Ok("cancelled".into());
    }
    if j.phase != "done" {
        return Err("busy: Start the Studio again first; it is still tidying the old places.".into());
    }
    if j.kind == "folder" {
        let (l, problem) = folder(paths, Path::new(&j.from_home))?;
        execute("studio_home", l, problem)?;
    } else {
        super::app::move_now(paths, &j.from_home)?;
        let _ = std::fs::remove_file(&file);
    }
    Ok("moved_back".into())
}

pub fn at_start() {
    let e = env();
    if resolve(&e).home.is_some() {
        return;
    }
    let Some(file) = standard_file() else { return };
    let Some(j) = read_journal_file(&file).filter(|j| j.phase == "switched") else { return };
    let old = super::webview_dir_in(Path::new(&j.from_home)).join("EBWebView");
    if let Some(dest) = e.local_dir.map(|d| d.join("EBWebView")).filter(|d| !d.exists() && old.is_dir()) {
        let _ = std::fs::create_dir_all(dest.parent().unwrap_or(&dest));
        if !super::copying::copy_webview(&old, &dest) {
            crate::diagnostics::log("WARN", "Studio folder: the window's data could not be put back yet; tried again next start");
            return;
        }
    }
    std::thread::spawn(move || match relocate_run::tidy(&file) {
        Ok(t) => crate::diagnostics::log("INFO", &format!("Studio folder: back in the usual places; {} old copies removed, {} left where they were", t.removed, t.left.len())),
        Err(err) => crate::diagnostics::log("WARN", &format!("Studio folder: the old places could not be tidied: {}", err)),
    });
}
