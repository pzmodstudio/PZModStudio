//! Every request to Steam goes through here, so the Studio is one polite client however many
//! screens ask at once.
//!
//! - Each Steam host (the Web API, the Community site) has a minimum spacing between requests,
//!   shared by every thread.
//! - The spacing and cool-downs are shared with the other Studio processes (the app and the MCP
//!   server) through `pace.json` in the cache folder; the Community site gets at most 20
//!   requests a minute.
//! - A 403 from the Community site is a block: it is left alone for 60 s, doubling to 30 minutes.
//! - When a host answers 429 or 503 it is left alone for the time its `Retry-After` says, or
//!   for 10, 20, 40... seconds up to five minutes. A request that would wait ten seconds or less
//!   waits; a longer one is refused at once with how long it is, instead of piling on. The first
//!   answer that goes through puts the host back to normal.
//! - The same request asked twice at the same time is sent once; the second asker gets the first
//!   one's answer.
//! - Answers are kept on disk (`<Zomboid>/PZModStudio_Cache/steam/`) for as long as each kind
//!   of request stays true, so a restart does not ask Steam everything again.
//!
//! Seen on 2026-10-20: Steam's Workshop was refusing queries for hours, and after a few dozen
//! quick page reads it answered every request from this PC with 429.

use super::pace::{Lane, Pace};
use super::pace_shared;
use crate::studio_home::StudioJoin;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// Why a request did not get its answer.
#[derive(Debug, Clone, PartialEq)]
pub enum Refusal {
    /// Steam asked to slow down; it can be asked again in this many seconds.
    Busy(u64),
    Unavailable(u64),
    /// The Studio's own per-minute cap; the next page can go out in this many seconds.
    Pacing(u64),
    /// Steam blocked this PC (403 on the Community site); asked again in this many seconds.
    Blocked(u64),
    /// Steam answered with this status (not 2xx, not a slow-down).
    Status(u16),
    /// No connection, a timeout, or an answer that could not be read.
    Network(String),
}

impl Refusal {
    /// In plain words, for the window.
    pub fn say(&self) -> String {
        match self {
            Refusal::Unavailable(secs) => format!("Steam is unavailable; try again in {} seconds (503).", secs),
            Refusal::Busy(secs) => format!("Steam is limiting requests; try again in {} (429).", plain_wait(*secs)),
            Refusal::Pacing(secs) => format!("The Studio is pacing its Steam requests to stay polite; try again in {}.", plain_wait(*secs)),
            Refusal::Blocked(secs) => format!("Steam is not answering this PC for now (403); the Studio will not ask again for {}.", plain_wait(*secs)),
            Refusal::Status(code) => format!("Steam answered with an error ({}).", code),
            Refusal::Network(e) => format!("Steam could not be reached: {}", e),
        }
    }
}

fn plain_wait(secs: u64) -> String {
    if secs >= 120 && secs % 60 == 0 { format!("{} minutes", secs / 60) } else { format!("{} seconds", secs.max(1)) }
}

