use super::away::{self, LastOpen};
use super::diary::{self, Edit};
use super::feedback::{self, Feedback, Target};
use super::followup::{self, Asked, DAY};
use super::lessons;
use super::*;
use crate::rules::brain::{ErrorBrief, FixOutcome, FixRecord, PeriodReport};
use crate::rules::learned::{Learned, LearnedError, LearnedIssue, LearnedSession};
use std::collections::{BTreeMap, BTreeSet};

fn error(mod_id: &str, key: &str) -> LearnedError {
    LearnedError { mod_id: mod_id.into(), version: "1".into(), key: key.into(), title: "Boom".into(), code: "lua_error".into(), params: BTreeMap::new(), file: None, line: None, sample: String::new() }
}

fn learned() -> Learned {
    let mut l = Learned { ids: vec!["A".into(), "B".into()], errors: vec![error("A", "k1")], ..Learned::default() };
    for (n, errs) in [(1u64, vec![]), (2, vec![0u32]), (3, vec![0]), (4, vec![])] {
        l.sessions.push(LearnedSession { id: format!("client|{}", n), started: n * 1000, kind: "client".into(), loaded: vec![0, 1], errors: errs, last_line: n * 1000 + 60, ..LearnedSession::default() });
    }
    l
}

fn target(kind: &str, key: Option<&str>) -> Target {
    Target { kind: kind.into(), code: "learned_issue".into(), mod_id: "A".into(), key: key.map(str::to_string), ..Target::default() }
}

fn fix(at: u64, action: &str) -> FixRecord {
    FixRecord { at, mod_id: "A".into(), action: action.into(), code: "learned_issue".into(), key: Some("k1".into()) }
}

fn outcome(f: FixRecord, verdict: &str, after: u32, after_bad: u32) -> FixOutcome {
    FixOutcome { fix: f, before: 4, before_bad: 3, after, after_bad, verdict: verdict.into() }
}

#[test]
fn files_live_in_the_studio_folder_once_chosen() {
    let z = std::path::Path::new("C:/Users/x/Zomboid");
    assert_eq!(crate::studio_home::zfile_in(None, z, FEEDBACK), z.join("PZModStudio_BrainFeedback.jsonl"));
    let home = std::path::Path::new("D:/Studio");
    for name in [FEEDBACK, ASKED, LESSONS, JOURNAL, EDITS, LAST_OPEN] {
        let p = crate::studio_home::zfile_in(Some(home), z, name);
        assert!(p.starts_with(home.join("zomboid")) && p.parent().is_some_and(|d| d.ends_with("brain")), "{}", p.display());
    }
}

#[test]
fn the_latest_answer_wins_and_undo_takes_it_away() {
    let l = learned();
    let yes = feedback::make(&l, target("finding", Some("k1")), "yes", 10).unwrap();
    let no = feedback::make(&l, target("finding", Some("k1")), "no", 20).unwrap();
    let other = feedback::make(&l, target("card", None), "unsure", 30).unwrap();
    assert_eq!(feedback::current(&[yes.clone(), no.clone(), other.clone()]), vec![no.clone(), other.clone()]);
    let undo = feedback::make(&l, target("finding", Some("k1")), "", 40).unwrap();
    assert_eq!(feedback::current(&[yes, no, other.clone(), undo]), vec![other]);
    assert!(feedback::make(&l, target("finding", None), "maybe", 1).is_err());
}

#[test]
fn an_answer_keeps_the_sessions_it_judged() {
    let l = learned();
    let f = feedback::make(&l, target("finding", Some("k1")), "yes", 1).unwrap();
    assert_eq!(f.sessions, vec!["client|3", "client|2"]);
    assert_eq!(f.app_version, env!("CARGO_PKG_VERSION"));
    let card = feedback::make(&l, target("card", Some("not-a-learned-key")), "yes", 1).unwrap();
    assert_eq!(card.sessions, vec!["client|3", "client|2"]);
    let none = feedback::make(&l, Target { kind: "suspect".into(), mod_id: "Gone".into(), ..Target::default() }, "no", 1).unwrap();
    assert_eq!(none.sessions.len(), 4);
}

