//! The Studio's "brain": what it can tell from the sessions this PC learned (`rules::learned`).
//!
//! The learner keeps facts: which mods each session loaded and in which order, how far it got,
//! how it ended, what loading took, and the errors the game blamed on each mod. This module puts
//! them side by side:
//!
//! - **What changed**: when an error began, the last session with the mod on that went without it
//!   and what was different in the first one with it (a mod added, removed or updated, its place
//!   in the order, the game's build).
//! - **Fixes remembered**: each fix Diagnostics applies is noted (`PZModStudio_BrainFixes.json`)
//!   and the sessions after it say whether the mod's error stopped.
//! - **Before playing**: the last sessions with (nearly) the list about to be played; when they
//!   failed to start or ran out of memory, what is different from the last one that worked.
//! - **A mod's history**, **loading that got slower**, and **a game update** that made several
//!   mods fail the same week.
//!
//! Everything said comes with the sessions it was read from; nothing is guessed and nothing is sent.

use crate::studio_home::StudioJoin;
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::learned::{self, Learned, LearnedSession, UNKNOWN};

const FIXES_FILE: &str = "PZModStudio_BrainFixes.json";
/// How alike two lists of mods must be to count as "the same list" (shared / all).
const SAME_LIST: f32 = 0.85;
/// Mods named in a list of changes before "and N more".
const NAMED: usize = 6;
const FIX_LEAST: usize = 3;
const FIRST_ON_BUILD: usize = 5;
const SAME_PROFILE: f32 = 0.5;

pub use super::stats::Replay;
pub use super::suspects::{replay, suspects, Suspect};

pub fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// One difference between two sessions (or a session and the list about to be played).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Change {
    /// "build", "added", "removed", "updated", "moved".
    pub kind: String,
    #[serde(default)]
    pub mod_id: String,
    /// build: from / to; moved: positions; updated: versions when known.
    #[serde(default)]
    pub from: String,
    #[serde(default)]
    pub to: String,
}

/// What was different when something began.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct Onset {
    /// The first session with it.
    pub first_bad: u64,
    /// The last session before it that went without it (with the mod on, for a mod's error).
    pub last_good: Option<u64>,
    pub changes: Vec<Change>,
    /// Changes left out of `changes` (more than [`NAMED`] of one kind).
    pub more: u32,
    #[serde(default)]
    pub other_list: bool,
}

/// What the Studio knows of the mods now: version and when its files last changed.
pub struct ModsNow {
    pub version: BTreeMap<String, String>,
    pub changed: BTreeMap<String, u64>,
    /// Mod id -> the mods its mod.info requires.
    pub requires: BTreeMap<String, Vec<String>>,
}

impl ModsNow {
    /// How close `other` is to `focus`: 0 the mod itself, 1 one requires the other, 2 any other.
    fn closeness(&self, focus: Option<&str>, other: &str) -> u8 {
        let Some(f) = focus else { return 2 };
        if f == other {
            return 0;
        }
        let needs = |a: &str, b: &str| self.requires.get(a).is_some_and(|r| r.iter().any(|x| x == b));
        if needs(f, other) || needs(other, f) {
            1
        } else {
            2
        }
    }
}

impl ModsNow {
    pub fn of(catalog: &crate::catalog::ModCatalog) -> ModsNow {
        let all = learned::installed_mods(catalog);
        ModsNow {
            version: all.iter().map(|(k, v)| (k.clone(), v.version.clone())).collect(),
            changed: all.iter().map(|(k, v)| (k.clone(), v.changed)).collect(),
            requires: catalog
                .mods
                .iter()
                .filter(|m| m.shadowed_by.is_none())
                .map(|m| (m.id.clone(), m.info.require.iter().map(|r| r.trim().trim_start_matches('\\').to_string()).collect()))
                .collect(),
        }
    }
}

/// The mods a session loaded, in order, the Studio's own left out.
pub(crate) fn loaded_ids<'a>(l: &'a Learned, s: &LearnedSession) -> Vec<&'a str> {
    s.loaded.iter().filter_map(|i| l.ids.get(*i as usize).map(String::as_str)).filter(|m| !crate::security::is_studio_mod(m)).collect()
}

pub fn same_list_logs(l: &Learned, active: &[String], most: usize) -> Vec<String> {
    let want: BTreeSet<&str> = active.iter().map(String::as_str).filter(|m| !crate::security::is_studio_mod(m)).collect();
    if want.is_empty() {
        return Vec::new();
    }
    let mut clients: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.kind == "client" && !s.file.is_empty()).collect();
    clients.sort_by(|a, b| b.started.cmp(&a.started));
    let mut seen: BTreeSet<&str> = BTreeSet::new();
    clients
        .into_iter()
        .filter(|s| seen.insert(s.file.as_str()))
        .filter(|s| likeness(&want, &list_of(l, s)) >= SAME_LIST)
        .take(most)
        .map(|s| s.file.clone())
        .collect()
}

fn list_of<'a>(l: &'a Learned, s: &LearnedSession) -> BTreeSet<&'a str> {
    loaded_ids(l, s).into_iter().collect()
}

/// The version of a mod a session recorded, when known.
fn version_in(l: &Learned, s: &LearnedSession, mod_id: &str) -> Option<String> {
    s.mods
        .iter()
        .filter_map(|i| l.mods.get(*i as usize))
        .find(|(m, v)| m == mod_id && v != UNKNOWN)
        .map(|(_, v)| v.clone())
}

/// The differences from `before` to `after` (ids in load order), `focus` first.
fn diff_lists(
    before: &[&str],
    after: &[&str],
    focus: Option<&str>,
    updated: &dyn Fn(&str) -> Option<(String, String)>,
    close: &dyn Fn(&str) -> u8,
) -> (Vec<Change>, u32) {
    let b: BTreeSet<&str> = before.iter().copied().collect();
    let a: BTreeSet<&str> = after.iter().copied().collect();
    let mut out = Vec::new();
    let mut more = 0u32;
    let take = |kind: &str, ids: Vec<&str>, out: &mut Vec<Change>, more: &mut u32| {
        let mut ids = ids;
        // the mod the question is about first, then the mods it requires or that require it
        ids.sort_by_key(|m| close(m));
        for (n, m) in ids.iter().enumerate() {
            if n < NAMED {
                out.push(Change { kind: kind.to_string(), mod_id: m.to_string(), from: String::new(), to: String::new() });
            } else {
                *more += 1;
            }
        }
    };
    let mut updated_list: Vec<(String, (String, String))> = Vec::new();
    for m in after.iter().filter(|m| b.contains(*m)) {
        if let Some(v) = updated(m) {
            updated_list.push((m.to_string(), v));
        }
    }
    updated_list.sort_by_key(|(m, _)| close(m));
    for (n, (m, (from, to))) in updated_list.into_iter().enumerate() {
        if n < NAMED {
            out.push(Change { kind: "updated".into(), mod_id: m, from, to });
        } else {
            more += 1;
        }
    }
    take("added", after.iter().copied().filter(|m| !b.contains(m)).collect(), &mut out, &mut more);
    take("removed", before.iter().copied().filter(|m| !a.contains(m)).collect(), &mut out, &mut more);
    // the focus mod's place among the mods both had on
    if let Some(f) = focus {
        let common_b: Vec<&str> = before.iter().copied().filter(|m| a.contains(m)).collect();
        let common_a: Vec<&str> = after.iter().copied().filter(|m| b.contains(m)).collect();
        if let (Some(pb), Some(pa)) = (common_b.iter().position(|m| *m == f), common_a.iter().position(|m| *m == f)) {
            if pb != pa {
                out.push(Change { kind: "moved".into(), mod_id: f.to_string(), from: (pb + 1).to_string(), to: (pa + 1).to_string() });
            }
        }
    }
    (out, more)
}

/// The differences between two sessions.
pub fn changes_between(l: &Learned, good: &LearnedSession, bad: &LearnedSession, focus: Option<&str>, now: &ModsNow) -> (Vec<Change>, u32) {
    let before = loaded_ids(l, good);
    let after = loaded_ids(l, bad);
    let updated = |m: &str| -> Option<(String, String)> {
        let (vb, va) = (version_in(l, good, m), version_in(l, bad, m));
        if let (Some(vb), Some(va)) = (&vb, &va) {
            if vb != va {
                return Some((vb.clone(), va.clone()));
            }
        }
        // its files changed between the two sessions (the Workshop updated it)
        let changed = now.changed.get(m).copied().unwrap_or(0);
        (changed > good.started && changed <= bad.started).then(|| (vb.unwrap_or_default(), va.unwrap_or_default()))
    };
    let close = |m: &str| now.closeness(focus, m);
    let (mut changes, more) = diff_lists(&before, &after, focus, &updated, &close);
    if !good.build.is_empty() && good.build != bad.build {
        changes.insert(0, Change { kind: "build".into(), mod_id: String::new(), from: good.build.clone(), to: bad.build.clone() });
    }
    (changes, more)
}

