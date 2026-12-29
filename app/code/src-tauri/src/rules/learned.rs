//! What this PC has learned from its own game sessions, kept in `Zomboid/PZModStudio_Learned.json`.
//!
//! The mod index the Studio is built with is the starting point; this is what each PC adds to it.
//! Every session log the game keeps (`Zomboid/Logs/**/<time>_DebugLog.txt` and
//! `_DebugLog-server.txt`) is read once, with the Monitor's own card maker, and the Studio notes
//! which mods were on (and which version of each) and which errors the game blamed on each. An
//! error a mod gave in [`MIN_SESSIONS`] or more sessions with the same version, on the installed
//! build, becomes a finding of Diagnostics, "learned on this PC", with the count as its evidence.
//!
//! It forgets by itself: a mod's version is part of what is counted, so an update starts the count
//! again; an error the mod was on for in its last [`CLOSED_AFTER`] sessions without giving it is
//! closed (a fix that worked shows the same way). Nothing leaves the PC.

use crate::studio_home::StudioJoin;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::sandbox::{CardMaker, Severity as CardSeverity, TranslatedErrorPayload};

const FILE: &str = "PZModStudio_Learned.json";
/// How errors are told apart; a file of an older one is read again from the logs (7: a `-debug`
/// session's repeated stack is no second error at the caller's line; 8: a fatal error that names
/// no mod is kept too).
const VERSION: u32 = 9;
/// The version of a mod in a session read after the mod's files changed.
pub const UNKNOWN: &str = "?";
/// Sessions with the same error, the same mod version and the same build that make it a finding.
pub const MIN_SESSIONS: u32 = 3;
/// The mod's latest sessions without the error that close it, at the least (an error seen in
/// only some sessions needs more: see [`clean_needed`]).
pub const CLOSED_AFTER: usize = 5;
const STILL_THERE: f64 = 0.05;
const ABORTED_MODS: usize = 5;
const ABORTED_SECS: u64 = 60;
const DIED_LOADING_SECS: u64 = 600;
pub const NO_MOD: &str = "";

pub fn clean_needed(seen: usize, of: usize, least: usize) -> usize {
    super::stats::clean_needed(seen, of, least, STILL_THERE)
}

pub fn gone_by_rate(has: &[bool], least: usize) -> bool {
    let Some(last) = has.iter().rposition(|x| *x) else { return has.len() >= least };
    let seen = has[..=last].iter().filter(|x| **x).count();
    has.len() - 1 - last >= clean_needed(seen, last + 1, least)
}
/// Sessions kept; older ones go.
const SESSIONS_KEPT: usize = 1500;

/// One error the game blamed on one mod (one version of it).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LearnedError {
    pub mod_id: String,
    pub version: String,
    /// What makes it one error: the card's kind, its file and the shape of its line.
    pub key: String,
    /// The Monitor card's words, its code and values (so the app can say it in the player's language).
    pub title: String,
    #[serde(default)]
    pub code: String,
    #[serde(default)]
    pub params: BTreeMap<String, String>,
    #[serde(default)]
    pub file: Option<String>,
    #[serde(default)]
    pub line: Option<usize>,
    /// The log line, as evidence.
    pub sample: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct LearnedSession {
    /// `client|server` and the log's first time: the same session archived later is the same id.
    pub id: String,
    /// Unix seconds of the log's first line.
    pub started: u64,
    pub kind: String,
    pub build: String,
    /// Indices into `mods`: what was on.
    pub mods: Vec<u32>,
    /// Indices into `errors`: what the game blamed on them.
    pub errors: Vec<u32>,
    /// Indices into `ids`: every mod the game said it loaded, in its order (installed now or not).
    #[serde(default)]
    pub loaded: Vec<u32>,
    /// How far it got: "game" (a save loaded), "menu", "started" (a server), or "" (none of them).
    #[serde(default)]
    pub reached: String,
    /// The game wrote that its thread ended (quit from its own menu, or after a fatal error). Most
    /// sessions do not: closing the window (X, Alt+F4) or from outside ends the log mid-way, so
    /// this says how it was closed, never that it went wrong.
    #[serde(default)]
    pub clean_exit: bool,
    /// Java ran out of memory.
    #[serde(default)]
    pub oom: bool,
    #[serde(default)]
    pub fatal: bool,
    #[serde(default)]
    pub died_loading: bool,
    /// What the game said loading a save took.
    #[serde(default)]
    pub load_secs: Option<u32>,
    /// Unix seconds of the log's last line with a time.
    #[serde(default)]
    pub last_line: u64,
    /// Its log, under the Zomboid folder (Logs/...), to read a moment of it again.
    #[serde(default)]
    pub file: String,
}

/// One line of the Studio Link's diary (`Lua/PZModStudio_LinkDiary.txt`): what the log does not
/// say. `start`: a save loaded; `menu`: back to the main menu from a game; `mark`: the player
/// marked the moment from the pause menu.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct DiaryEvent {
    pub event: String,
    pub at: u64,
    #[serde(default)]
    pub save: String,
    #[serde(default)]
    pub place: String,
}

pub const DIARY_FILE: &str = "PZModStudio_LinkDiary.txt";
/// Lines the diary keeps (the app trims it).
const DIARY_KEPT: usize = 300;

/// The diary's lines: event, time, save, place (tab-separated).
pub fn read_diary_text(text: &str) -> Vec<DiaryEvent> {
    text.lines()
        .filter_map(|l| {
            let mut p = l.split('\t');
            let event = p.next()?.trim().to_string();
            let at = p.next()?.trim().parse().ok()?;
            if !["start", "menu", "mark"].contains(&event.as_str()) {
                return None;
            }
            Some(DiaryEvent { event, at, save: p.next().unwrap_or("").trim().to_string(), place: p.next().unwrap_or("").trim().to_string() })
        })
        .collect()
}

impl Learned {
    /// The game session a diary event happened in.
    pub fn session_at(&self, at: u64) -> Option<&LearnedSession> {
        self.sessions.iter().rev().find(|s| s.kind == "client" && s.started <= at + 5 && at <= s.last_line + 120)
    }

    /// The save a game session loaded and whether it went back to the menu, from the diary.
    pub fn diary_of(&self, s: &LearnedSession) -> (String, bool) {
        let inside = |e: &&DiaryEvent| e.at + 5 >= s.started && e.at <= s.last_line + 120;
        let save = self.diary.iter().filter(inside).find(|e| e.event == "start").map(|e| e.save.clone()).unwrap_or_default();
        let menu = self.diary.iter().filter(inside).any(|e| e.event == "menu");
        (save, menu)
    }
}

impl LearnedSession {
    /// It ended before reaching the menu, a save or (a server) its start, and not because it was
    /// closed: a game shut down in order at the logo (`GameThread exited`) failed only when it ran
    /// out of memory or a mod's error came first.
    pub fn failed_to_start(&self, now: u64) -> bool {
        self.reached.is_empty() && !self.is_live(now) && !self.aborted() && (!self.clean_exit || self.oom || self.fatal || !self.errors.is_empty())
    }

    pub fn aborted(&self) -> bool {
        self.reached.is_empty()
            && !self.clean_exit
            && !self.oom
            && !self.fatal
            && self.errors.is_empty()
            && (self.loaded.len() <= ABORTED_MODS || self.last_line.saturating_sub(self.started) < ABORTED_SECS)
    }

    /// Its log was written in the last three minutes: the game may still be running.
    pub fn is_live(&self, now: u64) -> bool {
        now.saturating_sub(self.last_line) < 180
    }

    /// How far it got, as a step: 0 nowhere, 1 the menu (a server: started), 2 a save loaded.
    fn reach_step(&self) -> u8 {
        match self.reached.as_str() {
            "game" => 2,
            "menu" | "started" => 1,
            _ => 0,
        }
    }
}

/// The sessions that could have shown an error, told from the ones that did: the same kind
/// (a game's error is never in a server's log, nor the other way round) and as far as the
/// session that got least far with it (one only ever seen with a save loaded needs a save loaded;
/// a session that never got anywhere counts only for an error seen in one that did not either).
/// A session that could not show it says nothing of whether it stopped or a fix worked.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct ShowsIn {
    /// Kind -> the least step a session of that kind with the error got to.
    least: BTreeMap<String, u8>,
}

impl ShowsIn {
    /// From the sessions that had the error; None when there are none.
    pub fn of<'a>(bad: impl IntoIterator<Item = &'a LearnedSession>) -> Option<ShowsIn> {
        let mut least: BTreeMap<String, u8> = BTreeMap::new();
        for s in bad {
            let step = s.reach_step();
            least.entry(s.kind.clone()).and_modify(|x| *x = (*x).min(step)).or_insert(step);
        }
        (!least.is_empty()).then_some(ShowsIn { least })
    }

    pub fn could_show(&self, s: &LearnedSession) -> bool {
        self.least.get(&s.kind).is_some_and(|step| s.reach_step() >= *step)
    }
}

/// Whether `s` could have shown the error of `shows` (every session when nothing showed it).
pub fn could_show(shows: Option<&ShowsIn>, s: &LearnedSession) -> bool {
    shows.is_none_or(|w| w.could_show(s))
}

/// A real crash: Java's own report (`hs_err_pid<pid>.log`, in the game's folder), written only when
/// the Java process itself fell over. Closing the window never writes one.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct JvmCrash {
    pub file: String,
    /// Unix seconds when it fell, and how long the process had been running.
    pub at: u64,
    pub elapsed: u64,
    /// "client" (the game: Java started by the game's exe) or "server" (zombie.network.GameServer).
    pub role: String,
    /// The second player's game of a multiplayer test (its Zomboid2 folder), when the report
    /// says so (a server's command line can); a game's is told by [`Learned::second_players`].
    #[serde(default)]
    pub second_player: bool,
    /// "out_of_memory": Windows gave Java no more memory (the PC ran out, not the game's limit);
    /// "fatal": Java hit an error it cannot survive (`reason`, in `frame`).
    pub kind: String,
    #[serde(default)]
    pub reason: String,
    #[serde(default)]
    pub frame: String,
    /// What the frame's library is (frame_cause), filled when it is read out.
    #[serde(default)]
    pub cause: String,
}