#[test]
fn the_doctor_follows_up_once_outside_the_game_within_a_budget() {
    let now = 100 * DAY;
    let f1 = fix(now - 3 * DAY, "move_before");
    let f2 = fix(now - 2 * DAY, "move_before");
    let outs = vec![(outcome(f1.clone(), "worked", 2, 0), 2), (outcome(f2.clone(), "waiting", 1, 0), 1)];
    let none = BTreeSet::new();
    assert_eq!(followup::pick(&outs, &[], &none, now, false).unwrap().fix, f2);
    assert!(followup::pick(&outs, &[], &none, now, true).is_none());
    let mut asked: Vec<Asked> = vec![];
    assert!(followup::mark(&mut asked, &f2, now));
    assert!(!followup::mark(&mut asked, &f2, now));
    assert_eq!(followup::pick(&outs, &asked, &none, now, false).unwrap().fix, f1);
    let answered: BTreeSet<String> = [followup::fix_target(&f1).id()].into();
    assert!(followup::pick(&outs, &asked, &answered, now, false).is_none());
    let busy = vec![Asked { fix_at: 1, mod_id: "X".into(), action: "a".into(), asked_at: now - 10 }, Asked { fix_at: 2, mod_id: "X".into(), action: "a".into(), asked_at: now - 20 }];
    assert!(followup::pick(&outs, &busy, &none, now, false).is_none());
    let old = vec![(outcome(fix(now - 40 * DAY, "move_before"), "worked", 3, 0), 3)];
    assert!(followup::pick(&old, &[], &none, now, false).is_none());
    let unplayed = vec![(outcome(fix(now - DAY, "move_before"), "waiting", 0, 0), 0), (outcome(fix(now - DAY, "disable_mod"), "mod_off", 0, 0), 1)];
    assert_eq!(followup::pick(&unplayed, &[], &none, now, false).unwrap().fix.action, "disable_mod");
}

fn issue(seen: u32, on: u32, closed: bool) -> LearnedIssue {
    LearnedIssue {
        mod_id: "A".into(), version: "1".into(), key: "k1".into(), title: "Boom".into(), code: "lua_error".into(), params: BTreeMap::new(),
        file: None, line: None, sample: String::new(), build: "42.13".into(), seen, on, first_seen: 1_765_500_000, last_seen: 1_765_900_000, closed, clean_after: 0, clean_needed: 0,
    }
}

#[test]
fn lessons_say_how_sure_they_are_and_what_fixed_them() {
    assert_eq!(lessons::error_confidence(6, 8), "sure");
    assert_eq!(lessons::error_confidence(3, 9), "likely");
    assert_eq!(lessons::error_confidence(1, 9), "guess");
    let worked = outcome(fix(1_765_600_000, "move_before"), "worked", 4, 0);
    assert_eq!(lessons::fix_confidence(&worked), "sure");
    assert_eq!(lessons::fix_confidence(&outcome(fix(1, "x"), "worked", 2, 0)), "likely");
    assert_eq!(lessons::fix_confidence(&outcome(fix(1, "x"), "waiting", 1, 0)), "guess");
    let said = Feedback { at: 5, target: followup::fix_target(&worked.fix), answer: "yes".into(), sessions: vec![], app_version: String::new() };
    let all = lessons::derive(&[issue(5, 6, false), issue(3, 6, false)], &[worked.clone(), outcome(fix(2, "x"), "no_errors_before", 3, 0)], &[said]);
    assert_eq!(all.len(), 2);
    let err = all.iter().find(|l| l.kind == "error").unwrap();
    assert_eq!((err.bad, err.fixed_by.as_deref(), err.since), (5, Some("move_before"), 1_765_500_000));
    assert!(err.text.starts_with("Since 2025-12-12, A fails"));
    let fx = all.iter().find(|l| l.kind == "fix").unwrap();
    assert_eq!((fx.verdict.as_str(), fx.player.as_deref()), ("worked", Some("yes")));
    let stopped = lessons::from_issue(&issue(4, 9, true), &[], &[]);
    assert_eq!((stopped.verdict.as_str(), stopped.until), ("stopped", Some(1_765_900_000)));
}

