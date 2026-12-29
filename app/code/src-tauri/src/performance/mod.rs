//! How the game runs, session by session, and against the game alone.
//!
//! While a game runs the app's watcher (`crate::live::tick`, every 2 s) hands each reading to
//! [`observe`]. The readings of the time spent in a game (the Studio Link writes its frame meter
//! only there) are summed up per session and kept, every few minutes and when the game closes, in
//! `Zomboid/PZModStudio_Performance.json`: when, the build, the profile, how many mods, whether it
//! was the game alone, load times, the median and low fps, the longest frames, memory peaks, and
//! the mods whose Lua cost most when the profiler ran. Only sessions with [`MIN_MINUTES`] in a game
//! count; the history is capped ([`KEEP`]), the last measurements of the game alone kept apart.
//!
//! The game alone (the baseline) is measured in its own data folder ([`vanilla`]): the player's
//! list, profiles and saves are never touched. [`view`] sets each profile's latest session against
//! it, says when a profile got slower and what changed then (as what was different, not the
//! cause), and picks one suggestion at a time.

use crate::studio_home::StudioJoin;
use crate::live::LiveSnapshot;
use crate::rules::brain::Change;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub mod vanilla;

pub const FILE: &str = "PZModStudio_Performance.json";
/// A session counts once it spent this long in a game.
pub const MIN_MINUTES: f64 = 3.0;
/// Measurements kept, the newest.
pub const KEEP: usize = 50;
/// Measurements of the game alone kept whatever the cap.
pub const KEEP_VANILLA: usize = 5;
/// A running session is written down this often (the app may close before the game).
const FLUSH_SECS: u64 = 300;
const METRIC_VERSION: u32 = 2;
const BUCKETS: [u64; 10] = [8, 16, 25, 33, 50, 100, 250, 500, 1000, 5000];
const TOP_MODS: usize = 5;

/// One mod's Lua time over a session, when the profiler ran.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct TopMod {
    /// None for the game's own Lua.
    pub mod_id: Option<String>,
    pub name: String,
    /// Its average Lua time per second of play.
    pub ms_per_s: f64,
}

/// One game session, summed up.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct Measurement {
    #[serde(default)]
    pub metric_version: u32,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub mode: String,
    #[serde(default)]
    pub interval_p95_upper_ms: Option<u64>,
    #[serde(default)]
    pub gap_ms: u64,
    /// Unix seconds the app first saw the game running; the session's key.
    pub session: u64,
    /// Unix seconds of the last reading.
    pub ended: u64,
    #[serde(default)]
    pub build: String,
    #[serde(default)]
    pub profile_id: Option<String>,
    #[serde(default)]
    pub profile_name: Option<String>,
    /// Mods the game loaded, the Studio's own left out.
    pub mods_on: u32,
    #[serde(default)]
    pub mods: Vec<String>,
    /// The game alone: no mod but the Studio Link.
    pub vanilla: bool,
    /// Whose data folder: zomboid (the player's), vanilla (the Studio's for the baseline),
    /// prerelease, other.
    #[serde(default)]
    pub folder: String,
    /// From the game's start to the main menu, and loading the save, in seconds.
    pub load_menu_secs: Option<f64>,
    pub load_game_secs: Option<u32>,
    pub fps_median: f64,
    pub fps_low: f64,
    /// The longest frame of each 10 seconds: the 95th percentile and the longest of all, in ms.
    pub frame_p95_ms: Option<u64>,
    pub worst_ms: Option<u64>,
    /// Java heap used (the game's count) and the process's memory, at their highest, in MB.
    pub heap_peak_mb: Option<u64>,
    pub ram_peak_mb: Option<u64>,
    /// The Java limit (-Xmx).
    pub ram_max_mb: Option<u64>,
    /// Minutes measured in a game.
    pub minutes: f64,
    /// The profiler measured each mod's Lua in this session.
    pub profiler: bool,
    #[serde(default)]
    pub top_mods: Vec<TopMod>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct PerformanceFile {
    #[serde(default)]
    pub version: u32,
    /// Oldest first.
    #[serde(default)]
    pub sessions: Vec<Measurement>,
}