/// What the library Java fell in is, in plain words: `graphics_nvidia` / `graphics_amd` /
/// `graphics_intel` (the video card's driver), `window_opengl` (LWJGL / GLFW, the game's window
/// and OpenGL layer), `audio` (FMOD / OpenAL), `network` (the game's RakNet / ZNet),
/// `zombiebuddy` (zbNative, Java mods' loader), `java` (jvm.dll: Java itself), `steam`,
/// `physics` (pzBullet), `windows` (a system library); empty when unknown.
pub fn frame_cause(frame: &str) -> &'static str {
    let f = frame.to_ascii_lowercase();
    let starts = |p: &[&str]| p.iter().any(|x| f.starts_with(x));
    if starts(&["nvoglv", "nvwgf2um", "nvd3dum", "nvcuda", "nvlddmkm"]) {
        "graphics_nvidia"
    } else if starts(&["atio6axx", "atioglxx", "amdxc", "atiumd", "amdvlk", "aticfx"]) {
        "graphics_amd"
    } else if starts(&["ig9icd", "ig75icd", "ig8icd", "igxelpicd", "igdumd", "igd10", "igc64", "ig4icd", "ig7icd", "igdgmm"]) || (f.starts_with("ig") && f.contains("icd")) {
        "graphics_intel"
    } else if starts(&["lwjgl", "glfw", "opengl32"]) {
        "window_opengl"
    } else if starts(&["fmod", "openal", "soft_oal"]) {
        "audio"
    } else if starts(&["znetjni", "raknet"]) {
        "network"
    } else if starts(&["zbnative"]) {
        "zombiebuddy"
    } else if starts(&["jvm.dll", "jvm"]) {
        "java"
    } else if starts(&["steam_api", "steamclient", "gameoverlayrenderer"]) {
        "steam"
    } else if starts(&["pzbullet"]) {
        "physics"
    } else if starts(&["ntdll", "kernel32", "kernelbase", "ucrtbase", "msvcr", "vcruntime"]) {
        "windows"
    } else {
        ""
    }
}

/// Reads one of Java's crash reports.
pub fn read_jvm_crash(name: &str, text: &str) -> Option<JvmCrash> {
    let mut c = JvmCrash { file: name.to_string(), ..Default::default() };
    let head: Vec<&str> = text.lines().take(12).collect();
    if head.iter().any(|l| l.contains("insufficient memory for the Java Runtime") || l.contains("Out of Memory Error")) {
        c.kind = "out_of_memory".into();
    } else if head.iter().any(|l| l.contains("A fatal error has been detected")) {
        c.kind = "fatal".into();
        c.reason = head.iter().find_map(|l| l.trim_start_matches(['#', ' ']).split_whitespace().next().filter(|w| w.starts_with("EXCEPTION_") || w.starts_with("SIG")).map(str::to_string)).unwrap_or_default();
    } else {
        return None;
    }
    let mut lines = text.lines();
    while let Some(l) = lines.next() {
        if l.starts_with("# Problematic frame:") {
            // "# C  [ZNetJNI64.dll+0x17cf2]" -> the library
            if let Some(next) = lines.next() {
                c.frame = next.split('[').nth(1).and_then(|r| r.split(['+', ']']).next()).unwrap_or("").to_string();
            }
        } else if let Some(rest) = l.strip_prefix("Time: ") {
            // "Mon Nov 16 00:34:40 2026 Argentina Standard Time elapsed time: 468.286953 seconds ..."
            let words: Vec<&str> = rest.split_whitespace().collect();
            if words.len() >= 5 {
                let when = format!("{} {} {} {}", words[1], words[2], words[3], words[4]);
                if let Ok(t) = chrono::NaiveDateTime::parse_from_str(&when, "%b %d %H:%M:%S %Y") {
                    if let Some(local) = t.and_local_timezone(chrono::Local).earliest() {
                        c.at = local.timestamp().max(0) as u64;
                    }
                }
            }
            if let Some(e) = rest.split("elapsed time: ").nth(1) {
                c.elapsed = e.split(['.', ' ']).next().and_then(|n| n.parse().ok()).unwrap_or(0);
            }
        } else if l.starts_with("java_command:") {
            c.role = if l.contains("zombie.network.GameServer") { "server" } else { "client" }.into();
        } else if l.starts_with("Command Line:") && l.contains("Zomboid2") {
            c.second_player = true;
        }
    }
    if c.role.is_empty() {
        c.role = "client".into();
    }
    (c.at > 0).then_some(c)
}

impl Learned {
    /// The crash report of a session: same role, the process began when the session did (or the
    /// crash fell inside the session's log).
    pub fn crash_of(&self, s: &LearnedSession) -> Option<&JvmCrash> {
        // Two games of a multiplayer test can fall the same second: the closest start is this one's,
        // and one of player 2's game (its own Zomboid folder) is never this folder's.
        self.crashes
            .iter()
            .filter(|c| {
                c.role == s.kind && !self.second_players(c) && {
                    let began = c.at.saturating_sub(c.elapsed);
                    began.abs_diff(s.started) <= 90 || (c.at >= s.started && c.at <= s.last_line + 120)
                }
            })
            .min_by_key(|c| c.at.saturating_sub(c.elapsed).abs_diff(s.started))
    }

