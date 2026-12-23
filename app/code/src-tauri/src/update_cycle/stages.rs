//! The cycle as a state machine: the facts on disk in, one cycle per build event out, each step
//! done / current / todo / waiting / blocked / unknown. Nothing here reads the disk.

use super::major_minor;
use crate::game_news::BuildEvent;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct FrozenFact {
    pub version: String,
    pub branch: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct ReadyFact {
    /// "42.24".
    pub target: String,
    pub checked_at: u64,
    pub ready: u32,
    pub total: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct Facts {
    /// Oldest first, as the build watch keeps them.
    pub events: Vec<BuildEvent>,
    pub now: u64,
    pub installed_version: Option<String>,
    /// Steam's mounted and chosen branch ("public" for stable); None without Steam's record.
    pub steam_branch: Option<String>,
    pub steam_chosen: Option<String>,
    pub steam_updating: bool,
    pub pre_release_active: bool,
    pub pre_release_version: Option<String>,
    pub frozen: Vec<FrozenFact>,
    pub readiness: Option<ReadyFact>,
    /// Active Workshop mods without a kept copy of the version installed now; None: not known.
    pub keep_missing: Option<u32>,
    pub data_ready: bool,
    /// The pre-release was started with its own data folder (the launch check said so).
    pub played_pre: bool,
    /// Builds ("42.24") the Doctor was brought up to.
    pub doctor_for: Vec<String>,
    /// Build ("42.24") -> game sessions the brain read on it.
    pub sessions: BTreeMap<String, u32>,
    /// Cycle key -> what the player marked: "clean", "close", "try", "not_now", "skip:<step>".
    pub marks: BTreeMap<String, Vec<String>>,
    /// Target build ("42.24") -> the protective steps seen done while its pre-release was out.
    pub protected: BTreeMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Step {
    pub id: String,
    /// done, current, todo, waiting, blocked, unknown, skipped (the player chose to leave it).
    pub state: String,
    pub reason: Option<String>,
    /// Part of "Try the pre-release": never counted, never current unless the player tries it.
    #[serde(default)]
    pub optional: bool,
}

/// What the pre-release's protective steps left for the stable: used, or what is missing.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ProtectNote {
    /// freeze, ready, keep.
    pub step: String,
    /// used, skipped (the player skipped it), missing (never done).
    pub state: String,
    /// used: the frozen version, or "ready/total".
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Cycle {
    /// "pre_release:42.24", "stable:42.24", "game_update:42.24".
    pub key: String,
    pub kind: String,
    pub version: Option<String>,
    pub at: u64,
    /// pre_release: "prepare" while a recommended step is open, then "protected" (ready for when
    /// it becomes stable) or "during" when the player tries it. stable / game_update: "after".
    pub phase: String,
    pub steps: Vec<Step>,
    /// The step the primary button is for; None when every step is done.
    pub current: Option<String>,
    /// Every recommended step done, skipped or impossible: nothing left to push.
    pub done: bool,
    /// pre_release only: "offered" (collapsed), "open" (trying), "hidden" (not now); else "".
    #[serde(default)]
    pub try_it: String,
    /// stable / game_update after a pre-release: what its protective steps left.
    #[serde(default)]
    pub protected: Vec<ProtectNote>,
}

const RECENT: u64 = 30 * 86400;

fn step(id: &str, state: &str, reason: Option<&str>) -> Step {
    Step { id: id.into(), state: state.into(), reason: reason.map(str::to_string), optional: false }
}

fn optional(mut s: Step) -> Step {
    s.optional = true;
    s
}

fn has(marks: &[String], m: &str) -> bool {
    marks.iter().any(|x| x == m)
}

/// A step the player skipped is left as skipped, unless the disk says it got done anyway.
fn apply_skips(steps: &mut [Step], marks: &[String]) {
    for s in steps.iter_mut().filter(|s| s.state != "done") {
        if has(marks, &format!("skip:{}", s.id)) {
            s.state = "skipped".into();
            s.reason = None;
        }
    }
}

fn open(s: &Step) -> bool {
    s.state == "todo" || s.state == "waiting"
}

fn is_stable(b: &str) -> bool {
    b == "public" || b == "stable"
}

fn mm(v: Option<&str>) -> Option<u32> {
    v.and_then(crate::load_order::mod_info::version_dir_int)
}

/// The first recommended step left to do becomes `current` (then the optional ones, only while the
/// player tries them); blocked and skipped steps are passed over. Done = no recommended step open.
fn finish(key: String, kind: &str, version: Option<String>, at: u64, mut steps: Vec<Step>, marks: &[String], trying: bool) -> (Cycle, bool) {
    apply_skips(&mut steps, marks);
    let current = steps.iter().position(|s| !s.optional && open(s)).or_else(|| steps.iter().position(|s| trying && s.optional && open(s)));
    if let Some(i) = current {
        if steps[i].state == "todo" {
            steps[i].state = "current".into();
        }
    }
    let done = steps.iter().filter(|s| !s.optional).all(|s| matches!(s.state.as_str(), "done" | "blocked" | "skipped"));
    let cycle = Cycle { key, kind: kind.into(), version, at, phase: String::new(), current: current.map(|i| steps[i].id.clone()), steps, done, try_it: String::new(), protected: Vec::new() };
    (cycle, done)
}

fn pre_release(f: &Facts, version: &str, at: u64) -> Cycle {
    let target = major_minor(version).unwrap_or_else(|| version.to_string());
    let on_pre = f.steam_branch.as_deref().is_some_and(|b| !is_stable(b));
    let freeze = if f.frozen.iter().any(|x| is_stable(&x.branch)) {
        step("freeze", "done", None)
    } else if on_pre {
        step("freeze", "blocked", Some("steam_moved"))
    } else {
        step("freeze", "todo", None)
    };
    let ready = match &f.readiness {
        Some(r) if r.target == target && r.checked_at >= at => step("ready", "done", None),
        _ => step("ready", "todo", None),
    };
    let keep = match f.keep_missing {
        Some(0) => step("keep", "done", None),
        Some(_) => step("keep", "todo", None),
        None => step("keep", "unknown", None),
    };
    let key = format!("pre_release:{}", target);
    let marks = f.marks.get(&key).cloned().unwrap_or_default();
    let chosen_pre = f.steam_chosen.as_deref().is_some_and(|b| !is_stable(b));
    let switch = if on_pre && !f.steam_updating {
        step("switch", "done", None)
    } else if chosen_pre {
        step("switch", "waiting", Some("downloading"))
    } else if f.steam_branch.is_none() {
        step("switch", "unknown", Some("no_steam"))
    } else {
        step("switch", "todo", None)
    };
    // The data folder can be made without switching branch: done on its own.
    let data = if f.data_ready { step("data", "done", None) } else { step("data", "todo", None) };
    let play = if f.data_ready && f.played_pre {
        step("play", "done", None)
    } else if !on_pre {
        step("play", "todo", Some("needs_switch"))
    } else {
        step("play", "todo", None)
    };
    let started = switch.state == "done" || switch.state == "waiting" || data.state == "done" || play.state == "done";
    let try_it = if has(&marks, "not_now") {
        "hidden"
    } else if has(&marks, "try") || started {
        "open"
    } else {
        "offered"
    };
    let steps = vec![freeze, ready, keep, optional(switch), optional(data), optional(play)];
    let (mut c, done) = finish(key, "pre_release", Some(version.to_string()), at, steps, &marks, try_it == "open");
    c.phase = if !done { "prepare" } else if try_it == "open" { "during" } else { "protected" }.into();
    c.try_it = try_it.into();
    c
}

/// What the pre-release of `target` protected, for the stable or the update that follows it; empty
/// when no pre-release of that build was followed here.
fn protect_notes(f: &Facts, target: &str) -> Vec<ProtectNote> {
    let pre_key = format!("pre_release:{}", target);
    let pre_marks = f.marks.get(&pre_key).cloned().unwrap_or_default();
    let seen = f.protected.get(target).cloned().unwrap_or_default();
    if pre_marks.is_empty() && seen.is_empty() {
        return Vec::new();
    }
    let t = mm(Some(target));
    let none = |id: &str| if has(&pre_marks, &format!("skip:{}", id)) { "skipped" } else { "missing" };
    let note = |id: &str, used: Option<String>| ProtectNote { step: id.into(), state: if used.is_some() { "used".into() } else { none(id).into() }, detail: used };
    let frozen = f
        .frozen
        .iter()
        .filter(|x| is_stable(&x.branch) && t.zip(mm(Some(&x.version))).is_some_and(|(t, v)| v < t))
        .max_by_key(|x| mm(Some(&x.version)))
        .map(|x| x.version.clone());
    let ready = f.readiness.as_ref().filter(|r| r.target == target).map(|r| format!("{}/{}", r.ready, r.total)).or_else(|| has(&seen, "ready").then(String::new));
    let kept = has(&seen, "keep").then(String::new);
    vec![note("freeze", frozen), note("ready", ready), note("keep", kept)]
}

fn after_update(f: &Facts, kind: &str, version: Option<&str>, at: u64) -> Cycle {
    let target = version.and_then(major_minor).or_else(|| f.installed_version.as_deref().and_then(major_minor)).unwrap_or_default();
    let key = format!("{}:{}", kind, target);
    let marks = f.marks.get(&key).cloned().unwrap_or_default();
    let installed = mm(f.installed_version.as_deref());
    let updated = match (installed, mm(Some(&target))) {
        (Some(i), Some(t)) => i >= t,
        _ => false,
    };
    let mut steps = Vec::new();
    if kind == "stable" {
        steps.push(if updated {
            step("update", "done", None)
        } else if f.steam_updating {
            step("update", "waiting", Some("downloading"))
        } else if f.steam_branch.as_deref().is_some_and(|b| !is_stable(b)) {
            step("update", "todo", Some("on_pre_release"))
        } else {
            step("update", "todo", Some("steam_will_update"))
        });
    }
    let doctor = if f.doctor_for.contains(&target) {
        step("doctor", "done", None)
    } else if updated || kind != "stable" {
        step("doctor", "todo", None)
    } else {
        step("doctor", "waiting", Some("after_update"))
    };
    let played = f.sessions.get(&target).copied().unwrap_or(0);
    let summary = if played > 0 { step("summary", "done", None) } else { step("summary", "waiting", Some("play_once")) };
    let clean = if marks.iter().any(|m| m == "clean") { step("clean", "done", None) } else { step("clean", "todo", None) };
    steps.extend([doctor, summary, clean]);
    let (mut c, _) = finish(key, kind, version.map(str::to_string), at, steps, &marks, false);
    c.phase = "after".into();
    c.protected = protect_notes(f, &target);
    c
}

fn stable_reached(f: &Facts, target: Option<u32>) -> bool {
    let Some(t) = target else { return false };
    let at_least = |v: Option<&str>| mm(v).is_some_and(|x| x >= t);
    let on_stable = |b: Option<&str>| b.is_some_and(is_stable);
    f.events.iter().any(|e| match e.kind.as_str() {
        "stable_new" => at_least(e.version.as_deref()),
        "game_updated" => on_stable(e.installed_branch.as_deref()) && at_least(e.installed_version.as_deref()),
        _ => false,
    }) || (on_stable(f.steam_branch.as_deref()) && at_least(f.installed_version.as_deref()))
}

/// The cycles to show, newest first: the open pre-release, and the last stable or game update of
/// the last 30 days. A cycle the player closed is left out.
pub fn cycles(f: &Facts) -> Vec<Cycle> {
    let mut out = Vec::new();
    let newest = |kind: &str| f.events.iter().rev().find(|e| e.kind == kind);
    let stable = newest("stable_new").filter(|e| f.now.saturating_sub(e.at) <= RECENT);
    let update = newest("game_updated").filter(|e| f.now.saturating_sub(e.at) <= RECENT && e.installed_branch.as_deref().is_none_or(is_stable));
    // The newest of the two: a game update right after a new stable is the same update.
    let after = match (stable, update) {
        (Some(s), Some(u)) if u.at > s.at && major_minor(u.installed_version.as_deref().unwrap_or("")) != major_minor(s.version.as_deref().unwrap_or("")) => Some(("game_update", u)),
        (Some(s), _) => Some(("stable", s)),
        (None, Some(u)) => Some(("game_update", u)),
        _ => None,
    };
    if let Some((kind, e)) = after {
        let v = if kind == "stable" { e.version.as_deref() } else { e.installed_version.as_deref() };
        out.push(after_update(f, kind, v, e.at));
    }
    if f.pre_release_active {
        let event = newest("pre_release_new");
        let version = f.pre_release_version.clone().or_else(|| event.and_then(|e| e.version.clone()));
        if let Some(v) = version {
            if !stable_reached(f, mm(Some(&v))) {
                let at = event.filter(|e| e.version.as_deref().and_then(major_minor) == major_minor(&v)).map(|e| e.at).unwrap_or(0);
                out.insert(0, pre_release(f, &v, at));
            }
        }
    }
    out.retain(|c| !f.marks.get(&c.key).is_some_and(|m| m.iter().any(|x| x == "close")));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct Expect {
        key: String,
        phase: String,
        current: Option<String>,
        states: Vec<String>,
        #[serde(default)]
        done: Option<bool>,
        #[serde(default)]
        try_it: Option<String>,
        #[serde(default)]
        protected: Option<Vec<(String, String, Option<String>)>>,
    }

    #[derive(Deserialize)]
    struct Case {
        name: String,
        facts: Facts,
        expect: Vec<Expect>,
    }

    #[test]
    fn switching_to_preview_does_not_start_post_update_checks() {
        let f = Facts {
            now: 9000,
            events: vec![event(8000, "game_updated", "42.23.0", "42.23.0", "pre-release")],
            ..Default::default()
        };
        assert!(cycles(&f).is_empty());
    }

    fn cases() -> Vec<Case> {
        serde_json::from_str(include_str!("testdata/cycles.json")).unwrap()
    }

    #[test]
    fn each_event_walks_its_steps_from_the_facts_on_disk() {
        let cases = cases();
        assert!(cases.len() >= 14);
        for c in cases {
            let got = cycles(&c.facts);
            assert_eq!(got.len(), c.expect.len(), "{}: {:?}", c.name, got);
            for (g, e) in got.iter().zip(&c.expect) {
                assert_eq!(g.key, e.key, "{}", c.name);
                assert_eq!(g.phase, e.phase, "{}", c.name);
                assert_eq!(g.current, e.current, "{}", c.name);
                assert_eq!(g.steps.iter().map(|s| s.state.clone()).collect::<Vec<_>>(), e.states, "{}", c.name);
                if let Some(d) = e.done {
                    assert_eq!(g.done, d, "{}", c.name);
                }
                if let Some(t) = &e.try_it {
                    assert_eq!(&g.try_it, t, "{}", c.name);
                }
                if let Some(p) = &e.protected {
                    let got: Vec<_> = g.protected.iter().map(|n| (n.step.clone(), n.state.clone(), n.detail.clone())).collect();
                    assert_eq!(&got, p, "{}", c.name);
                }
            }
        }
    }

    #[test]
    fn a_step_that_cannot_be_done_says_why() {
        let cases = cases();
        let moved = cases.iter().find(|c| c.name.starts_with("Steam moved")).unwrap();
        let cycle = &cycles(&moved.facts)[0];
        assert_eq!(cycle.steps[0].reason.as_deref(), Some("steam_moved"));
        assert_eq!(cycle.steps[2].state, "todo", "mods are kept whatever branch the game is on");
    }

    #[test]
    fn only_the_protective_steps_are_recommended() {
        let cases = cases();
        let first = cases.iter().find(|c| c.name.starts_with("a new pre-release")).unwrap();
        let cycle = &cycles(&first.facts)[0];
        let optional: Vec<_> = cycle.steps.iter().filter(|s| s.optional).map(|s| s.id.as_str()).collect();
        assert_eq!(optional, ["switch", "data", "play"]);
        assert_eq!(cycle.steps[5].reason.as_deref(), Some("needs_switch"));
    }

    #[test]
    fn a_skip_undone_brings_the_step_back() {
        let cases = cases();
        let skipped = cases.iter().find(|c| c.name.starts_with("a skipped recommended step")).unwrap();
        let mut facts = skipped.facts.clone();
        let mut file = crate::update_cycle::CycleFile { marks: facts.marks.clone(), ..Default::default() };
        crate::update_cycle::commands::set_mark(&mut file, "pre_release:42.24", "skip:freeze", false).unwrap();
        facts.marks = file.marks;
        let cycle = &cycles(&facts)[0];
        assert_eq!(cycle.steps[0].state, "current");
        assert_eq!(cycle.current.as_deref(), Some("freeze"));
        assert!(!cycle.done);
        assert_eq!(cycle.phase, "prepare");
    }

    #[test]
    fn a_skip_never_hides_what_the_disk_says_is_done() {
        let cases = cases();
        let c = cases.iter().find(|c| c.name.starts_with("protected and not trying")).unwrap();
        let mut facts = c.facts.clone();
        facts.marks.insert("pre_release:42.24".into(), vec!["skip:freeze".into()]);
        assert_eq!(cycles(&facts)[0].steps[0].state, "done");
    }

    fn event(at: u64, kind: &str, version: &str, installed: &str, branch: &str) -> BuildEvent {
        BuildEvent { at, kind: kind.into(), version: Some(version.into()), branch: branch.into(), installed_version: Some(installed.into()), installed_branch: Some(branch.into()), will_update: false, text: String::new() }
    }

    #[test]
    fn a_pre_release_closes_once_the_stable_build_reaches_it() {
        let mut f = Facts {
            now: 9000,
            events: vec![event(1000, "pre_release_new", "42.23.0-RC4", "42.22.2", "public"), event(8000, "game_updated", "42.23.0", "42.23.0", "public")],
            installed_version: Some("42.23.0".into()),
            steam_branch: Some("public".into()),
            steam_chosen: Some("public".into()),
            pre_release_active: true,
            pre_release_version: Some("42.23.0-RC4".into()),
            ..Default::default()
        };
        let keys = |f: &Facts| cycles(f).into_iter().map(|c| c.key).collect::<Vec<_>>();
        assert_eq!(keys(&f), ["game_update:42.23"]);
        f.installed_version = Some("42.24.1".into());
        assert_eq!(keys(&f), ["game_update:42.23"], "a later stable closes it too");
        f.events.truncate(1);
        f.installed_version = Some("42.23.0-RC4".into());
        f.steam_branch = Some("unstable".into());
        assert_eq!(keys(&f), ["pre_release:42.23"], "still a pre-release while the stable is older");
    }
}