pub fn path(zomboid: &Path) -> PathBuf {
    zomboid.studio(FILE)
}

pub fn load(zomboid: &Path) -> PerformanceFile {
    std::fs::read_to_string(path(zomboid)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

pub fn save(zomboid: &Path, file: &PerformanceFile) -> Result<(), String> {
    let json = serde_json::to_string_pretty(file).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(path(zomboid), json).map_err(|e| e.to_string())
}

/// Keeps a measurement (a session already kept is replaced by its newer summary). A session with
/// less than [`MIN_MINUTES`] in a game is not kept. Returns whether the file changed.
pub fn record(file: &mut PerformanceFile, m: Measurement) -> bool {
    if m.minutes < MIN_MINUTES {
        return false;
    }
    file.version = METRIC_VERSION;
    match file.sessions.iter_mut().find(|s| s.session == m.session) {
        Some(s) => *s = m,
        None => file.sessions.push(m),
    }
    file.sessions.sort_by_key(|s| s.session);
    prune(&mut file.sessions);
    true
}

/// Down to [`KEEP`]: the oldest go first, except the newest [`KEEP_VANILLA`] of the game alone.
fn prune(sessions: &mut Vec<Measurement>) {
    while sessions.len() > KEEP {
        let kept_vanilla: Vec<u64> = sessions.iter().rev().filter(|s| s.vanilla).take(KEEP_VANILLA).map(|s| s.session).collect();
        match sessions.iter().position(|s| !kept_vanilla.contains(&s.session)) {
            Some(i) => {
                sessions.remove(i);
            }
            None => break,
        }
    }
}

/// `p` (0..100) of the values, nearest rank.
pub fn percentile(values: &[f64], p: f64) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    let mut v = values.to_vec();
    v.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let rank = ((p / 100.0) * v.len() as f64).ceil() as usize;
    Some(v[rank.clamp(1, v.len()) - 1])
}

fn median(values: &[f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    let mut v = values.to_vec();
    v.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mid = v.len() / 2;
    if v.len() % 2 == 1 { v[mid] } else { (v[mid - 1] + v[mid]) / 2.0 }
}

// ---------------------------------------------------------------------------------------------
// One running session
// ---------------------------------------------------------------------------------------------

/// What the readings of one session add up to so far.
#[derive(Debug, Clone, Default)]
pub struct Acc {
    profile: Option<(String, String)>,
    source: String,
    mode: String,
    last_link_ms: u64,
    last_prof_ms: u64,
    last_valid_ms: Option<u64>,
    measured_ms: u64,
    intervals: [u64; BUCKETS.len()],
    gap_ms: u64,
    pub pid: u32,
    pub started: u64,
    pub data_dir: PathBuf,
    /// zomboid, vanilla, prerelease, other.
    pub folder: String,
    fps: Vec<f64>,
    worst: Option<u64>,
    heap_peak: Option<u64>,
    ram_peak: Option<u64>,
    ram_max: Option<u64>,
    /// key -> (mod id, name, sum of ms per second)
    lua: BTreeMap<String, (Option<String>, String, f64)>,
    lua_samples: u32,
    pub last: u64,
    last_flush: u64,
}

impl Acc {
    pub fn new(pid: u32, started: u64, data_dir: PathBuf, folder: &str) -> Acc {
        Acc { pid, started, data_dir, folder: folder.to_string(), last: started, ..Default::default() }
    }

    pub fn add(&mut self, snap: &LiveSnapshot, t: u64) {
        self.last = t;
        let earliest = self.started.saturating_mul(1000);
        let current = |ms: u64| ms >= earliest && ms <= t.saturating_add(1).saturating_mul(1000)
            && t.saturating_mul(1000).saturating_sub(ms) <= 8000;
        let prof = snap.profiler.as_ref().filter(|p| p.in_game && current(p.sampled_ms) && p.sampled_ms > self.last_prof_ms);
        let link = snap.link.as_ref().filter(|l| current(l.sampled_ms) && l.sampled_ms > self.last_link_ms);
        let (at, fps, worst) = if let Some(l) = link {
            self.last_link_ms = l.sampled_ms;
            self.gap_ms = self.gap_ms.max(l.gap_ms);
            let mode = match l.mode.as_str() {
                "normal" | "mp" => l.mode.as_str(),
                "" => "unknown",
                _ => {
                    self.last_valid_ms = None;
                    if let Some(p) = prof {
                        self.last_prof_ms = p.sampled_ms;
                    }
                    return;
                }
            };
            if !l.fps.is_finite() || l.fps <= 0.0 {
                self.last_valid_ms = None;
                return;
            }
            if self.source == "profiler" {
                self.reset_readings();
            }
            if !self.mode.is_empty() && self.mode != mode {
                self.last_valid_ms = None;
                return;
            }
            self.mode = mode.to_string();
            self.source = "link".into();
            if l.intervals.len() == BUCKETS.len() && l.intervals.iter().all(|n| *n <= 100_000) {
                for (count, n) in self.intervals.iter_mut().zip(&l.intervals) {
                    *count = count.saturating_add(*n);
                }
            }
            (l.sampled_ms, l.fps, l.worst_ms)
        } else if self.last_link_ms == 0 {
            let Some(p) = prof.filter(|p| p.fps.is_finite() && p.fps > 0.0) else { return };
            self.source = "profiler".into();
            self.mode = "unknown".into();
            (p.sampled_ms, p.fps, p.worst_ms)
        } else {
            if self.last_valid_ms.is_some() {
                if let Some(p) = prof {
                    self.add_profiler(p);
                }
            }
            return;
        };
        if let Some(previous) = self.last_valid_ms {
            let elapsed = at.saturating_sub(previous);
            if elapsed <= 8000 && link.is_none_or(|l| l.gap_ms == 0) {
                self.measured_ms = self.measured_ms.saturating_add(elapsed);
            }
        }
        self.last_valid_ms = Some(at);
        self.fps.push(fps);
        self.worst = Some(self.worst.unwrap_or_default().max(worst));
        let max = |a: Option<u64>, b: Option<u64>| match (a, b) {
            (Some(x), Some(y)) => Some(x.max(y)),
            (x, y) => x.or(y),
        };
        self.heap_peak = max(self.heap_peak, link.and_then(|l| l.heap_mb));
        self.ram_peak = max(self.ram_peak, snap.ram_mb);
        if snap.ram_max_mb.is_some() {
            self.ram_max = snap.ram_max_mb;
        }
        if let Some(p) = prof {
            self.add_profiler(p);
        }
    }

    fn add_profiler(&mut self, p: &crate::live::ProfilerLive) {
        self.last_prof_ms = p.sampled_ms;
        self.lua_samples += 1;
        for m in &p.mods {
            let key = m.mod_id.clone().unwrap_or_else(|| format!("game:{}", m.name));
            let e = self.lua.entry(key).or_insert_with(|| (m.mod_id.clone(), m.name.clone(), 0.0));
            e.2 += m.ms_per_s;
        }
    }

    fn reset_readings(&mut self) {
        self.fps.clear();
        self.worst = None;
        self.lua.clear();
        self.lua_samples = 0;
        self.last_valid_ms = None;
        self.measured_ms = 0;
        self.mode.clear();
    }

    fn interval_p95(&self) -> Option<u64> {
        let mut rank = self.intervals.iter().sum::<u64>().saturating_mul(95).div_ceil(100);
        if rank == 0 {
            return None;
        }
        for (&count, bound) in self.intervals.iter().zip(BUCKETS) {
            if rank <= count {
                return Some(bound);
            }
            rank -= count;
        }
        None
    }

    /// Minutes measured in a game.
    pub fn minutes(&self) -> f64 {
        self.measured_ms as f64 / 60_000.0
    }

    pub fn measurement(&self, ctx: &Context) -> Measurement {
        let mut top: Vec<TopMod> = if self.lua_samples > 0 {
            self.lua.values().map(|(id, name, sum)| TopMod { mod_id: id.clone(), name: name.clone(), ms_per_s: sum / self.lua_samples as f64 }).collect()
        } else {
            Vec::new()
        };
        top.sort_by(|a, b| b.ms_per_s.partial_cmp(&a.ms_per_s).unwrap_or(std::cmp::Ordering::Equal));
        top.truncate(TOP_MODS);
        let mods: Vec<String> = ctx.loaded.iter().filter(|m| !crate::studio_mods::is_studio_mod(m)).cloned().collect();
        let vanilla = ctx.log_read && !ctx.loaded.is_empty() && ctx.loaded.iter().all(|m| m == crate::studio_link::LINK_MOD_ID);
        Measurement {
            metric_version: METRIC_VERSION,
            source: self.source.clone(),
            mode: self.mode.clone(),
            interval_p95_upper_ms: self.interval_p95(),
            gap_ms: self.gap_ms,
            session: self.started,
            ended: self.last,
            build: ctx.build.clone(),
            profile_id: if self.folder == "vanilla" { None } else { ctx.profile_id.clone() },
            profile_name: if self.folder == "vanilla" { None } else { ctx.profile_name.clone() },
            mods_on: mods.len() as u32,
            mods,
            vanilla,
            folder: self.folder.clone(),
            load_menu_secs: ctx.load_menu_secs,
            load_game_secs: ctx.load_game_secs,
            fps_median: round1(median(&self.fps)),
            fps_low: round1(percentile(&self.fps, 5.0).unwrap_or(0.0)),
            frame_p95_ms: None,
            worst_ms: self.worst,
            heap_peak_mb: self.heap_peak,
            ram_peak_mb: self.ram_peak,
            ram_max_mb: self.ram_max,
            minutes: round1(self.minutes()),
            profiler: self.lua_samples > 0,
            top_mods: top.into_iter().map(|mut m| {
                m.ms_per_s = round1(m.ms_per_s);
                m
            }).collect(),
        }
    }
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

/// What the session's files say: the build, the mods loaded, the load times, the profile.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Context {
    pub build: String,
    pub loaded: Vec<String>,
    /// The session's log was read (an empty `loaded` then means no mods).
    pub log_read: bool,
    pub load_menu_secs: Option<f64>,
    pub load_game_secs: Option<u32>,
    pub profile_id: Option<String>,
    pub profile_name: Option<String>,
}

/// The build, the mods of the last loading block and the last save's load time, from a console.txt.
pub fn context_from_log(log: &str) -> Context {
    let mut c = Context { log_read: true, ..Default::default() };
    for line in log.lines() {
        if c.build.is_empty() {
            if let Some(b) = crate::rules::learned::build_of(line) {
                c.build = b;
            }
        }
        if let Some(rest) = line.split_once("game loading took ").map(|(_, r)| r) {
            c.load_game_secs = rest.split_whitespace().next().and_then(|n| n.trim_end_matches('.').parse().ok());
        }
    }
    c.loaded = crate::live::last_loaded_mods(log);
    c
}

/// Two paths are one folder (links followed when they exist).
pub fn same_dir(a: &Path, b: &Path) -> bool {
    let norm = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf()).to_string_lossy().replace('\\', "/").trim_end_matches('/').to_ascii_lowercase();
    norm(a) == norm(b)
}

/// Whose data folder a game runs with.
pub fn folder_kind(primary: &Path, data_dir: &Path) -> &'static str {
    if vanilla::is_studios(data_dir) || same_dir(data_dir, &vanilla::dir(primary)) {
        "vanilla"
    } else if same_dir(data_dir, primary) {
        "zomboid"
    } else if crate::game_builds::data_dir::is_studios(data_dir) {
        "prerelease"
    } else {
        "other"
    }
}