    /// Whether a crash is player 2's game of a multiplayer test: its report cannot say (the game
    /// passes `-cachedir=` to the game, not to Java), so its start is set against the starts of
    /// player 2's logs (`second_starts`) and this folder's sessions: player 2's when one of those
    /// is within 90 s and closer.
    pub fn second_players(&self, c: &JvmCrash) -> bool {
        if c.second_player {
            return true;
        }
        if c.role != "client" {
            return false;
        }
        let began = c.at.saturating_sub(c.elapsed);
        let Some(p2) = self.second_starts.iter().map(|t| t.abs_diff(began)).min().filter(|d| *d <= 90) else { return false };
        let p1 = self.sessions.iter().filter(|s| s.kind == "client").map(|s| s.started.abs_diff(began)).min().unwrap_or(u64::MAX);
        p2 < p1
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Learned {
    /// The Studio Link's diary, as read so far.
    #[serde(default)]
    pub diary: Vec<DiaryEvent>,
    /// Java's crash reports read from the game's folder.
    #[serde(default)]
    pub crashes: Vec<JvmCrash>,
    /// Mod ids the sessions' `loaded` point to.
    #[serde(default)]
    pub ids: Vec<String>,
    #[serde(default)]
    pub version: u32,
    /// Log file (its path under the Zomboid folder) -> the size it had when it was read.
    #[serde(default)]
    pub files: BTreeMap<String, u64>,
    /// (mod id, version) pairs the sessions point to.
    #[serde(default)]
    pub mods: Vec<(String, String)>,
    #[serde(default)]
    pub errors: Vec<LearnedError>,
    #[serde(default)]
    pub sessions: Vec<LearnedSession>,
    /// What each session showed of the Java mods that loaded (see `java_seen`): only sessions with one.
    #[serde(default)]
    pub java_sessions: Vec<crate::java_seen::JavaSession>,
    /// Log file -> the size it had when it was read for `java_sessions` (read apart from `files`, so
    /// the logs read before it was kept are read for it once, without learning their errors again).
    #[serde(default)]
    pub java_files: BTreeMap<String, u64>,
    /// Session id -> mod id -> the version it ran, kept from before a format change until the
    /// session's log is read again (see [`carry_over`]).
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub kept_versions: BTreeMap<String, BTreeMap<String, String>>,
    /// When player 2's games of a multiplayer test began (the first line of each log in its own
    /// Zomboid folder, `Zomboid2/Logs`): their crashes are not this folder's.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub second_starts: Vec<u64>,
}

/// What one log says, before it is matched with the mods on disk.
#[derive(Debug, Clone, Default)]
pub struct SessionFacts {
    pub started: u64,
    pub stamp: String,
    pub build: String,
    pub server: bool,
    /// The mods the game said it loaded, in order, each once.
    pub loaded: Vec<String>,
    /// The error cards (the game threw) that name a mod.
    pub cards: Vec<TranslatedErrorPayload>,
    pub reached: String,
    pub clean_exit: bool,
    pub oom: bool,
    pub fatal: Option<String>,
    pub load_secs: Option<u32>,
    pub last_line: u64,
    pub died_loading: bool,
}

/// What the Studio knows of an installed mod, to record a session of it.
#[derive(Debug, Clone)]
pub struct ModNow {
    /// `modversion=`, or the date its files were installed when it has none.
    pub version: String,
    /// Unix seconds its mod.info was last written: a session before that ran other files.
    pub changed: u64,
    pub name: String,
    /// The Studio's own mods and the player's mods in development are not learned about.
    pub skip: bool,
}

/// A finding: an error one mod gave in several sessions of this PC.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LearnedIssue {
    pub mod_id: String,
    pub version: String,
    pub key: String,
    pub title: String,
    pub code: String,
    pub params: BTreeMap<String, String>,
    pub file: Option<String>,
    pub line: Option<usize>,
    pub sample: String,
    pub build: String,
    /// Sessions with the error / sessions with the mod on (same version, same build).
    pub seen: u32,
    pub on: u32,
    pub first_seen: u64,
    pub last_seen: u64,
    /// The mod's latest sessions went without it.
    pub closed: bool,
    #[serde(default)]
    pub clean_after: u32,
    #[serde(default)]
    pub clean_needed: u32,
}

pub fn path_in(zomboid: &Path) -> PathBuf {
    zomboid.studio(FILE)
}

pub fn load(zomboid: &Path) -> Learned {
    std::fs::read_to_string(path_in(zomboid)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn save(zomboid: &Path, learned: &Learned) -> Result<(), String> {
    let text = serde_json::to_string(learned).map_err(|e| e.to_string())?;
    // A file held or broken when read was read as empty: never written over with that.
    crate::load_order::ini_parser::guard_overwrite::<Learned>(&path_in(zomboid))?;
    crate::load_order::ini_parser::atomic_write(path_in(zomboid), text).map_err(|e| e.to_string())
}

/// One build for what is counted: major and minor ("42.22.2" and "42.22" are the same).
pub fn same_build(a: &str, b: &str) -> bool {
    let cut = |v: &str| v.split('.').take(2).collect::<Vec<_>>().join(".");
    !a.is_empty() && cut(a) == cut(b)
}

/// The game build a log names (`version=42.22.2 ...`).
pub(crate) fn build_of(line: &str) -> Option<String> {
    // The game's own line (`...> version=42.22.2 3d39148846 ...`), not java.version= or a mod's.
    let at = line.find("> version=")?;
    let rest = &line[at + "> version=".len()..];
    let v: String = rest.chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
    (v.matches('.').count() >= 1 && v.starts_with(|c: char| c.is_ascii_digit())).then_some(v)
}

/// `[17-11-26 05:47:58.253] ...` -> the time as unix seconds (local time) and the stamp.
fn time_of(line: &str) -> Option<(u64, String)> {
    let rest = line.strip_prefix('[')?;
    let (stamp, _) = rest.split_once(']')?;
    let base = stamp.split('.').next()?;
    let t = chrono::NaiveDateTime::parse_from_str(base, "%d-%m-%y %H:%M:%S").ok()?;
    let local = t.and_local_timezone(chrono::Local).earliest()?;
    Some((local.timestamp().max(0) as u64, base.to_string()))
}

/// The unix time of a log line that starts with one (`[17-11-26 05:47:58.253] ...`).
pub fn line_time(line: &str) -> Option<u64> {
    time_of(line).map(|(t, _)| t)
}

/// `LOG  : Mod          f:0> loading RC_RealisticColdMod.` -> the mod id.
fn loaded_mod(line: &str) -> Option<&str> {
    let (head, rest) = line.split_once("> loading ")?;
    if !head.contains(": Mod ") && !head.contains(":Mod ") && !head.trim_end().ends_with("Mod") && !head.contains(" Mod ") {
        return None;
    }
    let id = rest.trim();
    let id = id.strip_suffix('.').unwrap_or(id).trim();
    (!id.is_empty() && !id.contains(char::is_whitespace)).then_some(id)
}

/// Reads one session's log.
pub fn session_facts(text: &str, server: bool) -> SessionFacts {
    let mut facts = SessionFacts { server, ..Default::default() };
    let mut seen_mods = BTreeSet::new();
    let mut maker = CardMaker::new();
    let mut cards: Vec<TranslatedErrorPayload> = Vec::new();
    let mut fatal_next = false;
    let mut loading_from: Option<u64> = None;
    for line in text.lines() {
        if !server && line.contains("STATE: exit zombie.gameStates.LoadingQueueState") {
            loading_from = line_time(line).or(Some(facts.last_line));
        }
        if line.contains("GameWindow.uncaughtException") && line.contains("Unhandled ") {
            fatal_next = facts.fatal.is_none();
        } else if fatal_next {
            if let Some(what) = fatal_text(line) {
                facts.fatal = Some(what);
                fatal_next = false;
            }
        }
        if facts.stamp.is_empty() {
            if let Some((t, s)) = time_of(line) {
                facts.started = t;
                facts.stamp = s;
            }
        }
        if facts.build.is_empty() {
            if let Some(b) = build_of(line) {
                facts.build = b;
            }
        }
        if let Some(id) = loaded_mod(line) {
            if seen_mods.insert(id.to_string()) {
                facts.loaded.push(id.to_string());
            }
        }
        if let Some((t, _)) = time_of(line) {
            facts.last_line = t;
        }
        if let Some(rest) = line.split_once("game loading took ").map(|(_, r)| r) {
            facts.reached = "game".to_string();
            facts.load_secs = rest.split_whitespace().next().and_then(|n| n.parse().ok());
        } else if facts.reached.is_empty()
            && line.contains("STATE: exit zombie.gameStates.")
            && (line.contains("TermsOfServiceState") || line.contains("MainScreenState") || line.contains("LoadingQueueState"))
        {
            // The game writes only when it leaves a screen: past the terms screen it is at the main menu.
            facts.reached = "menu".to_string();
        } else if server && line.contains("SERVER STARTED") {
            facts.reached = "started".to_string();
        }
        if line.contains("GameThread exited") {
            facts.clean_exit = true;
        }
        if line.contains("java.lang.OutOfMemoryError") {
            facts.oom = true;
        }
        cards.extend(maker.line(line));
    }
    cards.extend(maker.flush());
    facts.died_loading = loading_from.is_some_and(|t| facts.reached != "game" && !facts.clean_exit && facts.last_line.saturating_sub(t) < DIED_LOADING_SECS);
    facts.cards = cards.into_iter().filter(|c| c.severity == CardSeverity::Exception && c.mod_name.is_some()).collect();
    facts
}

fn fatal_text(line: &str) -> Option<String> {
    let t = line.trim();
    let head = t.split_whitespace().next()?;
    let class = head.trim_end_matches(':');
    if !class.contains('.') || !(class.ends_with("Error") || class.ends_with("Exception")) {
        return None;
    }
    let what = t.split(" at ").next().unwrap_or(t).trim().trim_end_matches('.');
    Some(what.chars().take(200).collect())
}

/// What makes two cards one error.
pub fn error_key(card: &TranslatedErrorPayload) -> String {
    format!("{}|{}|{}", card.code, card.source_file.as_deref().unwrap_or(""), line_shape(&card.raw_error))
}

/// A log line's shape, the server's ` st:<ticks>` after `f:<frame>` taken out first (the same
/// line in a server log and in a game log is one error).
pub fn line_shape(line: &str) -> String {
    let mut text = line.to_string();
    if let Some(at) = text.find(" st:") {
        let end = text[at + 4..].find(|c: char| !(c.is_ascii_digit() || c == ',')).map(|e| at + 4 + e).unwrap_or(text.len());
        text.replace_range(at..end, "");
    }
    crate::sandbox::history::error_key(&text)
}

fn index_of<T: PartialEq>(list: &mut Vec<T>, item: T) -> u32 {
    match list.iter().position(|x| *x == item) {
        Some(at) => at as u32,
        None => {
            list.push(item);
            (list.len() - 1) as u32
        }
    }
}

/// The versions a session's mods were known to run, from an earlier read of it or from what was
/// kept over a format change (mod id -> version; unknown ones left out).
pub fn known_versions(learned: &Learned, session_id: &str) -> BTreeMap<String, String> {
    let mut out: BTreeMap<String, String> = learned.kept_versions.get(session_id).cloned().unwrap_or_default();
    if let Some(s) = learned.sessions.iter().find(|s| s.id == session_id) {
        for (m, v) in s.mods.iter().filter_map(|i| learned.mods.get(*i as usize)) {
            if v != UNKNOWN {
                out.insert(m.clone(), v.clone());
            }
        }
    }
    out.retain(|_, v| v != UNKNOWN);
    out
}

/// A file read with an older way of telling errors apart starts again from the logs, keeping what
/// the logs cannot give back: the Link's diary (the file keeps only its last lines), Java's crash
/// reports (their files may be gone) and the version each session's mods ran (a mod updated since
/// reads as unknown).
pub fn carry_over(old: Learned) -> Learned {
    let mut kept_versions = old.kept_versions.clone();
    for s in &old.sessions {
        let v = known_versions(&old, &s.id);
        if !v.is_empty() {
            kept_versions.insert(s.id.clone(), v);
        }
    }
    Learned { version: VERSION, diary: old.diary, crashes: old.crashes, kept_versions, ..Default::default() }
}

/// Puts one session in: the mods it had on (those still installed as they were then) and the
/// errors it blamed on them. A session read before (the same id) is replaced.
pub fn record(learned: &mut Learned, facts: &SessionFacts, installed: &dyn Fn(&str) -> Option<ModNow>) {
    if facts.stamp.is_empty() || facts.build.is_empty() {
        return;
    }
    let kind = if facts.server { "server" } else { "client" };
    let id = format!("{}|{}", kind, facts.stamp);
    let mut session = LearnedSession {
        id: id.clone(),
        started: facts.started,
        kind: kind.to_string(),
        build: facts.build.clone(),
        reached: facts.reached.clone(),
        clean_exit: facts.clean_exit,
        oom: facts.oom,
        fatal: facts.fatal.is_some(),
        load_secs: facts.load_secs,
        last_line: facts.last_line.max(facts.started),
        died_loading: facts.died_loading,
        ..Default::default()
    };
    for mod_id in &facts.loaded {
        let at = index_of(&mut learned.ids, mod_id.clone());
        session.loaded.push(at);
    }
    // What an earlier read of this session knew (before the game moved its log into logs_<date>
    // and Steam updated a mod in between), or what was kept over a format change.
    let known = known_versions(learned, &id);
    // name -> id, among this session's mods
    let mut by_name: BTreeMap<String, Vec<(String, ModNow)>> = BTreeMap::new();
    for mod_id in &facts.loaded {
        let Some(mut now) = installed(mod_id) else { continue };
        if now.skip {
            continue;
        }
        // Its files changed after the session: which version ran then is not known, unless an
        // earlier read of it, before the change, said.
        if now.changed > facts.started {
            now.version = known.get(mod_id).cloned().unwrap_or_else(|| UNKNOWN.to_string());
        }
        let at = index_of(&mut learned.mods, (mod_id.clone(), now.version.clone()));
        if !session.mods.contains(&at) {
            session.mods.push(at);
        }
        by_name.entry(now.name.clone()).or_default().push((mod_id.clone(), now));
    }
    for card in &facts.cards {
        let Some(name) = card.mod_name.as_deref() else { continue };
        // Only a mod the game itself named: one found near the line is no evidence to learn.
        if !crate::sandbox::blame_is_solid(card) {
            continue;
        }
        // A Java patch two or more mods make to the same method: the card names one of them, but
        // the log does not say whose failed.
        if card.params.get("suspects").is_some_and(|s| s.contains(',')) {
            continue;
        }
        let Some(owners) = by_name.get(name) else { continue };
        // A name two mods of the session share says nothing about which one it was.
        if owners.len() != 1 {
            continue;
        }
        let (mod_id, now) = &owners[0];
        let error = LearnedError {
            mod_id: mod_id.clone(),
            version: now.version.clone(),
            key: error_key(card),
            title: card.title.clone(),
            code: card.code.clone(),
            params: card.params.clone(),
            file: card.source_file.clone(),
            line: card.line_number,
            sample: card.raw_error.chars().take(300).collect(),
        };
        let at = match learned.errors.iter().position(|e| e.mod_id == error.mod_id && e.version == error.version && e.key == error.key) {
            Some(at) => at as u32,
            None => {
                learned.errors.push(error);
                (learned.errors.len() - 1) as u32
            }
        };
        if !session.errors.contains(&at) {
            session.errors.push(at);
        }
    }
    if let Some(what) = &facts.fatal {
        let error = LearnedError {
            mod_id: NO_MOD.to_string(),
            version: String::new(),
            key: format!("fatal|{}", line_shape(what)),
            title: what.clone(),
            code: "fatal_no_mod".to_string(),
            params: BTreeMap::from([("error".to_string(), what.clone())]),
            file: None,
            line: None,
            sample: what.clone(),
        };
        let at = match learned.errors.iter().position(|e| e.mod_id == NO_MOD && e.key == error.key) {
            Some(at) => at as u32,
            None => {
                learned.errors.push(error);
                (learned.errors.len() - 1) as u32
            }
        };
        session.errors.push(at);
    }
    learned.sessions.retain(|s| s.id != id);
    learned.kept_versions.remove(&id);
    learned.sessions.push(session);
    learned.sessions.sort_by_key(|s| s.started);
    if learned.sessions.len() > SESSIONS_KEPT {
        let drop = learned.sessions.len() - SESSIONS_KEPT;
        learned.sessions.drain(..drop);
    }
}

/// The findings: errors seen in [`MIN_SESSIONS`] or more sessions on `build`, for the version
/// installed now (`installed_version`), closed or not.
pub fn issues(learned: &Learned, build: &str, installed_version: &dyn Fn(&str) -> Option<String>) -> Vec<LearnedIssue> {
    let sessions: Vec<&LearnedSession> = learned.sessions.iter().filter(|s| same_build(&s.build, build)).collect();
    let mut out = Vec::new();
    for (e_at, error) in learned.errors.iter().enumerate() {
        let Some(installed) = installed_version(&error.mod_id) else { continue };
        let unknown = error.version == UNKNOWN
            && !learned.errors.iter().any(|e| e.mod_id == error.mod_id && e.key == error.key && e.version == installed);
        if error.mod_id == NO_MOD || (installed != error.version && !unknown) {
            continue;
        }
        // Learned before only the game's own naming counted: a mod named a line above, not echoed.
        if error.params.get("variant").is_some_and(|v| v == "above") && !crate::sandbox::frame_echo_of(&error.sample, error.params.get("mod").map(String::as_str).unwrap_or("")) {
            continue;
        }
        let m_ats: Vec<u32> = learned.mods.iter().enumerate().filter(|(_, (m, v))| *m == error.mod_id && (unknown || *v == error.version)).map(|(i, _)| i as u32).collect();
        if m_ats.is_empty() {
            continue;
        }
        let e_at = e_at as u32;
        let with_mod: Vec<&&LearnedSession> = sessions.iter().filter(|s| s.mods.iter().any(|m| m_ats.contains(m))).collect();
        let seen: Vec<&&LearnedSession> = with_mod.iter().copied().filter(|s| s.errors.contains(&e_at)).collect();
        if (seen.len() as u32) < MIN_SESSIONS {
            continue;
        }
        // Closed by the latest sessions that could have shown it: five servers or menu-only
        // restarts after an error seen only with a save loaded say nothing.
        let shows = ShowsIn::of(seen.iter().map(|s| **s));
        let could: Vec<&&LearnedSession> = with_mod.iter().copied().filter(|s| could_show(shows.as_ref(), s)).collect();
        let has: Vec<bool> = could.iter().map(|s| s.errors.contains(&e_at)).collect();
        let closed = gone_by_rate(&has, CLOSED_AFTER);
        let last = has.iter().rposition(|x| *x).unwrap_or(0);
        let clean_after = (has.len() - 1 - last) as u32;
        let needed = clean_needed(has[..=last].iter().filter(|x| **x).count(), last + 1, CLOSED_AFTER) as u32;
        out.push(LearnedIssue {
            mod_id: error.mod_id.clone(),
            version: if unknown { installed.clone() } else { error.version.clone() },
            key: error.key.clone(),
            title: error.title.clone(),
            code: error.code.clone(),
            params: error.params.clone(),
            file: error.file.clone(),
            line: error.line,
            sample: error.sample.clone(),
            build: build.to_string(),
            seen: seen.len() as u32,
            on: with_mod.len() as u32,
            first_seen: seen.iter().map(|s| s.started).min().unwrap_or(0),
            last_seen: seen.iter().map(|s| s.started).max().unwrap_or(0),
            closed,
            clean_after,
            clean_needed: needed,
        });
    }
    out.sort_by(|a, b| b.seen.cmp(&a.seen).then(a.mod_id.cmp(&b.mod_id)));
    out
}

/// The session logs the game kept: `Logs/*_DebugLog*.txt` and the same in its `logs_*` folders.
fn session_logs(zomboid: &Path) -> Vec<(PathBuf, bool)> {
    let logs = zomboid.join("Logs");
    let mut dirs = vec![logs.clone()];
    if let Ok(rd) = std::fs::read_dir(&logs) {
        dirs.extend(rd.flatten().map(|e| e.path()).filter(|p| p.is_dir()));
    }
    let mut out = Vec::new();
    for dir in dirs {
        let Ok(rd) = std::fs::read_dir(&dir) else { continue };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if name.ends_with("_DebugLog.txt") {
                out.push((e.path(), false));
            } else if name.ends_with("_DebugLog-server.txt") {
                out.push((e.path(), true));
            }
        }
    }
    out
}

/// The installed mods as the learner needs them.
pub fn installed_mods(catalog: &crate::catalog::ModCatalog) -> BTreeMap<String, ModNow> {
    let mut out = BTreeMap::new();
    for m in catalog.mods.iter().filter(|m| m.shadowed_by.is_none()) {
        let root = Path::new(&m.root_dir);
        let mut infos = vec![root.join("mod.info"), root.join("common").join("mod.info")];
        infos.extend(m.version_folders.iter().map(|v| root.join(v).join("mod.info")));
        let changed = infos
            .iter()
            .filter_map(|p| std::fs::metadata(p).and_then(|md| md.modified()).ok())
            .max()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let version = match m.info.mod_version.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
            Some(v) => v.to_string(),
            None => format!(
                "files of {}",
                chrono::DateTime::<chrono::Local>::from(std::time::UNIX_EPOCH + std::time::Duration::from_secs(changed)).format("%Y-%m-%d")
            ),
        };
        let skip = crate::security::is_studio_mod(&m.id) || m.in_development;
        out.insert(m.id.clone(), ModNow { version, changed, name: m.name.clone(), skip });
    }
    out
}

/// Reads the session logs not read yet (or grown since), for the installed build only. Returns
/// how many sessions were learned from.
/// The logs not read yet (or grown since): path, server, path under the Zomboid folder, size.
fn pending(zomboid: &Path, learned: &Learned) -> Vec<(PathBuf, bool, String, u64)> {
    let mut todo = Vec::new();
    for (path, server) in session_logs(zomboid) {
        let Ok(md) = std::fs::metadata(&path) else { continue };
        let rel = path.strip_prefix(zomboid).unwrap_or(&path).to_string_lossy().replace('\\', "/");
        if learned.files.get(&rel) == Some(&md.len()) {
            continue;
        }
        // A log the game is still writing, read once already with its mods loaded (which keeps the
        // versions that ran, before Steam can update one): read again once it stops growing,
        // instead of every few minutes of play.
        if still_written(&md) && learned.sessions.iter().any(|s| s.file == rel && !s.loaded.is_empty()) {
            continue;
        }
        todo.push((path, server, rel, md.len()));
    }
    todo
}

/// A log written in the last three minutes: its game may still run.
fn still_written(md: &std::fs::Metadata) -> bool {
    md.modified().ok().and_then(|t| t.elapsed().ok()).is_some_and(|d| d.as_secs() < 180)
}

/// The logs not read yet for what the Java mods did (or grown since; one still written is read
/// once it stops growing).
fn java_pending(zomboid: &Path, learned: &Learned) -> Vec<(PathBuf, String, u64)> {
    let mut todo = Vec::new();
    for (path, _) in session_logs(zomboid) {
        let Ok(md) = std::fs::metadata(&path) else { continue };
        let rel = path.strip_prefix(zomboid).unwrap_or(&path).to_string_lossy().replace('\\', "/");
        if learned.java_files.get(&rel) != Some(&md.len()) && !(still_written(&md) && learned.java_files.contains_key(&rel)) {
            todo.push((path, rel, md.len()));
        }
    }
    todo
}

/// Whether there is a log or a crash report to learn from.
pub fn has_pending(zomboid: &Path) -> bool {
    let learned = load(zomboid);
    !pending(zomboid, &learned).is_empty()
        || !java_pending(zomboid, &learned).is_empty() || diary_changed(zomboid, &learned) || crash_files(zomboid).iter().any(|(name, _)| !learned.files.contains_key(&format!("hs_err:{}", name)))
}

/// Java's crash reports in the folder of the build this data folder plays (name, path).
fn crash_files(zomboid: &Path) -> Vec<(String, PathBuf)> {
    let dir = crate::game_builds::judged::for_folder(&zomboid.to_string_lossy()).map(|j| j.build.dir).unwrap_or_else(crate::vfs::trusted_install_dir);
    if dir.is_empty() {
        return vec![];
    }
    let Ok(rd) = std::fs::read_dir(&dir) else { return vec![] };
    rd.flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            (name.starts_with("hs_err_pid") && name.ends_with(".log")).then(|| (name, e.path()))
        })
        .collect()
}

