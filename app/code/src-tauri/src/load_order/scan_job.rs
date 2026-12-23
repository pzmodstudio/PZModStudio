use super::scan_progress::ScanTick;
use std::cell::Cell;

pub const KIND: &str = "mod_check";

pub fn follow() -> impl Fn(&ScanTick) {
    let done = Cell::new(0usize);
    let total = Cell::new(0usize);
    move |tick| {
        if tick.total != total.get() {
            total.set(tick.total);
            crate::jobs::totals(0, tick.total as u64);
        }
        let ahead = tick.done.saturating_sub(done.get());
        if ahead > 0 {
            done.set(tick.done);
            crate::jobs::tick(0, ahead as u64);
        }
        if let Some(name) = tick.names.last() {
            crate::jobs::looking_at(name);
        }
    }
}

pub fn run_with(paths: crate::vfs::StudioPaths, scan: impl FnOnce(crate::vfs::StudioPaths) -> Vec<crate::load_order::mod_info::ModManifest>) -> Result<Vec<crate::load_order::mod_info::ModManifest>, String> {
    if crate::jobs::any_running(KIND) {
        return Ok(scan(paths));
    }
    let spec = crate::jobs::Spec::new(KIND, "").quiet();
    crate::jobs::run(spec, |_| Ok(scan(paths)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::jobs::{self, Spec};

    fn tick(done: usize, total: usize, names: &[&str]) -> ScanTick {
        ScanTick { done, total, names: names.iter().map(|n| n.to_string()).collect() }
    }

    fn seen(id: &str) -> Vec<jobs::Job> {
        jobs::SEEN.lock().unwrap().iter().filter(|j| j.id == id).cloned().collect()
    }

    #[test]
    fn ticks_become_totals_amounts_and_the_name_being_read() {
        let mut id = String::new();
        let _ = jobs::run(Spec::new("probe", "ticks-map").quiet(), |h| {
            id = h.id.clone();
            let f = follow();
            f(&tick(0, 40, &[]));
            f(&tick(10, 40, &["Alpha", "Beta"]));
            h.note("probe");
            let now = jobs::list().into_iter().find(|j| j.id == h.id).unwrap();
            assert_eq!((now.files_total, now.files_done), (40, 10));
            f(&tick(40, 40, &["Gamma"]));
            let now = jobs::list().into_iter().find(|j| j.id == h.id).unwrap();
            assert_eq!((now.files_total, now.files_done), (40, 40));
            Ok(())
        });
        let events = seen(&id);
        assert!(events.iter().any(|j| j.current == "probe" && j.files_total == 40 && j.files_done == 10), "a step change carries the amounts");
        assert!(events.iter().all(|j| j.quiet && j.kind == "probe" && !j.cancellable));
        assert_eq!(events.last().unwrap().state, "done");
    }

    #[test]
    fn a_scan_runs_as_a_quiet_uncancellable_check_job_and_hands_back_its_mods() {
        let paths = crate::vfs::StudioPaths { pz_install_dir: String::new(), workshop_dir: String::new(), user_zomboid_dir: String::new(), mod_list_ini_path: String::new(), carrier_workshop_id: None, is_valid: false };
        let out = run_with(paths, |_| {
            assert_eq!(jobs::current().is_some(), true);
            Vec::new()
        });
        assert!(out.unwrap().is_empty());
        let events: Vec<jobs::Job> = jobs::SEEN.lock().unwrap().iter().filter(|j| j.kind == KIND && j.title.is_empty()).cloned().collect();
        assert!(events.iter().any(|j| j.state == "running" && j.quiet && !j.cancellable && j.no_cancel.is_none()));
    }

    #[test]
    fn the_last_name_of_a_tick_is_the_step_shown() {
        let mut id = String::new();
        let _ = jobs::run(Spec::new("probe", "ticks-name").quiet(), |h| {
            id = h.id.clone();
            let f = follow();
            f(&tick(1, 2, &["First", "Second"]));
            let now = jobs::list().into_iter().find(|j| j.id == h.id).unwrap();
            assert_eq!(now.current, "Second");
            Ok(())
        });
    }

    #[test]
    fn a_quiet_job_leaves_no_trace_when_it_ends_by_either_result() {
        let ok = jobs::run(Spec::new("probe", "quiet-ok").quiet(), |_| Ok(1));
        assert_eq!(ok, Ok(1));
        assert!(!jobs::list().iter().any(|j| j.title == "quiet-ok"));
        let failed: Result<u8, String> = jobs::run(Spec::new("probe", "quiet-fail").quiet(), |_| Err("boom".into()));
        assert!(failed.is_err());
        assert!(!jobs::list().iter().any(|j| j.title == "quiet-fail"));
        let last = jobs::SEEN.lock().unwrap().iter().rev().find(|j| j.title == "quiet-fail").cloned().unwrap();
        assert_eq!((last.state.as_str(), last.error.as_deref()), ("failed", Some("boom")));
    }
}