/// The newest `*_DebugLog.txt` in that Logs folder (or one folder down), with when it was written
/// (unix s). Only that folder: a game with its own data folder writes its own logs.
fn newest_debug_log(logs: &Path) -> Option<(PathBuf, u64)> {
    let mut best: Option<(PathBuf, u64)> = None;
    let mut consider = |p: PathBuf| {
        if !p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.ends_with("_DebugLog.txt")) {
            return;
        }
        let t = std::fs::metadata(&p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
        if best.as_ref().map_or(true, |(_, b)| t > *b) {
            best = Some((p, t));
        }
    };
    for entry in std::fs::read_dir(logs).into_iter().flatten().flatten() {
        let p = entry.path();
        if p.is_dir() {
            for inner in std::fs::read_dir(&p).into_iter().flatten().flatten() {
                consider(inner.path());
            }
        } else {
            consider(p);
        }
    }
    best
}

/// Reads the session's context from its data folder.
fn read_context(acc: &Acc) -> Context {
    let console = acc.data_dir.join("console.txt");
    let mut c = std::fs::read(&console).map(|b| context_from_log(&String::from_utf8_lossy(&b))).unwrap_or_default();
    // The start to the menu, from this session's DebugLog (in its own data folder).
    if let Some((log, modified)) = newest_debug_log(&acc.data_dir.join("Logs")) {
        if modified + 300 >= acc.started {
            use std::io::BufRead;
            if let Ok(file) = std::fs::File::open(&log) {
                c.load_menu_secs = crate::sandbox::load_times::boot_times(std::io::BufReader::new(file).lines().map_while(Result::ok)).map(|b| round1(b.total_ms as f64 / 1000.0));
            }
        }
    }
    if let Some((id, name)) = &acc.profile {
        c.profile_id = Some(id.clone());
        c.profile_name = Some(name.clone());
    }
    c
}

