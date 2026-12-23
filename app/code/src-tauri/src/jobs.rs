//! One place for every long copy the app makes (freezing a build, a compatible copy, kept
//! versions, player 2's folder, the pre-release's data folder, the game code archive, big save
//! backups). Each reports here; the window hears `studio-job` events and lists them beside
//! Steam's downloads. Finished jobs stay a day. A job is cancellable only when stopping it
//! leaves nothing half made.

use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

pub const JOB_EVENT: &str = "studio-job";
const KEEP_SECS: u64 = 24 * 3600;
const EMIT_EVERY_MS: u128 = 250;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct Job {
    pub id: String,
    /// freeze, compat_copy, keep_version, keep_versions, player2, prerelease_data, game_archive, save_backup.
    pub kind: String,
    /// What is copied: a version, a mod's name, a save, a server.
    pub title: String,
    pub from: String,
    pub to: String,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub files_done: u64,
    pub files_total: u64,
    /// Batches: items done of items (mods kept, mods copied).
    pub steps_done: u64,
    pub steps_total: u64,
    /// running, done, failed, cancelled, interrupted (the app closed while it ran).
    pub state: String,
    pub cancellable: bool,
    /// What stopping leaves, for the window's words: `nothing` (removed whole), `keeps_done`
    /// (what was done stays, the rest is done next time), `no_backup`, `again_next_start`.
    pub cancel_note: Option<String>,
    /// Why it cannot be stopped: `half_copy`.
    pub no_cancel: Option<String>,
    pub cancel_asked: bool,
    pub error: Option<String>,
    pub started: u64,
    pub ended: Option<u64>,
    pub current: String,
    pub quiet: bool,
}

impl Job {
    pub fn running(&self) -> bool {
        self.state == "running"
    }
}

type Hook = Arc<dyn Fn() + Send + Sync>;

struct Entry {
    job: Job,
    cancel: Arc<AtomicBool>,
    hook: Option<Hook>,
    last_emit: Option<Instant>,
}

type Emitter = Box<dyn Fn(&Job) + Send + Sync>;

static JOBS: Mutex<Vec<Entry>> = Mutex::new(Vec::new());
static EMITTER: OnceLock<Emitter> = OnceLock::new();
static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);

#[cfg(test)]
pub(crate) static SEEN: Mutex<Vec<Job>> = Mutex::new(Vec::new());