/// Whether a session has an error of `mod_id` (any version) with this key (any key when None).
fn has_error(l: &Learned, s: &LearnedSession, mod_id: &str, key: Option<&str>) -> bool {
    s.errors.iter().filter_map(|i| l.errors.get(*i as usize)).any(|e| e.mod_id == mod_id && key.is_none_or(|k| e.key == k))
}

pub(crate) fn mod_on(l: &Learned, s: &LearnedSession, mod_id: &str) -> bool {
    s.loaded.iter().any(|i| l.ids.get(*i as usize).is_some_and(|m| m == mod_id))
}

/// When a mod's error began and what changed then.
pub fn error_onset(l: &Learned, mod_id: &str, key: &str, now: &ModsNow) -> Option<Onset> {
    let with_mod: Vec<&LearnedSession> = l.sessions.iter().filter(|s| mod_on(l, s, mod_id)).collect();
    let first_bad_at = with_mod.iter().position(|s| has_error(l, s, mod_id, Some(key)))?;
    let first_bad = with_mod[first_bad_at];
    // The last session that could have shown it (got as far as the one that did) and went without
    // it; one with nearly the same list first, so the differences are the ones that matter.
    let shows = learned::ShowsIn::of([first_bad]);
    let bad_list = list_of(l, first_bad);
    let earlier: Vec<&&LearnedSession> = with_mod[..first_bad_at].iter().filter(|s| learned::could_show(shows.as_ref(), s)).collect();
    let same_build = |s: &&&LearnedSession| learned::same_build(&s.build, &first_bad.build);
    let similar = |s: &&&LearnedSession| likeness(&list_of(l, s), &bad_list) >= SAME_LIST;
    let same_profile = |s: &&&LearnedSession| likeness(&list_of(l, s), &bad_list) >= SAME_PROFILE;
    let last_good = earlier
        .iter()
        .rev()
        .find(|s| same_build(s) && similar(s))
        .or_else(|| earlier.iter().rev().find(|s| similar(s)))
        .or_else(|| earlier.iter().rev().find(|s| same_build(s) && same_profile(s)))
        .or_else(|| earlier.iter().rev().find(|s| same_profile(s)))
        .map(|s| **s);
    let Some(good) = last_good else {
        let other_list = !earlier.is_empty();
        return Some(Onset { first_bad: first_bad.started, last_good: None, changes: vec![], more: 0, other_list });
    };
    let (changes, more) = changes_between(l, good, first_bad, Some(mod_id), now);
    Some(Onset { first_bad: first_bad.started, last_good: Some(good.started), changes, more, other_list: false })
}

// ---------------------------------------------------------------------------------------------
// Fixes remembered
// ---------------------------------------------------------------------------------------------

/// A fix Diagnostics applied.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FixRecord {
    /// Unix seconds.
    pub at: u64,
    pub mod_id: String,
    /// The fix's action (disable_mod, make_compatible_copy, enable_shim_patch, move_before...).
    pub action: String,
    /// The finding's code it was applied for.
    #[serde(default)]
    pub code: String,
    /// The learned error it was for, when it was one.
    #[serde(default)]
    pub key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FixOutcome {
    pub fix: FixRecord,
    /// Sessions with the mod on before the fix (the last ten) and how many had its error.
    pub before: u32,
    pub before_bad: u32,
    /// Sessions with the mod on after the fix and how many had its error.
    pub after: u32,
    pub after_bad: u32,
    /// "waiting" (fewer than 2 sessions since), "worked", "not_worked", "mod_off" (switched off and
    /// not played since), "no_errors_before" (nothing to compare).
    pub verdict: String,
}

fn fixes_path(zomboid: &Path) -> std::path::PathBuf {
    zomboid.studio(FIXES_FILE)
}