/// The session the watcher follows now.
static ACC: Mutex<Option<Acc>> = Mutex::new(None);

/// What is being measured now, for the window.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct CurrentRun {
    pub started: u64,
    pub minutes: f64,
    pub folder: String,
    /// Enough minutes for the session to count.
    pub enough: bool,
}

pub fn current() -> Option<CurrentRun> {
    ACC.lock().ok()?.as_ref().map(|a| CurrentRun { started: a.started, minutes: round1(a.minutes()), folder: a.folder.clone(), enough: a.minutes() >= MIN_MINUTES })
}

fn flush(primary: &Path, acc: &Acc) {
    if acc.minutes() < MIN_MINUTES {
        return;
    }
    let ctx = read_context(acc);
    let mut file = load(primary);
    if record(&mut file, acc.measurement(&ctx)) {
        if let Err(e) = save(primary, &file) {
            crate::diagnostics::error(format!("[Performance] {}", e));
        }
    }
}

/// The watcher's beat: a reading of the running game (`data_dir`: its data folder), or the game
/// gone (the session is written down and closed).
pub fn observe(primary: &Path, data_dir: Option<&Path>, snap: &LiveSnapshot, t: u64) {
    let mut g = ACC.lock().unwrap_or_else(|e| e.into_inner());
    let pid = snap.pid.unwrap_or(0);
    let ended = !snap.running || g.as_ref().is_some_and(|a| a.pid != pid);
    if ended {
        if let Some(acc) = g.take() {
            flush(primary, &acc);
        }
    }
    if !snap.running {
        return;
    }
    let acc = g.get_or_insert_with(|| {
        let dir = data_dir.map(Path::to_path_buf).unwrap_or_else(|| primary.to_path_buf());
        let kind = folder_kind(primary, &dir);
        let mut acc = Acc::new(pid, t, dir, kind);
        if kind != "vanilla" {
            acc.profile = crate::instance_manager::active_profile_on(primary).map(|(id, name, _)| (id, name));
        }
        acc
    });
    acc.add(snap, t);
    if acc.minutes() >= MIN_MINUTES && t.saturating_sub(acc.last_flush) >= FLUSH_SECS {
        acc.last_flush = t;
        let copy = acc.clone();
        flush(primary, &copy);
    }
}