/// Reads the Link's diary: the events not kept yet (a few hundred kept), and trims the file. How many were new.
fn read_diary(zomboid: &Path, learned: &mut Learned) -> usize {
    let path = zomboid.join("Lua").join(DIARY_FILE);
    let Ok(text) = std::fs::read_to_string(&path) else { return 0 };
    let key = "diary:size".to_string();
    if learned.files.get(&key) == Some(&(text.len() as u64)) {
        return 0;
    }
    let events = read_diary_text(&text);
    let mut n = 0;
    for e in &events {
        if !learned.diary.iter().any(|x| x.event == e.event && x.at == e.at) {
            learned.diary.push(e.clone());
            n += 1;
        }
    }
    learned.diary.sort_by_key(|e| e.at);
    if learned.diary.len() > 1000 {
        let drop = learned.diary.len() - 1000;
        learned.diary.drain(..drop);
    }
    // the game only ever appends to it: the app keeps it short
    let lines: Vec<&str> = text.lines().collect();
    let kept = if lines.len() > DIARY_KEPT {
        let t = lines[lines.len() - DIARY_KEPT..].join("\n") + "\n";
        // Whole or not at all: a game appending meanwhile keeps the file as it was.
        if crate::load_order::ini_parser::atomic_write(&path, &t).is_ok() { t.len() } else { text.len() }
    } else {
        text.len()
    };
    learned.files.insert(key, kept as u64);
    n
}

