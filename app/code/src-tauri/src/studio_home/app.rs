//! The Studio folder as the window uses it: the start, the status, the suggestions, the places,
//! the choice and the move. Nothing here moves anything unless the player asked for it.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

use super::moving::{self, Sources};
use super::{env, folder_key_text, resolve, s, zomboid_part, Source};
use crate::vfs::StudioPaths;

/// Nothing of the Studio was anywhere when this run started: a first start.
static FRESH: AtomicBool = AtomicBool::new(false);
/// The pointer was switched in this run: the app starts again to use it everywhere.
static SWITCHED: AtomicBool = AtomicBool::new(false);
static PLAN_TICKET: AtomicU64 = AtomicU64::new(0);

/// The Zomboid folders the Studio keeps things in: the chosen one, player 2's, the pre-release's
/// and the game-alone folder beside it (as written and where it really is), when they hold any.
pub fn zomboid_dirs(paths: &StudioPaths) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    let mut keys: Vec<String> = Vec::new();
    let mut push = |p: PathBuf, out: &mut Vec<PathBuf>| {
        let k = folder_key_text(&p);
        if p.is_dir() && !keys.contains(&k) {
            keys.push(k);
            out.push(p);
        }
    };
    let Ok(main) = crate::zomboid_folder::resolve(&paths.user_zomboid_dir) else { return out };
    push(main.clone(), &mut out);
    let name = main.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "Zomboid".into());
    let real = crate::snapshots::place::normalized(&main);
    for parent in [main.parent(), real.parent()].into_iter().flatten() {
        let Ok(entries) = std::fs::read_dir(parent) else { continue };
        for e in entries.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n != name && n.starts_with(&name) && e.path().is_dir() && moving::moving_roots().iter().any(|r| e.path().join(r).exists()) {
                push(e.path(), &mut out);
            }
        }
    }
    out
}

pub fn sources(paths: &StudioPaths) -> Sources {
    let e = env();
    Sources { config_dir: super::legacy_config_dir(), zomboid_dirs: zomboid_dirs(paths), local_dir: e.local_dir }
}

/// Before the window opens: notes a first start, uses the Studio folder's window data, and tidies
/// the old places of a move that switched in the last run (in the background).
pub fn at_start() {
    let e = env();
    if let Some(id) = super::recovery::problem(&e) {
        crate::diagnostics::log("WARN", &format!("Studio folder recovery: {id}"));
        return;
    }
    let r = resolve(&e);
    let answer = super::answer(&e);
    if r.home.is_none() && !answer.moving_to.is_empty() {
        match moving::put_back(Path::new(&answer.moving_to)) {
            Ok(0) => {}
            Ok(n) => crate::diagnostics::log("INFO", &format!("Studio folder: a move cut short; {} renamed items put back", n)),
            Err(err) => crate::diagnostics::log("WARN", &format!("Studio folder: {}", err)),
        }
    }
    super::adopt::at_start(&zomboid_dirs(&crate::vfs::studio_paths()));
    let fresh = r.home.is_none() && !answer.declined && answer.moving_to.is_empty() && !moving::legacy_data(&sources(&crate::vfs::studio_paths()));
    FRESH.store(fresh, Ordering::SeqCst);
    super::move_back::at_start();
    let Some(home) = r.home else { return };
    if let Some(dir) = moving::prepare_webview(&e, &home) {
        #[cfg(windows)]
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", &dir);
        let _ = dir;
    }
    if moving::read_journal(&home).is_some_and(|j| j.phase == "switched") {
        std::thread::spawn(move || match moving::tidy(&home) {
            Ok(t) => crate::diagnostics::log("INFO", &format!("Studio folder: {} old copies removed, {} left where they were", t.removed, t.left.len())),
            Err(err) => crate::diagnostics::log("WARN", &format!("Studio folder: the old places could not be tidied: {}", err)),
        });
    }
}