// ---------------------------------------------------------------------------------------------
// Comparing
// ---------------------------------------------------------------------------------------------

/// A session set against the game alone.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct Compare {
    /// close, slower, much_slower.
    pub verdict: String,
    /// Its median fps as a share of the game alone's.
    pub fps_percent: f64,
    /// Its long frames (95th percentile) against the game alone's.
    pub frame_ratio: Option<f64>,
    pub same_build: bool,
}

fn frame_of(m: &Measurement) -> Option<f64> {
    m.interval_p95_upper_ms.filter(|v| *v > 0).map(|v| v as f64)
}

fn comparable(m: &Measurement) -> bool {
    m.metric_version == METRIC_VERSION && m.source == "link" && matches!(m.mode.as_str(), "normal" | "mp")
        && !m.build.is_empty() && m.fps_median.is_finite() && m.fps_median > 0.0 && frame_of(m).is_some()
}

fn compatible(a: &Measurement, b: &Measurement) -> bool {
    comparable(a) && comparable(b) && a.build == b.build && a.mode == b.mode
}

pub fn compare(m: &Measurement, base: &Measurement) -> Compare {
    let fps_percent = if base.fps_median > 0.0 { (m.fps_median / base.fps_median * 100.0).round() } else { 100.0 };
    let frame_ratio = match (frame_of(m), frame_of(base)) {
        (Some(a), Some(b)) => Some(round1(a / b)),
        _ => None,
    };
    let fr = frame_ratio.unwrap_or(1.0);
    let verdict = if fps_percent < 70.0 || fr > 2.5 {
        "much_slower"
    } else if fps_percent < 90.0 || fr > 1.5 {
        "slower"
    } else {
        "close"
    };
    Compare { verdict: verdict.into(), fps_percent, frame_ratio, same_build: !m.build.is_empty() && m.build == base.build }
}