thread_local! {
    static CURRENT: RefCell<Option<JobHandle>> = const { RefCell::new(None) };
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn store_file() -> Option<PathBuf> {
    if cfg!(test) {
        return None;
    }
    crate::studio_home::settings_path("jobs.json")
}

fn emit(job: &Job) {
    #[cfg(test)]
    if let Ok(mut s) = SEEN.lock() {
        s.push(job.clone());
    }
    if let Some(e) = EMITTER.get() {
        e(job);
    }
}

/// The jobs to disk (only in the app, which set an emitter): the finished ones stay a day, and
/// one still running when the app closes comes back as interrupted.
fn persist(list: &[Entry]) {
    if EMITTER.get().is_none() {
        return;
    }
    let Some(file) = store_file() else { return };
    let jobs: Vec<&Job> = list.iter().map(|e| &e.job).collect();
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = crate::load_order::ini_parser::atomic_write(&file, serde_json::to_string(&jobs).unwrap_or_default());
}

fn prune(list: &mut Vec<Entry>, at: u64) {
    list.retain(|e| e.job.running() || e.job.ended.is_none_or(|t| at.saturating_sub(t) < KEEP_SECS));
}

/// The app's window hears every job here; the finished ones of the last day come back.
pub fn set_emitter(f: impl Fn(&Job) + Send + Sync + 'static) {
    if EMITTER.set(Box::new(f)).is_err() {
        return;
    }
    let saved: Vec<Job> = store_file().and_then(|f| std::fs::read_to_string(f).ok()).and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    if let Ok(mut list) = JOBS.lock() {
        for job in saved.into_iter().map(restored) {
            if !list.iter().any(|e| e.job.id == job.id) {
                list.push(Entry { job, cancel: Arc::new(AtomicBool::new(false)), hook: None, last_emit: None });
            }
        }
        prune(&mut list, now());
    }
}

/// A job read back from disk: one that was running when the app closed was interrupted.
fn restored(mut job: Job) -> Job {
    if job.running() {
        job.state = "interrupted".into();
        job.ended = Some(job.ended.unwrap_or(job.started));
    }
    job
}

/// What a job is before it starts.
pub struct Spec {
    job: Job,
    hook: Option<Hook>,
}

impl Spec {
    pub fn new(kind: &str, title: &str) -> Spec {
        Spec { job: Job { kind: kind.into(), title: title.into(), state: "running".into(), no_cancel: Some("half_copy".into()), ..Default::default() }, hook: None }
    }

    pub fn from_to(mut self, from: impl AsRef<std::path::Path>, to: impl AsRef<std::path::Path>) -> Spec {
        self.job.from = from.as_ref().to_string_lossy().to_string();
        self.job.to = to.as_ref().to_string_lossy().to_string();
        self
    }

    /// Stopping is safe; `note` says what it leaves.
    pub fn cancellable(mut self, note: &str) -> Spec {
        self.job.cancellable = true;
        self.job.no_cancel = None;
        self.job.cancel_note = Some(note.into());
        self
    }

    /// Also called on cancel, for work with its own stop switch.
    pub fn on_cancel(mut self, hook: impl Fn() + Send + Sync + 'static) -> Spec {
        self.hook = Some(Arc::new(hook));
        self
    }

    pub fn totals(mut self, bytes: u64, files: u64) -> Spec {
        self.job.bytes_total = bytes;
        self.job.files_total = files;
        self
    }

    pub fn steps(mut self, total: u64) -> Spec {
        self.job.steps_total = total;
        self
    }

    pub fn quiet(mut self) -> Spec {
        self.job.quiet = true;
        self.job.no_cancel = None;
        self
    }
}

/// A running job, to report to. Cheap to clone; worker threads take a clone.
#[derive(Clone)]
pub struct JobHandle {
    pub id: String,
    kind: String,
    cancel: Arc<AtomicBool>,
}

fn with(id: &str, state_change: bool, f: impl FnOnce(&mut Job)) {
    let Ok(mut list) = JOBS.lock() else { return };
    let Some(e) = list.iter_mut().find(|e| e.job.id == id) else { return };
    f(&mut e.job);
    let due = state_change || e.last_emit.is_none_or(|t| t.elapsed().as_millis() >= EMIT_EVERY_MS);
    if due {
        e.last_emit = Some(Instant::now());
        let job = e.job.clone();
        if state_change {
            persist(&list);
        }
        drop(list);
        emit(&job);
    }
}

pub fn start(spec: Spec) -> JobHandle {
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let mut job = spec.job;
    job.id = format!("{}-{}-{}", job.kind, now(), n);
    job.started = now();
    let cancel = Arc::new(AtomicBool::new(false));
    if let Ok(mut list) = JOBS.lock() {
        prune(&mut list, job.started);
        list.push(Entry { job: job.clone(), cancel: cancel.clone(), hook: spec.hook, last_emit: Some(Instant::now()) });
        // On disk while it runs: if the app closes first, it comes back as interrupted.
        persist(&list);
    }
    emit(&job);
    JobHandle { id: job.id, kind: job.kind, cancel }
}

impl JobHandle {
    pub fn add(&self, bytes: u64, files: u64) {
        with(&self.id, false, |j| {
            j.bytes_done += bytes;
            j.files_done += files;
        });
    }

    /// More to do than first known (each mod of a batch adds its own).
    pub fn add_total(&self, bytes: u64, files: u64) {
        with(&self.id, false, |j| {
            j.bytes_total += bytes;
            j.files_total += files;
        });
    }

    pub fn set_totals(&self, bytes: u64, files: u64) {
        with(&self.id, false, |j| {
            j.bytes_total = bytes;
            j.files_total = files;
        });
    }

    pub fn note(&self, current: &str) {
        with(&self.id, true, |j| j.current = current.to_string());
    }

    pub fn looking_at(&self, current: &str) {
        with(&self.id, false, |j| j.current = current.to_string());
    }

    pub fn step(&self, done: u64, current: &str) {
        with(&self.id, true, |j| {
            j.steps_done = done;
            j.current = current.to_string();
        });
    }

    pub fn phase(&self, done: u64, current: &str) {
        with(&self.id, true, |j| {
            j.steps_done = done;
            j.current = current.to_string();
            j.files_done = 0;
            j.files_total = 0;
        });
    }

    pub fn cancelled(&self) -> bool {
        self.cancel.load(Ordering::Relaxed)
    }

    /// Ends the job by its result: an error after a cancel is a cancel.
    pub fn finish<T>(&self, result: &Result<T, String>) {
        let cancelled = self.cancelled();
        with(&self.id, true, |j| {
            j.ended = Some(now());
            j.current.clear();
            match result {
                Ok(_) => j.state = "done".into(),
                Err(e) if cancelled || e == "cancelled" => j.state = "cancelled".into(),
                Err(e) => {
                    j.state = "failed".into();
                    j.error = Some(e.clone());
                }
            }
        });
        retire_if_quiet(&self.id);
    }
}

fn retire_if_quiet(id: &str) {
    if let Ok(mut list) = JOBS.lock() {
        list.retain(|e| !(e.job.id == id && e.job.quiet));
        persist(&list);
    }
}

/// Runs `f` as the job (the thread's current one, for `tick`), and ends it by its result.
pub fn run<T>(spec: Spec, f: impl FnOnce(&JobHandle) -> Result<T, String>) -> Result<T, String> {
    let h = start(spec);
    let before = CURRENT.with(|c| c.replace(Some(h.clone())));
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| f(&h))).unwrap_or_else(|_| Err("The copy stopped on an internal error.".to_string()));
    CURRENT.with(|c| *c.borrow_mut() = before);
    h.finish(&result);
    result
}

