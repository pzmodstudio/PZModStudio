//! The Downloads page: every Workshop item Steam is fetching for the game, one row each, with
//! where it came from.
//!
//! Steam has no queue a program can read without starting its API (which shows the player as
//! in-game), so the rows come from Steam's own log (`logs/workshop_log.txt`: subscribed, in a
//! download job, finished, refused) and from the app's record of what it queued itself
//! (`Zomboid/PZModStudio_Downloads.json`: the item, when, and why: a collection going into a new
//! profile, a profile, a collection, a shared list or Explore). An item in Steam's log that the
//! app never asked for came from Steam itself ("Steam (outside the app)"): an update, or a
//! subscription made on the Workshop page.
//!
//! What can be done to a row is what Steam allows a program to do: ask it to download an item
//! before the rest (`DownloadItem` with high priority; Steam still decides the order), or take the
//! item out by unsubscribing. Steam offers no pause for one item, and its pause for all of a
//! game's downloads lasts only while the asking program keeps Steam's API open (the player would
//! show as in-game all along), so the page says so instead of offering it.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::steam_downloads::{self, SteamDownloads};

pub const FILE: &str = "PZModStudio_Downloads.json";
const APP: &str = "[AppID 108600]";
/// A finished row stays on the page this long (in the log's own clock), unless cleared sooner.
const FINISHED_SHOWN_SECS: i64 = 24 * 3600;
/// An item the app queued is forgotten this long after it was queued, once it is no longer waiting.
const RECORD_KEPT_SECS: u64 = 2 * 24 * 3600;

/// Why an item was queued, as the row says it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Origin {
    /// A collection turned into a profile of its own.
    CollectionProfile { collection: String, profile: String },
    /// What a profile was missing.
    Profile { profile: String },
    /// A collection's items, subscribed from its page.
    Collection { collection: String },
    /// A shared list (a `.pzpack` or a merge package) and the mods it was missing.
    List { list: String },
    /// One item subscribed in Explore.
    Explore,
    /// Steam downloads it on its own (an update, or a subscription made outside the app).
    Steam,
}

/// One item the app queued.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Queued {
    pub id: String,
    pub origin: Origin,
    /// When (unix seconds).
    pub at: u64,
    #[serde(default)]
    pub required_by: Vec<String>,
    /// Its folder was already there: an update or a subscription again, not a new mod.
    #[serde(default)]
    pub had_folder: bool,
    /// Steam refused the subscription, with its reason.
    #[serde(default)]
    pub refused: Option<String>,
    /// When the player asked Steam to take it next.
    #[serde(default)]
    pub next_at: Option<u64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Store {
    #[serde(default)]
    pub items: Vec<Queued>,
    /// Finished rows at or before this log time are not shown ("Clear finished").
    #[serde(default)]
    pub cleared_through: Option<String>,
    /// Item -> the log time of the outcome the player took off the page.
    #[serde(default)]
    pub hidden: BTreeMap<String, String>,
}

/// Where an item stands in Steam's log.
#[derive(Debug, Clone, PartialEq)]
pub enum LogState {
    /// Subscribed or changed, no job has taken it yet.
    Waiting,
    /// In the download job Steam is running.
    InJob,
    /// Done: `ok`, Steam's words, and the log time.
    Done { ok: bool, result: String, at: String },
}

#[derive(Debug, Clone, PartialEq)]
pub struct LogItem {
    pub id: String,
    pub state: LogState,
    pub started_at: String,
    pub passive: bool,
    /// Steam said there is new content to fetch ("changed cached item"); without it an item whose
    /// folder is there has nothing to download.
    pub changed: bool,
}

/// The log line's time, `[2026-10-30 17:16:08]`.
fn stamp(line: &str) -> Option<&str> {
    line.strip_prefix('[').and_then(|l| l.get(..19))
}

/// The Workshop id right after `marker`.
fn id_after<'a>(line: &'a str, marker: &str) -> Option<&'a str> {
    line.split(marker)
        .nth(1)
        .map(|rest| rest.split(|c: char| !c.is_ascii_digit()).next().unwrap_or(""))
        .filter(|id| !id.is_empty())
}