/// The pace of the lanes, shared with every other Studio process through a small file.
fn with_pace<R>(f: impl FnOnce(&mut Pace) -> R) -> R {
    static LOCAL: Mutex<Option<Pace>> = Mutex::new(None);
    let mut guard = LOCAL.lock().unwrap_or_else(|e| e.into_inner());
    let local = guard.get_or_insert_with(Pace::default);
    let path = cache_dir().map(|d| d.join("pace.json"));
    pace_shared::update(path.as_deref(), local, f)
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Whether Steam is limiting the Studio right now, for the diagnostics.
pub fn state() -> String {
    with_pace(|p| p.describe(now_ms()))
}

pub fn parse_retry_after(value: Option<&str>) -> Option<u64> {
    let text = value?.trim();
    text.parse::<u64>().ok().or_else(|| {
        let date = chrono::DateTime::parse_from_rfc2822(text).ok()?;
        Some((date.timestamp() - chrono::Utc::now().timestamp()).max(1) as u64)
    })
}

// ------------------------------------------------------------------ one at a time per request

type Answer = Result<String, Refusal>;

#[derive(Default)]
struct Flight {
    done: Mutex<Option<Answer>>,
    ready: Condvar,
}

fn flights() -> &'static Mutex<HashMap<String, Arc<Flight>>> {
    static FLIGHTS: OnceLock<Mutex<HashMap<String, Arc<Flight>>>> = OnceLock::new();
    FLIGHTS.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Runs `send` once for `key` however many threads ask at the same time; the others wait for
/// that answer.
pub fn single_flight(key: &str, send: impl FnOnce() -> Answer) -> Answer {
    let (flight, leader) = {
        let mut map = flights().lock().unwrap_or_else(|e| e.into_inner());
        match map.get(key) {
            Some(f) => (f.clone(), false),
            None => {
                let f = Arc::new(Flight::default());
                map.insert(key.to_string(), f.clone());
                (f, true)
            }
        }
    };
    if !leader {
        let mut done = flight.done.lock().unwrap_or_else(|e| e.into_inner());
        while done.is_none() {
            done = flight.ready.wait(done).unwrap_or_else(|e| e.into_inner());
        }
        return done.clone().unwrap();
    }
    let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(send));
    let answer = match &outcome {
        Ok(a) => a.clone(),
        Err(_) => Err(Refusal::Network("The request failed inside the Studio.".to_string())),
    };
    *flight.done.lock().unwrap_or_else(|e| e.into_inner()) = Some(answer.clone());
    flight.ready.notify_all();
    flights().lock().unwrap_or_else(|e| e.into_inner()).remove(key);
    if let Err(panic) = outcome {
        std::panic::resume_unwind(panic);
    }
    answer
}

// ------------------------------------------------------------------ the disk cache

/// Where answers are kept; set by tests, else `<Zomboid>/PZModStudio_Cache/steam`.
static CACHE_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);
const CACHE_FILES_KEPT: usize = 3000;

pub(crate) fn cache_dir() -> Option<PathBuf> {
    if let Some(dir) = CACHE_DIR.lock().ok().and_then(|g| g.clone()) {
        return Some(dir);
    }
    let z = crate::zomboid_folder::chosen().ok()?;
    Some(z.studio("PZModStudio_Cache/steam"))
}

#[cfg(test)]
pub fn set_cache_dir(dir: Option<PathBuf>) {
    *CACHE_DIR.lock().unwrap() = dir;
}

/// FNV-1a: a stable file name for a request (not for security).
fn key_hash(key: &str) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in key.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", h)
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

#[derive(serde::Serialize, serde::Deserialize)]
struct Cached {
    key: String,
    at: u64,
    body: String,
}

pub(super) fn forget(request: Request) {
    if let Some(dir) = cache_dir() {
        let _ = std::fs::remove_file(dir.join(format!("{}.json", key_hash(&request.key()))));
    }
}

fn cache_read(key: &str, ttl: Duration) -> Option<String> {
    let dir = cache_dir()?;
    let text = std::fs::read_to_string(dir.join(format!("{}.json", key_hash(key)))).ok()?;
    let cached: Cached = serde_json::from_str(&text).ok()?;
    (cached.key == key && now_secs().saturating_sub(cached.at) <= ttl.as_secs()).then_some(cached.body)
}

fn cache_write(key: &str, body: &str) {
    let Some(dir) = cache_dir() else { return };
    if std::fs::create_dir_all(&dir).is_err() {
        return;
    }
    let Ok(text) = serde_json::to_string(&Cached { key: key.to_string(), at: now_secs(), body: body.to_string() }) else { return };
    let _ = crate::load_order::ini_parser::atomic_write(dir.join(format!("{}.json", key_hash(key))), text);
    // Kept small: past the limit, the oldest third goes.
    if let Ok(entries) = std::fs::read_dir(&dir) {
        let mut files: Vec<(SystemTime, PathBuf)> = entries.flatten().filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path()))).collect();
        if files.len() > CACHE_FILES_KEPT {
            files.sort();
            for (_, p) in files.into_iter().take(CACHE_FILES_KEPT / 3) {
                let _ = std::fs::remove_file(p);
            }
        }
    }
}

// ------------------------------------------------------------------ sending