/// Whether the Link's diary changed since it was read.
fn diary_changed(zomboid: &Path, learned: &Learned) -> bool {
    std::fs::metadata(zomboid.join("Lua").join(DIARY_FILE)).is_ok_and(|m| learned.files.get("diary:size") != Some(&m.len()))
}

/// The time of a log's first timestamped line (read from its head only).
fn log_start(path: &Path) -> Option<u64> {
    use std::io::Read;
    let mut head = vec![0u8; 8192];
    let n = std::fs::File::open(path).ok()?.read(&mut head).ok()?;
    String::from_utf8_lossy(&head[..n]).lines().take(60).find_map(line_time)
}

/// When player 2's games began: the starts of the game logs in its own Zomboid folder.
fn second_player_starts(zomboid: &Path) -> Vec<u64> {
    let second = crate::server_manager::mp_test::second_dir(zomboid);
    if !second.join("Logs").is_dir() {
        return vec![];
    }
    let mut starts: Vec<u64> = session_logs(&second).into_iter().filter(|(_, server)| !server).filter_map(|(p, _)| log_start(&p)).collect();
    starts.sort_unstable();
    starts.dedup();
    let drop = starts.len().saturating_sub(200);
    starts.drain(..drop);
    starts
}

/// Reads the crash reports not read yet; how many were new.
fn read_new_crashes(zomboid: &Path, learned: &mut Learned) -> usize {
    learned.second_starts = second_player_starts(zomboid);
    let mut n = 0;
    for (name, path) in crash_files(zomboid) {
        let key = format!("hs_err:{}", name);
        if learned.files.contains_key(&key) {
            continue;
        }
        let Ok(bytes) = std::fs::read(&path) else { continue };
        if let Some(c) = read_jvm_crash(&name, &String::from_utf8_lossy(&bytes)) {
            learned.crashes.retain(|x| x.file != c.file);
            learned.crashes.push(c);
            n += 1;
        }
        learned.files.insert(key, bytes.len() as u64);
    }
    learned.crashes.sort_by_key(|c| c.at);
    n
}

/// Reads the logs not read yet for what the Java mods did; how many sessions with one were kept.
fn learn_java(zomboid: &Path, catalog: &crate::catalog::ModCatalog, learned: &mut Learned) -> usize {
    // Sessions kept before "got into a save" was read: their logs are read again for it, once.
    let backfill = learned.java_sessions.iter().any(|s| s.in_game.is_none());
    if backfill {
        learned.java_files.clear();
    }
    let todo = java_pending(zomboid, learned);
    if todo.is_empty() {
        return 0;
    }
    let installed = installed_mods(catalog);
    let by_folder = crate::java_seen::mods_by_folder(catalog, &installed);
    let mut n = 0;
    for (path, rel, _) in todo {
        let Ok(bytes) = std::fs::read(&path) else { continue };
        let log = crate::java_seen::read_log(&String::from_utf8_lossy(&bytes));
        let mod_of = |f: &str| {
            by_folder
                .get(f)
                .map(|v| v.iter().filter(|(_, now)| !now.skip).map(|(id, now)| (id.clone(), crate::java_seen::version_then(now, log.started))).collect())
                .unwrap_or_default()
        };
        if let Some(old) = learned.java_sessions.iter_mut().find(|s| s.id == log.id && s.in_game.is_none()) {
            old.in_game = Some(log.in_game);
        } else if let Some(s) = crate::java_seen::session_of(&log, &mod_of) {
            crate::java_seen::keep(&mut learned.java_sessions, s);
            n += 1;
        }
        learned.java_files.insert(rel, bytes.len() as u64);
    }
    if backfill {
        // Its log is gone: not known to have got into a save, so it is not counted as one.
        for s in learned.java_sessions.iter_mut() {
            s.in_game.get_or_insert(false);
        }
    }
    learned.java_files.retain(|rel, _| zomboid.join(rel).exists());
    n.max(1) // the files read are kept even when no session had a Java mod
}

const LEARNER_PATIENCE: std::time::Duration = std::time::Duration::from_secs(60);