/// Every item Steam's log names for the game, in the order it first named them, with where each
/// stands at the end of the log.
pub fn parse_items(workshop_log: &str) -> Vec<LogItem> {
    let mut items: Vec<LogItem> = Vec::new();
    let mut in_job = false;
    fn at(items: &mut [LogItem], id: &str) -> Option<usize> {
        items.iter().position(|i| i.id == id)
    }
    for line in workshop_log.lines().filter(|l| l.contains(APP)) {
        let Some(time) = stamp(line) else { continue };
        let named = id_after(line, "Subscribed to item ")
            .map(|id| (id, false))
            .or_else(|| id_after(line, "added subscribed item ").map(|id| (id, false)))
            .or_else(|| id_after(line, "changed cached item ").map(|id| (id, true)));
        if let Some((id, changed)) = named {
            let passive = !changed && line.contains("added subscribed item ");
            let state = if in_job { LogState::InJob } else { LogState::Waiting };
            match at(&mut items, id) {
                Some(n) => {
                    let item = &mut items[n];
                    if passive && matches!(item.state, LogState::Done { .. }) {
                        continue;
                    }
                    if !passive {
                        item.passive = false;
                        item.started_at = time.to_owned();
                    }
                    // A new subscription or new content after an outcome starts the item over.
                    if matches!(item.state, LogState::Done { .. }) {
                        item.changed = false;
                        item.state = state;
                    } else if item.state == LogState::Waiting {
                        item.state = state;
                    }
                    item.changed |= changed;
                }
                None => items.push(LogItem { id: id.to_string(), state, changed, passive, started_at: time.to_owned() }),
            }
        } else if line.contains("Starting Workshop download job") {
            in_job = true;
            for item in items.iter_mut().filter(|i| i.state == LogState::Waiting) {
                item.state = LogState::InJob;
            }
            if let Some(id) = id_after(line, "(requested item ") {
                match at(&mut items, id) {
                    Some(n) => {
                        items[n].state = LogState::InJob;
                        items[n].passive = false;
                        items[n].started_at = time.to_owned();
                    }
                    None => items.push(LogItem { id: id.to_string(), state: LogState::InJob, changed: true, passive: false, started_at: time.to_owned() }),
                }
            }
        } else if line.contains("Update canceled") {
            // Suspended (the game started, or an item asked for first): what it carried waits.
            in_job = false;
            for item in items.iter_mut().filter(|i| i.state == LogState::InJob) {
                item.state = LogState::Waiting;
            }
        } else if let Some(id) = id_after(line, "Download item ").filter(|_| line.contains(" result : ")) {
            let result = line.split(" result : ").nth(1).unwrap_or("").trim().to_string();
            if let Some(n) = at(&mut items, id) {
                items[n].state = LogState::Done { ok: result == "OK", result, at: time.to_string() };
            }
        } else if let Some(result) = line.split("Finished Workshop download job : ").nth(1) {
            in_job = false;
            let result = result.trim().to_string();
            for item in items.iter_mut().filter(|i| i.state == LogState::InJob) {
                item.state = LogState::Done { ok: result == "No Error", result: result.clone(), at: time.to_string() };
            }
        } else if let Some(id) = id_after(line, "skipping item ") {
            let result = line.split("item entry result = ").nth(1).unwrap_or("refused").trim().to_string();
            if let Some(n) = at(&mut items, id) {
                if !matches!(items[n].state, LogState::Done { .. }) {
                    items[n].state = LogState::Done { ok: false, result, at: time.to_string() };
                }
            }
        } else if let Some(id) = id_after(line, "removing unknown item ") {
            // Follows a refusal: the refusal is what the row says. Otherwise the item is just gone.
            if let Some(n) = at(&mut items, id) {
                if !matches!(items[n].state, LogState::Done { ok: false, .. }) {
                    items.remove(n);
                }
            }
        } else if let Some(id) = id_after(line, "removing unsubscribed item ").or_else(|| id_after(line, "Unsubscribed from item ")) {
            if let Some(n) = at(&mut items, id) {
                items.remove(n);
            }
        }
    }
    items
}

