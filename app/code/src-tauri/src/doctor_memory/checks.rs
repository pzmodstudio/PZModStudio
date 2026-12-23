use super::feedback::Target;
use super::followup::{fix_target, FollowUp, MAX_AGE};
use super::{file, read_json, write_json, CHECKS};
use serde::{Deserialize, Serialize};
use std::path::Path;

const KEPT: usize = 200;
const SAME_FIX: u64 = 600;
pub const RESULTS: &[&str] = &["checking", "fixed", "still"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Check {
    pub id: String,
    pub target: Target,
    pub at: u64,
    #[serde(default)]
    pub recheck: String,
    #[serde(default)]
    pub checked_at: u64,
    #[serde(default)]
    pub ask: bool,
    #[serde(default)]
    pub answer: String,
    #[serde(default)]
    pub answered_at: u64,
    #[serde(default)]
    pub played: u32,
    #[serde(default)]
    pub brain: String,
}

pub fn new_check(target: Target, at: u64, ask: bool) -> Check {
    Check { id: target.id(), target, at, ask, ..Default::default() }
}

pub fn upsert(list: &mut Vec<Check>, c: Check) {
    list.retain(|x| x.id != c.id);
    list.push(c);
}

pub fn set_recheck(list: &mut [Check], id: &str, result: &str, now: u64) -> Result<(), String> {
    if !RESULTS.contains(&result) {
        return Err(format!("result is checking, fixed or still, not '{}'", result));
    }
    let c = list.iter_mut().find(|c| c.id == id).ok_or_else(|| format!("no check '{}'", id))?;
    c.recheck = result.to_string();
    c.checked_at = now;
    Ok(())
}

pub fn mark_game_open(list: &mut [Check], target: &Target) -> Result<(), String> {
    let id = target.id();
    let c = list.iter_mut().find(|c| c.id == id).ok_or_else(|| format!("no check '{}'", id))?;
    c.target.extra.insert("game_open".to_string(), "1".to_string());
    Ok(())
}

pub fn set_answer(list: &mut Vec<Check>, target: &Target, answer: &str, now: u64) {
    let id = target.id();
    match list.iter_mut().find(|c| c.id == id) {
        Some(c) => {
            c.answer = answer.to_string();
            c.answered_at = now;
        }
        None if !answer.is_empty() => list.push(Check { answer: answer.to_string(), answered_at: now, ..new_check(target.clone(), now, true) }),
        None => {}
    }
}

pub fn trim(list: &mut Vec<Check>, now: u64) {
    list.retain(|c| now.saturating_sub(c.at) <= MAX_AGE);
    if list.len() > KEPT {
        let drop = list.len() - KEPT;
        list.drain(..drop);
    }
}

fn same_fix(c: &Check, f: &FollowUp) -> bool {
    c.target.kind == "fix"
        && c.target.mod_id == f.fix.mod_id
        && c.target.code == f.fix.code
        && c.target.extra.get("action").is_some_and(|a| *a == f.fix.action)
        && c.at.abs_diff(f.fix.at) <= SAME_FIX
}

pub fn from_followup(f: &FollowUp) -> Check {
    let mut c = new_check(fix_target(&f.fix), f.fix.at, true);
    c.brain = f.verdict.clone();
    c.recheck = "fixed".to_string();
    c
}

pub fn shown(list: &[Check], follow: Option<&FollowUp>, played: &dyn Fn(u64) -> u32, now: u64) -> Vec<Check> {
    let mut out: Vec<Check> = list.iter().filter(|c| now.saturating_sub(c.at) <= MAX_AGE).cloned().collect();
    if let Some(f) = follow {
        match out.iter_mut().find(|c| c.id == fix_target(&f.fix).id() || same_fix(c, f)) {
            Some(c) => c.brain = f.verdict.clone(),
            None => out.push(from_followup(f)),
        }
    }
    for c in out.iter_mut() {
        c.played = played(c.at);
    }
    out
}

pub fn waiting(c: &Check) -> bool {
    c.ask && c.answer.is_empty() && c.recheck != "checking" && (c.target.kind != "fix" || c.played >= 1)
}

pub fn load(zomboid: &Path) -> Vec<Check> {
    read_json(&file(zomboid, CHECKS))
}

pub fn save(zomboid: &Path, list: &[Check]) -> Result<(), String> {
    write_json(&file(zomboid, CHECKS), &list.to_vec())
}

pub fn change(zomboid: &Path, now: u64, f: impl FnOnce(&mut Vec<Check>) -> Result<(), String>) -> Result<Vec<Check>, String> {
    let mut list = load(zomboid);
    f(&mut list)?;
    trim(&mut list, now);
    save(zomboid, &list)?;
    Ok(list)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rules::brain::FixRecord;
    use std::collections::BTreeMap;

    fn fix(mod_id: &str, action: &str, at: u64) -> Target {
        let mut extra = BTreeMap::new();
        extra.insert("action".to_string(), action.to_string());
        extra.insert("fix_at".to_string(), at.to_string());
        Target { kind: "fix".into(), code: "learned_issue".into(), mod_id: mod_id.into(), key: None, title: None, extra }
    }

    fn follow(mod_id: &str, at: u64) -> FollowUp {
        FollowUp { fix: FixRecord { at, mod_id: mod_id.into(), action: "disable_mod".into(), code: "learned_issue".into(), key: None }, verdict: "worked".into(), after: 2, after_bad: 0, before_bad: 3 }
    }

    #[test]
    fn game_open_is_marked_without_touching_the_recheck() {
        let mut list = vec![new_check(fix("A", "disable_mod", 10), 10, false)];
        let id = list[0].id.clone();
        set_recheck(&mut list, &id, "fixed", 12).unwrap();
        mark_game_open(&mut list, &fix("A", "disable_mod", 10)).unwrap();
        assert_eq!(list[0].recheck, "fixed");
        assert_eq!(list[0].checked_at, 12);
        assert_eq!(list[0].target.extra.get("game_open").map(String::as_str), Some("1"));
        assert_eq!(list[0].id, id);
        assert!(mark_game_open(&mut list, &fix("B", "disable_mod", 10)).is_err());
    }

    #[test]
    fn upsert_replaces_the_same_check() {
        let mut list = vec![];
        upsert(&mut list, new_check(fix("A", "disable_mod", 10), 10, true));
        upsert(&mut list, new_check(fix("A", "disable_mod", 10), 10, false));
        assert_eq!(list.len(), 1);
        assert!(!list[0].ask);
    }

    #[test]
    fn recheck_takes_only_known_results() {
        let mut list = vec![new_check(fix("A", "enable_mod", 10), 10, false)];
        let id = list[0].id.clone();
        assert!(set_recheck(&mut list, &id, "maybe", 20).is_err());
        set_recheck(&mut list, &id, "fixed", 20).unwrap();
        assert_eq!((list[0].recheck.as_str(), list[0].checked_at), ("fixed", 20));
        assert!(set_recheck(&mut list, "nope", "fixed", 20).is_err());
    }

    #[test]
    fn an_answer_lands_on_the_check_or_starts_one() {
        let t = fix("A", "disable_mod", 10);
        let mut list = vec![new_check(t.clone(), 10, true)];
        set_answer(&mut list, &t, "no", 30);
        assert_eq!((list[0].answer.as_str(), list[0].answered_at), ("no", 30));
        let card = Target { kind: "card".into(), code: "x".into(), mod_id: "B".into(), ..Default::default() };
        set_answer(&mut list, &card, "yes", 40);
        assert_eq!(list.len(), 2);
        set_answer(&mut list, &Target { kind: "card".into(), code: "y".into(), ..Default::default() }, "", 50);
        assert_eq!(list.len(), 2);
    }

    #[test]
    fn the_brains_follow_up_joins_the_same_list_once() {
        let list = vec![new_check(fix("A", "disable_mod", 1000), 1000, true)];
        let near = shown(&list, Some(&follow("A", 1100)), &|_| 1, 2000);
        assert_eq!(near.len(), 1);
        assert_eq!(near[0].brain, "worked");
        let other = shown(&list, Some(&follow("B", 1100)), &|_| 1, 2000);
        assert_eq!(other.len(), 2);
        assert!(other.iter().all(|c| c.played == 1));
    }

    #[test]
    fn a_fix_is_asked_only_after_a_game_and_once() {
        let mut c = new_check(fix("A", "disable_mod", 10), 10, true);
        c.recheck = "fixed".into();
        assert!(!waiting(&c));
        c.played = 1;
        assert!(waiting(&c));
        c.answer = "yes".into();
        assert!(!waiting(&c));
        let mut quiet = new_check(fix("B", "enable_mod", 10), 10, false);
        quiet.played = 3;
        assert!(!waiting(&quiet));
        let step = new_check(Target { kind: "step".into(), code: "blamed:A".into(), ..Default::default() }, 10, true);
        assert!(waiting(&step));
    }

    #[test]
    fn old_checks_go() {
        let mut list = vec![new_check(fix("A", "disable_mod", 10), 10, true), new_check(fix("B", "disable_mod", MAX_AGE + 100), MAX_AGE + 100, true)];
        trim(&mut list, MAX_AGE + 200);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].target.mod_id, "B");
    }
}