/// The job this thread works for, if any.
pub fn current() -> Option<JobHandle> {
    CURRENT.with(|c| c.borrow().clone())
}

/// Copy code reports here; nothing happens outside a job.
pub fn tick(bytes: u64, files: u64) {
    if let Some(h) = current() {
        h.add(bytes, files);
    }
}

pub fn note(current: &str) {
    if let Some(h) = self::current() {
        h.note(current);
    }
}

fn current_of(kind: &str) -> Option<JobHandle> {
    current().filter(|h| h.kind == kind)
}

pub fn note_for(kind: &str, step: &str) {
    let Some(h) = current_of(kind) else { return };
    let already = JOBS.lock().is_ok_and(|list| list.iter().any(|e| e.job.id == h.id && e.job.current == step));
    if !already {
        h.note(step);
    }
}

pub fn totals_for(kind: &str, bytes: u64, files: u64) {
    if let Some(h) = current_of(kind) {
        h.set_totals(bytes, files);
    }
}

pub fn bytes_for(kind: &str, done: u64, total: u64) {
    if let Some(h) = current_of(kind) {
        with(&h.id, false, |j| {
            j.bytes_done = done;
            j.bytes_total = total;
        });
    }
}

pub fn tick_for(kind: &str, bytes: u64, files: u64) {
    if let Some(h) = current_of(kind) {
        h.add(bytes, files);
    }
}

pub fn looking_at(current: &str) {
    if let Some(h) = self::current() {
        h.looking_at(current);
    }
}

pub fn totals(bytes: u64, files: u64) {
    if let Some(h) = current() {
        h.set_totals(bytes, files);
    }
}

pub fn phase(done: u64, current: &str) {
    if let Some(h) = self::current() {
        h.phase(done, current);
    }
}

/// The current job was asked to stop (only ever true for a cancellable one).
pub fn stop_asked() -> bool {
    current().is_some_and(|h| h.cancelled())
}

pub fn list() -> Vec<Job> {
    let Ok(mut list) = JOBS.lock() else { return Vec::new() };
    prune(&mut list, now());
    let mut out: Vec<Job> = list.iter().map(|e| e.job.clone()).collect();
    out.sort_by(|a, b| b.running().cmp(&a.running()).then(b.started.cmp(&a.started)));
    out
}

pub fn any_running(kind: &str) -> bool {
    list().iter().any(|j| j.running() && j.kind == kind)
}

/// Asks a running job to stop. Refused, with the reason, when stopping would leave half a copy.
pub fn cancel(id: &str) -> Result<(), String> {
    let hook = {
        let mut list = JOBS.lock().map_err(|_| "busy".to_string())?;
        let e = list.iter_mut().find(|e| e.job.id == id).ok_or("not_found: That copy is not in the list any more.")?;
        if !e.job.running() {
            return Err("finished: That copy has already ended.".into());
        }
        if !e.job.cancellable {
            return Err("cannot_cancel: Stopping this copy halfway would leave half a copy, so it cannot be stopped.".into());
        }
        e.cancel.store(true, Ordering::Relaxed);
        e.hook.clone()
    };
    if let Some(h) = hook {
        h();
    }
    with(id, true, |j| j.cancel_asked = true);
    Ok(())
}

/// Takes finished jobs off the list: those ids, or all finished ones.
pub fn hide(ids: Option<Vec<String>>) {
    if let Ok(mut list) = JOBS.lock() {
        list.retain(|e| e.job.running() || ids.as_ref().is_some_and(|ids| !ids.contains(&e.job.id)));
        persist(&list);
    }
}

