use crate::launcher_scan::{self, LauncherReport};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Deserialize, Serialize)]
struct Saved {
    path: String,
    fingerprint: String,
}

#[derive(Serialize)]
pub struct Status {
    path: String,
    trusted: bool,
}

#[derive(Serialize)]
pub struct Review {
    #[serde(flatten)]
    report: LauncherReport,
    trusted: bool,
    changed: bool,
}

struct Ticket {
    signature: String,
    path: String,
    fingerprint: String,
    at: Instant,
    partial: bool,
}

impl Ticket {
    fn matches(&self, path: &str, fingerprint: &str) -> bool {
        self.at.elapsed() < Duration::from_secs(300)
            && self.path == path
            && self.fingerprint == fingerprint
    }
}

#[derive(Default)]
struct Session {
    selected: Option<String>,
    ticket: Option<Ticket>,
    child: Option<Child>,
}

static SESSION: Mutex<Session> = Mutex::new(Session {
    selected: None,
    ticket: None,
    child: None,
});

fn settings() -> Result<PathBuf, String> {
    crate::studio_home::settings_path("external-launcher.json").ok_or_else(|| "unknown".into())
}

fn saved() -> Option<Saved> {
    let file = settings().ok()?;
    let meta = std::fs::symlink_metadata(&file).ok()?;
    if !meta.is_file() || meta.len() > 65536 || crate::platform::is_reparse_meta(&meta) {
        return None;
    }
    serde_json::from_slice(&std::fs::read(file).ok()?).ok()
}

fn save(value: Option<Saved>) -> Result<(), String> {
    let path = settings()?;
    std::fs::create_dir_all(path.parent().ok_or("unknown")?).map_err(|_| "unknown")?;
    let bytes = serde_json::to_vec(&value).map_err(|_| "unknown")?;
    crate::load_order::ini_parser::atomic_write(path, bytes).map_err(|_| "unknown".into())
}

#[tauri::command]
pub fn launcher_pick() -> Result<Option<String>, String> {
    if !cfg!(windows) {
        return Err("invalid".into());
    }
    let Some(file) = rfd::FileDialog::new()
        .add_filter("Windows", &["exe"])
        .pick_file()
    else {
        return Ok(None);
    };
    let path = file.to_str().ok_or("invalid")?.to_owned();
    let mut session = SESSION.lock().map_err(|_| "unknown")?;
    session.selected = Some(path.clone());
    session.ticket = None;
    Ok(Some(path))
}

#[tauri::command]
pub fn launcher_status() -> Option<Status> {
    saved().map(|value| Status {
        path: value.path,
        trusted: false,
    })
}

#[tauri::command]
pub fn launcher_forget() -> Result<(), String> {
    let mut session = SESSION.lock().map_err(|_| "unknown")?;
    save(None)?;
    session.selected = None;
    session.ticket = None;
    Ok(())
}

#[tauri::command]
pub fn launcher_inspect(path: String, defender: bool) -> Result<Review, String> {
    let mut session = SESSION.try_lock().map_err(|_| "running")?;
    session.ticket = None;
    let previous = saved().filter(|s| s.path.eq_ignore_ascii_case(&path));
    if session.selected.as_ref() != Some(&path) && previous.is_none() {
        return Err("invalid".into());
    }
    if std::env::current_exe().is_ok_and(|exe| {
        exe.to_string_lossy()
            .eq_ignore_ascii_case(&path.replace('/', "\\"))
    }) {
        return Err("invalid".into());
    }
    let report = launcher_scan::inspect(&path, defender).map_err(|e| {
        if e == "path" {
            "invalid".to_owned()
        } else {
            e
        }
    })?;
    let changed = previous
        .as_ref()
        .is_some_and(|s| s.fingerprint != report.fingerprint);
    let trusted = previous.is_some() && !changed && !report.partial && report.allowed();
    if report.allowed() {
        session.ticket = Some(Ticket {
            signature: report.signature.clone(),
            path,
            fingerprint: report.fingerprint.clone(),
            at: Instant::now(),
            partial: report.partial,
        });
    }
    Ok(Review {
        report,
        changed,
        trusted,
    })
}

#[tauri::command]
pub fn launcher_start(
    path: String,
    fingerprint: String,
    remember: bool,
    guardian_scope: Option<String>,
) -> Result<u32, String> {
    let _guard = crate::server_manager::java_mods::LAUNCH_LOCK
        .try_lock()
        .map_err(|_| "running")?;
    let mut session = SESSION.try_lock().map_err(|_| "running")?;
    if let Some(child) = session.child.as_mut() {
        if child.try_wait().map_err(|_| "running")?.is_none() {
            return Err("running".into());
        }
    }
    let ticket = session.ticket.take().ok_or("blocked")?;
    if !ticket.matches(&path, &fingerprint) {
        return Err("changed".into());
    }
    let _file = launcher_scan::lock(&path)?;
    let check = launcher_scan::inspect(&path, false)?;
    if check.fingerprint != fingerprint
        || check.partial != ticket.partial
        || check.signature != ticket.signature
    {
        return Err("changed".into());
    }
    if !check.allowed() || (remember && check.partial) {
        return Err("blocked".into());
    }
    if !crate::platform::game_pids().is_empty() {
        return Err("running".into());
    }
    let parent = Path::new(&path).parent().ok_or("invalid")?;
    if remember {
        save(Some(Saved {
            path: path.clone(),
            fingerprint,
        }))?;
    } else if saved().is_some_and(|s| s.path.eq_ignore_ascii_case(&path)) {
        save(None)?;
    }
    let child = Command::new(&path)
        .current_dir(parent)
        .spawn()
        .map_err(|_| "unknown")?;
    let pid = child.id();
    session.child = Some(child);
    if let Some(scope) =
        guardian_scope.filter(|s| s.starts_with("pz.guardian.live.") && s.len() <= 4096)
    {
        crate::guardian::live::track_launcher(pid, scope);
    }
    Ok(pid)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn executable_reviews_expire_and_cannot_authorize_another_file() {
        let mut ticket = Ticket {
            signature: "unsigned".into(),
            path: "one.exe".into(),
            fingerprint: "abc".into(),
            at: Instant::now(),
            partial: false,
        };
        assert!(ticket.matches("one.exe", "abc"));
        assert!(!ticket.matches("two.exe", "abc"));
        assert!(!ticket.matches("one.exe", "new"));
        ticket.at -= Duration::from_secs(305);
        assert!(!ticket.matches("one.exe", "abc"));
    }

    #[test]
    fn arbitrary_paths_are_not_launchable_without_review() {
        assert!(launcher_inspect("not-picked".into(), false).is_err());
        assert_eq!(
            launcher_start("not-picked".into(), String::new(), false, None).unwrap_err(),
            "blocked"
        );
    }
}