/// A profile got slower and stayed so.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct Trend {
    /// frame_longer (the long frames at least doubled) or fps_lower (a quarter fewer frames).
    pub kind: String,
    /// The first session that was slower, and the one before it.
    pub since: u64,
    pub before_session: u64,
    /// The value before (median of the sessions before) and after (median since), and their ratio.
    pub before: f64,
    pub after: f64,
    pub factor: f64,
    /// What was different from the session before to the first slower one.
    pub changes: Vec<Change>,
    #[serde(default)]
    pub more: u32,
}

/// The differences of the loaded mods between two sessions, and the build.
pub fn list_changes(before: &Measurement, after: &Measurement) -> Vec<Change> {
    let mut out = Vec::new();
    if !before.build.is_empty() && !after.build.is_empty() && before.build != after.build {
        out.push(Change { kind: "build".into(), mod_id: String::new(), from: before.build.clone(), to: after.build.clone() });
    }
    for m in after.mods.iter().filter(|m| !before.mods.contains(m)) {
        out.push(Change { kind: "added".into(), mod_id: m.clone(), from: String::new(), to: String::new() });
    }
    for m in before.mods.iter().filter(|m| !after.mods.contains(m)) {
        out.push(Change { kind: "removed".into(), mod_id: m.clone(), from: String::new(), to: String::new() });
    }
    out
}