pub fn learn(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> Result<usize, String> {
    let _one_learner = crate::file_lock::hold_in(zomboid, "learned.lock", LEARNER_PATIENCE)?;
    let mut learned = load(zomboid);
    // Read with an older way of telling errors apart: read again.
    if learned.version < VERSION {
        learned = carry_over(learned);
    }
    let todo = pending(zomboid, &learned);
    let new_crashes = read_new_crashes(zomboid, &mut learned) + read_diary(zomboid, &mut learned) + learn_java(zomboid, catalog, &mut learned);
    if todo.is_empty() {
        if new_crashes > 0 {
            save(zomboid, &learned)?;
        }
        return Ok(0);
    }
    let mods = installed_mods(catalog);
    let installed = |id: &str| mods.get(id).cloned();
    let mut learned_from = 0;
    for (path, server, rel, _) in todo {
        let Ok(bytes) = std::fs::read(&path) else { continue };
        let text = String::from_utf8_lossy(&bytes);
        // Every build is kept: what a game update changed is told from the sessions before it.
        let facts = session_facts(&text, server);
        if !facts.build.is_empty() {
            record(&mut learned, &facts, &installed);
            let id = format!("{}|{}", if server { "server" } else { "client" }, facts.stamp);
            if let Some(s) = learned.sessions.iter_mut().find(|s| s.id == id) {
                s.file = rel.clone();
            }
            learned_from += 1;
        }
        learned.files.insert(rel, bytes.len() as u64);
    }
    // Files gone from disk are forgotten (their sessions stay).
    learned.files.retain(|rel, _| rel.starts_with("hs_err:") || rel.starts_with("diary:") || zomboid.join(rel).exists());
    save(zomboid, &learned)?;
    Ok(learned_from)
}

/// The findings for the mods installed now.
pub fn current_issues(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> Vec<LearnedIssue> {
    issues_from_snapshot(&load(zomboid), catalog)
}

pub(crate) fn issues_from_snapshot(learned: &Learned, catalog: &crate::catalog::ModCatalog) -> Vec<LearnedIssue> {
    let build = catalog.game_version.clone().unwrap_or_default();
    if learned.sessions.is_empty() {
        return vec![];
    }
    let mods = installed_mods(catalog);
    issues(learned, &build, &|id: &str| mods.get(id).map(|m| m.version.clone()))
}

/// The mod index the app is built with already says it: an issue of the same mod, for the
/// installed version, whose log line makes the same kind of card (and names the same file).
pub fn index_says_it(issue: &LearnedIssue, registry: &crate::rules::index::Registry, installed_version: Option<&str>) -> bool {
    let base = |f: &str| f.rsplit(['/', '\\']).next().unwrap_or(f).to_string();
    registry.known_issues().into_iter().filter(|i| crate::rules::index::issue_applies_to_version(i, installed_version)).any(|i| {
        let Some(log) = i.log.as_deref() else {
            return issue.file.is_some() && issue.file.as_deref().map(base) == i.file.as_deref().map(base);
        };
        if line_shape(log) == line_shape(&issue.sample) {
            return true;
        }
        let mut maker = CardMaker::new();
        let mut cards = maker.line(log);
        cards.extend(maker.flush());
        cards.iter().any(|c| c.code == issue.code && (issue.file.is_none() || issue.file.as_deref().map(base) == i.file.as_deref().map(base)))
    })
}

/// How much the PC has learned: sessions, mods and errors counted, and the findings.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LearnedSummary {
    pub sessions: usize,
    pub sessions_on_build: usize,
    pub build: String,
    pub logs_read: usize,
    pub first_session: Option<u64>,
    pub last_session: Option<u64>,
    pub issues: Vec<LearnedIssue>,
}

pub fn summary(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> LearnedSummary {
    let build = catalog.game_version.clone().unwrap_or_default();
    let learned = load(zomboid);
    let mods = installed_mods(catalog);
    LearnedSummary {
        sessions: learned.sessions.len(),
        sessions_on_build: learned.sessions.iter().filter(|s| same_build(&s.build, &build)).count(),
        logs_read: learned.files.len(),
        first_session: learned.sessions.first().map(|s| s.started),
        last_session: learned.sessions.last().map(|s| s.started),
        issues: issues(&learned, &build, &|id: &str| mods.get(id).map(|m| m.version.clone())),
        build,
    }
}

/// The data folders learned from, each into its own file: the Zomboid folder and, once made, the
/// pre-release's (its sessions never count for the stable).
pub fn learned_folders(user_zomboid_dir: &str) -> Vec<PathBuf> {
    let Ok(primary) = crate::zomboid_folder::resolve(user_zomboid_dir) else { return vec![] };
    let pre = crate::game_builds::prerelease_dir(&crate::game_builds::load_config(), &primary);
    let mut out = vec![primary];
    if crate::game_builds::data_dir::is_prepared(&pre) {
        out.push(pre);
    }
    out
}

/// Learns every few minutes in the background: at the start (the logs kept so far) and after each
/// session the game or a server writes.
pub fn learn_in_background() {
    crate::watcher::spawn_watcher("background learner", || loop {
        let paths = crate::vfs::studio_paths();
        if !paths.user_zomboid_dir.is_empty() {
            for zomboid in learned_folders(&paths.user_zomboid_dir) {
                if !has_pending(&zomboid) {
                    continue;
                }
                let started = std::time::Instant::now();
                let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &zomboid.to_string_lossy(), None);
                match learn(&zomboid, &catalog) {
                    Ok(0) => {}
                    Ok(n) => crate::diagnostics::log("INFO", &format!("Learned from {} game session(s) in {} in {:.1}s", n, zomboid.display(), started.elapsed().as_secs_f32())),
                    Err(e) => crate::diagnostics::log("WARN", &format!("Could not keep what this PC learned: {}", e)),
                }
            }
        }
        std::thread::sleep(std::time::Duration::from_secs(180));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const LOG: &str = "[17-11-26 05:47:58.253] LOG  : General      f:0> version=42.22.2 3d39148846 demo\n\
[17-11-26 05:48:00.000] LOG  : Mod          f:0> loading RC_RealisticColdMod.\n\
[17-11-26 05:48:00.001] LOG  : Mod          f:0> loading OtherMod.\n\
[17-11-26 05:49:00.000] ERROR: General      f:3> Lua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare> Exception thrown\n\
\tjava.lang.RuntimeException: No implementation found for function: get at KahluaThread.call(KahluaThread.java:1).\n\
\tLua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare(RC_RoomLogic.lua:439)\n\
[17-11-26 05:49:01.000] LOG  : General      f:3> after\n";

    fn now(name: &str, version: &str) -> ModNow {
        ModNow { version: version.into(), changed: 0, name: name.into(), skip: false }
    }

    fn installed(id: &str) -> Option<ModNow> {
        match id {
            "RC_RealisticColdMod" => Some(now("Realistic Temperature", "2.4.0")),
            "OtherMod" => Some(now("Other", "1.0")),
            _ => None,
        }
    }

    fn session(n: u32, with_error: bool) -> String {
        let text = LOG.replace("17-11-26 05:4", &format!("1{}-11-26 05:4", n));
        if with_error { text } else { text.lines().filter(|l| !l.contains("RuntimeException") && !l.contains("MOD:")).collect::<Vec<_>>().join("\n") }
    }

    /// The game's own naming is learned (on the line, the echo of the frame above, the ERROR over
    /// a known exception); a mod only named a line above a Java exception is not.
    #[test]
    fn only_a_mod_the_game_named_is_learned() {
        let text = "[17-11-26 05:47:58.000] LOG  : General      f:0> version=42.22.2 demo=false\n\
[17-11-26 05:48:00.000] LOG  : Mod          f:0> loading RC_RealisticColdMod.\n\
[17-11-26 05:48:00.000] LOG  : Mod          f:0> loading FancyHandwork.\n\
[17-11-26 05:48:00.000] LOG  : Mod          f:0> loading ComputerMod.\n\
\tLua((MOD:Fancy Handwork B42.20)).FHhandleKeybinds(aFancyHandwork.lua:126)\n\
[17-11-26 05:49:00.000] ERROR: General      f:240> 20)).FHhandleKeybinds> Exception thrown\n\
[17-11-26 05:49:01.000] ERROR: General      f:275597> Lua((MOD:Computer Mod)).pcall> Exception thrown\n\
\tjava.nio.BufferOverflowException at Buffer.nextPutIndex(null:-1).\n\
[17-11-26 05:49:02.000] LOG  : General      f:3> between\n\
\tLua((MOD:Realistic Temperature)).checkpoint(ThermalWork.lua:18)\n\
\tjava.lang.NullPointerException: Cannot invoke \"zombie.iso.IsoGridSquare.getRoom()\" because \"sq\" is null\n\
[17-11-26 05:49:03.000] LOG  : General      f:3> after\n";
        let f = session_facts(text, false);
        let named: Vec<(&str, bool)> = f.cards.iter().map(|c| (c.mod_name.as_deref().unwrap_or(""), crate::sandbox::blame_is_solid(c))).collect();
        assert!(named.contains(&("Fancy Handwork B42.20", true)) && named.contains(&("Computer Mod", true)), "{:?}", named);
        assert!(named.contains(&("Realistic Temperature", false)), "{:?}", named);
        let installed = |id: &str| match id {
            "RC_RealisticColdMod" => Some(now("Realistic Temperature", "2.4.0")),
            "FancyHandwork" => Some(now("Fancy Handwork B42.20", "1")),
            "ComputerMod" => Some(now("Computer Mod", "1")),
            _ => None,
        };
        let mut learned = Learned::default();
        record(&mut learned, &f, &installed);
        let ids: Vec<&str> = learned.errors.iter().map(|e| e.mod_id.as_str()).collect();
        assert!(ids.contains(&"FancyHandwork") && ids.contains(&"ComputerMod") && !ids.contains(&"RC_RealisticColdMod"), "{:?}", ids);
    }

    #[test]
    fn reads_the_build_the_mods_and_the_errors_of_a_session() {
        let f = session_facts(LOG, false);
        assert_eq!(f.build, "42.22.2");
        assert_eq!(f.loaded, vec!["RC_RealisticColdMod", "OtherMod"]);
        assert_eq!(f.stamp, "17-11-26 05:47:58");
        assert_eq!(f.cards.len(), 1);
        assert_eq!(f.cards[0].mod_name.as_deref(), Some("Realistic Temperature"));
        assert_eq!((f.reached.as_str(), f.clean_exit, f.oom), ("", false, false));
        let more = format!("{}[17-11-26 05:50:00.000] LOG  : General      f:0> STATE: exit zombie.gameStates.TermsOfServiceState.
[17-11-26 05:52:00.000] LOG  : General      f:0> game loading took 95 seconds.
[17-11-26 06:00:00.000] LOG  : General      f:9> GameThread exited..
", LOG);
        let f = session_facts(&more, false);
        assert_eq!((f.reached.as_str(), f.clean_exit, f.load_secs), ("game", true, Some(95)));
    }

    #[test]
    fn reads_the_link_s_diary_and_ties_it_to_its_session() {
        let ev = read_diary_text("start\t1000\tSurvivor/My World\t10,20,0\nmark\t1500\tSurvivor/My World\t11,21,0\nmenu\t1900\tSurvivor/My World\t\njunk line\n");
        assert_eq!(ev.len(), 3);
        assert_eq!((ev[1].event.as_str(), ev[1].at, ev[1].place.as_str()), ("mark", 1500, "11,21,0"));
        let mut l = Learned { diary: ev, ..Default::default() };
        l.sessions.push(LearnedSession { kind: "client".into(), started: 990, last_line: 1880, ..Default::default() });
        let (save, menu) = l.diary_of(&l.sessions[0].clone());
        assert_eq!((save.as_str(), menu), ("Survivor/My World", true));
        assert!(l.session_at(1500).is_some());
        assert!(l.session_at(5000).is_none());
    }

    #[test]
    fn a_crash_of_player_2_s_game_is_not_pinned_on_player_1_s_session() {
        let root = std::env::temp_dir().join(format!("pzms-p2crash-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let z = root.join("Zomboid");
        let logs2 = root.join("Zomboid2").join("Logs").join("logs_2026-11-11_21-21");
        std::fs::create_dir_all(&z).unwrap();
        std::fs::create_dir_all(&logs2).unwrap();
        let p2_line = "[11-11-26 21:21:30.000] LOG  : General      f:0> version=42.22.2 demo";
        std::fs::write(logs2.join("2026-11-11_21-21_DebugLog.txt"), format!("{}
", p2_line)).unwrap();
        let p2 = line_time(p2_line).unwrap();
        let p1 = p2 - 40;
        let mut l = Learned::default();
        l.sessions.push(LearnedSession { kind: "client".into(), started: p1, last_line: p1 + 200, ..Default::default() });
        assert_eq!(second_player_starts(&z), vec![p2]);
        l.second_starts = second_player_starts(&z);
        // Only player 2's game ran out of memory, 70 s after it began: not player 1's crash.
        l.crashes.push(JvmCrash { file: "hs_err_pid2.log".into(), at: p2 + 70, elapsed: 70, role: "client".into(), kind: "out_of_memory".into(), ..Default::default() });
        assert!(l.second_players(&l.crashes[0]));
        assert!(l.crash_of(&l.sessions[0].clone()).is_none(), "player 2's crash is not pinned on player 1's session");
        // Player 1's own crash still is its own.
        l.crashes.push(JvmCrash { file: "hs_err_pid1.log".into(), at: p1 + 76, elapsed: 76, role: "client".into(), kind: "fatal".into(), ..Default::default() });
        assert_eq!(l.crash_of(&l.sessions[0].clone()).map(|c| c.file.as_str()), Some("hs_err_pid1.log"));
        // With no Zomboid2 logs nothing changes.
        assert!(!Learned { second_starts: vec![], ..l.clone() }.second_players(&l.crashes[0]));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_log_still_written_is_read_once_then_when_it_stops_growing() {
        let z = std::env::temp_dir().join(format!("pzms-live-log-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(z.join("Logs")).unwrap();
        std::fs::write(z.join("Logs").join("2026-11-17_05-47_DebugLog.txt"), LOG).unwrap();
        let rel = "Logs/2026-11-17_05-47_DebugLog.txt".to_string();
        let mut l = Learned::default();
        assert_eq!(pending(&z, &l).len(), 1, "never read: read now, live or not");
        assert_eq!(java_pending(&z, &l).len(), 1);
        // Read once while the game ran (its mods known), and it grew since.
        l.files.insert(rel.clone(), 10);
        l.java_files.insert(rel.clone(), 10);
        l.sessions.push(LearnedSession { file: rel.clone(), loaded: vec![0], ..Default::default() });
        assert!(pending(&z, &l).is_empty(), "still written: not read again every few minutes");
        assert!(java_pending(&z, &l).is_empty());
        // Read before its mods loaded: read again.
        l.sessions[0].loaded.clear();
        assert_eq!(pending(&z, &l).len(), 1);
        let _ = std::fs::remove_dir_all(&z);
    }

    #[test]
    fn a_game_closed_at_the_logo_did_not_fail_to_start() {
        let s = LearnedSession { kind: "client".into(), started: 1000, last_line: 1400, loaded: (0..20).collect(), ..Default::default() };
        assert!(s.failed_to_start(10_000), "a full list cut off before the menu after minutes");
        let test = LearnedSession { loaded: vec![0, 1], ..s.clone() };
        assert!(test.aborted() && !test.failed_to_start(10_000), "a test launch of two mods closed early");
        assert!(LearnedSession { fatal: true, ..test.clone() }.failed_to_start(10_000), "a fatal error is no test closed early");
        assert!(!LearnedSession { last_line: 1030, ..s.clone() }.failed_to_start(10_000), "closed within a minute");
        assert!(!LearnedSession { clean_exit: true, ..s.clone() }.failed_to_start(10_000), "closed in order at the logo");
        assert!(LearnedSession { clean_exit: true, oom: true, ..s.clone() }.failed_to_start(10_000));
        assert!(LearnedSession { clean_exit: true, errors: vec![0], ..s.clone() }.failed_to_start(10_000), "a mod's error came first");
        assert!(!s.failed_to_start(1100), "still running");
    }

    #[test]
    fn an_error_seen_now_and_then_needs_more_clean_sessions_to_close() {
        assert_eq!(clean_needed(5, 5, 5), 5, "always there: five clean ones");
        assert_eq!(clean_needed(6, 16, 5), 8);
        let has = |p: &str| p.chars().map(|c| c == 'X').collect::<Vec<_>>();
        assert!(!gone_by_rate(&has("......X.XXX.X..X....."), 5), "seen 6 of 16: five clean prove little");
        assert!(gone_by_rate(&has("......X.XXX.X..X............"), 5));
        assert!(gone_by_rate(&has("XXXX....."), 5));
    }

    #[test]
    fn a_fatal_error_naming_no_mod_is_learned() {
        let text = "[16-11-26 03:43:00.000] LOG  : General      f:0> version=42.22.2 x.\n\
                    [16-11-26 03:43:01.000] ERROR: General      f:0 at GameWindow.uncaughtException > Unhandled java.lang.NoClassDefFoundError thrown by thread MainThread.\n\
                    \tjava.lang.NoClassDefFoundError: viewpoint/core/Frame at Class.getDeclaredMethods0 (Native Method).\n";
        let facts = session_facts(text, false);
        assert_eq!(facts.fatal.as_deref(), Some("java.lang.NoClassDefFoundError: viewpoint/core/Frame"));
        let mut l = Learned::default();
        record(&mut l, &facts, &|_| None);
        assert!(l.sessions[0].fatal && l.sessions[0].failed_to_start(u64::MAX));
        assert_eq!((l.errors[0].mod_id.as_str(), l.errors[0].code.as_str()), (NO_MOD, "fatal_no_mod"));
    }

    #[test]
    fn reads_java_s_crash_reports() {
        let oom = "#\n# There is insufficient memory for the Java Runtime Environment to continue.\n# Native memory allocation (malloc) failed\n#\nCommand Line: -Xmx6144m -cachedir=C:\\Users\\x\\Zomboid2\nTime: Mon Nov 16 00:34:40 2026 Argentina Standard Time elapsed time: 468.286953 seconds (0d 0h 7m 48s)\njava_command: zombie.network.GameServer -servername myserver\n";
        let c = read_jvm_crash("hs_err_pid7340.log", oom).unwrap();
        assert_eq!((c.kind.as_str(), c.role.as_str(), c.elapsed, c.second_player), ("out_of_memory", "server", 468, true));
        assert!(c.at > 0);
        let fatal = "#\n# A fatal error has been detected by the Java Runtime Environment:\n#\n#  EXCEPTION_ACCESS_VIOLATION (0xc0000005) at pc=0x00007ffd06337cf2, pid=26564, tid=740\n#\n# Problematic frame:\n# C  [ZNetJNI64.dll+0x17cf2]\n#\nTime: Thu Oct 22 17:35:49 2026 Argentina Standard Time elapsed time: 1006.283305 seconds\njava_command: <unknown>\n";
        let c = read_jvm_crash("hs_err_pid26564.log", fatal).unwrap();
        assert_eq!((c.kind.as_str(), c.reason.as_str(), c.frame.as_str(), c.role.as_str()), ("fatal", "EXCEPTION_ACCESS_VIOLATION", "ZNetJNI64.dll", "client"));
        // a session that began when the process did is the crash's
        let mut l = Learned::default();
        l.crashes.push(c.clone());
        let s = LearnedSession { kind: "client".into(), started: c.at - 1006 + 20, last_line: c.at - 5, ..Default::default() };
        assert!(l.crash_of(&s).is_some());
        let other = LearnedSession { kind: "server".into(), ..s.clone() };
        assert!(l.crash_of(&other).is_none());
    }

    #[test]
    fn three_sessions_make_a_finding_and_five_without_close_it() {
        let mut l = Learned::default();
        for n in 0..2 {
            record(&mut l, &session_facts(&session(n, true), false), &installed);
        }
        let v = |id: &str| installed(id).map(|m| m.version);
        assert!(issues(&l, "42.22.2", &v).is_empty(), "two sessions are not enough");
        record(&mut l, &session_facts(&session(2, true), false), &installed);
        let found = issues(&l, "42.22.2", &v);
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].seen, found[0].on, found[0].closed), (3, 3, false));
        assert_eq!(found[0].mod_id, "RC_RealisticColdMod");
        // the same session read again (archived) is not counted twice
        record(&mut l, &session_facts(&session(2, true), false), &installed);
        assert_eq!(issues(&l, "42.22.2", &v)[0].seen, 3);
        // another build says nothing
        assert!(issues(&l, "42.21", &v).is_empty());
        assert_eq!(issues(&l, "42.22", &v).len(), 1, "the catalog says 42.22 for 42.22.2");
        for n in 3..8 {
            record(&mut l, &session_facts(&session(n, false), false), &installed);
        }
        let found = issues(&l, "42.22.2", &v);
        assert_eq!((found[0].seen, found[0].on, found[0].closed), (3, 8, true));
    }

    /// A session of LOG with its stamp moved by `n` minutes, how far it got and its kind.
    fn session_as(n: u32, with_error: bool, reached: &str, server: bool) -> SessionFacts {
        let mut f = session_facts(&session(0, with_error), server);
        f.stamp = format!("{}|{}", f.stamp, n);
        f.started += n as u64 * 60;
        f.reached = reached.to_string();
        f
    }

    #[test]
    fn servers_and_menu_only_sessions_do_not_close_an_error_seen_in_game() {
        let mut l = Learned::default();
        for n in 0..3 {
            record(&mut l, &session_as(n, true, "game", false), &installed);
        }
        let v = |id: &str| installed(id).map(|m| m.version);
        // a game's error: the server's log of the same mod never shows it
        for n in 3..9 {
            record(&mut l, &session_as(n, false, "started", true), &installed);
            record(&mut l, &session_as(n + 10, false, "menu", false), &installed);
        }
        let found = issues(&l, "42.22.2", &v);
        assert_eq!((found[0].seen, found[0].closed), (3, false), "{:?}", found[0]);
        for n in 20..25 {
            record(&mut l, &session_as(n, false, "game", false), &installed);
        }
        assert!(issues(&l, "42.22.2", &v)[0].closed);
    }

    fn version_of(l: &Learned, session_id: &str, mod_id: &str) -> Option<String> {
        let s = l.sessions.iter().find(|s| s.id == session_id)?;
        s.mods.iter().filter_map(|i| l.mods.get(*i as usize)).find(|(m, _)| m == mod_id).map(|(_, v)| v.clone())
    }

    /// The mod as Steam left it after an update made after the session ran.
    fn updated_since(id: &str) -> Option<ModNow> {
        installed(id).map(|mut m| {
            if id == "RC_RealisticColdMod" {
                m.version = "2.5.0".into();
                m.changed = u64::MAX;
            }
            m
        })
    }

    #[test]
    fn reading_a_moved_log_again_keeps_the_version_the_session_ran() {
        let mut l = Learned::default();
        let facts = session_facts(LOG, false);
        let id = "client|17-11-26 05:47:58";
        // read while the game ran (the app was open), then moved into logs_<date> and read again
        // after Steam updated the mod
        record(&mut l, &facts, &installed);
        record(&mut l, &facts, &updated_since);
        assert_eq!(l.sessions.len(), 1);
        assert_eq!(version_of(&l, id, "RC_RealisticColdMod").as_deref(), Some("2.4.0"));
        // its error stays with the version that gave it
        assert!(l.errors.iter().all(|e| e.version == "2.4.0"), "{:?}", l.errors);
        assert_eq!(issues(&l, "42.22", &|id: &str| installed(id).map(|m| m.version)).len(), 0, "one session is no finding");
        // first read after the update: not known, and a third read does not make it up
        let mut l = Learned::default();
        record(&mut l, &facts, &updated_since);
        record(&mut l, &facts, &updated_since);
        assert_eq!(version_of(&l, id, "RC_RealisticColdMod").as_deref(), Some(UNKNOWN));
        // a mod not updated since takes what is installed
        assert_eq!(version_of(&l, id, "OtherMod").as_deref(), Some("1.0"));
    }

    #[test]
    fn a_format_change_keeps_the_diary_the_crashes_and_the_versions() {
        let mut old = Learned { version: VERSION - 1, ..Default::default() };
        record(&mut old, &session_facts(LOG, false), &installed);
        old.diary = read_diary_text("start\t1000\tSurvivor/W\t1,2,0\nmark\t1500\tSurvivor/W\t1,2,0\n");
        old.crashes.push(JvmCrash { file: "hs_err_pid1.log".into(), at: 5, kind: "fatal".into(), role: "client".into(), ..Default::default() });
        old.files.insert("Logs/x_DebugLog.txt".into(), 10);
        // a session of a format before that one, never read again since: still kept
        old.kept_versions.insert("client|01-01-26 00:00:00".into(), BTreeMap::from([("Gone".to_string(), "3".to_string())]));
        let mut l = carry_over(old);
        assert_eq!(l.version, VERSION);
        assert!(l.sessions.is_empty() && l.errors.is_empty() && l.files.is_empty(), "read again from the logs");
        assert_eq!((l.diary.len(), l.crashes.len()), (2, 1));
        let id = "client|17-11-26 05:47:58";
        assert_eq!(l.kept_versions[id]["RC_RealisticColdMod"], "2.4.0");
        assert!(l.kept_versions.contains_key("client|01-01-26 00:00:00"));
        // the log read again after the mod was updated keeps the version it ran
        record(&mut l, &session_facts(LOG, false), &updated_since);
        assert_eq!(version_of(&l, id, "RC_RealisticColdMod").as_deref(), Some("2.4.0"));
        assert!(!l.kept_versions.contains_key(id), "carried by the session from then on");
        // what is kept survives a save and a load
        let back: Learned = serde_json::from_str(&serde_json::to_string(&l).unwrap()).unwrap();
        assert_eq!(back.kept_versions, l.kept_versions);
        // a file with nothing kept writes no field
        assert!(!serde_json::to_string(&Learned::default()).unwrap().contains("kept_versions"));
    }

    /// A `-debug` session repeats the stack after `DEBUG-MODE STACK TRACE:.`, its first frame on an
    /// ERROR line of its own: one error learned, at the failing line (it was learned twice, the
    /// second at the caller's line 521: PZModStudio_Learned.json errors 25 and 28).
    #[test]
    fn a_debug_mode_error_is_learned_once() {
        let debug = LOG.replace(
            "[17-11-26 05:49:01.000] LOG  : General      f:3> after\n",
            "\tLua((MOD:Realistic Temperature)).edgeIsPassable(RC_RoomLogic.lua:521)\n\
[17-11-26 05:49:00.500] ERROR: General      f:3 at KahluaThread.flushErrorMessage      > dumping Lua stack trace\n\
STACK TRACE\n\
\tLua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare(RC_RoomLogic.lua:439)\n\
\tLua((MOD:Realistic Temperature)).edgeIsPassable(RC_RoomLogic.lua:521).\n\
[17-11-26 05:49:00.501] ERROR: Lua          f:3> DEBUG-MODE STACK TRACE:.\n\
[17-11-26 05:49:00.502] ERROR: Lua          f:3> \tLua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare(RC_RoomLogic.lua:439)\n\
\tLua((MOD:Realistic Temperature)).edgeIsPassable(RC_RoomLogic.lua:521)\n\
[17-11-26 05:49:01.000] LOG  : General      f:3> after\n",
        );
        assert!(debug.contains("DEBUG-MODE"));
        let facts = session_facts(&debug, false);
        assert_eq!(facts.cards.len(), 1, "{:?}", facts.cards.iter().map(|c| &c.raw_error).collect::<Vec<_>>());
        let mut l = Learned::default();
        record(&mut l, &facts, &installed);
        assert_eq!(l.errors.len(), 1, "{:?}", l.errors);
        assert_eq!((l.errors[0].file.as_deref(), l.errors[0].line), (Some("RC_RoomLogic.lua"), Some(439)));
        // The same as a session without -debug.
        let mut plain = Learned::default();
        record(&mut plain, &session_facts(LOG, false), &installed);
        assert_eq!(plain.errors.iter().map(|e| &e.key).collect::<Vec<_>>(), l.errors.iter().map(|e| &e.key).collect::<Vec<_>>());
    }

    #[test]
    fn an_update_starts_the_count_again() {
        let mut l = Learned::default();
        for n in 0..3 {
            record(&mut l, &session_facts(&session(n, true), false), &installed);
        }
        let newer = |id: &str| if id == "RC_RealisticColdMod" { Some("2.5.0".to_string()) } else { installed(id).map(|m| m.version) };
        assert!(issues(&l, "42.22.2", &newer).is_empty());
    }

    #[test]
    fn a_session_before_the_mod_changed_and_the_studio_s_own_mods_are_left_out() {
        let mut l = Learned::default();
        let later = |id: &str| installed(id).map(|mut m| {
            m.changed = u64::MAX;
            m
        });
        record(&mut l, &session_facts(LOG, false), &later);
        // kept with the version unknown: history, never a finding
        assert!(l.errors.iter().all(|e| e.version == UNKNOWN));
        assert!(issues(&l, "42.22", &|id: &str| installed(id).map(|m| m.version)).is_empty());
        let mut l = Learned::default();
        let own = |id: &str| installed(id).map(|mut m| {
            m.skip = true;
            m
        });
        record(&mut l, &session_facts(LOG, false), &own);
        assert!(l.errors.is_empty());
    }
}

#[cfg(test)]
mod on_this_pc {
    /// `cargo test --lib learned::on_this_pc -- --ignored --nocapture`: learns from this PC's logs
    /// (writing its PZModStudio_Learned.json, as the app does) and prints the findings.
    #[test]
    #[ignore]
    fn learn_from_this_pc() {
        let paths = crate::vfs::auto_detect_paths();
        let zomboid = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).unwrap();
        let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
        let t = std::time::Instant::now();
        let n = super::learn(&zomboid, &catalog).unwrap();
        println!("learned from {} sessions in {:?}; build {:?}", n, t.elapsed(), catalog.game_version);
        let s = super::summary(&zomboid, &catalog);
        println!("sessions {} on build {} logs {}", s.sessions, s.sessions_on_build, s.logs_read);
        for i in s.issues {
            println!("{:>3}/{:<3} {} {} [{}] {} {:?}:{:?} | {}", i.seen, i.on, if i.closed { "CLOSED" } else { "open  " }, i.mod_id, i.version, i.title, i.file, i.line, i.sample.chars().take(120).collect::<String>());
        }
    }
}

#[cfg(test)]
mod frame_cause_tests {
    #[test]
    fn libraries_are_said_by_what_they_are() {
        use super::frame_cause;
        assert_eq!(frame_cause("nvoglv64.dll"), "graphics_nvidia");
        assert_eq!(frame_cause("atio6axx.dll"), "graphics_amd");
        assert_eq!(frame_cause("ig9icd64.dll"), "graphics_intel");
        assert_eq!(frame_cause("igxelpicd64.dll"), "graphics_intel");
        assert_eq!(frame_cause("lwjgl_opengl.dll"), "window_opengl");
        assert_eq!(frame_cause("fmod.dll"), "audio");
        assert_eq!(frame_cause("ZNetJNI64.dll"), "network");
        assert_eq!(frame_cause("zbNative.dll"), "zombiebuddy");
        assert_eq!(frame_cause("jvm.dll"), "java");
        assert_eq!(frame_cause("something.dll"), "");
    }
}

#[cfg(test)]
mod folder_tests {
    use super::*;
    use std::fs;

    fn session(day: u32, build: &str, with_error: bool) -> String {
        let mut s = format!(
            "[1{d}-11-27 05:47:58.253] LOG  : General      f:0> version={b} 3d39148846 demo\n[1{d}-11-27 05:48:00.000] LOG  : Mod          f:0> loading RC_RealisticColdMod.\n",
            d = day,
            b = build
        );
        if with_error {
            s.push_str(&format!("[1{}-11-27 05:49:00.000] ERROR: General      f:3> Lua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare> Exception thrown\n\tjava.lang.RuntimeException: No implementation found for function: get at KahluaThread.call(KahluaThread.java:1).\n\tLua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare(RC_RoomLogic.lua:439)\n", day));
        }
        s.push_str(&format!("[1{}-11-27 05:49:01.000] LOG  : General      f:3> after\n", day));
        s
    }

    fn folder(root: &Path, build: &str, with_error: bool) {
        let info = root.join("mods/RC/42");
        fs::create_dir_all(&info).unwrap();
        fs::write(info.join("mod.info"), "id=RC_RealisticColdMod\nname=Realistic Temperature\nmodversion=2.4.0\n").unwrap();
        fs::create_dir_all(root.join("Logs")).unwrap();
        for day in 1..=3 {
            fs::write(root.join("Logs").join(format!("1{}-11-26_05-47-58_DebugLog.txt", day)), session(day, build, with_error)).unwrap();
        }
    }

    #[test]
    fn the_pre_release_folder_learns_into_its_own_file_and_never_into_the_stables() {
        let _home = crate::zomboid_folder::empty_test_home();
        let t = std::env::temp_dir().join(format!("pzms_learned_folders_{}", std::process::id()));
        let _ = fs::remove_dir_all(&t);
        let (z, pre) = (t.join("Zomboid"), t.join("Zomboid_prerelease"));
        folder(&z, "42.22.2", false);
        folder(&pre, "42.23.0", true);
        let ws = t.join("ws").to_string_lossy().to_string();
        let stable_cat = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), Some(42_022));
        let pre_cat = crate::catalog::build_catalog(&ws, &pre.to_string_lossy(), Some(42_023));
        learn(&z, &stable_cat).unwrap();
        learn(&pre, &pre_cat).unwrap();
        assert!(path_in(&z).is_file() && path_in(&pre).is_file());
        let on_pre = current_issues(&pre, &pre_cat);
        assert_eq!(on_pre.len(), 1, "{:?}", on_pre);
        assert_eq!(on_pre[0].build, "42.23");
        assert!(current_issues(&z, &stable_cat).is_empty());
        assert!(load(&z).sessions.iter().all(|s| s.build.starts_with("42.22")));
        let _ = fs::remove_dir_all(&t);
    }

    const RACE_ROUNDS: usize = 15;

    #[test]
    #[ignore]
    fn child_writes_logs_and_learns() {
        let Some(z) = crate::file_lock::race::dir() else { return };
        let _home = crate::zomboid_folder::empty_test_home();
        let catalog = crate::catalog::build_catalog(&z.join("ws").to_string_lossy(), &z.to_string_lossy(), Some(42_022));
        crate::file_lock::race::wait_for_go(&z);
        let mut learned_from = 0;
        for round in 0..RACE_ROUNDS {
            fs::write(z.join("Logs").join(format!("P{}_{}_DebugLog.txt", std::process::id(), round)), session(1, "42.22.2", false)).unwrap();
            learned_from += learn(&z, &catalog).unwrap();
        }
        fs::write(z.join(format!("learned-{}.txt", std::process::id())), learned_from.to_string()).unwrap();
    }

    #[test]
    fn two_processes_learning_read_each_log_once_and_lose_none() {
        let t = std::env::temp_dir().join(format!("pzms_learned_procs_{}", std::process::id()));
        let _ = fs::remove_dir_all(&t);
        fs::create_dir_all(t.join("Logs")).unwrap();
        crate::file_lock::race::in_processes("rules::learned::folder_tests::child_writes_logs_and_learns", &t, 2);
        let mut total = 0;
        for e in fs::read_dir(&t).unwrap().flatten() {
            if e.file_name().to_string_lossy().starts_with("learned-") {
                total += fs::read_to_string(e.path()).unwrap().parse::<usize>().unwrap();
            }
        }
        let files = load(&t).files;
        let logs = files.keys().filter(|k| k.ends_with("_DebugLog.txt")).count();
        assert_eq!((total, logs), (2 * RACE_ROUNDS, 2 * RACE_ROUNDS), "{:?}", files.keys().collect::<Vec<_>>());
        let _ = fs::remove_dir_all(&t);
    }
}