fn agent() -> ureq::Agent {
    static AGENT: OnceLock<ureq::Agent> = OnceLock::new();
    AGENT
        .get_or_init(|| {
            let tls = ureq::tls::TlsConfig::builder().provider(ureq::tls::TlsProvider::NativeTls).build();
            ureq::Agent::config_builder()
                .tls_config(tls)
                .timeout_global(Some(Duration::from_secs(20)))
                .user_agent(format!("PZModStudio/{}", env!("CARGO_PKG_VERSION")))
                // Every status comes back as an answer, so 429's Retry-After can be read.
                .http_status_as_error(false)
                .build()
                .into()
        })
        .clone()
}

/// One request to Steam.
pub enum Request<'a> {
    Get { url: &'a str, query: &'a [(String, String)] },
    PostForm { url: &'a str, form: &'a [(String, String)] },
}

impl Request<'_> {
    fn url(&self) -> &str {
        match self {
            Request::Get { url, .. } | Request::PostForm { url, .. } => url,
        }
    }
    fn cacheable(&self) -> bool {
        let pairs = match self {
            Request::Get { query, .. } => query,
            Request::PostForm { form, .. } => form,
        };
        let sensitive = |name: &str| name.eq_ignore_ascii_case("key") || name.eq_ignore_ascii_case("access_token");
        !pairs.iter().any(|(name, _)| sensitive(name)) && tauri::Url::parse(self.url()).is_ok_and(|url| !url.query_pairs().any(|(k, _)| sensitive(&k)))
    }
    fn key(&self) -> String {
        let (verb, url, pairs) = match self {
            Request::Get { url, query } => ("GET", url, query),
            Request::PostForm { url, form } => ("POST", url, form),
        };
        let mut pairs: Vec<String> = pairs.iter().map(|(k, v)| format!("{}={}", k, v)).collect();
        pairs.sort();
        format!("{} {}?{}", verb, url, pairs.join("&"))
    }
    fn send(&self) -> Result<ureq::http::Response<ureq::Body>, ureq::Error> {
        match self {
            Request::Get { url, query } => {
                let mut req = agent().get(*url);
                for (k, v) in query.iter() {
                    req = req.query(k, v);
                }
                req.call()
            }
            Request::PostForm { url, form } => agent().post(*url).send_form(form.iter().map(|(k, v)| (k.as_str(), v.as_str()))),
        }
    }
}

const BODY_LIMIT: u64 = 16 * 1024 * 1024;