#[test]
fn the_journal_notes_each_change_of_mind_and_nothing_on_the_first_build() {
    let before = lessons::derive(&[issue(3, 6, false)], &[], &[]);
    let after = lessons::derive(&[issue(4, 9, true)], &[outcome(fix(9, "disable_mod"), "mod_off", 0, 0)], &[]);
    assert!(diary::changes(None, &after, 50).is_empty());
    assert!(diary::changes(Some(&before), &before, 50).is_empty());
    let j = diary::changes(Some(&before), &after, 50);
    assert_eq!(j.len(), 2);
    let err = j.iter().find(|e| e.lesson == "error|A|k1").unwrap();
    assert_eq!((err.was.as_str(), err.now.as_str(), err.sessions_was, err.sessions_now), ("fails", "stopped", 6, 9));
    assert!(j.iter().any(|e| e.was.is_empty() && e.now == "mod_off"));
    assert_ne!(j[0].id, j[1].id);
}

#[test]
fn the_players_edits_are_kept_and_an_empty_edit_restores_the_line() {
    let mut edits: BTreeMap<String, Edit> = BTreeMap::new();
    diary::apply_edit(&mut edits, "a", Some("  mine ".into()), false, 1);
    diary::apply_edit(&mut edits, "b", None, true, 2);
    assert_eq!(edits["a"].text.as_deref(), Some("mine"));
    assert!(edits["b"].deleted);
    diary::apply_edit(&mut edits, "a", Some(" ".into()), false, 3);
    assert!(!edits.contains_key("a"));
}

#[test]
fn while_away_says_only_what_is_real() {
    assert_eq!(away::absent_since(0, 100_000), None);
    assert_eq!(away::absent_since(1_000, 2_000), None);
    assert_eq!(away::absent_since(1_000, 1_000 + away::ABSENT), Some(1_000));
    let quiet = PeriodReport { since: 5, sessions: 3, ..PeriodReport::default() };
    assert!(away::line(&quiet, 0).is_none());
    let brief = ErrorBrief { mod_id: "A".into(), title: "Boom".into(), code: "lua_error".into(), params: BTreeMap::new(), mod_name: None };
    let bad = PeriodReport { since: 5, sessions: 1, servers: 2, went_badly: 3, new_errors: vec![brief.clone()], fixes: vec![outcome(fix(9, "move_before"), "worked", 2, 0)], ..PeriodReport::default() };
    let a = away::line(&bad, 1).unwrap();
    assert_eq!((a.went_badly, a.confidence.as_str(), a.worked.clone()), (1, "guess", vec!["A".to_string()]));
    assert_eq!(away::line(&bad, 3).unwrap().confidence, "sure");
    let l = learned();
    assert_eq!(away::error_sessions(&l, 2500, &brief), 1);
    assert_eq!(LastOpen::default().at, 0);
}

#[test]
fn plain_files_round_trip_and_skip_broken_lines() {
    let dir = std::env::temp_dir().join(format!("pzms-doctor-memory-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let path = dir.join("brain").join("feedback.jsonl");
    let l = learned();
    let f = feedback::make(&l, target("finding", Some("k1")), "yes", 1).unwrap();
    append_lines(&path, std::slice::from_ref(&f)).unwrap();
    std::fs::OpenOptions::new().append(true).open(&path).and_then(|mut h| std::io::Write::write_all(&mut h, b"not json\n")).unwrap();
    append_lines(&path, std::slice::from_ref(&f)).unwrap();
    assert_eq!(read_lines::<Feedback>(&path).len(), 2);
    let edits = dir.join("edits.json");
    let mut map = BTreeMap::new();
    diary::apply_edit(&mut map, "x", Some("hi".into()), false, 1);
    write_json(&edits, &map).unwrap();
    assert_eq!(read_json::<BTreeMap<String, Edit>>(&edits), map);
    let _ = std::fs::remove_dir_all(&dir);
}