#[cfg(test)]
pub(crate) fn steps_of_run<T>(kind: &str, f: impl FnOnce() -> T) -> (T, Vec<String>, Job) {
    let mut id = String::new();
    let mut out = None;
    let _ = run(Spec::new(kind, "probe").quiet(), |h| {
        id = h.id.clone();
        out = Some(f());
        Ok(())
    });
    let events: Vec<Job> = SEEN.lock().unwrap().iter().filter(|j| j.id == id).cloned().collect();
    let mut steps: Vec<String> = Vec::new();
    for e in &events {
        if !e.current.is_empty() && steps.last() != Some(&e.current) {
            steps.push(e.current.clone());
        }
    }
    let last = events.last().cloned().unwrap();
    (out.unwrap(), steps, last)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seen(id: &str) -> Vec<Job> {
        SEEN.lock().unwrap().iter().filter(|j| j.id == id).cloned().collect()
    }

    #[test]
    fn a_job_reports_progress_and_ends_by_its_result() {
        let mut id = String::new();
        let r: Result<u32, String> = run(Spec::new("compat_copy", "Mod A").from_to("C:/a", "C:/b").totals(100, 2).cancellable("nothing"), |h| {
            id = h.id.clone();
            tick(60, 1);
            tick(40, 1);
            Ok(7)
        });
        assert_eq!(r, Ok(7));
        let events = seen(&id);
        assert_eq!(events.first().unwrap().state, "running");
        let last = events.last().unwrap();
        assert_eq!((last.state.as_str(), last.bytes_done, last.files_done, last.bytes_total), ("done", 100, 2, 100));
        assert!(last.ended.is_some());
        assert!(list().iter().any(|j| j.id == id && j.state == "done"));
        assert!(current().is_none(), "the thread forgets the job once it ended");
    }

    #[test]
    fn cancel_stops_a_cancellable_job_and_refuses_the_others() {
        let hooked = Arc::new(AtomicBool::new(false));
        let flag = hooked.clone();
        let h = start(Spec::new("freeze", "42.22.2").cancellable("nothing").on_cancel(move || flag.store(true, Ordering::Relaxed)));
        let fixed = start(Spec::new("player2", "server"));
        assert!(cancel(&fixed.id).unwrap_err().starts_with("cannot_cancel"));
        assert!(!fixed.cancelled());
        cancel(&h.id).unwrap();
        assert!(h.cancelled() && hooked.load(Ordering::Relaxed));
        h.finish::<()>(&Err("copy failed: cancelled".into()));
        let ended = list().into_iter().find(|j| j.id == h.id).unwrap();
        assert_eq!(ended.state, "cancelled");
        assert!(ended.error.is_none() && ended.cancel_asked);
        assert!(cancel(&h.id).unwrap_err().starts_with("finished"));
        fixed.finish::<()>(&Err("disk full".into()));
        let failed = list().into_iter().find(|j| j.id == fixed.id).unwrap();
        assert_eq!((failed.state.as_str(), failed.error.as_deref()), ("failed", Some("disk full")));
        assert_eq!(failed.no_cancel.as_deref(), Some("half_copy"));
    }

    #[test]
    fn a_job_running_when_the_app_closed_comes_back_interrupted() {
        let running = Job { id: "a".into(), state: "running".into(), started: 50, ..Default::default() };
        let back = restored(serde_json::from_str(&serde_json::to_string(&running).unwrap()).unwrap());
        assert_eq!((back.state.as_str(), back.ended), ("interrupted", Some(50)));
        let done = Job { id: "b".into(), state: "done".into(), started: 50, ended: Some(60), ..Default::default() };
        assert_eq!(restored(done.clone()), done);
    }

    #[test]
    fn finished_jobs_go_after_a_day_and_on_hide() {
        let h = start(Spec::new("game_archive", "42.22"));
        h.finish::<()>(&Ok(()));
        let old = start(Spec::new("save_backup", "Sandbox/W"));
        old.finish::<()>(&Ok(()));
        with(&old.id, false, |j| j.ended = Some(now() - KEEP_SECS - 5));
        let ids: Vec<String> = list().into_iter().map(|j| j.id).collect();
        assert!(ids.contains(&h.id) && !ids.contains(&old.id));
        let running = start(Spec::new("keep_versions", "3 mods").steps(3));
        hide(Some(vec![h.id.clone(), running.id.clone()]));
        let ids: Vec<String> = list().into_iter().map(|j| j.id).collect();
        assert!(!ids.contains(&h.id) && ids.contains(&running.id), "a running job is never hidden");
        running.step(2, "Mod B");
        assert_eq!(seen(&running.id).last().unwrap().steps_done, 2);
        running.add(5, 1);
        running.set_totals(50, 4);
        running.note("copying");
        let last = seen(&running.id).last().unwrap().clone();
        assert_eq!((last.current.as_str(), last.bytes_done, last.files_done, last.bytes_total, last.files_total), ("copying", 5, 1, 50, 4), "a step change carries the amounts at once");
        running.finish::<()>(&Ok(()));
    }
}
