//! The cycle for the app: the facts read from disk, the steps that act, and the clean-up.

use crate::studio_home::StudioJoin;
use super::after::{self, AfterSummary};
use super::cleanup::{self, CleanupItem};
use super::delta::{self, ReadyDelta};
use super::stages::{self, Cycle, Facts, FrozenFact, ReadyFact};
use super::{code_diff, load, major_minor, now_secs, update_file, DoctorRun};
use crate::catalog::{build_catalog, ModCatalog, ModSource};
use crate::game_builds::{self, readiness::Readiness};
use crate::vfs::StudioPaths;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CycleView {
    pub cycles: Vec<Cycle>,
    pub facts: Facts,
    pub readiness: Option<ReadyDelta>,
    /// The Doctor's last run for the installed build.
    pub doctor: Option<DoctorRun>,
    pub after: Option<AfterSummary>,
    pub game_running: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct KeepItem {
    pub workshop_id: String,
    pub mod_ids: Vec<String>,
    pub name: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct KeepPlan {
    pub items: Vec<KeepItem>,
    pub total_bytes: u64,
    pub folder: String,
    pub free_bytes: Option<u64>,
}

fn primary(paths: &StudioPaths) -> Result<PathBuf, String> {
    game_builds::primary_dir(paths)
}

/// The active Workshop items without a kept copy of the version installed now; `measure` adds sizes.
fn keep_plan_with(paths: &StudioPaths, catalog: &ModCatalog, primary: &Path, measure: bool) -> KeepPlan {
    let (_, active) = game_builds::active_list(primary);
    let kept = crate::snapshots::list_kept_versions(&paths.user_zomboid_dir, &paths.workshop_dir);
    let mut items: BTreeMap<String, KeepItem> = BTreeMap::new();
    for entry in &active {
        let Some(m) = catalog.resolve(entry.trim().trim_start_matches('\\')) else { continue };
        let ModSource::Workshop { workshop_id } = &m.source else { continue };
        let item = items.entry(workshop_id.clone()).or_insert_with(|| KeepItem { workshop_id: workshop_id.clone(), name: m.name.clone(), ..Default::default() });
        item.mod_ids.push(m.id.clone());
    }
    items.retain(|_, i| !kept.iter().any(|k| k.current && i.mod_ids.contains(&k.mod_id)));
    let mut plan = KeepPlan::default();
    for (id, mut item) in items {
        if measure {
            item.bytes = crate::disk_usage::size_of(&Path::new(&paths.workshop_dir).join(&id)).0;
        }
        plan.total_bytes += item.bytes;
        plan.items.push(item);
    }
    if let Ok(s) = crate::snapshots::summary(&paths.user_zomboid_dir) {
        plan.free_bytes = s.guard.as_ref().map(|g| g.free_bytes);
        plan.folder = s.folder;
    }
    plan
}

/// Sessions the brain read per build ("42.24" -> n), game sessions only.
fn sessions_per_build(primary: &Path) -> BTreeMap<String, u32> {
    let mut out = BTreeMap::new();
    for s in crate::rules::learned::load(primary).sessions.iter().filter(|s| s.kind == "client") {
        if let Some(b) = major_minor(&s.build) {
            *out.entry(b).or_insert(0) += 1;
        }
    }
    out
}

pub fn view(paths: &StudioPaths) -> Result<CycleView, String> {
    let z = primary(paths)?;
    let gb = game_builds::view(paths)?;
    let hist: crate::game_news::BuildsFile = std::fs::read_to_string(z.studio(crate::game_news::HISTORY_FILE)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    let mut file = load(&z);
    let pre_version = gb.pre_release_version.clone().filter(|_| gb.pre_release_active).or_else(|| gb.ready_to.clone().filter(|_| gb.pre_release_active));
    // Readiness for the pre-release, else for the newest stable: what was read while it was a
    // pre-release is what the stable's advice uses, whether the player tried it or not.
    let newest_stable = hist.events.iter().rev().find(|e| e.kind == "stable_new").and_then(|e| e.version.clone());
    let target = pre_version.as_deref().or(newest_stable.as_deref()).and_then(major_minor);
    let readiness = target.as_ref().and_then(|t| file.readiness.get(t).map(|s| delta::delta_of(t, s)));
    let pre_dir = PathBuf::from(&gb.prerelease_dir);
    let launched_pre = gb.last_launch.as_ref().is_some_and(|l| l.state == "ok" && Path::new(&l.data_dir) == pre_dir);
    let keep_missing = gb.pre_release_active.then(|| {
        let catalog = build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
        keep_plan_with(paths, &catalog, &z, false).items.len() as u32
    });
    let facts = Facts {
        events: hist.events,
        now: now_secs(),
        installed_version: gb.installed_version.clone(),
        steam_branch: gb.steam.as_ref().map(|s| s.mounted_branch.clone()),
        steam_chosen: gb.steam.as_ref().map(|s| s.chosen_branch.clone()),
        steam_updating: gb.steam.as_ref().is_some_and(|s| s.updating),
        pre_release_active: gb.pre_release_active,
        pre_release_version: pre_version,
        frozen: gb.frozen.iter().map(|f| FrozenFact { version: f.version.clone(), branch: f.branch.clone() }).collect(),
        readiness: readiness.as_ref().map(|r| ReadyFact { target: r.target.clone(), checked_at: r.checked_at, ready: r.now, total: r.total }),
        keep_missing,
        data_ready: gb.prerelease_ready,
        played_pre: gb.prerelease_ready && (launched_pre || pre_dir.join("console.txt").is_file()),
        doctor_for: file.doctor.keys().cloned().collect(),
        sessions: sessions_per_build(&z),
        marks: file.marks.clone(),
        protected: file.protected.clone(),
    };
    let cycles = stages::cycles(&facts);
    // What the protective steps got done is remembered for the stable that follows.
    let mut changed = false;
    for c in cycles.iter().filter(|c| c.kind == "pre_release") {
        let Some(t) = c.key.strip_prefix("pre_release:") else { continue };
        let seen = file.protected.entry(t.to_string()).or_default();
        for s in c.steps.iter().filter(|s| !s.optional && s.state == "done") {
            if !seen.contains(&s.id) {
                seen.push(s.id.clone());
                changed = true;
            }
        }
    }
    file.protected.retain(|_, v| !v.is_empty());
    if changed {
        // Into the file as it is now (a mark may have been made while this computed).
        let seen = file.protected.clone();
        let fresh = update_file(&z, |now| {
            for (target, steps) in &seen {
                let kept = now.protected.entry(target.clone()).or_default();
                for s in steps {
                    if !kept.contains(s) {
                        kept.push(s.clone());
                    }
                }
            }
            Ok(now.clone())
        });
        if let Ok(now) = fresh {
            file = now;
        }
    }
    let mut facts = facts;
    facts.protected = file.protected.clone();
    let installed = gb.installed_version.as_deref().and_then(major_minor);
    let doctor = installed.as_ref().and_then(|b| file.doctor.get(b).cloned());
    let after = match (cycles.iter().any(|c| c.kind != "pre_release"), &installed) {
        (true, Some(to)) => previous_build(&facts.sessions, doctor.as_ref(), to).map(|from| {
            let (_, active) = game_builds::active_list(&z);
            after::summarize(&crate::rules::learned::load(&z), &from, to, &active)
        }),
        _ => None,
    };
    Ok(CycleView { cycles, facts, readiness, doctor, after, game_running: gb.game_running })
}

/// The build played before `to`: the one the Doctor compared with, else the newest older one with sessions.
fn previous_build(sessions: &BTreeMap<String, u32>, doctor: Option<&DoctorRun>, to: &str) -> Option<String> {
    if let Some(from) = doctor.and_then(|d| d.from.as_deref()).and_then(major_minor) {
        return Some(from);
    }
    let to_n = crate::load_order::mod_info::version_dir_int(to)?;
    sessions.keys().filter_map(|b| crate::load_order::mod_info::version_dir_int(b).map(|n| (n, b))).filter(|(n, _)| *n < to_n).max().map(|(_, b)| b.clone())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReadinessRead {
    pub delta: ReadyDelta,
    pub report: Readiness,
}

/// Readiness for the pre-release, kept so the next reading can say what changed.
pub fn readiness(paths: &StudioPaths) -> Result<ReadinessRead, String> {
    let z = primary(paths)?;
    let report = game_builds::commands::readiness_for(paths, None)?;
    let ready: Vec<String> = report.mods.iter().filter(|m| m.status == "ships_folder" || m.status == "same").map(|m| m.mod_id.clone()).collect();
    let ships: Vec<String> = report.mods.iter().filter(|m| m.status == "ships_folder").map(|m| m.mod_id.clone()).collect();
    let delta = update_file(&z, |file| Ok(delta::record(&mut file.readiness, &report.to, ready, ships, report.mods.len() as u32, now_secs())))?;
    Ok(ReadinessRead { delta, report })
}

pub fn keep_plan(paths: &StudioPaths) -> Result<KeepPlan, String> {
    let z = primary(paths)?;
    let catalog = build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(keep_plan_with(paths, &catalog, &z, true))
}

/// Known issues of the index for these mods that applied on `from` and no longer on `to`.
fn rules_stopped(active: &[String], from: Option<&str>, to: &str) -> Vec<(String, String)> {
    let Some(from) = from else { return Vec::new() };
    let fits = |builds: &[String], v: &str| builds.iter().any(|b| v == b.trim() || v.strip_prefix(b.trim()).is_some_and(|r| r.starts_with('.')));
    let index = crate::rules::index::bundled();
    let mut out = Vec::new();
    for id in active.iter().map(|a| a.trim().trim_start_matches('\\')) {
        let Some(reg) = index.get(id) else { continue };
        for issue in reg.issues.iter().filter(|i| !i.builds.is_empty()) {
            if fits(&issue.builds, from) && !fits(&issue.builds, to) {
                out.push((id.to_string(), issue.title.clone()));
            }
        }
    }
    out
}

/// "Bring the Doctor up to this build": keeps the installed build's code, compares it with the
/// build kept before, checks the active mods' calls against it and notes the index's rules that
/// stop applying. The brain's learning is per build already: it starts clean on the new one.
pub fn doctor(paths: &StudioPaths) -> Result<DoctorRun, String> {
    let z = primary(paths)?;
    let install = game_builds::game_dir(paths);
    let title = crate::game_archive::installed_build(&install, &z).map(|b| b.version).unwrap_or_default();
    let spec = crate::jobs::Spec::new("doctor_update", &title).steps(DOCTOR_PHASES).cancellable("doctor");
    crate::jobs::run(spec, |h| doctor_in(paths, &z, &install, h))
}

pub const DOCTOR_PHASES: u64 = 6;

fn doctor_in(paths: &StudioPaths, z: &Path, install: &Path, h: &crate::jobs::JobHandle) -> Result<DoctorRun, String> {
    let stop = || if h.cancelled() { Err("cancelled".to_string()) } else { Ok(()) };
    h.phase(0, "keep");
    let _ = crate::game_archive::archive_installed(install, z)?;
    stop()?;
    let now = crate::game_archive::installed_build(install, z).ok_or("no_build: The installed build is not known.")?;
    let kept = crate::game_archive::list(z);
    let this = kept.iter().find(|b| b.jar_len == now.jar_len && b.jar_modified == now.jar_modified).map(|b| b.build.clone());
    let to = major_minor(&now.version).ok_or("no_build: The installed build is not known.")?;
    let from = this.as_deref().and_then(|b| crate::game_archive::previous(z, b)).map(|b| b.build);
    let catalog = build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let (_, active) = game_builds::active_list(z);
    let mut run = DoctorRun { at: now_secs(), from: from.clone(), to: to.clone(), ..Default::default() };
    if let (Some(f), Some(t)) = (&from, &this) {
        let diff = code_diff::diff_builds(z, f, t)?;
        stop()?;
        let mods: Vec<(String, PathBuf)> = active.iter().filter_map(|e| catalog.resolve(e.trim().trim_start_matches('\\'))).map(|m| (m.id.clone(), PathBuf::from(&m.root_dir))).collect();
        run.mod_copies = code_diff::mod_copies(&diff, &mods, catalog.game_version_int());
        run.code = Some(diff);
    }
    h.phase(4, "mod_calls");
    match crate::api_lint::check_mods(paths, &catalog, &active, &active) {
        Ok(reports) => run.api = reports.into_iter().filter(|r| !r.findings.is_empty()).map(|r| (r.mod_id, r.findings.len())).collect(),
        Err(e) => run.api_error = Some(e),
    }
    stop()?;
    h.phase(5, "rules");
    run.rules_stopped = rules_stopped(&active, from.as_deref().and_then(major_minor).as_deref(), &to);
    run.sessions_new = sessions_per_build(z).get(&to).copied().unwrap_or(0);
    update_file(z, |file| {
        file.doctor.insert(to, run.clone());
        Ok(())
    })?;
    Ok(run)
}

/// What may go now, with sizes (the data folder is measured: it takes a moment).
pub fn cleanup_list(paths: &StudioPaths) -> Result<Vec<CleanupItem>, String> {
    let gb = game_builds::view(paths)?;
    let on_stable = gb.steam.as_ref().is_some_and(|s| s.mounted_branch == "public");
    let installed = gb.installed_version.as_deref().and_then(crate::load_order::mod_info::version_dir_int);
    let mut out = Vec::new();
    for f in &gb.frozen {
        let older = installed.zip(crate::load_order::mod_info::version_dir_int(&f.version)).is_some_and(|(i, v)| v < i);
        if on_stable && f.branch == "public" && older {
            out.push(CleanupItem { kind: "frozen".into(), id: f.dir.clone(), label: f.version.clone(), bytes: f.total_bytes.saturating_sub(f.linked_bytes), ..Default::default() });
        }
    }
    let pre_dir = PathBuf::from(&gb.prerelease_dir);
    if on_stable && !gb.pre_release_active && gb.prerelease_ready {
        out.push(CleanupItem { kind: "data_folder".into(), id: gb.prerelease_dir.clone(), label: gb.prerelease_dir.clone(), bytes: crate::disk_usage::size_of(&pre_dir).0, saves: cleanup::saves_in(&pre_dir), ..Default::default() });
    }
    let kept = crate::snapshots::list_kept_versions(&paths.user_zomboid_dir, &paths.workshop_dir);
    for k in cleanup::kept_to_offer(&kept) {
        let label = format!("{} {}", k.mod_name, k.version.clone().unwrap_or_else(|| k.kept_at.clone()));
        out.push(CleanupItem { kind: "kept".into(), id: k.path.clone(), label, bytes: k.bytes, shared: k.kind != "copy", ..Default::default() });
    }
    Ok(out)
}

/// The pre-release's data folder to the Recycle Bin (links to mods in development are taken out
/// first, their targets untouched), and forgotten as the pre-release's.
pub fn remove_data_folder(paths: &StudioPaths) -> Result<(), String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("game_running: Close the game first.".into());
    }
    let item = cleanup_list(paths)?.into_iter().find(|i| i.kind == "data_folder").ok_or("not_offered: The pre-release's data folder is still in use, or not there.")?;
    let dir = PathBuf::from(&item.id);
    if !dir.join(game_builds::data_dir::MARKER).is_file() {
        return Err("not_prepared: That folder is not the Studio's pre-release folder.".into());
    }
    if let Ok(entries) = std::fs::read_dir(dir.join("mods")) {
        for e in entries.flatten() {
            let link = std::fs::symlink_metadata(e.path()).is_ok_and(|m| m.file_type().is_symlink() || is_junction(&m));
            if link {
                std::fs::remove_dir(e.path()).or_else(|_| std::fs::remove_file(e.path())).map_err(|err| format!("Could not take out the link {}: {}", e.path().display(), err))?;
            }
        }
    }
    crate::disk_usage::to_recycle_bin(&dir)?;
    let mut cfg = game_builds::load_config();
    cfg.prerelease_dir.clear();
    game_builds::save_config(&cfg)
}

#[cfg(windows)]
fn is_junction(m: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    m.file_attributes() & 0x400 != 0
}

#[cfg(not(windows))]
fn is_junction(_: &std::fs::Metadata) -> bool {
    false
}

/// A mark the cycle keeps: "clean" (nothing more to clean), "close" (the whole cycle), "try" /
/// "not_now" (the pre-release's optional steps), "skip:<step>" (the player leaves that step).
pub fn valid_mark(key: &str, mark: &str) -> bool {
    let word = |w: &str| !w.is_empty() && w.len() <= 32 && w.bytes().all(|b| b.is_ascii_lowercase() || b == b'_');
    let key_ok = !key.is_empty() && key.len() <= 120 && key.bytes().all(|b| b.is_ascii_alphanumeric() || b"_:.-".contains(&b));
    key_ok && (matches!(mark, "clean" | "close" | "try" | "not_now") || mark.strip_prefix("skip:").is_some_and(word))
}

/// Sets (`on`) or takes back a mark on a cycle (game build) or an event (a mod update, `mod:<id>:<time>`).
pub fn set_mark(file: &mut super::CycleFile, key: &str, mark: &str, on: bool) -> Result<(), String> {
    if !valid_mark(key, mark) {
        return Err(format!("unknown mark: {} {}", key, mark));
    }
    let marks = file.marks.entry(key.to_string()).or_default();
    marks.retain(|m| m != mark);
    if on {
        marks.push(mark.to_string());
        // Trying it again undoes "not now", and the other way round.
        let other = match mark {
            "try" => Some("not_now"),
            "not_now" => Some("try"),
            _ => None,
        };
        if let Some(o) = other {
            marks.retain(|m| m != o);
        }
    }
    file.marks.retain(|_, v| !v.is_empty());
    Ok(())
}

pub fn mark(paths: &StudioPaths, key: &str, step: &str, on: bool) -> Result<(), String> {
    let z = primary(paths)?;
    update_file(&z, |file| set_mark(file, key, step, on))
}

#[tauri::command(async)]
pub fn update_cycle_view_cmd(paths: StudioPaths) -> Result<CycleView, String> {
    view(&paths)
}

#[tauri::command(async)]
pub fn update_cycle_readiness_cmd(paths: StudioPaths) -> Result<ReadinessRead, String> {
    readiness(&paths)
}

#[tauri::command(async)]
pub fn update_cycle_keep_plan_cmd(paths: StudioPaths) -> Result<KeepPlan, String> {
    keep_plan(&paths)
}

#[tauri::command(async)]
pub fn update_cycle_doctor_cmd(paths: StudioPaths) -> Result<DoctorRun, String> {
    doctor(&paths)
}

#[tauri::command(async)]
pub fn update_cycle_cleanup_cmd(paths: StudioPaths) -> Result<Vec<CleanupItem>, String> {
    cleanup_list(&paths)
}

#[tauri::command(async)]
pub fn update_cycle_remove_data_folder_cmd(paths: StudioPaths) -> Result<(), String> {
    remove_data_folder(&paths)
}

#[tauri::command(async)]
pub fn update_cycle_mark_cmd(paths: StudioPaths, key: String, step: String, on: Option<bool>) -> Result<(), String> {
    mark(&paths, &key, &step, on.unwrap_or(true))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn marks_made_while_another_writer_works_are_all_kept() {
        let z = std::env::temp_dir().join(format!("pzms-cycle-lock-{}-{}", std::process::id(), now_secs()));
        std::fs::create_dir_all(&z).unwrap();
        let threads: Vec<_> = (0..4)
            .map(|t| {
                let z = z.clone();
                std::thread::spawn(move || {
                    for i in 0..15 {
                        update_file(&z, |f| set_mark(f, &format!("k{}-{}", t, i), "close", true)).unwrap();
                    }
                })
            })
            .collect();
        for t in threads {
            t.join().unwrap();
        }
        assert_eq!(load(&z).marks.len(), 60, "no mark written over by another writer's older copy");
        let _ = std::fs::remove_dir_all(&z);
    }

    #[test]
    fn the_build_before_is_the_newest_older_one_played() {
        let s: BTreeMap<String, u32> = [("42.22".to_string(), 4), ("42.23".to_string(), 9), ("42.24".to_string(), 1)].into_iter().collect();
        assert_eq!(previous_build(&s, None, "42.24").as_deref(), Some("42.23"));
        let d = DoctorRun { from: Some("42.22.2".into()), ..Default::default() };
        assert_eq!(previous_build(&s, Some(&d), "42.24").as_deref(), Some("42.22"));
        assert_eq!(previous_build(&s, None, "42.22"), None);
    }

    #[test]
    fn a_skip_is_kept_and_undone_and_try_replaces_not_now() {
        let mut f = super::super::CycleFile::default();
        set_mark(&mut f, "pre_release:42.24", "skip:freeze", true).unwrap();
        set_mark(&mut f, "mod:123:1700000000", "skip:review", true).unwrap();
        assert_eq!(f.marks["pre_release:42.24"], vec!["skip:freeze"]);
        set_mark(&mut f, "pre_release:42.24", "skip:freeze", false).unwrap();
        assert!(!f.marks.contains_key("pre_release:42.24"), "an undone skip leaves nothing behind");
        set_mark(&mut f, "pre_release:42.24", "not_now", true).unwrap();
        set_mark(&mut f, "pre_release:42.24", "try", true).unwrap();
        assert_eq!(f.marks["pre_release:42.24"], vec!["try"]);
        assert!(set_mark(&mut f, "pre_release:42.24", "skip:Freeze now", true).is_err());
        assert!(set_mark(&mut f, "x", "delete", true).is_err());
        assert!(set_mark(&mut f, "../x", "close", true).is_err());
    }
}