pub fn load_fixes(zomboid: &Path) -> Vec<FixRecord> {
    std::fs::read_to_string(fixes_path(zomboid)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

/// The same fix (mod, action, finding) noted again within this many seconds is one fix.
const SAME_FIX_SECS: u64 = 600;

/// Adds a fix to the list, or, when the same fix (mod, action, code) was noted in the last
/// [`SAME_FIX_SECS`], moves that one to now: pressing it again is one fix, not several.
fn add_fix(all: &mut Vec<FixRecord>, fix: FixRecord) {
    let same = all.iter().rposition(|f| f.mod_id == fix.mod_id && f.action == fix.action && f.code == fix.code && fix.at.saturating_sub(f.at) <= SAME_FIX_SECS && f.at <= fix.at);
    match same {
        Some(i) => {
            let mut f = all.remove(i);
            f.at = fix.at;
            if fix.key.is_some() {
                f.key = fix.key;
            }
            all.push(f);
        }
        None => all.push(fix),
    }
}

pub fn note_fix(zomboid: &Path, mod_id: &str, action: &str, code: &str, key: Option<&str>) -> Result<(), String> {
    let _held = crate::file_lock::hold_store(zomboid, "brain_fixes.lock")?;
    let mut all = load_fixes(zomboid);
    add_fix(&mut all, FixRecord { at: now_secs(), mod_id: mod_id.to_string(), action: action.to_string(), code: code.to_string(), key: key.map(str::to_string) });
    if all.len() > 300 {
        let drop = all.len() - 300;
        all.drain(..drop);
    }
    // A file held or broken when read was read as empty: never written over with that.
    crate::load_order::ini_parser::guard_overwrite::<Vec<FixRecord>>(&fixes_path(zomboid))?;
    crate::load_order::ini_parser::atomic_write(fixes_path(zomboid), serde_json::to_string_pretty(&all).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

pub fn fix_outcome(l: &Learned, fix: &FixRecord) -> FixOutcome {
    let key = fix.key.as_deref();
    let bad = |s: &LearnedSession| has_error(l, s, &fix.mod_id, key);
    // Only sessions that could have shown the error count: a server or a menu-only restart after a
    // fix for an error seen with a save loaded says nothing of whether it worked.
    let shows = learned::ShowsIn::of(l.sessions.iter().filter(|s| mod_on(l, s, &fix.mod_id) && bad(s)));
    let with_mod = |s: &&LearnedSession| mod_on(l, s, &fix.mod_id) && learned::could_show(shows.as_ref(), s);
    let before: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.started < fix.at).filter(with_mod).collect();
    let before: Vec<&LearnedSession> = before.into_iter().rev().take(10).collect();
    let after: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.started >= fix.at).filter(with_mod).collect();
    let before_bad = before.iter().filter(|s| bad(s)).count() as u32;
    let after_bad = after.iter().filter(|s| bad(s)).count() as u32;
    let enough = learned::clean_needed(before_bad as usize, before.len(), FIX_LEAST);
    let verdict = if after.is_empty() && fix.action == "disable_mod" {
        "mod_off"
    } else if after.len() < FIX_LEAST {
        "waiting"
    } else if before_bad == 0 {
        "no_errors_before"
    } else if after_bad > 0 {
        "not_worked"
    } else if after.len() >= enough {
        "worked"
    } else {
        "waiting"
    };
    FixOutcome { fix: fix.clone(), before: before.len() as u32, before_bad, after: after.len() as u32, after_bad, verdict: verdict.to_string() }
}

// ---------------------------------------------------------------------------------------------
// Before playing
// ---------------------------------------------------------------------------------------------

fn likeness(a: &BTreeSet<&str>, b: &BTreeSet<&str>) -> f32 {
    let union = a.union(b).count();
    if union == 0 {
        return 1.0;
    }
    a.intersection(b).count() as f32 / union as f32
}

/// The warning shown before launching: the last sessions with (nearly) this list went badly.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Prelaunch {
    /// The last sessions with this list looked at, how many went badly, and how: failed to start,
    /// out of memory (the game's limit, or Windows had none left), Java fell over (its crash report).
    pub looked_at: u32,
    #[serde(default)]
    pub bad: u32,
    pub failed_to_start: u32,
    pub out_of_memory: u32,
    #[serde(default)]
    pub crashed: u32,
    pub last_bad: u64,
    /// The last session with this list that got into a save, and what is different now.
    pub last_good: Option<u64>,
    pub changes: Vec<Change>,
    pub more: u32,
}

pub fn prelaunch(l: &Learned, active: &[String], build: &str, now: &ModsNow, at: &Replay) -> Option<Prelaunch> {
    let t = at.now;
    let want: BTreeSet<&str> = active.iter().map(String::as_str).filter(|m| !crate::security::is_studio_mod(m)).collect();
    if want.is_empty() {
        return None;
    }
    let similar: Vec<&LearnedSession> = l
        .sessions
        .iter()
        .filter(|s| s.kind == "client" && learned::same_build(&s.build, build) && !s.is_live(t) && !s.aborted())
        .filter(|s| {
            likeness(&want, &list_of(l, s)) >= SAME_LIST
        })
        .collect();
    let last3: Vec<&&LearnedSession> = similar.iter().rev().take(3).collect();
    let crashed = |s: &LearnedSession| l.crash_of(s).is_some() || s.fatal || s.died_loading;
    let failed = last3.iter().filter(|s| s.failed_to_start(t)).count() as u32;
    let oom = last3.iter().filter(|s| s.oom || l.crash_of(s).is_some_and(|c| c.kind == "out_of_memory")).count() as u32;
    let fatal = last3.iter().filter(|s| l.crash_of(s).is_some_and(|c| c.kind == "fatal")).count() as u32;
    let bad = last3.iter().filter(|s| s.failed_to_start(t) || s.oom || crashed(s)).count() as u32;
    if bad < 2 {
        return None;
    }
    let last_bad = last3.iter().filter(|s| s.failed_to_start(t) || s.oom || crashed(s)).map(|s| s.started).max().unwrap_or(0);
    let good = similar.iter().rev().find(|s| s.reached == "game" && !s.oom && !crashed(s)).copied();
    let (changes, more) = match good {
        Some(g) => {
            let before = loaded_ids(l, g);
            let after: Vec<&str> = active.iter().map(String::as_str).collect();
            let updated = |m: &str| -> Option<(String, String)> {
                let changed = now.changed.get(m).copied().unwrap_or(0);
                (changed > g.started).then(|| (version_in(l, g, m).unwrap_or_default(), now.version.get(m).cloned().unwrap_or_default()))
            };
            let (mut c, more) = diff_lists(&before, &after, None, &updated, &|_| 2);
            if !learned::same_build(&g.build, build) || g.build.split('.').count() > 2 && !build.is_empty() && !g.build.starts_with(build) {
                c.insert(0, Change { kind: "build".into(), mod_id: String::new(), from: g.build.clone(), to: build.to_string() });
            }
            (c, more)
        }
        None => (vec![], 0),
    };
    Some(Prelaunch { looked_at: last3.len() as u32, bad, failed_to_start: failed, out_of_memory: oom, crashed: fatal, last_bad, last_good: good.map(|g| g.started), changes, more })
}

// ---------------------------------------------------------------------------------------------
// A mod's history
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct VersionSpan {
    pub version: String,
    pub sessions: u32,
    pub first: u64,
    pub last: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModError {
    pub title: String,
    pub code: String,
    pub params: BTreeMap<String, String>,
    pub key: String,
    pub file: Option<String>,
    pub line: Option<usize>,
    pub sample: String,
    /// Sessions with it / with the mod on since it first showed, and the last ones' verdict.
    pub seen: u32,
    pub on: u32,
    pub first: u64,
    pub last: u64,
    pub stopped: bool,
    pub onset: Option<Onset>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct ModHistory {
    pub mod_id: String,
    pub sessions: u32,
    pub first: Option<u64>,
    pub last: Option<u64>,
    /// Its place in the last session's load order (1-based) and how many mods there were.
    pub place: Option<(u32, u32)>,
    pub versions: Vec<VersionSpan>,
    pub errors: Vec<ModError>,
    pub fixes: Vec<FixOutcome>,
    /// Sessions with it on that failed to start / ran out of memory / Java fell over.
    pub failed_to_start: u32,
    pub out_of_memory: u32,
    #[serde(default)]
    pub crashed: u32,
    /// The ids its author gave it before, whose sessions are counted here (`renames`).
    #[serde(default)]
    pub old_ids: Vec<String>,
}

pub fn mod_history(l: &Learned, fixes: &[FixRecord], mod_id: &str, now: &ModsNow) -> ModHistory {
    let t = now_secs();
    let on: Vec<&LearnedSession> = l.sessions.iter().filter(|s| mod_on(l, s, mod_id)).collect();
    let mut h = ModHistory { mod_id: mod_id.to_string(), sessions: on.len() as u32, ..Default::default() };
    h.first = on.first().map(|s| s.started);
    h.last = on.last().map(|s| s.started);
    if let Some(s) = on.last() {
        let ids = loaded_ids(l, s);
        h.place = ids.iter().position(|m| *m == mod_id).map(|p| (p as u32 + 1, ids.len() as u32));
    }
    h.failed_to_start = on.iter().filter(|s| s.failed_to_start(t)).count() as u32;
    h.out_of_memory = on.iter().filter(|s| s.oom || l.crash_of(s).is_some_and(|c| c.kind == "out_of_memory")).count() as u32;
    h.crashed = on.iter().filter(|s| l.crash_of(s).is_some_and(|c| c.kind == "fatal")).count() as u32;
    let mut spans: Vec<VersionSpan> = Vec::new();
    for s in &on {
        let Some(v) = version_in(l, s, mod_id) else { continue };
        match spans.iter_mut().find(|x| x.version == v) {
            Some(x) => {
                x.sessions += 1;
                x.last = s.started;
            }
            None => spans.push(VersionSpan { version: v, sessions: 1, first: s.started, last: s.started }),
        }
    }
    h.versions = spans;
    // its errors, one per key (any version)
    let mut keys: Vec<(String, usize)> = Vec::new();
    for (i, e) in l.errors.iter().enumerate() {
        if e.mod_id == mod_id && !keys.iter().any(|(k, _)| *k == e.key) {
            keys.push((e.key.clone(), i));
        }
    }
    for (key, i) in keys {
        let e = &l.errors[i];
        let bad: Vec<&&LearnedSession> = on.iter().filter(|s| has_error(l, s, mod_id, Some(&key))).collect();
        let Some(first) = bad.first().map(|s| s.started) else { continue };
        let since: Vec<&&LearnedSession> = on.iter().filter(|s| s.started >= first).collect();
        // Stopped by the latest sessions that could have shown it (the same kind, as far as it).
        let shows = learned::ShowsIn::of(bad.iter().map(|s| **s));
        let could: Vec<&&&LearnedSession> = since.iter().filter(|s| learned::could_show(shows.as_ref(), s)).collect();
        let has: Vec<bool> = could.iter().map(|s| has_error(l, s, mod_id, Some(&key))).collect();
        let stopped = learned::gone_by_rate(&has, learned::CLOSED_AFTER);
        h.errors.push(ModError {
            title: e.title.clone(),
            code: e.code.clone(),
            params: e.params.clone(),
            key: key.clone(),
            file: e.file.clone(),
            line: e.line,
            sample: e.sample.clone(),
            seen: bad.len() as u32,
            on: since.len() as u32,
            first,
            last: bad.last().map(|s| s.started).unwrap_or(first),
            stopped,
            onset: error_onset(l, mod_id, &key, now),
        });
    }
    h.errors.sort_by(|a, b| b.last.cmp(&a.last));
    h.fixes = fixes.iter().filter(|f| f.mod_id == mod_id).map(|f| fix_outcome(l, f)).collect();
    h
}

// ---------------------------------------------------------------------------------------------
// What the brain noticed
// ---------------------------------------------------------------------------------------------

/// One thing worth saying, with the values its text is made of.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Insight {
    /// "error_onset", "load_slower", "game_update", "game_build", "failed_to_start", "out_of_memory".
    pub code: String,
    #[serde(default)]
    pub mod_id: String,
    pub params: BTreeMap<String, String>,
    #[serde(default)]
    pub onset: Option<Onset>,
    /// Mods it is about (game_update).
    #[serde(default)]
    pub mods: Vec<String>,
}

fn median(v: &mut [u32]) -> u32 {
    v.sort_unstable();
    v.get(v.len() / 2).copied().unwrap_or(0)
}

/// Loading a save takes much longer in the last sessions than before, and what changed then.
pub fn load_slower(l: &Learned, build: &str, now: &ModsNow) -> Option<Insight> {
    let loads: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.kind == "client" && learned::same_build(&s.build, build) && s.load_secs.is_some()).collect();
    if loads.len() < 6 {
        return None;
    }
    let (old, new) = loads.split_at(loads.len() - 3);
    let old = &old[old.len().saturating_sub(7)..];
    let mut o: Vec<u32> = old.iter().filter_map(|s| s.load_secs).collect();
    let mut n: Vec<u32> = new.iter().filter_map(|s| s.load_secs).collect();
    let (mo, mn) = (median(&mut o), median(&mut n));
    if mo == 0 || mn < mo + 30 || (mn as f32) < mo as f32 * 1.5 {
        return None;
    }
    // the session where it turned slow, and the fast one just before
    let slow_at = loads.iter().rposition(|s| s.load_secs.unwrap_or(0) as f32 <= mo as f32 * 1.2)?;
    let (good, bad) = (loads[slow_at], *loads.get(slow_at + 1)?);
    let (changes, more) = changes_between(l, good, bad, None, now);
    let mut params = BTreeMap::new();
    params.insert("before".into(), mo.to_string());
    params.insert("now".into(), mn.to_string());
    params.insert("since".into(), bad.started.to_string());
    Some(Insight { code: "load_slower".into(), mod_id: String::new(), params, onset: Some(Onset { first_bad: bad.started, last_good: Some(good.started), changes, more, ..Default::default() }), mods: vec![] })
}

/// A game update after which three or more mods began failing, none of them updated in between:
/// the game changed, not the mods.
pub fn game_update(l: &Learned, build: &str, now: &ModsNow) -> Option<Insight> {
    let cut = |b: &str| b.split('.').take(2).collect::<Vec<_>>().join(".");
    let first_new = l.sessions.iter().find(|s| learned::same_build(&s.build, build))?;
    let before: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.started < first_new.started && !learned::same_build(&s.build, build)).collect();
    let last_old = before.last()?;
    let mut new: Vec<&LearnedSession> = Vec::new();
    for kind in ["client", "server"] {
        new.extend(l.sessions.iter().filter(|s| s.kind == kind && learned::same_build(&s.build, build) && (s.reached == "game" || s.reached == "started")).take(FIRST_ON_BUILD));
    }
    let mut mods: BTreeSet<String> = BTreeSet::new();
    for s in &new {
        for e in s.errors.iter().filter_map(|i| l.errors.get(*i as usize)) {
            let had_it_before = before.iter().any(|b| has_error(l, b, &e.mod_id, Some(&e.key)));
            let was_on_before = before.iter().rev().take(10).any(|b| mod_on(l, b, &e.mod_id));
            let changed = now.changed.get(&e.mod_id).copied().unwrap_or(0);
            let updated_between = changed > last_old.started && changed <= s.started;
            if was_on_before && !had_it_before && !updated_between {
                mods.insert(e.mod_id.clone());
            }
        }
    }
    if mods.len() < 3 {
        return None;
    }
    let mut params = BTreeMap::new();
    params.insert("from".into(), cut(&last_old.build));
    params.insert("to".into(), cut(&first_new.build));
    params.insert("count".into(), mods.len().to_string());
    params.insert("since".into(), first_new.started.to_string());
    Some(Insight { code: "game_update".into(), mod_id: String::new(), params, onset: None, mods: mods.into_iter().collect() })
}