/// A first start that has not been answered: the heavy background work waits for the choice so it
/// writes in the right place.
pub fn waiting_for_choice() -> bool {
    super::recovery::problem(&env()).is_some() || (FRESH.load(Ordering::SeqCst) && resolve(&env()).home.is_none() && !super::answer(&env()).declined)
}

#[derive(Debug, Clone, Serialize)]
pub struct JournalSummary {
    pub home: String,
    pub phase: String,
    pub files: u64,
    pub bytes: u64,
    pub left: Vec<String>,
    pub started_at: u64,
    pub switched_at: u64,
    pub finished_at: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Status {
    /// `home` or `legacy`.
    pub mode: String,
    pub home: Option<String>,
    pub source: Source,
    pub home_exists: bool,
    pub recovery: Option<String>,
    pub declined: bool,
    /// Nothing of the Studio was anywhere when it started (the welcome asks).
    pub fresh_start: bool,
    pub waiting_for_choice: bool,
    /// The Studio's things are in the usual places (the card offers the move).
    pub legacy_data: bool,
    /// A move cut short into this folder (finish or undo).
    pub moving_to: Option<String>,
    pub journal: Option<JournalSummary>,
    /// Switched in this run: start the app again.
    pub restart_needed: bool,
    pub game_running: bool,
    pub server_running: bool,
}

fn server_running(paths: &StudioPaths) -> bool {
    crate::server_manager::get_dedicated_server_status(paths.user_zomboid_dir.clone()).is_ok_and(|s| s.is_running)
}

pub fn status(paths: &StudioPaths) -> Status {
    let e = env();
    let r = resolve(&e);
    let answer = super::answer(&e);
    let moving_to = Some(answer.moving_to.clone()).filter(|m| !m.is_empty());
    let journal_home = r.home.clone().or_else(|| moving_to.as_ref().map(PathBuf::from));
    let journal = journal_home.as_deref().and_then(moving::read_journal).map(|j| JournalSummary {
        home: j.home.clone(),
        phase: j.phase.clone(),
        files: j.files.len() as u64,
        bytes: j.files.iter().map(|f| f.size).sum(),
        left: j.left.clone(),
        started_at: j.started_at,
        switched_at: j.switched_at,
        finished_at: j.finished_at,
    });
    let src = sources(paths);
    Status {
        mode: if r.home.is_some() { "home" } else { "legacy" }.into(),
        home: r.home.as_deref().map(s),
        source: r.source,
        home_exists: r.home.as_deref().is_some_and(Path::is_dir),
        recovery: super::recovery::problem(&e),
        declined: answer.declined,
        fresh_start: FRESH.load(Ordering::SeqCst),
        waiting_for_choice: waiting_for_choice(),
        legacy_data: r.home.is_none() && moving::legacy_data(&src),
        moving_to,
        journal,
        restart_needed: SWITCHED.load(Ordering::SeqCst),
        game_running: crate::sandbox::find_running_pz_pid().is_some(),
        server_running: server_running(paths),
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Suggestion {
    pub path: String,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    /// The drive the Zomboid folder is on (data near the game's).
    pub recommended: bool,
}

/// `<drive>:\PZModStudio` on each fixed drive with room, and Documents\PZModStudio.
pub fn suggestions(paths: &StudioPaths) -> Vec<Suggestion> {
    let mut places: Vec<PathBuf> = Vec::new();
    #[cfg(windows)]
    for letter in b'C'..=b'Z' {
        let root = PathBuf::from(format!("{}:\\", letter as char));
        if root.is_dir() {
            places.push(root.join(moving::DIR_NAME));
        }
    }
    if let Some(docs) = dirs_next::document_dir() {
        places.push(docs.join(moving::DIR_NAME));
    }
    #[cfg(not(windows))]
    if let Some(home) = dirs_next::home_dir() {
        places.push(home.join(moving::DIR_NAME));
    }
    let zomboid_drive = zomboid_dirs(paths).first().map(|z| crate::disk_usage::disk_name(&crate::snapshots::place::normalized(z))).unwrap_or_default();
    let mut out: Vec<Suggestion> = places
        .into_iter()
        .map(|p| {
            let probe = p.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| p.clone());
            let space = crate::save_backup::disk_space(&probe);
            let drive = crate::disk_usage::disk_name(&crate::snapshots::place::normalized(&probe));
            Suggestion { path: s(&p), recommended: false, free_bytes: space.map(|x| x.0), total_bytes: space.map(|x| x.1), drive }
        })
        .filter(|x| x.total_bytes.is_none_or(|t| t > 0))
        .collect();
    if let Some(i) = out.iter().position(|x| !zomboid_drive.is_empty() && x.drive.eq_ignore_ascii_case(&zomboid_drive)) {
        out[i].recommended = true;
    } else if let Some(i) = (0..out.len()).max_by_key(|i| out[*i].free_bytes.unwrap_or(0)) {
        out[i].recommended = true;
    }
    out
}

pub fn forbidden(paths: &StudioPaths) -> Vec<(PathBuf, String)> {
    moving::forbidden(paths, &zomboid_dirs(paths))
}

pub fn plan(paths: &StudioPaths, chosen: &str) -> moving::Plan {
    let src = sources(paths);
    let mut p = moving::plan(&src, Path::new(chosen.trim()), &forbidden(paths), crate::sandbox::find_running_pz_pid().is_some(), server_running(paths), crate::save_backup::disk_space);
    if let Some(h) = resolve(&env()).home {
        p.problem = Some(format!("already: The Studio already keeps its things in {}.", h.display()));
    }
    p
}

pub fn plan_watched(paths: &StudioPaths, chosen: &str, sink: impl Fn(moving::Tick) + 'static) -> moving::Plan {
    let ticket = PLAN_TICKET.fetch_add(1, Ordering::SeqCst) + 1;
    let _w = moving::watch(ticket, sink, move || PLAN_TICKET.load(Ordering::SeqCst) != ticket);
    plan(paths, chosen)
}

/// The move, as a job the window follows: it measures, prepares, copies and switches inside the
/// job, so Downloads shows it from the first second. Then the app starts again.
pub fn move_now(paths: &StudioPaths, chosen: &str) -> Result<moving::Outcome, String> {
    super::recovery::require(&env())?;
    let src = sources(paths);
    let chosen = PathBuf::from(chosen.trim());
    let home = moving::target_for(&chosen);
    let fb = forbidden(paths);
    let srv = server_running(paths);
    moving::check(&home, &fb, crate::sandbox::find_running_pz_pid().is_some(), srv)?;
    if let Some(h) = resolve(&env()).home {
        return Err(format!("already: The Studio already keeps its things in {}.", h.display()));
    }
    let spec = crate::jobs::Spec::new("studio_home", &s(&home)).from_to(src.zomboid_dirs.first().cloned().unwrap_or_default(), &home).cancellable("studio_home");
    let out = crate::jobs::run(spec, |job| {
        moving::copy_and_switch(&env(), &src, &chosen, &fb, crate::sandbox::find_running_pz_pid().is_some(), srv, crate::save_backup::disk_space, &|bytes, files| job.add(bytes, files), &|| job.cancelled())
    })?;
    SWITCHED.store(true, Ordering::SeqCst);
    crate::diagnostics::log("INFO", &format!("Studio folder: {} files ({} MB) copied and {} items renamed into {}; the pointer is {}", out.files, out.bytes >> 20, out.renamed, out.home, out.pointer));
    Ok(out)
}

pub(super) fn mark_switched() {
    SWITCHED.store(true, Ordering::SeqCst);
}

/// "Keep everything where it is": asked again only from Settings.
pub fn decline() -> Result<(), String> {
    let e = env();
    super::recovery::require(&e)?;
    let mut a = super::answer(&e);
    a.declined = true;
    super::write_answer(&e, &a)
}

pub fn cancel() -> Result<u64, String> {
    super::recovery::require(&env())?;
    moving::cancel(&env())
}

#[derive(Debug, Clone, Serialize)]
pub struct Place {
    /// settings, media, webview, zomboid (a Zomboid folder's part), data, stays, frozen
    pub kind: String,
    pub path: String,
    pub drive: String,
    pub bytes: u64,
    pub files: u64,
    pub exists: bool,
    /// The Zomboid folder it belongs to.
    pub zomboid: Option<String>,
    /// In the Studio folder (else the usual place).
    pub in_home: bool,
}

fn place(kind: &str, path: &Path, zomboid: Option<&Path>, in_home: bool) -> Place {
    let (bytes, files) = if path.is_dir() {
        crate::disk_usage::size_of(path)
    } else {
        (std::fs::metadata(path).map(|m| m.len()).unwrap_or(0), u64::from(path.is_file()))
    };
    Place {
        kind: kind.into(),
        path: s(path),
        drive: crate::disk_usage::disk_name(&crate::snapshots::place::normalized(path)),
        bytes,
        files,
        exists: path.exists(),
        zomboid: zomboid.map(s),
        in_home,
    }
}

/// Every place the Studio keeps things now, for Settings: the Studio folder's parts (or the usual
/// places), and what stays in Zomboid and why.
pub fn places(paths: &StudioPaths) -> Vec<Place> {
    let e = env();
    let home = resolve(&e).home;
    let src = sources(paths);
    let mut out = Vec::new();
    match &home {
        Some(h) => {
            out.push(place("settings", &h.join("settings"), None, true));
            if let Ok(media) = crate::media::root() {
                out.push(place("media", &media, None, crate::snapshots::place::inside(&media, h)));
            }
            out.push(place("webview", &super::webview_dir_in(h), None, true));
            for z in &src.zomboid_dirs {
                out.push(place("zomboid", &zomboid_part(h, z), Some(z), true));
            }
            let data = h.join("data");
            if data.is_dir() {
                out.push(place("data", &data, None, true));
            }
        }
        None => {
            if let Some(c) = &src.config_dir {
                out.push(place("settings", c, None, false));
            }
            if let Ok(media) = crate::media::root() {
                out.push(place("media", &media, None, false));
            }
            if let Some(l) = &e.local_dir {
                out.push(place("webview", &l.join("EBWebView"), None, false));
            }
            for z in &src.zomboid_dirs {
                let (mut bytes, mut files) = (0, 0);
                for r in moving::moving_roots() {
                    let p = z.join(r);
                    let pl = place("zomboid", &p, Some(z), false);
                    bytes += pl.bytes;
                    files += pl.files;
                }
                let mut pl = place("zomboid", z, Some(z), false);
                pl.bytes = bytes;
                pl.files = files;
                out.push(pl);
            }
        }
    }
    for z in &src.zomboid_dirs {
        let (mut bytes, mut files) = (0, 0);
        for (legacy, to) in super::ZOMBOID_ITEMS {
            if to.is_empty() {
                let pl = place("stays", &super::legacy_join(z, legacy), Some(z), false);
                bytes += pl.bytes;
                files += pl.files;
            }
        }
        if bytes > 0 {
            let mut pl = place("stays", z, Some(z), false);
            pl.bytes = bytes;
            pl.files = files;
            out.push(pl);
        }
    }
    out.retain(|p| p.exists || p.kind == "webview");
    out
}

/// Opens one of the places listed (refused for anything else).
pub fn open(paths: &StudioPaths, path: &str) -> Result<(), String> {
    let wanted = Path::new(path);
    let known = places(paths).into_iter().any(|p| crate::snapshots::place::same_path(Path::new(&p.path), wanted))
        || resolve(&env()).home.is_some_and(|h| crate::snapshots::place::same_path(&h, wanted));
    if !known || !wanted.is_dir() {
        return Err("That is not one of the Studio's places.".into());
    }
    open::that(wanted).map_err(|e| format!("Could not open {}: {}", path, e))
}