/// Where a profile's sessions (oldest first) got slower for good: the first session whose long
/// frames are at least twice the usual before it (the median of up to 3 sessions before), every
/// later one still at least 1.6 times; else where the fps fell by a quarter and stayed 20 % down.
pub fn trend(sessions: &[&Measurement]) -> Option<Trend> {
    let latest = *sessions.last()?;
    let first = sessions.iter().rposition(|s| !compatible(s, latest) || s.profile_id != latest.profile_id).map_or(0, |i| i + 1);
    let sessions = &sessions[first..];
    if sessions.len() < 3 {
        return None;
    }
    let find = |vals: &[Option<f64>], jump: &dyn Fn(f64, f64) -> bool, stay: &dyn Fn(f64, f64) -> bool| -> Option<(usize, f64, f64)> {
        for j in 1..vals.len() - 1 {
            let before: Vec<f64> = vals[j.saturating_sub(3)..j].iter().flatten().cloned().collect();
            if before.is_empty() {
                continue;
            }
            let r = median(&before);
            let Some(v) = vals[j] else { continue };
            if r > 0.0 && jump(v, r) && vals[j..].iter().flatten().all(|x| stay(*x, r)) {
                let after: Vec<f64> = vals[j..].iter().flatten().cloned().collect();
                return Some((j, r, median(&after)));
            }
        }
        None
    };
    let frames: Vec<Option<f64>> = sessions.iter().map(|m| frame_of(m)).collect();
    let fps: Vec<Option<f64>> = sessions.iter().map(|m| Some(m.fps_median).filter(|f| *f > 0.0)).collect();
    let (kind, found) = match find(&frames, &|v, r| v >= 2.0 * r, &|v, r| v >= 1.6 * r) {
        Some(f) => ("frame_longer", f),
        None => ("fps_lower", find(&fps, &|v, r| v <= 0.75 * r, &|v, r| v <= 0.8 * r)?),
    };
    let (j, before, after) = found;
    Some(Trend {
        kind: kind.into(),
        since: sessions[j].session,
        before_session: sessions[j - 1].session,
        before: round1(before),
        after: round1(after),
        factor: if before > 0.0 { round1(after / before) } else { 0.0 },
        changes: list_changes(sessions[j - 1], sessions[j]),
        more: 0,
    })
}

/// One profile's latest session, against the game alone, and how it went over time.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct ProfilePerf {
    /// Empty for sessions without a profile.
    pub profile_id: String,
    pub profile_name: Option<String>,
    pub active: bool,
    pub sessions: u32,
    pub latest: Measurement,
    pub vs_baseline: Option<Compare>,
    pub trend: Option<Trend>,
}

/// The one thing worth doing or knowing now.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct Suggestion {
    /// measure_vanilla, remeasure (the game alone was measured on another build), measure_profile
    /// (the active profile was never measured), turn_on_profiler, trend, top_mod, all_good.
    pub code: String,
    #[serde(default)]
    pub profile_id: Option<String>,
    #[serde(default)]
    pub mod_id: Option<String>,
    #[serde(default)]
    pub mod_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct PerformanceView {
    /// The latest measurement of the game alone.
    pub baseline: Option<Measurement>,
    /// Active profile first, then by their latest session.
    pub profiles: Vec<ProfilePerf>,
    /// Every measurement kept, newest first.
    pub history: Vec<Measurement>,
    pub suggestion: Option<Suggestion>,
    /// What is being measured now.
    pub current: Option<CurrentRun>,
    pub min_minutes: f64,
}

/// The view of the file: `active` is the active profile's id and name.
pub fn view(file: &PerformanceFile, active: Option<(String, String)>, current: Option<CurrentRun>) -> PerformanceView {
    let active_id = active.as_ref().map(|(id, _)| id.clone());
    let focus = file.sessions.iter().rev().find(|s| !s.vanilla && (active_id.is_none() || s.profile_id == active_id));
    let mut bases = file.sessions.iter().rev().filter(|s| s.vanilla && comparable(s));
    let baseline = focus.and_then(|m| bases.clone().find(|s| compatible(m, s))).or_else(|| bases.next()).cloned();
    let mut groups: BTreeMap<String, Vec<&Measurement>> = BTreeMap::new();
    for s in file.sessions.iter().filter(|s| !s.vanilla) {
        groups.entry(s.profile_id.clone().unwrap_or_default()).or_default().push(s);
    }
    let mut profiles: Vec<ProfilePerf> = groups
        .into_iter()
        .map(|(id, list)| {
            let latest = (*list.last().expect("a group has a session")).clone();
            ProfilePerf {
                active: active_id.as_deref() == Some(id.as_str()) && !id.is_empty(),
                profile_name: active.as_ref().filter(|(a, _)| *a == id).map(|(_, n)| n.clone()).or_else(|| latest.profile_name.clone()),
                profile_id: id,
                sessions: list.len() as u32,
                vs_baseline: baseline.as_ref().filter(|b| compatible(&latest, b)).map(|b| compare(&latest, b)),
                trend: trend(&list),
                latest,
            }
        })
        .collect();
    profiles.sort_by(|a, b| b.active.cmp(&a.active).then(b.latest.session.cmp(&a.latest.session)));
    let suggestion = suggest(baseline.as_ref(), &profiles, active_id.as_deref());
    PerformanceView { baseline, profiles, history: file.sessions.iter().rev().cloned().collect(), suggestion, current, min_minutes: MIN_MINUTES }
}