/// One session, briefly.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SessionBrief {
    pub started: u64,
    pub ended: u64,
    pub kind: String,
    pub build: String,
    pub reached: String,
    pub clean_exit: bool,
    pub oom: bool,
    pub load_secs: Option<u32>,
    pub mods: u32,
    pub errors: u32,
    pub live: bool,
    /// Java's own crash report for it: "out_of_memory" or "fatal" ("" when none).
    #[serde(default)]
    pub crash: String,
    #[serde(default)]
    pub crash_reason: String,
    #[serde(default)]
    pub crash_frame: String,
    /// What that library is, in plain words (see learned::frame_cause).
    #[serde(default)]
    pub crash_cause: String,
    /// From the Link's diary: the save it loaded, and that the player went back to the menu.
    #[serde(default)]
    pub save: String,
    #[serde(default)]
    pub quit_to_menu: bool,
    #[serde(default)]
    pub went_wrong: bool,
    #[serde(default)]
    pub aborted: bool,
    /// The log stops with no error and Windows' own log says it ran out of memory just then.
    #[serde(default)]
    pub windows_memory: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BrainOverview {
    pub summary: learned::LearnedSummary,
    pub recent: Vec<SessionBrief>,
    pub insights: Vec<Insight>,
    pub fixes: Vec<FixOutcome>,
    pub prelaunch: Option<Prelaunch>,
    /// The last game session that ended, told: how it went and what was new in it.
    #[serde(default)]
    pub last_report: Option<SessionReport>,
    /// Java's crash reports in the game's folder, newest first (at most 20).
    #[serde(default)]
    pub crashes: Vec<learned::JvmCrash>,
    /// Mod id -> its name, for every mod the overview names.
    pub names: BTreeMap<String, String>,
}

pub fn overview(zomboid: &Path, catalog: &crate::catalog::ModCatalog, active: &[String]) -> BrainOverview {
    let (l, all_fixes, _) = read_under_ids_now(zomboid, catalog);
    let build = catalog.game_version.clone().unwrap_or_default();
    let now = ModsNow::of(catalog);
    let t = now_secs();
    let summary = learned::summary(zomboid, catalog);
    let mut insights = Vec::new();
    for issue in summary.issues.iter().filter(|i| !i.closed && active.contains(&i.mod_id)) {
        if let Some(onset) = error_onset(&l, &issue.mod_id, &issue.key, &now) {
            let mut params = BTreeMap::new();
            params.insert("title".into(), issue.title.clone());
            params.insert("cardCode".into(), issue.code.clone());
            params.insert("cardParams".into(), serde_json::to_string(&issue.params).unwrap_or_default());
            params.insert("seen".into(), issue.seen.to_string());
            params.insert("on".into(), issue.on.to_string());
            insights.push(Insight { code: "error_onset".into(), mod_id: issue.mod_id.clone(), params, onset: Some(onset), mods: vec![] });
        }
    }
    insights.extend(load_slower(&l, &build, &now));
    insights.extend(game_update(&l, &build, &now));
    insights.extend(crate::game_news::brain_insight(zomboid));
    let fixes: Vec<FixOutcome> = all_fixes.iter().rev().take(30).map(|f| fix_outcome(&l, f)).collect();
    let recent = l
        .sessions
        .iter()
        .rev()
        .take(15)
        .map(|s| brief(&l, s, t))
        .collect();
    let prelaunch = prelaunch(&l, active, &build, &now, &replay(&l, t));
    let mut names = BTreeMap::new();
    let mut name = |id: &str| {
        if !id.is_empty() {
            let n = catalog.get(id).map(|m| m.name.clone()).unwrap_or_else(|| id.to_string());
            names.insert(id.to_string(), n);
        }
    };
    for i in &insights {
        name(&i.mod_id);
        i.mods.iter().for_each(|m| name(m));
        if let Some(o) = &i.onset {
            o.changes.iter().for_each(|c| name(&c.mod_id));
        }
    }
    for f in &fixes {
        name(&f.fix.mod_id);
    }
    if let Some(p) = &prelaunch {
        p.changes.iter().for_each(|c| name(&c.mod_id));
    }
    for i in &summary.issues {
        name(&i.mod_id);
    }
    let crashes = l.crashes.iter().rev().take(20).cloned().map(|mut c| {
        c.cause = learned::frame_cause(&c.frame).to_string();
        c
    }).collect();
    let last_report = l.sessions.iter().rev().find(|s| s.kind == "client" && !s.is_live(t)).map(|s| session_report(&l, &all_fixes, s));
    BrainOverview { summary, recent, insights, fixes, prelaunch, last_report, crashes, names }
}

/// Sessions with the error that make a learned error worth proposing for the app's own index.
pub const DRAFT_SESSIONS: u32 = 5;