pub fn fetch(request: Request, ttl: Duration) -> Result<String, Refusal> {
    let ttl = if request.cacheable() { ttl } else { Duration::ZERO };
    let key = request.key();
    if !ttl.is_zero() {
        if let Some(body) = cache_read(&key, ttl) {
            return Ok(body);
        }
    }
    let lane = Lane::of(request.url());
    single_flight(&key, || {
        let mut attempt = 0u64;
        loop {
            let wait = with_pace(|p| p.before_send(lane, now_ms()))?;
            if !wait.is_zero() {
                std::thread::sleep(wait);
            }
            with_pace(|p| p.check_pause(lane, now_ms()))?;
            match request.send() {
                Ok(response) => {
                    let status = response.status().as_u16();
                    let retry_after = parse_retry_after(response.headers().get("retry-after").and_then(|v| v.to_str().ok()));
                    if status == 403 && lane == Lane::Community {
                        let secs = with_pace(|p| {
                            let now = now_ms();
                            let block = p.blocked(lane, now);
                            retry_after.map_or(block, |s| p.refused(lane, now, Some(s.max(block))))
                        });
                        return Err(Refusal::Blocked(secs));
                    }
                    if status == 429 || status == 503 {
                        return Err(with_pace(|p| p.refused_status(lane, now_ms(), retry_after, status)));
                    }
                    if status >= 500 && attempt < 2 {
                        attempt += 1;
                        std::thread::sleep(Duration::from_millis(400 * attempt));
                        continue;
                    }
                    if !(200..300).contains(&status) {
                        return Err(Refusal::Status(status));
                    }
                    let body = response
                        .into_body()
                        .with_config()
                        .limit(BODY_LIMIT)
                        .read_to_string()
                        .map_err(|e| Refusal::Network(e.to_string()))?;
                    with_pace(|p| if p.check_pause(lane, now_ms()).is_ok() { p.answered(lane) });
                    if !ttl.is_zero() {
                        cache_write(&key, &body);
                    }
                    return Ok(body);
                }
                // A pooled connection Steam closed while idle, or a passing drop: two more tries.
                Err(e) if attempt < 2 && matches!(e, ureq::Error::Io(_) | ureq::Error::Timeout(_) | ureq::Error::ConnectionFailed) => {
                    attempt += 1;
                    std::thread::sleep(Duration::from_millis(400 * attempt));
                }
                Err(e) => return Err(Refusal::Network(e.to_string())),
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retry_after_is_read_in_seconds() {
        assert_eq!(parse_retry_after(Some(" 120 ")), Some(120));
        assert!(parse_retry_after(Some("Wed, 21 Oct 2026 07:28:00 GMT")).is_some());
        assert_eq!(parse_retry_after(None), None);
        assert_eq!(Refusal::Pacing(30).say(), "The Studio is pacing its Steam requests to stay polite; try again in 30 seconds.");
        assert_eq!(Refusal::Busy(150).say(), "Steam is limiting requests; try again in 150 seconds (429).");
    }

    #[test]
    fn credential_requests_never_enter_the_disk_cache() {
        let url = "https://api.steampowered.com/example";
        assert!(!Request::Get { url, query: &[("Key".into(), "fixture".into())] }.cacheable());
        assert!(!Request::PostForm { url, form: &[("access_token".into(), "fixture".into())] }.cacheable());
        assert!(Request::Get { url: "https://steamcommunity.com/?id=42", query: &[] }.cacheable());
    }

    #[test]
    fn a_leader_that_panics_releases_the_waiters_and_the_key() {
        let leader = std::thread::spawn(|| {
            single_flight("panicking-request", || {
                std::thread::sleep(Duration::from_millis(300));
                panic!("send failed");
            })
        });
        std::thread::sleep(Duration::from_millis(100));
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let _ = tx.send(single_flight("panicking-request", || Ok("second".to_string())));
        });
        let waited = rx.recv_timeout(Duration::from_secs(5)).expect("the waiter was never released");
        assert!(matches!(waited, Err(Refusal::Network(_))));
        assert!(leader.join().is_err());
        assert_eq!(single_flight("panicking-request", || Ok("again".to_string())), Ok("again".to_string()));
    }

    #[test]
    fn the_same_request_at_the_same_time_is_sent_once() {
        let sent = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let threads: Vec<_> = (0..6)
            .map(|_| {
                let sent = sent.clone();
                std::thread::spawn(move || {
                    single_flight("same-request", || {
                        sent.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                        std::thread::sleep(Duration::from_millis(300));
                        Ok("answer".to_string())
                    })
                })
            })
            .collect();
        let answers: Vec<_> = threads.into_iter().map(|t| t.join().unwrap()).collect();
        assert!(answers.iter().all(|a| a.as_deref() == Ok("answer")));
        assert_eq!(sent.load(std::sync::atomic::Ordering::SeqCst), 1);
        // Once answered, a later ask is a new request.
        single_flight("same-request", || {
            sent.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            Ok(String::new())
        })
        .unwrap();
        assert_eq!(sent.load(std::sync::atomic::Ordering::SeqCst), 2);
    }

    #[test]
    fn answers_are_kept_on_disk_for_their_time() {
        let dir = std::env::temp_dir().join(format!("pzms-steamcache-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        set_cache_dir(Some(dir.clone()));
        let key = Request::Get { url: "https://steamcommunity.com/x", query: &[("b".into(), "2".into()), ("a".into(), "1".into())] }.key();
        assert_eq!(key, Request::Get { url: "https://steamcommunity.com/x", query: &[("a".into(), "1".into()), ("b".into(), "2".into())] }.key(), "order does not matter");
        assert_eq!(cache_read(&key, Duration::from_secs(60)), None);
        cache_write(&key, "<html>page</html>");
        assert_eq!(cache_read(&key, Duration::from_secs(60)).as_deref(), Some("<html>page</html>"));
        assert_eq!(cache_read("another", Duration::from_secs(60)), None);
        // Out of date: written "long ago".
        let file = dir.join(format!("{}.json", key_hash(&key)));
        let old = serde_json::to_string(&Cached { key: key.clone(), at: now_secs() - 120, body: "old".into() }).unwrap();
        std::fs::write(&file, old).unwrap();
        assert_eq!(cache_read(&key, Duration::from_secs(60)), None);
        set_cache_dir(None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