/// One row of the page.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Row {
    pub id: String,
    pub origin: Origin,
    /// `waiting`, `downloading`, `installing`, `installed` or `failed`.
    pub state: String,
    /// Why it failed, in Steam's words (or the app's, when Steam refused the subscription).
    pub why: Option<String>,
    /// An update of a mod already on disk (removing it would unsubscribe the mod).
    pub update: bool,
    /// How many other items share Steam's running job: Steam reports their bytes together.
    pub job_others: usize,
    /// The running job's bytes, when this row is in it.
    pub done_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    /// When it finished, as Steam's log writes it.
    pub finished_at: Option<String>,
    pub started_at: Option<String>,
    pub required_by: Vec<String>,
    /// When the app queued it (unix seconds); none for Steam's own.
    pub queued_at: Option<u64>,
    /// The player asked Steam to take it next.
    pub asked_next: bool,
    /// Can be taken out (unsubscribed): waiting or downloading, and not an update of a mod on disk.
    pub can_remove: bool,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct DownloadsView {
    pub rows: Vec<Row>,
    /// The running job, as the downloads bar shows it.
    pub steam: SteamDownloads,
    pub steam_running: bool,
}

/// Seconds since the epoch of a log time, read as UTC: only differences between two such times
/// are used, so the zone does not matter.
fn log_secs(time: &str) -> Option<i64> {
    chrono::NaiveDateTime::parse_from_str(time, "%Y-%m-%d %H:%M:%S").ok().map(|t| t.and_utc().timestamp())
}

/// The rows, from the log, the running job, the app's record and the disk. `now_log` is the
/// current time in the log's clock, `now` in unix seconds.
pub fn build_rows(log: &[LogItem], job: &SteamDownloads, store: &Store, has_folder: &dyn Fn(&str) -> bool, now_log: &str, now: u64) -> Vec<Row> {
    let records: HashMap<&str, &Queued> = store.items.iter().map(|q| (q.id.as_str(), q)).collect();
    let logged: HashMap<&str, &LogItem> = log.iter().map(|l| (l.id.as_str(), l)).collect();
    let mut ids: Vec<&str> = log.iter().map(|l| l.id.as_str()).collect();
    let mut queued: Vec<&Queued> = store.items.iter().filter(|q| !logged.contains_key(q.id.as_str())).collect();
    queued.sort_by_key(|q| q.at);
    ids.extend(queued.iter().map(|q| q.id.as_str()));
    let shown_since = log_secs(now_log).map(|n| n - FINISHED_SHOWN_SECS);
    let job_running = job.started.is_some() && job.phase != "idle";
    let in_job = log.iter().filter(|l| l.state == LogState::InJob).count();

    let mut rows = Vec::new();
    for id in ids {
        let rec = records.get(id).copied();
        let entry = logged.get(id).copied();
        let folder = has_folder(id);
        let had_folder = rec.map(|r| r.had_folder).unwrap_or(folder);
        let mut row = Row {
            id: id.to_string(),
            origin: rec.map(|r| r.origin.clone()).unwrap_or(Origin::Steam),
            state: "waiting".into(),
            why: None,
            update: false,
            job_others: 0,
            done_bytes: None,
            total_bytes: None,
            finished_at: None,
            started_at: entry.map(|e| e.started_at.clone()),
            required_by: rec.map(|r| r.required_by.clone()).unwrap_or_default(),
            queued_at: rec.map(|r| r.at),
            asked_next: rec.and_then(|r| r.next_at).is_some(),
            can_remove: false,
        };
        if let Some(reason) = rec.and_then(|r| r.refused.clone()) {
            row.state = "failed".into();
            row.why = Some(reason);
        } else {
            // On disk with nothing new to fetch: Steam has no download to do for it.
            let nothing_to_fetch = folder && !entry.map(|e| e.changed).unwrap_or(false);
            match entry.map(|e| &e.state) {
                Some(LogState::InJob) | Some(LogState::Waiting) if nothing_to_fetch => {
                    if rec.is_none() {
                        continue;
                    }
                    row.state = "installed".into();
                }
                Some(LogState::InJob) if job_running => {
                    row.state = if job.phase == "installing" { "installing" } else { "downloading" }.into();
                    row.job_others = in_job.saturating_sub(1);
                    row.total_bytes = job.total_bytes;
                    row.done_bytes = job.done_bytes;
                }
                Some(LogState::InJob) | Some(LogState::Waiting) => {}
                Some(LogState::Done { ok, result, at }) => {
                    if !*ok && entry.is_some_and(|e| e.passive)
                        && !rec.is_some_and(|q| chrono::DateTime::from_timestamp(q.at as i64, 0)
                            .zip(log_secs(at)).is_some_and(|(queued, end)| (queued.with_timezone(&chrono::Local).naive_local().and_utc().timestamp() - end).abs() <= 300))
                    {
                        continue;
                    }
                    if store.cleared_through.as_deref().is_some_and(|c| at.as_str() <= c)
                        || store.hidden.get(id).is_some_and(|h| at.as_str() <= h.as_str())
                        || shown_since.zip(log_secs(at)).is_some_and(|(since, t)| t < since)
                    {
                        continue;
                    }
                    row.finished_at = Some(at.clone());
                    if *ok {
                        row.state = "installed".into();
                    } else {
                        row.state = "failed".into();
                        row.why = Some(result.clone());
                    }
                }
                None => {
                    // Only the app's record: Steam's log has not named it yet (or no longer does).
                    let r = rec.expect("an id comes from the log or the record");
                    if folder {
                        if now.saturating_sub(r.at) > RECORD_KEPT_SECS || store.hidden.contains_key(id) {
                            continue;
                        }
                        row.state = "installed".into();
                    }
                }
            }
        }
        if store.hidden.get(id).is_some_and(|h| h == "app") && matches!(row.state.as_str(), "installed" | "failed") {
            continue;
        }
        row.update = had_folder && row.state != "installed" && row.state != "failed";
        // An item Steam refused is not subscribed: there is nothing to take out, only a row to hide.
        let refused = rec.is_some_and(|r| r.refused.is_some()) || row.why.as_deref().is_some_and(|w| w.contains("Access Denied"));
        row.can_remove = matches!(row.state.as_str(), "waiting" | "downloading" | "failed") && !folder && !refused;
        rows.push(row);
    }
    order_rows(&mut rows);
    rows
}