/// What this PC confirmed, written as entries of the mod index the app is built with
/// (app/release/community/index/<id>.json), for whoever keeps that index to read and decide: each open
/// learned error seen in [`DRAFT_SESSIONS`] or more sessions of the installed version, that the
/// index does not say yet. The note and the fix are left for a person to write.
pub fn index_drafts(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> Vec<serde_json::Value> {
    let index = crate::rules::index::current(&zomboid.to_string_lossy());
    let mut by_mod: BTreeMap<String, Vec<serde_json::Value>> = BTreeMap::new();
    for i in learned::current_issues(zomboid, catalog).into_iter().filter(|i| !i.closed && i.seen >= DRAFT_SESSIONS) {
        let installed = catalog.get(&i.mod_id).and_then(|m| m.info.mod_version.as_deref());
        if index.get(&i.mod_id).is_some_and(|r| learned::index_says_it(&i, r, installed)) {
            continue;
        }
        let date = |t: u64| chrono::DateTime::<chrono::Local>::from(std::time::UNIX_EPOCH + std::time::Duration::from_secs(t)).format("%Y-%m-%d").to_string();
        let mut issue = serde_json::json!({
            "title": i.title,
            "note": "",
            "log": i.sample,
            "fix": { "kind": "none" },
            "build": i.build,
            "date": date(i.last_seen),
            "source": format!("PZ Mod Studio, game log: in {} of {} sessions with the mod on {} ({} to {})", i.seen, i.on, i.build, date(i.first_seen), date(i.last_seen)),
            "status": "verified",
        });
        if let Some(f) = &i.file {
            issue["file"] = serde_json::json!(f);
        }
        if let Some(l) = i.line {
            issue["line"] = serde_json::json!(l);
        }
        if i.version != learned::UNKNOWN && !i.version.starts_with("files of ") {
            issue["mod_versions"] = serde_json::json!([i.version]);
        }
        by_mod.entry(i.mod_id.clone()).or_default().push(issue);
    }
    by_mod
        .into_iter()
        .map(|(id, issues)| {
            let m = catalog.get(&id);
            let workshop = m.and_then(|m| match &m.source {
                crate::catalog::ModSource::Workshop { workshop_id } => Some(workshop_id.clone()),
                _ => None,
            });
            serde_json::json!({
                "id": id,
                "name": m.map(|m| m.name.clone()).unwrap_or_default(),
                "workshop_id": workshop,
                "builds": ["42"],
                "issues": issues,
            })
        })
        .collect()
}

/// What changed between the last game session before `since` and the latest one: the list, the
/// versions, the build. None when there is no session on one side.
pub fn changes_since(l: &Learned, since: u64, now: &ModsNow) -> Option<Onset> {
    let games: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.kind == "client").collect();
    let latest = *games.last()?;
    let before = games.iter().rev().find(|s| s.started < since).copied()?;
    if before.started == latest.started {
        return Some(Onset { first_bad: latest.started, last_good: Some(before.started), changes: vec![], more: 0, ..Default::default() });
    }
    let (changes, more) = changes_between(l, before, latest, None, now);
    Some(Onset { first_bad: latest.started, last_good: Some(before.started), changes, more, ..Default::default() })
}

pub fn changes_since_for(paths: &crate::vfs::StudioPaths, since: u64) -> Option<Onset> {
    let (z, catalog, _) = context(paths, Some(vec![]))?;
    changes_since(&read_under_ids_now(&z, &catalog).0, since, &ModsNow::of(&catalog))
}

// ---------------------------------------------------------------------------------------------
// Which mod goes with what goes wrong
// ---------------------------------------------------------------------------------------------

/// What "went wrong" means for [`suspects`].
pub fn went_wrong(l: &Learned, s: &LearnedSession, what: &str, t: u64) -> bool {
    match what {
        "failed_to_start" => s.failed_to_start(t),
        "crash" => l.crash_of(s).is_some() || s.oom || s.fatal,
        _ => s.failed_to_start(t) || s.oom || s.fatal || s.died_loading || l.crash_of(s).is_some(),
    }
}

// ---------------------------------------------------------------------------------------------
// Reports: one session, or a period
// ---------------------------------------------------------------------------------------------

/// One error, said briefly (title and its card's code and values, for the player's language).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ErrorBrief {
    pub mod_id: String,
    pub title: String,
    pub code: String,
    pub params: BTreeMap<String, String>,
    /// The name the log gave the mod, when the card came from a log (a mark's window).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mod_name: Option<String>,
}

fn brief_of(e: &learned::LearnedError) -> ErrorBrief {
    ErrorBrief { mod_id: e.mod_id.clone(), title: e.title.clone(), code: e.code.clone(), params: e.params.clone(), mod_name: None }
}

/// The id of the mod a log names `name`: the one mod of that name, or, when several share it, the
/// one of them the session loaded; empty when it cannot be told.
fn id_of_named(name: &str, names: &BTreeMap<String, Vec<String>>, loaded: &[String]) -> String {
    let Some(ids) = names.get(name) else { return String::new() };
    if ids.len() == 1 {
        return ids[0].clone();
    }
    let in_session: Vec<&String> = ids.iter().filter(|id| loaded.contains(id)).collect();
    if in_session.len() == 1 {
        in_session[0].clone()
    } else {
        String::new()
    }
}

/// Mod name -> the ids of the installed mods of that name.
pub fn ids_by_name(catalog: &crate::catalog::ModCatalog) -> BTreeMap<String, Vec<String>> {
    let mut out: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for m in catalog.mods.iter().filter(|m| m.shadowed_by.is_none()) {
        let ids = out.entry(m.name.clone()).or_default();
        if !ids.contains(&m.id) {
            ids.push(m.id.clone());
        }
    }
    out
}

/// The report of one session: how it went and what was new in it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SessionReport {
    pub brief: SessionBrief,
    /// Minutes between its first and last line.
    pub minutes: u32,
    /// Errors that showed for the first time in it, and the others it repeated.
    pub new_errors: Vec<ErrorBrief>,
    pub repeated: u32,
    /// The fixes whose verdict this session settled or moved.
    pub fixes: Vec<FixOutcome>,
}

fn brief(l: &Learned, s: &LearnedSession, t: u64) -> SessionBrief {
    SessionBrief {
        started: s.started,
        ended: s.last_line,
        kind: s.kind.clone(),
        build: s.build.clone(),
        reached: s.reached.clone(),
        clean_exit: s.clean_exit,
        oom: s.oom,
        load_secs: s.load_secs,
        mods: s.loaded.len() as u32,
        errors: s.errors.len() as u32,
        live: s.is_live(t),
        crash: l.crash_of(s).map(|c| c.kind.clone()).unwrap_or_default(),
        crash_reason: l.crash_of(s).map(|c| c.reason.clone()).unwrap_or_default(),
        crash_frame: l.crash_of(s).map(|c| c.frame.clone()).unwrap_or_default(),
        crash_cause: l.crash_of(s).map(|c| crate::rules::learned::frame_cause(&c.frame).to_string()).unwrap_or_default(),
        save: l.diary_of(s).0,
        quit_to_menu: l.diary_of(s).1,
        went_wrong: went_wrong(l, s, "any", t),
        aborted: s.aborted(),
        windows_memory: !s.is_live(t) && !s.clean_exit && !s.oom && l.crash_of(s).is_none() && crate::rules::memory_events::windows_ran_out_near(s.last_line),
    }
}

pub fn session_report(l: &Learned, fixes: &[FixRecord], s: &LearnedSession) -> SessionReport {
    let t = now_secs();
    let earlier: Vec<&LearnedSession> = l.sessions.iter().filter(|x| x.started < s.started).collect();
    let mut new_errors = Vec::new();
    let mut repeated = 0;
    for e in s.errors.iter().filter_map(|i| l.errors.get(*i as usize)) {
        if earlier.iter().any(|x| has_error(l, x, &e.mod_id, Some(&e.key))) {
            repeated += 1;
        } else {
            new_errors.push(brief_of(e));
        }
    }
    let fixes = fixes.iter().filter(|f| f.at <= s.started && mod_on(l, s, &f.mod_id)).map(|f| fix_outcome(l, f)).collect();
    SessionReport { brief: brief(l, s, t), minutes: (s.last_line.saturating_sub(s.started) / 60) as u32, new_errors, repeated, fixes }
}

/// The report of a period: sessions, how many went badly, Java's crashes, errors that began in
/// it, the fixes applied in it, and what changed from before it to now.
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct PeriodReport {
    pub since: u64,
    pub sessions: u32,
    pub servers: u32,
    pub went_badly: u32,
    pub crashes: u32,
    pub minutes: u32,
    pub new_errors: Vec<ErrorBrief>,
    pub fixes: Vec<FixOutcome>,
    pub changes: Option<Onset>,
}

pub fn period_report(l: &Learned, fixes: &[FixRecord], since: u64, now: &ModsNow) -> PeriodReport {
    let t = now_secs();
    let inside: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.started >= since && !s.is_live(t)).collect();
    let before: Vec<&LearnedSession> = l.sessions.iter().filter(|s| s.started < since).collect();
    let mut new_errors: Vec<ErrorBrief> = Vec::new();
    let mut seen: BTreeSet<(String, String)> = BTreeSet::new();
    for s in &inside {
        for e in s.errors.iter().filter_map(|i| l.errors.get(*i as usize)) {
            let k = (e.mod_id.clone(), e.key.clone());
            if seen.contains(&k) || before.iter().any(|b| has_error(l, b, &e.mod_id, Some(&e.key))) {
                continue;
            }
            seen.insert(k);
            new_errors.push(brief_of(e));
        }
    }
    PeriodReport {
        since,
        sessions: inside.iter().filter(|s| s.kind == "client").count() as u32,
        servers: inside.iter().filter(|s| s.kind == "server").count() as u32,
        went_badly: inside.iter().filter(|s| went_wrong(l, s, "any", t)).count() as u32,
        crashes: l.crashes.iter().filter(|c| c.at >= since).count() as u32,
        minutes: inside.iter().filter(|s| s.kind == "client").map(|s| (s.last_line.saturating_sub(s.started) / 60) as u32).sum(),
        new_errors,
        fixes: fixes.iter().filter(|f| f.at >= since).map(|f| fix_outcome(l, f)).collect(),
        changes: changes_since(l, since, now),
    }
}