/// One suggestion: the first of measure the game alone, measure it again on this build, play the
/// active profile, measure each mod, what changed, the mod costing most, or all good.
pub fn suggest(baseline: Option<&Measurement>, profiles: &[ProfilePerf], active: Option<&str>) -> Option<Suggestion> {
    let s = |code: &str| Suggestion { code: code.into(), ..Default::default() };
    let Some(base) = baseline else { return Some(s("measure_vanilla")) };
    // The profile spoken of: the active one, else the latest measured.
    let focus = profiles.iter().find(|p| p.active).or_else(|| if active.is_some() { None } else { profiles.first() });
    let Some(p) = focus else {
        return Some(s(if profiles.is_empty() || active.is_some() { "measure_profile" } else { "all_good" }));
    };
    let with = |code: &str| Suggestion { code: code.into(), profile_id: Some(p.profile_id.clone()).filter(|i| !i.is_empty()), ..Default::default() };
    if !p.latest.build.is_empty() && !base.build.is_empty() && p.latest.build != base.build {
        return Some(with("remeasure"));
    }
    if p.latest.metric_version != METRIC_VERSION {
        return Some(with("measure_profile"));
    }
    if p.trend.is_some() {
        return Some(with("trend"));
    }
    let Some(comparison) = p.vs_baseline.as_ref() else { return Some(with("inconclusive")) };
    if comparison.verdict != "close" {
        if !p.latest.profiler {
            return Some(with("turn_on_profiler"));
        }
        if let Some(top) = p.latest.top_mods.iter().find(|m| m.mod_id.is_some()).filter(|m| m.ms_per_s >= 3.0) {
            return Some(Suggestion { mod_id: top.mod_id.clone(), mod_name: Some(top.name.clone()), ..with("top_mod") });
        }
        return Some(with("inconclusive"));
    }
    Some(with(if p.latest.gap_ms > 5000 || base.gap_ms > 5000 { "inconclusive" } else { "all_good" }))
}

/// The view, with what changed at a profile's slow-down told by the brain when it read those
/// sessions' logs (mods updated, with versions).
pub fn view_for(paths: &crate::vfs::StudioPaths) -> PerformanceView {
    let Ok(z) = crate::zomboid_folder::resolve(&paths.user_zomboid_dir) else {
        return PerformanceView { suggestion: Some(Suggestion { code: "measure_vanilla".into(), ..Default::default() }), min_minutes: MIN_MINUTES, ..Default::default() };
    };
    let active = crate::instance_manager::active_profile_on(&z).map(|(id, name, _)| (id, name));
    let mut v = view(&load(&z), active, current());
    if v.profiles.iter().any(|p| p.trend.is_some()) {
        let learned = crate::rules::learned::load(&z);
        let mut now: Option<crate::rules::brain::ModsNow> = None;
        for p in v.profiles.iter_mut() {
            let Some(t) = p.trend.as_mut() else { continue };
            let (Some(good), Some(bad)) = (nearest_session(&learned, t.before_session), nearest_session(&learned, t.since)) else { continue };
            if good.id == bad.id {
                continue;
            }
            let now = now.get_or_insert_with(|| crate::rules::brain::ModsNow::of(&crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None)));
            let (changes, more) = crate::rules::brain::changes_between(&learned, good, bad, None, now);
            t.changes = changes;
            t.more = more;
        }
    }
    v
}

/// The brain's game session that began closest to `at` (within 15 minutes).
fn nearest_session(l: &crate::rules::learned::Learned, at: u64) -> Option<&crate::rules::learned::LearnedSession> {
    l.sessions.iter().filter(|s| s.kind == "client" && s.started.abs_diff(at) <= 900).min_by_key(|s| s.started.abs_diff(at))
}

#[cfg(test)]
mod tests;