/// Downloading first, then waiting (the ones asked to go next first, else as queued), failed,
/// and installed last (the newest first).
pub fn order_rows(rows: &mut [Row]) {
    let rank = |r: &Row| match r.state.as_str() {
        "installing" | "downloading" => 0,
        "waiting" => 1,
        "failed" => 2,
        _ => 3,
    };
    rows.sort_by(|a, b| {
        rank(a).cmp(&rank(b)).then_with(|| match rank(a) {
            1 => b.asked_next.cmp(&a.asked_next),
            3 => b.finished_at.cmp(&a.finished_at),
            _ => std::cmp::Ordering::Equal,
        })
    });
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn store_path(user_zomboid_dir: &str) -> Option<PathBuf> {
    crate::zomboid_folder::resolve(user_zomboid_dir).ok().map(|d| d.studio(FILE))
}

static WRITE: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn load(user_zomboid_dir: &str) -> Store {
    store_path(user_zomboid_dir)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

/// Reads the record, changes it and writes it back (one writer at a time).
fn change(user_zomboid_dir: &str, f: impl FnOnce(&mut Store)) -> Result<(), String> {
    let _one = WRITE.lock().unwrap_or_else(|e| e.into_inner());
    let path = store_path(user_zomboid_dir).ok_or_else(|| format!("Zomboid folder not found: {}", user_zomboid_dir))?;
    let mut store = load(user_zomboid_dir);
    f(&mut store);
    let now = now_secs();
    // Old entries leave the record; the log keeps saying what Steam did.
    store.items.retain(|q| now.saturating_sub(q.at) <= RECORD_KEPT_SECS * 4);
    let json = serde_json::to_string_pretty(&store).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::guard_overwrite::<Store>(&path)?;
    crate::load_order::ini_parser::atomic_write(path, json).map_err(|e| e.to_string())
}

/// The app queued these items (Steam took the subscriptions) and refused those.
pub fn note_queued(user_zomboid_dir: &str, workshop_dir: &str, done: &[String], refused: &[(String, String)], origin: &Origin, parents: &HashMap<String, Vec<String>>) {
    let now = now_secs();
    let first_use = store_path(user_zomboid_dir).is_some_and(|p| !p.exists());
    let log = log_text(workshop_dir);
    let _ = change(user_zomboid_dir, |store| {
        if first_use {
            // What Steam did before the page existed is not news.
            store.cleared_through = latest_log_time(&log);
        }
        let mut put = |id: &str, refusal: Option<String>| {
            store.items.retain(|q| q.id != id);
            store.hidden.remove(id);
            store.items.push(Queued {
                id: id.to_string(),
                origin: origin.clone(),
                required_by: parents.get(id).cloned().unwrap_or_default(),
                at: now,
                had_folder: Path::new(workshop_dir).join(id).is_dir(),
                refused: refusal,
                next_at: None,
            });
        };
        for id in done {
            put(id, None);
        }
        for (id, reason) in refused {
            put(id, Some(reason.clone()));
        }
    });
}

/// The app unsubscribed these: they leave the record and the page.
pub fn note_removed(user_zomboid_dir: &str, ids: &[String]) {
    let _ = change(user_zomboid_dir, |store| store.items.retain(|q| !ids.contains(&q.id)));
}

/// The player asked Steam to take these next.
pub fn note_next(user_zomboid_dir: &str, ids: &[String]) {
    let now = now_secs();
    let _ = change(user_zomboid_dir, |store| {
        for q in store.items.iter_mut().filter(|q| ids.contains(&q.id)) {
            q.next_at = Some(now);
        }
    });
}

/// Takes rows off the page without touching Steam: the ones given, or every finished one.
pub fn hide(user_zomboid_dir: &str, workshop_dir: &str, ids: Option<&[String]>) -> Result<(), String> {
    let view = view(user_zomboid_dir, workshop_dir);
    change(user_zomboid_dir, |store| match ids {
        Some(ids) => {
            for row in view.rows.iter().filter(|r| ids.contains(&r.id)) {
                store.hidden.insert(row.id.clone(), row.finished_at.clone().unwrap_or_else(|| "app".into()));
                if row.state == "installed" || row.state == "failed" {
                    store.items.retain(|q| q.id != row.id);
                }
            }
        }
        None => {
            store.cleared_through = Some(chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string());
            let finished: Vec<&str> = view.rows.iter().filter(|r| r.state == "installed" || r.state == "failed").map(|r| r.id.as_str()).collect();
            store.items.retain(|q| !finished.contains(&q.id.as_str()));
        }
    })
}

fn log_text(workshop_dir: &str) -> String {
    steam_downloads::steam_root(workshop_dir)
        .map(|root| steam_downloads::tail(&root.join("logs").join("workshop_log.txt"), 512 * 1024))
        .unwrap_or_default()
}

fn latest_log_time(log: &str) -> Option<String> {
    log.lines().rev().filter(|l| l.contains(APP)).find_map(stamp).map(str::to_string)
}

/// The page as it stands now.
pub fn view(user_zomboid_dir: &str, workshop_dir: &str) -> DownloadsView {
    let steam = steam_downloads::status(workshop_dir);
    let log = parse_items(&log_text(workshop_dir));
    let mut store = load(user_zomboid_dir);
    let now_log = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    if store_path(user_zomboid_dir).is_some_and(|p| !p.exists()) {
        // Before the app queued anything here, what Steam finished earlier is not news.
        store.cleared_through = Some(now_log.clone());
    }
    let folder = |id: &str| Path::new(workshop_dir).join(id).is_dir();
    let rows = build_rows(&log, &steam, &store, &folder, &now_log, now_secs());
    DownloadsView { rows, steam, steam_running: steam_downloads::steam_running() }
}

#[cfg(test)]
mod tests {
    use super::*;

    // From this PC's own log, 2026-12-08: eight items subscribed, six refused, two asked for first.
    const LOG: &str = "\
[2026-12-08 11:31:55] [AppID 108600] Subscribed to item 3841658107 @ Tue Dec  8 11:31:58 2026
[2026-12-08 11:31:55] [AppID 108600] Detected workshop change : added subscribed item 3841658107
[2026-12-08 11:31:55] [AppID 108600] Detected workshop change : added subscribed item 3815033191
[2026-12-08 11:31:55] [AppID 108600] Detected workshop change (latest from server) : changed cached item 3841658107, new manifest 7290841615773332511
[2026-12-08 11:31:55] [AppID 108600] Starting Workshop download job (downloading  )
[2026-12-08 11:31:55] [AppID 108600] Subscribed to item 3825985784 @ Tue Dec  8 11:31:58 2026
[2026-12-08 11:31:55] [AppID 108600] Detected workshop change (latest from server) : changed cached item 3825985784, new manifest 3773381113218132094
[2026-12-08 11:31:57] [AppID 108600] skipping item 3815033191 because item entry result = Access Denied (15)
[2026-12-08 11:32:01] [AppID 108600] Download item 3841658107 requested by app
[2026-12-08 11:32:01] [AppID 108600] Detected workshop change : removing unknown item 3815033191
[2026-12-08 11:32:01] [AppID 108600] Update canceled: Priority (Suspended)
[2026-12-08 11:32:01] [AppID 108600] Download item 3825985784 requested by app
[2026-12-08 11:32:16] [AppID 108600] Starting Workshop download job (requested item 3825985784 )
";

    fn idle() -> SteamDownloads {
        SteamDownloads { phase: "idle".into(), ..Default::default() }
    }
    fn running(total: u64, done: u64) -> SteamDownloads {
        SteamDownloads { phase: "downloading".into(), started: Some("2026-12-08 11:32:16".into()), total_bytes: Some(total), done_bytes: Some(done), ..Default::default() }
    }
    fn queued(id: &str, origin: Origin) -> Queued {
        Queued { id: id.into(), origin, at: 1_000, required_by: vec![], had_folder: false, refused: None, next_at: None }
    }

    #[test]
    fn the_log_says_where_each_item_stands() {
        let items = parse_items(LOG);
        let state = |id: &str| items.iter().find(|i| i.id == id).map(|i| i.state.clone());
        // Both items went into the job Steam started for the one asked for first.
        assert_eq!(state("3825985784"), Some(LogState::InJob));
        assert_eq!(state("3841658107"), Some(LogState::InJob));
        assert_eq!(state("3815033191"), Some(LogState::Done { ok: false, result: "Access Denied (15)".into(), at: "2026-12-08 11:31:57".into() }));

        let done = format!("{}[2026-12-08 11:32:25] [AppID 108600] Download item 3825985784 result : OK\n[2026-12-08 11:32:25] [AppID 108600] Finished Workshop download job : No Error\n", LOG);
        let items = parse_items(&done);
        assert!(matches!(items.iter().find(|i| i.id == "3825985784").unwrap().state, LogState::Done { ok: true, .. }));
        // The job's end covers what it carried.
        assert!(matches!(items.iter().find(|i| i.id == "3841658107").unwrap().state, LogState::Done { ok: true, .. }));

        let gone = format!("{}[2026-12-08 11:33:00] [AppID 108600] Unsubscribed from item 3841658107\n", LOG);
        assert!(parse_items(&gone).iter().all(|i| i.id != "3841658107"));
    }

    #[test]
    fn a_suspended_job_puts_its_items_back_to_wait() {
        let cut = LOG.lines().take(11).collect::<Vec<_>>().join("\n");
        let items = parse_items(&cut);
        assert_eq!(items.iter().find(|i| i.id == "3841658107").unwrap().state, LogState::Waiting);
    }

    #[test]
    fn rows_say_state_origin_and_what_can_be_done() {
        let log = parse_items(LOG);
        let store = Store {
            items: vec![
                queued("3841658107", Origin::CollectionProfile { collection: "Pack".into(), profile: "Pack".into() }),
                queued("3825985784", Origin::Explore),
                Queued { refused: Some("Steam says this item does not exist.".into()), ..queued("999", Origin::Profile { profile: "Main".into() }) },
            ],
            ..Default::default()
        };
        let rows = build_rows(&log, &running(100, 40), &store, &|_| false, "2026-12-08 11:40:00", 2_000);
        let row = |id: &str| rows.iter().find(|r| r.id == id).unwrap().clone();
        assert_eq!(row("3825985784").state, "downloading");
        assert_eq!(row("3825985784").job_others, 1);
        assert_eq!(row("3825985784").done_bytes, Some(40));
        assert_eq!(row("3841658107").origin, Origin::CollectionProfile { collection: "Pack".into(), profile: "Pack".into() });
        assert!(!rows.iter().any(|r| r.id == "3815033191"));
        assert_eq!(row("999").why.as_deref(), Some("Steam says this item does not exist."));
        assert!(row("3825985784").can_remove);
        assert!(!row("999").can_remove);
        // Downloading first, failed after.
        assert_eq!(rows[0].state, "downloading");
        assert_eq!(rows.last().unwrap().state, "failed");
    }

    #[test]
    fn sync_refusals_do_not_revive_hidden_failures_or_hide_real_requests() {
        let log = |prefix: &str| parse_items(&format!("{prefix}{LOG}"));
        let rows = |items: &[LogItem], store: &Store| build_rows(items, &idle(), store, &|_| false, "2026-12-08 11:33:00", 0);
        let id = "3815033191";
        let explicit = log("[2026-12-08 11:31:54] [AppID 108600] Subscribed to item 3815033191\n");
        let mut store = Store::default();
        assert!(rows(&explicit, &store).iter().any(|r| r.id == id && r.state == "failed"));
        let mut q = queued(id, Origin::Explore);
        q.required_by = vec!["Parent A".into(), "Parent B".into()];
        store.items.push(q);
        assert!(!rows(&log(""), &store).iter().any(|r| r.id == id));
        let saved: Store = serde_json::from_str(&serde_json::to_string(&store).unwrap()).unwrap();
        let found = rows(&explicit, &saved).into_iter().find(|r| r.id == id).unwrap();
        assert_eq!(found.required_by, ["Parent A", "Parent B"]);
        store.hidden.insert(id.into(), found.finished_at.unwrap());
        let repeat = parse_items(&format!("[2026-12-08 11:31:54] [AppID 108600] Subscribed to item 3815033191\n{LOG}{}", LOG.replace("11:31:", "11:32:")));
        assert!(!rows(&repeat, &store).iter().any(|r| r.id == id));
    }

    #[test]
    fn an_update_of_a_mod_on_disk_cannot_be_removed() {
        let log = parse_items("[2026-12-08 09:47:59] [AppID 108600] Detected workshop change (latest from server) : changed cached item 3830310103, new manifest 1\n[2026-12-08 09:47:59] [AppID 108600] Starting Workshop download job ( updating )\n");
        let rows = build_rows(&log, &running(10, 1), &Store::default(), &|_| true, "2026-12-08 09:48:00", 0);
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].origin, Origin::Steam);
        assert!(rows[0].update);
        assert!(!rows[0].can_remove);
    }

    #[test]
    fn a_subscribed_item_already_on_disk_is_no_download() {
        let log = parse_items("[2026-12-08 09:00:00] [AppID 108600] Detected workshop change : added subscribed item 42\n");
        assert!(build_rows(&log, &idle(), &Store::default(), &|_| true, "2026-12-08 09:01:00", 0).is_empty());
        // Not on disk: it waits.
        let rows = build_rows(&log, &idle(), &Store::default(), &|_| false, "2026-12-08 09:01:00", 0);
        assert_eq!(rows[0].state, "waiting");
    }

    #[test]
    fn finished_rows_leave_after_a_day_or_when_cleared() {
        let log = parse_items("[2026-12-07 09:00:00] [AppID 108600] Detected workshop change (latest from server) : changed cached item 7, new manifest 1\n[2026-12-07 09:00:00] [AppID 108600] Starting Workshop download job ( updating )\n[2026-12-07 09:00:30] [AppID 108600] Finished Workshop download job : No Error\n");
        let shown = build_rows(&log, &idle(), &Store::default(), &|_| true, "2026-12-07 20:00:00", 0);
        assert_eq!(shown[0].state, "installed");
        assert!(build_rows(&log, &idle(), &Store::default(), &|_| true, "2026-12-08 10:00:00", 0).is_empty());
        let cleared = Store { cleared_through: Some("2026-12-07 10:00:00".into()), ..Default::default() };
        assert!(build_rows(&log, &idle(), &cleared, &|_| true, "2026-12-07 20:00:00", 0).is_empty());
    }

    #[test]
    fn asked_next_goes_first_among_the_waiting() {
        let store = Store { items: vec![queued("1", Origin::Explore), Queued { next_at: Some(5), ..queued("2", Origin::Explore) }], ..Default::default() };
        let rows = build_rows(&[], &idle(), &store, &|_| false, "2026-12-08 10:00:00", 2_000);
        assert_eq!(rows.iter().map(|r| r.id.as_str()).collect::<Vec<_>>(), vec!["2", "1"]);
    }

    #[test]
    fn origins_read_and_write_as_tagged_objects() {
        let o = Origin::CollectionProfile { collection: "C".into(), profile: "P".into() };
        let text = serde_json::to_string(&o).unwrap();
        assert_eq!(text, r#"{"kind":"collection_profile","collection":"C","profile":"P"}"#);
        assert_eq!(serde_json::from_str::<Origin>(r#"{"kind":"explore"}"#).unwrap(), Origin::Explore);
    }
}