/// A moment the player marked in the game, and what the log says around it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MarkReport {
    pub at: u64,
    pub save: String,
    pub place: String,
    /// The session it was in (its start), when the log is known.
    pub session: Option<u64>,
    /// The cards the Monitor makes of the log from a minute and a half before to half a minute after.
    pub cards: Vec<ErrorBrief>,
    /// The error and warning lines of that window (the first few, trimmed).
    pub lines: Vec<String>,
}

/// The marks of the Link's diary, newest first (at most `max`), each with its log window read.
/// `names` (mod name -> ids, [`ids_by_name`]) turns the name a card gives into the mod's id.
pub fn marks(zomboid: &Path, l: &Learned, max: usize, names: &BTreeMap<String, Vec<String>>) -> Vec<MarkReport> {
    let mut out = Vec::new();
    for e in l.diary.iter().rev().filter(|e| e.event == "mark").take(max) {
        let mut report = MarkReport { at: e.at, save: e.save.clone(), place: e.place.clone(), session: None, cards: vec![], lines: vec![] };
        if let Some(s) = l.session_at(e.at) {
            report.session = Some(s.started);
            let loaded: Vec<String> = s.loaded.iter().filter_map(|&i| l.ids.get(i as usize).cloned()).collect();
            if !s.file.is_empty() {
                if let Ok(bytes) = std::fs::read(zomboid.join(&s.file)) {
                    let text = String::from_utf8_lossy(&bytes);
                    let (from, to) = (e.at.saturating_sub(90), e.at + 30);
                    let mut maker = crate::sandbox::CardMaker::new();
                    let mut cards = Vec::new();
                    let mut inside = false;
                    for line in text.lines() {
                        if let Some(t) = learned::line_time(line) {
                            inside = t >= from && t <= to;
                            if t > to {
                                break;
                            }
                        }
                        if !inside {
                            continue;
                        }
                        cards.extend(maker.line(line));
                        let body = line.split_once("] ").map(|(_, b)| b).unwrap_or(line);
                        if (body.starts_with("ERROR") || body.starts_with("WARN")) && report.lines.len() < 6 {
                            report.lines.push(body.chars().take(220).collect());
                        }
                    }
                    cards.extend(maker.flush());
                    let mut seen = BTreeSet::new();
                    for c in cards {
                        if seen.insert((c.mod_name.clone(), c.title.clone())) {
                            let mod_id = c.mod_name.as_deref().map(|n| id_of_named(n, names, &loaded)).unwrap_or_default();
                            report.cards.push(ErrorBrief { mod_id, title: c.title, code: c.code, params: c.params, mod_name: c.mod_name });
                        }
                    }
                }
            }
        }
        out.push(report);
    }
    out
}

pub fn marks_for(paths: &crate::vfs::StudioPaths, max: usize) -> Vec<MarkReport> {
    match crate::zomboid_folder::resolve(&paths.user_zomboid_dir).ok() {
        Some(z) => {
            let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
            marks(&z, &learned::load(&z), max, &ids_by_name(&catalog))
        }
        None => vec![],
    }
}

pub fn suspects_for(paths: &crate::vfs::StudioPaths, what: &str, since: Option<u64>) -> Vec<Suspect> {
    match context(paths, Some(vec![])) {
        Some((z, catalog, _)) => {
            let l = read_under_ids_now(&z, &catalog).0;
            let at = replay(&l, now_secs());
            suspects(&l, &catalog.game_version.clone().unwrap_or_default(), what, since, &at)
        }
        None => vec![],
    }
}

pub fn period_report_for(paths: &crate::vfs::StudioPaths, since: u64) -> PeriodReport {
    match context(paths, Some(vec![])) {
        Some((z, catalog, _)) => {
            let (l, fixes, _) = read_under_ids_now(&z, &catalog);
            period_report(&l, &fixes, since, &ModsNow::of(&catalog))
        }
        None => PeriodReport::default(),
    }
}

/// The Zomboid folder, the catalog and the active list (ids, the Studio's own mods left out) the
/// brain reads with; `active` given, or default.txt's.
pub fn context(paths: &crate::vfs::StudioPaths, active: Option<Vec<String>>) -> Option<(std::path::PathBuf, crate::catalog::ModCatalog, Vec<String>)> {
    let zomboid = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).ok()?;
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let entries = active.unwrap_or_else(|| crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default());
    let ids = entries
        .iter()
        .map(|e| catalog.resolve(e.trim()).map(|m| m.id.clone()).unwrap_or_else(|| e.trim().trim_start_matches('\\').to_string()))
        .collect();
    Some((zomboid, catalog, ids))
}

/// Ids the sessions knew a mod by that its author has since changed (`ModX` -> `ModX42`), old ->
/// now, only where the catalog is sure (`renamed_surely`).
pub fn renames(l: &Learned, catalog: &crate::catalog::ModCatalog) -> BTreeMap<String, String> {
    let mut seen: BTreeSet<&str> = l.ids.iter().map(String::as_str).collect();
    seen.extend(l.mods.iter().map(|(m, _)| m.as_str()));
    seen.extend(l.errors.iter().map(|e| e.mod_id.as_str()));
    seen.into_iter()
        .filter(|id| !crate::security::is_studio_mod(id))
        .filter_map(|id| crate::catalog::renamed_surely(catalog, id).map(|now| (id.to_string(), now)))
        .collect()
}

/// The sessions, errors and fixes said under each mod's id now, so a renamed mod keeps its
/// history (and is not read as one mod removed and another added).
pub fn under_ids_now(l: &mut Learned, fixes: &mut [FixRecord], renames: &BTreeMap<String, String>) {
    if renames.is_empty() {
        return;
    }
    let now = |id: &mut String| {
        if let Some(n) = renames.get(id.as_str()) {
            *id = n.clone();
        }
    };
    l.ids.iter_mut().for_each(now);
    l.mods.iter_mut().for_each(|(m, _)| now(m));
    l.errors.iter_mut().for_each(|e| now(&mut e.mod_id));
    fixes.iter_mut().for_each(|f| now(&mut f.mod_id));
}

/// What the brain reads: the learned sessions and the fixes, said under the ids the mods have now.
pub fn learned_under_ids_now(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> Learned {
    read_under_ids_now(zomboid, catalog).0
}

fn read_under_ids_now(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> (Learned, Vec<FixRecord>, BTreeMap<String, String>) {
    let mut l = learned::load(zomboid);
    let mut fixes = load_fixes(zomboid);
    let renames = renames(&l, catalog);
    under_ids_now(&mut l, &mut fixes, &renames);
    (l, fixes, renames)
}

pub fn overview_for(paths: &crate::vfs::StudioPaths, active: Option<Vec<String>>) -> BrainOverview {
    match context(paths, active) {
        Some((z, catalog, ids)) => overview(&z, &catalog, &ids),
        None => BrainOverview::default(),
    }
}

pub fn mod_history_for(paths: &crate::vfs::StudioPaths, mod_id: &str) -> ModHistory {
    match context(paths, Some(vec![])) {
        Some((z, catalog, _)) => {
            let (l, fixes, renames) = read_under_ids_now(&z, &catalog);
            let mut h = mod_history(&l, &fixes, mod_id, &ModsNow::of(&catalog));
            h.old_ids = renames.into_iter().filter(|(_, now)| now == mod_id).map(|(old, _)| old).collect();
            h
        }
        None => ModHistory::default(),
    }
}

pub fn prelaunch_for(paths: &crate::vfs::StudioPaths, active: Option<Vec<String>>) -> Option<Prelaunch> {
    let (z, catalog, ids) = context(paths, active)?;
    let l = read_under_ids_now(&z, &catalog).0;
    let at = replay(&l, now_secs());
    prelaunch(&l, &ids, &catalog.game_version.clone().unwrap_or_default(), &ModsNow::of(&catalog), &at)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session(l: &mut Learned, started: u64, mods: &[&str], errors: &[(&str, &str)], reached: &str) {
        let mut s = LearnedSession { id: started.to_string(), started, kind: "client".into(), build: "42.22.2".into(), reached: reached.into(), last_line: started + 60, ..Default::default() };
        for m in mods {
            let at = l.ids.iter().position(|x| x == m).unwrap_or_else(|| {
                l.ids.push(m.to_string());
                l.ids.len() - 1
            });
            s.loaded.push(at as u32);
            let v = l.mods.iter().position(|(x, _)| x == m).unwrap_or_else(|| {
                l.mods.push((m.to_string(), "1".into()));
                l.mods.len() - 1
            });
            s.mods.push(v as u32);
        }
        for (m, k) in errors {
            let at = l.errors.iter().position(|e| e.mod_id == *m && e.key == *k).unwrap_or_else(|| {
                l.errors.push(learned::LearnedError { mod_id: m.to_string(), version: "1".into(), key: k.to_string(), title: "t".into(), code: "c".into(), params: BTreeMap::new(), file: None, line: None, sample: String::new() });
                l.errors.len() - 1
            });
            s.errors.push(at as u32);
        }
        l.sessions.push(s);
    }

    fn nothing_changed() -> ModsNow {
        ModsNow { version: BTreeMap::new(), changed: BTreeMap::new(), requires: BTreeMap::new() }
    }

    #[test]
    fn a_mod_whose_author_changed_its_id_keeps_its_history() {
        use crate::catalog::{modinfo::GameModInfo, CatalogMod, Loadability, ModCatalog, ModSource};
        let mut l = Learned::default();
        session(&mut l, 100, &["Lib", "ModX"], &[("ModX", "k1")], "game");
        session(&mut l, 200, &["Lib", "ModX"], &[("ModX", "k1")], "game");
        session(&mut l, 300, &["Lib", "ModX42"], &[("ModX42", "k1")], "game");
        let mut fixes = vec![fix(150, "ModX", "disable_mod", "learned_issue")];

        // The catalog knows the old id was the same Workshop item.
        let mut catalog = ModCatalog::default();
        for (id, ws) in [("ModX42", "777"), ("Lib", "888")] {
            catalog.mods.push(CatalogMod {
                id: id.into(), name: id.into(), source: ModSource::Workshop { workshop_id: ws.into() }, root_dir: format!("W/{}/mods/{}", ws, id),
                mod_info_path: None, version_folders: Vec::new(), has_common: false, has_root_mod_info: true, loadability: Loadability::Loadable,
                shadowed_by: None, origin: None, workshop_state: None, in_development: false, info: GameModInfo::default(),
            });
        }
        assert!(renames(&l, &catalog).is_empty(), "no evidence, no rename");
        catalog.known_workshop.insert("ModX".into(), "777".into());
        let r = renames(&l, &catalog);
        assert_eq!(r.get("ModX").map(String::as_str), Some("ModX42"));
        assert_eq!(r.len(), 1);

        under_ids_now(&mut l, &mut fixes, &r);
        let h = mod_history(&l, &fixes, "ModX42", &nothing_changed());
        assert_eq!(h.sessions, 3);
        assert_eq!(h.errors.len(), 1);
        assert_eq!(fixes[0].mod_id, "ModX42");
        let (changes, _) = changes_between(&l, &l.sessions[1], &l.sessions[2], None, &nothing_changed());
        assert!(!changes.iter().any(|c| c.kind == "added" || c.kind == "removed"), "{:?}", changes);
    }

    #[test]
    fn an_error_begins_when_a_mod_is_added_and_the_onset_names_it() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A", "B"], &[], "game");
        session(&mut l, 200, &["A", "B"], &[], "game");
        session(&mut l, 300, &["A", "C", "B"], &[("B", "k")], "game");
        let o = error_onset(&l, "B", "k", &nothing_changed()).unwrap();
        assert_eq!((o.first_bad, o.last_good), (300, Some(200)));
        assert!(o.changes.iter().any(|c| c.kind == "added" && c.mod_id == "C"), "{:?}", o.changes);
    }

    #[test]
    fn an_update_between_two_sessions_is_a_change() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A", "B"], &[], "game");
        session(&mut l, 300, &["A", "B"], &[("B", "k")], "game");
        let mut now = nothing_changed();
        now.changed.insert("B".into(), 200);
        let o = error_onset(&l, "B", "k", &now).unwrap();
        assert_eq!(o.changes[0].kind, "updated");
        assert_eq!(o.changes[0].mod_id, "B");
    }

    #[test]
    fn a_fix_worked_when_the_error_stops_after_it() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A"], &[("A", "k")], "game");
        session(&mut l, 200, &["A"], &[("A", "k")], "game");
        let fix = FixRecord { at: 250, mod_id: "A".into(), action: "make_compatible_copy".into(), code: "learned_issue".into(), key: Some("k".into()) };
        assert_eq!(fix_outcome(&l, &fix).verdict, "waiting");
        session(&mut l, 300, &["A"], &[], "game");
        session(&mut l, 400, &["A"], &[], "game");
        assert_eq!(fix_outcome(&l, &fix).verdict, "waiting", "two clean sessions are too few to say");
        session(&mut l, 450, &["A"], &[], "game");
        let o = fix_outcome(&l, &fix);
        assert_eq!((o.verdict.as_str(), o.before_bad, o.after, o.after_bad), ("worked", 2, 3, 0));
        session(&mut l, 500, &["A"], &[("A", "k")], "game");
        assert_eq!(fix_outcome(&l, &fix).verdict, "not_worked");
    }

    #[test]
    fn before_playing_it_warns_when_the_same_list_failed_to_start_twice() {
        let mut l = Learned::default();
        let list = ["A", "B", "C", "D", "E", "F", "G"];
        session(&mut l, 100, &list, &[], "game");
        session(&mut l, 200, &["A", "B", "C", "D", "E", "F", "G", "H"], &[], "");
        session(&mut l, 300, &["A", "B", "C", "D", "E", "F", "G", "H"], &[], "");
        let active: Vec<String> = ["A", "B", "C", "D", "E", "F", "G", "H"].iter().map(|s| s.to_string()).collect();
        let p = prelaunch(&l, &active, "42.22", &nothing_changed(), &Replay::new(10_000, 0)).unwrap();
        assert_eq!((p.failed_to_start, p.last_good), (2, Some(100)));
        assert!(p.changes.iter().any(|c| c.kind == "added" && c.mod_id == "H"));
        // a list that worked last time says nothing
        session(&mut l, 400, &["A", "B", "C", "D", "E", "F", "G", "H"], &[], "game");
        session(&mut l, 500, &["A", "B", "C", "D", "E", "F", "G", "H"], &[], "game");
        assert!(prelaunch(&l, &active, "42.22", &nothing_changed(), &Replay::new(10_000, 0)).is_none());
    }

    #[test]
    fn a_session_report_names_the_errors_new_in_it() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A"], &[("A", "old")], "game");
        session(&mut l, 200, &["A"], &[("A", "old"), ("A", "new")], "game");
        let r = session_report(&l, &[], &l.sessions[1].clone());
        assert_eq!((r.new_errors.len(), r.repeated), (1, 1));
        let p = period_report(&l, &[], 150, &nothing_changed());
        assert_eq!((p.sessions, p.new_errors.len()), (1, 1));
    }

    fn fix(at: u64, mod_id: &str, action: &str, code: &str) -> FixRecord {
        FixRecord { at, mod_id: mod_id.into(), action: action.into(), code: code.into(), key: None }
    }

    #[test]
    fn the_same_fix_pressed_again_within_ten_minutes_is_one_fix() {
        let mut all = Vec::new();
        for at in [1000, 1030, 1060, 1090, 1095] {
            add_fix(&mut all, fix(at, "DynamicBodyShapeRedux", "recopy_workshop", "workshop_copy_stale"));
        }
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].at, 1095, "judged from the last press");
        // another action, another code or another mod is another fix
        add_fix(&mut all, fix(1100, "DynamicBodyShapeRedux", "disable_mod", "workshop_copy_stale"));
        add_fix(&mut all, fix(1100, "DynamicBodyShapeRedux", "recopy_workshop", "learned_issue"));
        add_fix(&mut all, fix(1100, "Other", "recopy_workshop", "workshop_copy_stale"));
        assert_eq!(all.len(), 4);
        // the same fix after ten minutes is a new one
        add_fix(&mut all, fix(1095 + SAME_FIX_SECS + 1, "DynamicBodyShapeRedux", "recopy_workshop", "workshop_copy_stale"));
        assert_eq!(all.len(), 5);
        // the key given later is kept
        let mut keyed = fix(1600, "Other", "recopy_workshop", "workshop_copy_stale");
        keyed.key = Some("k".into());
        add_fix(&mut all, keyed);
        assert_eq!(all.len(), 5);
        assert_eq!(all.last().unwrap().key.as_deref(), Some("k"));
    }

    fn server(l: &mut Learned, started: u64, mods: &[&str]) {
        session(l, started, mods, &[], "started");
        l.sessions.last_mut().unwrap().kind = "server".into();
    }

    #[test]
    fn servers_and_menu_only_sessions_do_not_make_a_fix_work() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A"], &[("A", "k")], "game");
        session(&mut l, 200, &["A"], &[("A", "k")], "game");
        let f = FixRecord { at: 250, mod_id: "A".into(), action: "make_compatible_copy".into(), code: "learned_issue".into(), key: Some("k".into()) };
        server(&mut l, 300, &["A"]);
        session(&mut l, 400, &["A"], &[], "menu");
        server(&mut l, 500, &["A"]);
        session(&mut l, 600, &["A"], &[], "");
        let o = fix_outcome(&l, &f);
        assert_eq!((o.verdict.as_str(), o.after), ("waiting", 0), "{:?}", o);
        session(&mut l, 700, &["A"], &[], "game");
        session(&mut l, 800, &["A"], &[], "game");
        session(&mut l, 900, &["A"], &[], "game");
        let o = fix_outcome(&l, &f);
        assert_eq!((o.verdict.as_str(), o.after, o.before), ("worked", 3, 2));
    }

    #[test]
    fn an_error_seen_in_game_is_not_stopped_by_servers_and_menus() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A"], &[("A", "k")], "game");
        for n in 0..3 {
            server(&mut l, 200 + n * 10, &["A"]);
            session(&mut l, 205 + n * 10, &["A"], &[], "menu");
        }
        let h = mod_history(&l, &[], "A", &nothing_changed());
        assert!(!h.errors[0].stopped, "six sessions that could not show it");
        for n in 0..5 {
            session(&mut l, 300 + n * 10, &["A"], &[], "game");
        }
        let h = mod_history(&l, &[], "A", &nothing_changed());
        assert!(h.errors[0].stopped);
        // an error seen at the menu is stopped by menu sessions
        let mut l = Learned::default();
        session(&mut l, 100, &["A"], &[("A", "m")], "menu");
        for n in 0..5 {
            session(&mut l, 200 + n * 10, &["A"], &[], "menu");
        }
        assert!(mod_history(&l, &[], "A", &nothing_changed()).errors[0].stopped);
    }

    #[test]
    fn the_last_good_session_before_an_error_is_one_that_could_show_it() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A", "B"], &[], "game");
        session(&mut l, 200, &["A", "B"], &[], "menu");
        server(&mut l, 250, &["A", "B"]);
        session(&mut l, 300, &["A", "B"], &[("B", "k")], "game");
        assert_eq!(error_onset(&l, "B", "k", &nothing_changed()).unwrap().last_good, Some(100));
    }

    #[test]
    fn a_mod_s_history_counts_its_sessions_versions_and_errors() {
        let mut l = Learned::default();
        session(&mut l, 100, &["A", "B"], &[], "game");
        session(&mut l, 200, &["A", "B"], &[("B", "k")], "game");
        let h = mod_history(&l, &[], "B", &nothing_changed());
        assert_eq!((h.sessions, h.place, h.errors.len()), (2, Some((2, 2)), 1));
        assert_eq!(h.versions[0].sessions, 2);
        assert_eq!(h.errors[0].onset.as_ref().unwrap().last_good, Some(100));
    }

    #[test]
    fn slower_loading_names_the_session_it_began() {
        let mut l = Learned::default();
        for (n, secs) in [60, 62, 58, 61, 59, 190, 200, 185].iter().enumerate() {
            let mods: Vec<&str> = if n >= 5 { vec!["A", "Big"] } else { vec!["A"] };
            session(&mut l, 100 * (n as u64 + 1), &mods, &[], "game");
            l.sessions.last_mut().unwrap().load_secs = Some(*secs);
        }
        let i = load_slower(&l, "42.22", &nothing_changed()).unwrap();
        assert_eq!(i.params["before"], "60");
        let onset = i.onset.unwrap();
        assert_eq!((onset.last_good, onset.first_bad), (Some(500), 600));
        assert!(onset.changes.iter().any(|c| c.kind == "added" && c.mod_id == "Big"));
    }

    #[test]
    fn a_mark_s_cards_carry_the_mod_s_id_not_its_name() {
        let z = std::env::temp_dir().join(format!("pzms-marks-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(z.join("Logs")).unwrap();
        let error = "[17-11-26 05:49:00.000] ERROR: General      f:3> Lua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare> Exception thrown";
        let log = format!("[17-11-26 05:47:58.253] LOG  : General      f:0> version=42.22.2 3d39148846 demo\n{}\n\tjava.lang.RuntimeException: No implementation found for function: get at KahluaThread.call(KahluaThread.java:1).\n\tLua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare(RC_RoomLogic.lua:439)\n[17-11-26 05:49:01.000] LOG  : General      f:3> after\n", error);
        std::fs::write(z.join("Logs").join("s_DebugLog.txt"), log).unwrap();
        let at = learned::line_time(error).unwrap();
        let mut l = Learned::default();
        session(&mut l, at - 60, &["RC_RealisticColdMod", "RC_Fork"], &[], "game");
        l.sessions[0].file = "Logs/s_DebugLog.txt".into();
        l.diary.push(learned::DiaryEvent { event: "mark".into(), at: at + 5, ..Default::default() });
        let names: BTreeMap<String, Vec<String>> = [("Realistic Temperature".to_string(), vec!["RC_RealisticColdMod".to_string()])].into_iter().collect();
        let m = marks(&z, &l, 5, &names);
        let card = &m[0].cards[0];
        assert_eq!((card.mod_id.as_str(), card.mod_name.as_deref()), ("RC_RealisticColdMod", Some("Realistic Temperature")));
        // Two installed mods of that name: the one the session loaded.
        let names: BTreeMap<String, Vec<String>> = [("Realistic Temperature".to_string(), vec!["Other".to_string(), "RC_Fork".to_string()])].into_iter().collect();
        assert_eq!(marks(&z, &l, 5, &names)[0].cards[0].mod_id, "RC_Fork");
        // A name no installed mod has: no id is made up.
        assert_eq!(marks(&z, &l, 5, &BTreeMap::new())[0].cards[0].mod_id, "");
        let _ = std::fs::remove_dir_all(&z);
    }

    #[test]
    fn only_the_logs_of_this_list_are_looked_at_newest_first() {
        let mut l = Learned::default();
        let list = ["A", "B", "C", "D", "E", "F", "G"];
        let other = ["X", "Y", "Z"];
        let logged = |l: &mut Learned, started: u64, mods: &[&str], file: &str| {
            session(l, started, mods, &[], "game");
            l.sessions.last_mut().unwrap().file = file.into();
        };
        logged(&mut l, 100, &list, "Logs/one_DebugLog.txt");
        logged(&mut l, 200, &other, "Logs/two_DebugLog.txt");
        logged(&mut l, 300, &list, "Logs/three_DebugLog.txt");
        logged(&mut l, 400, &list, "console.txt");
        logged(&mut l, 500, &other, "console.txt");
        session(&mut l, 600, &list, &[], "game");
        let active: Vec<String> = list.iter().map(|m| m.to_string()).collect();
        assert_eq!(same_list_logs(&l, &active, 5), vec!["Logs/three_DebugLog.txt", "Logs/one_DebugLog.txt"]);
        assert_eq!(same_list_logs(&l, &active, 1), vec!["Logs/three_DebugLog.txt"]);
        let others: Vec<String> = other.iter().map(|m| m.to_string()).collect();
        assert_eq!(same_list_logs(&l, &others, 5), vec!["console.txt", "Logs/two_DebugLog.txt"]);
        assert!(same_list_logs(&l, &[], 5).is_empty());
    }

    #[test]
    fn fixes_noted_at_once_are_all_kept() {
        let z = std::env::temp_dir().join(format!("pzms-brain-fixes-race-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&z);
        std::fs::create_dir_all(&z).unwrap();
        let writers: Vec<_> = (0..4)
            .map(|w| {
                let z = z.clone();
                std::thread::spawn(move || {
                    for i in 0..25 {
                        note_fix(&z, &format!("Mod{}_{}", w, i), "switch_off", "lua_error", None).unwrap();
                    }
                })
            })
            .collect();
        for w in writers {
            w.join().unwrap();
        }
        assert_eq!(load_fixes(&z).len(), 100);
        let _ = std::fs::remove_dir_all(&z);
    }
}
