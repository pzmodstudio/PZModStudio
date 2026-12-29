pub mod checks;
pub mod commands;
pub mod diary;
pub mod mcp;

use serde::{de::DeserializeOwned, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

pub const FEEDBACK: &str = "PZModStudio_BrainFeedback.jsonl";
pub const ASKED: &str = "PZModStudio_BrainAsked.json";
pub const CHECKS: &str = "PZModStudio_DidItWork.json";
pub const LESSONS: &str = "PZModStudio_DiaryLessons.json";
pub const JOURNAL: &str = "PZModStudio_DiaryJournal.jsonl";
pub const EDITS: &str = "PZModStudio_DiaryEdits.json";
pub const LAST_OPEN: &str = "PZModStudio_LastOpen.json";

pub fn file(zomboid: &Path, name: &str) -> PathBuf {
    crate::studio_home::zfile(zomboid, name)
}

pub fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn read_json<T: DeserializeOwned + Default>(path: &Path) -> T {
    std::fs::read_to_string(path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn parent_dir(path: &Path) -> Result<(), String> {
    match path.parent() {
        Some(p) => std::fs::create_dir_all(p).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

pub fn write_json<T: Serialize + DeserializeOwned>(path: &Path, value: &T) -> Result<(), String> {
    parent_dir(path)?;
    crate::load_order::ini_parser::guard_overwrite::<T>(path)?;
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(path, text).map_err(|e| e.to_string())
}

pub fn read_lines<T: DeserializeOwned>(path: &Path) -> Vec<T> {
    std::fs::read_to_string(path).map(|t| t.lines().filter_map(|l| serde_json::from_str(l.trim()).ok()).collect()).unwrap_or_default()
}

pub fn append_lines<T: Serialize>(path: &Path, items: &[T]) -> Result<(), String> {
    if items.is_empty() {
        return Ok(());
    }
    parent_dir(path)?;
    let mut text = String::new();
    for item in items {
        text.push_str(&serde_json::to_string(item).map_err(|e| e.to_string())?);
        text.push('\n');
    }
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path).map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes()).map_err(|e| e.to_string())
}

pub fn zomboid_of(paths: &crate::vfs::StudioPaths) -> Result<PathBuf, String> {
    Ok(crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?)
}

pub mod feedback {
    use super::{append_lines, file, now_secs, read_lines, FEEDBACK};
    use crate::rules::learned::{Learned, LearnedSession};
    use serde::{Deserialize, Serialize};
    use std::collections::BTreeMap;
    use std::path::Path;

    pub const ANSWERS: &[&str] = &["yes", "no", "unsure"];
    const EVIDENCE: usize = 5;

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
    pub struct Target {
        pub kind: String,
        pub code: String,
        pub mod_id: String,
        #[serde(default)]
        pub key: Option<String>,
        #[serde(default)]
        pub title: Option<String>,
        #[serde(default)]
        pub extra: BTreeMap<String, String>,
    }

    impl Target {
        pub fn id(&self) -> String {
            let fix_at = self.extra.get("fix_at").map(String::as_str).unwrap_or("");
            [self.kind.as_str(), &self.code, &self.mod_id, self.key.as_deref().unwrap_or(""), fix_at].join("|")
        }
    }

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
    pub struct Feedback {
        pub at: u64,
        pub target: Target,
        pub answer: String,
        #[serde(default)]
        pub sessions: Vec<String>,
        #[serde(default)]
        pub app_version: String,
    }

    pub fn current(events: &[Feedback]) -> Vec<Feedback> {
        let mut out: Vec<Feedback> = Vec::new();
        for e in events {
            let id = e.target.id();
            out.retain(|f| f.target.id() != id);
            if !e.answer.is_empty() {
                out.push(e.clone());
            }
        }
        out
    }

    fn has_error(l: &Learned, s: &LearnedSession, mod_id: &str, key: Option<&str>) -> bool {
        s.errors.iter().filter_map(|i| l.errors.get(*i as usize)).any(|e| e.mod_id == mod_id && key.is_none_or(|k| e.key == k))
    }

    fn loaded(l: &Learned, s: &LearnedSession, mod_id: &str) -> bool {
        s.loaded.iter().any(|i| l.ids.get(*i as usize).is_some_and(|m| m == mod_id))
    }

    pub fn evidence(l: &Learned, t: &Target) -> Vec<String> {
        let pick = |f: &dyn Fn(&LearnedSession) -> bool| -> Vec<String> { l.sessions.iter().rev().filter(|s| f(s)).take(EVIDENCE).map(|s| s.id.clone()).collect() };
        if !t.mod_id.is_empty() {
            let key = t.key.as_deref().filter(|k| l.errors.iter().any(|e| e.mod_id == t.mod_id && e.key == *k));
            for found in [pick(&|s| has_error(l, s, &t.mod_id, key)), pick(&|s| loaded(l, s, &t.mod_id))] {
                if !found.is_empty() {
                    return found;
                }
            }
        }
        pick(&|_| true)
    }

    pub fn make(l: &Learned, target: Target, answer: &str, at: u64) -> Result<Feedback, String> {
        if !answer.is_empty() && !ANSWERS.contains(&answer) {
            return Err(format!("answer is yes, no, unsure or empty (undo), not '{}'", answer));
        }
        if target.kind.is_empty() {
            return Err("target.kind is required".to_string());
        }
        let sessions = if target.kind == "observation" { target.extra.get("session").cloned().into_iter().collect() } else { evidence(l, &target) };
        Ok(Feedback { at, target, answer: answer.to_string(), sessions, app_version: env!("CARGO_PKG_VERSION").to_string() })
    }

    pub fn record(zomboid: &Path, l: &Learned, target: Target, answer: &str) -> Result<Feedback, String> {
        let f = make(l, target, answer, now_secs())?;
        append_lines(&file(zomboid, FEEDBACK), std::slice::from_ref(&f))?;
        Ok(f)
    }

    pub fn history(zomboid: &Path) -> Vec<Feedback> {
        read_lines(&file(zomboid, FEEDBACK))
    }

    pub fn load(zomboid: &Path) -> Vec<Feedback> {
        current(&history(zomboid))
    }
}

pub mod followup {
    use super::feedback::{self, Target};
    use super::{file, now_secs, read_json, write_json, ASKED};
    use crate::rules::brain::{self, FixOutcome, FixRecord};
    use crate::rules::learned::Learned;
    use serde::{Deserialize, Serialize};
    use std::collections::{BTreeMap, BTreeSet};
    use std::path::Path;

    pub const PER_DAY: usize = 2;
    pub const DAY: u64 = 86_400;
    pub const MAX_AGE: u64 = 30 * DAY;
    const KEPT: usize = 200;

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
    pub struct FollowUp {
        pub fix: FixRecord,
        pub verdict: String,
        pub after: u32,
        pub after_bad: u32,
        pub before_bad: u32,
    }

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
    pub struct Asked {
        pub fix_at: u64,
        pub mod_id: String,
        pub action: String,
        pub asked_at: u64,
    }

    pub fn fix_target(f: &FixRecord) -> Target {
        let mut extra = BTreeMap::new();
        extra.insert("fix_at".to_string(), f.at.to_string());
        extra.insert("action".to_string(), f.action.clone());
        Target { kind: "fix".to_string(), code: f.code.clone(), mod_id: f.mod_id.clone(), key: f.key.clone(), title: None, extra }
    }

    fn same(a: &Asked, f: &FixRecord) -> bool {
        a.fix_at == f.at && a.mod_id == f.mod_id && a.action == f.action
    }

    pub fn played_after(l: &Learned, at: u64, now: u64) -> u32 {
        l.sessions.iter().filter(|s| s.kind == "client" && s.started >= at && !s.is_live(now)).count() as u32
    }

    pub fn pick(outcomes: &[(FixOutcome, u32)], asked: &[Asked], answered: &BTreeSet<String>, now: u64, game_running: bool) -> Option<FollowUp> {
        if game_running || asked.iter().filter(|a| now.saturating_sub(a.asked_at) < DAY).count() >= PER_DAY {
            return None;
        }
        let mut ready: Vec<&(FixOutcome, u32)> = outcomes
            .iter()
            .filter(|(o, played)| {
                let f = &o.fix;
                let tried = if f.action == "disable_mod" { *played >= 1 } else { o.after >= 1 };
                tried && now.saturating_sub(f.at) <= MAX_AGE && !asked.iter().any(|a| same(a, f)) && !answered.contains(&fix_target(f).id())
            })
            .collect();
        ready.sort_by_key(|(o, _)| std::cmp::Reverse(o.fix.at));
        ready.first().map(|(o, _)| FollowUp { fix: o.fix.clone(), verdict: o.verdict.clone(), after: o.after, after_bad: o.after_bad, before_bad: o.before_bad })
    }

    pub fn mark(asked: &mut Vec<Asked>, f: &FixRecord, now: u64) -> bool {
        if asked.iter().any(|a| same(a, f)) {
            return false;
        }
        asked.push(Asked { fix_at: f.at, mod_id: f.mod_id.clone(), action: f.action.clone(), asked_at: now });
        if asked.len() > KEPT {
            let drop = asked.len() - KEPT;
            asked.drain(..drop);
        }
        true
    }

    pub fn outcomes(l: &Learned, fixes: &[FixRecord], now: u64) -> Vec<(FixOutcome, u32)> {
        fixes.iter().map(|f| (brain::fix_outcome(l, f), played_after(l, f.at, now))).collect()
    }

    pub fn next(paths: &crate::vfs::StudioPaths) -> Option<FollowUp> {
        let running = crate::sandbox::find_running_pz_pid().is_some();
        if running {
            return None;
        }
        let (z, catalog, _) = brain::context(paths, Some(vec![]))?;
        let mut l = crate::rules::learned::load(&z);
        let mut fixes = brain::load_fixes(&z);
        let renames = brain::renames(&l, &catalog);
        brain::under_ids_now(&mut l, &mut fixes, &renames);
        let now = now_secs();
        let asked: Vec<Asked> = read_json(&file(&z, ASKED));
        let answered: BTreeSet<String> = feedback::load(&z).iter().map(|f| f.target.id()).collect();
        pick(&outcomes(&l, &fixes, now), &asked, &answered, now, running)
    }

    pub fn shown(zomboid: &Path, f: &FixRecord) -> Result<(), String> {
        let path = file(zomboid, ASKED);
        let mut asked: Vec<Asked> = read_json(&path);
        if mark(&mut asked, f, now_secs()) {
            write_json(&path, &asked)?;
        }
        Ok(())
    }
}

pub mod away {
    use super::{file, now_secs, read_json, write_json, LAST_OPEN};
    use crate::rules::brain::{ErrorBrief, PeriodReport};
    use crate::rules::learned::Learned;
    use serde::{Deserialize, Serialize};

    pub const ABSENT: u64 = 8 * 3600;
    const NAMED: usize = 3;

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
    pub struct AwayLine {
        pub since: u64,
        pub sessions: u32,
        pub went_badly: u32,
        pub new_errors: Vec<ErrorBrief>,
        pub worked: Vec<String>,
        pub not_worked: Vec<String>,
        pub updated: u32,
        pub confidence: String,
    }

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
    pub struct LastOpen {
        pub at: u64,
    }

    pub fn error_sessions(l: &Learned, since: u64, e: &ErrorBrief) -> u32 {
        l.sessions
            .iter()
            .filter(|s| s.started >= since && s.errors.iter().filter_map(|i| l.errors.get(*i as usize)).any(|x| x.mod_id == e.mod_id && x.code == e.code && x.title == e.title))
            .count() as u32
    }

    pub fn line(r: &PeriodReport, first_error_sessions: u32) -> Option<AwayLine> {
        let by = |v: &str| -> Vec<String> { r.fixes.iter().filter(|o| o.verdict == v).map(|o| o.fix.mod_id.clone()).collect() };
        let updated = r.changes.as_ref().map(|c| c.changes.iter().filter(|x| x.kind == "updated").count() as u32).unwrap_or(0);
        let a = AwayLine {
            since: r.since,
            sessions: r.sessions,
            went_badly: r.went_badly.min(r.sessions),
            new_errors: r.new_errors.iter().take(NAMED).cloned().collect(),
            worked: by("worked"),
            not_worked: by("not_worked"),
            updated,
            confidence: match (r.new_errors.is_empty(), first_error_sessions) {
                (true, _) => "sure",
                (false, n) if n >= 3 => "sure",
                (false, 2) => "likely",
                _ => "guess",
            }
            .to_string(),
        };
        let real = a.went_badly > 0 || !a.new_errors.is_empty() || !a.worked.is_empty() || !a.not_worked.is_empty() || a.updated > 0;
        real.then_some(a)
    }

    pub fn absent_since(last: u64, now: u64) -> Option<u64> {
        (last > 0 && now.saturating_sub(last) >= ABSENT).then_some(last)
    }

    pub fn on_open(paths: &crate::vfs::StudioPaths) -> Option<AwayLine> {
        let z = super::zomboid_of(paths).ok()?;
        let path = file(&z, LAST_OPEN);
        let last: LastOpen = read_json(&path);
        let now = now_secs();
        let _ = write_json(&path, &LastOpen { at: now });
        let since = absent_since(last.at, now)?;
        let report = crate::rules::brain::period_report_for(paths, since);
        let n = report.new_errors.first().map(|e| error_sessions(&crate::rules::learned::load(&z), since, e)).unwrap_or(0);
        line(&report, n)
    }
}

pub mod lessons {
    use super::feedback::Feedback;
    use crate::rules::brain::FixOutcome;
    use crate::rules::learned::LearnedIssue;
    use serde::{Deserialize, Serialize};
    use std::collections::BTreeMap;

    #[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
    pub struct Lesson {
        pub id: String,
        pub kind: String,
        pub mod_id: String,
        pub since: u64,
        #[serde(default)]
        pub until: Option<u64>,
        #[serde(default)]
        pub code: String,
        #[serde(default)]
        pub title: String,
        #[serde(default)]
        pub key: Option<String>,
        #[serde(default)]
        pub params: BTreeMap<String, String>,
        #[serde(default)]
        pub action: String,
        pub verdict: String,
        pub sessions: u32,
        pub bad: u32,
        pub confidence: String,
        #[serde(default)]
        pub fixed_by: Option<String>,
        #[serde(default)]
        pub player: Option<String>,
        #[serde(default)]
        pub text: String,
    }

    pub fn error_confidence(seen: u32, on: u32) -> &'static str {
        if seen >= 5 && seen * 2 >= on {
            "sure"
        } else if seen >= 3 {
            "likely"
        } else {
            "guess"
        }
    }

    pub fn fix_confidence(o: &FixOutcome) -> &'static str {
        match o.verdict.as_str() {
            "worked" if o.after >= 4 => "sure",
            "worked" if o.after >= 2 => "likely",
            "not_worked" if o.after >= 3 && o.after_bad * 2 >= o.after => "sure",
            "not_worked" if o.after >= 2 => "likely",
            _ => "guess",
        }
    }

    fn day(t: u64) -> String {
        let days = (t / 86_400) as i64;
        let (y, m, d) = civil(days);
        format!("{:04}-{:02}-{:02}", y, m, d)
    }

    fn civil(z: i64) -> (i64, u32, u32) {
        let z = z + 719_468;
        let era = z.div_euclid(146_097);
        let doe = z - era * 146_097;
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
        let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
        (yoe + era * 400 + i64::from(m <= 2), m, d)
    }

    fn player_of<'a>(feedback: &'a [Feedback], f: impl Fn(&Feedback) -> bool) -> Option<&'a Feedback> {
        feedback.iter().filter(|x| f(x)).max_by_key(|x| x.at)
    }

    pub fn from_issue(i: &LearnedIssue, outcomes: &[FixOutcome], feedback: &[Feedback]) -> Lesson {
        let fixed_by = outcomes
            .iter()
            .filter(|o| o.fix.mod_id == i.mod_id && o.verdict == "worked" && o.fix.key.as_ref().is_none_or(|k| *k == i.key))
            .max_by_key(|o| o.fix.at)
            .map(|o| o.fix.action.clone());
        let player = player_of(feedback, |f| !matches!(f.target.kind.as_str(), "fix" | "observation") && f.target.mod_id == i.mod_id && f.target.key.as_deref() == Some(i.key.as_str()));
        let verdict = if i.closed { "stopped" } else { "fails" };
        let text = match verdict {
            "stopped" => format!("{} to {}: {} failed with \"{}\"; then it stopped.", day(i.first_seen), day(i.last_seen), i.mod_id, i.title),
            _ => format!("Since {}, {} fails with \"{}\" ({} of {} games).", day(i.first_seen), i.mod_id, i.title, i.seen, i.on),
        };
        Lesson {
            id: format!("error|{}|{}", i.mod_id, i.key),
            kind: "error".to_string(),
            mod_id: i.mod_id.clone(),
            since: i.first_seen,
            until: i.closed.then_some(i.last_seen),
            code: i.code.clone(),
            title: i.title.clone(),
            key: Some(i.key.clone()),
            params: i.params.clone(),
            action: String::new(),
            verdict: verdict.to_string(),
            sessions: i.on,
            bad: i.seen,
            confidence: error_confidence(i.seen, i.on).to_string(),
            fixed_by: fixed_by.clone(),
            player: player.map(|f| f.answer.clone()),
            text: match fixed_by {
                Some(a) => format!("{} Fixed by {}.", text, a),
                None => text,
            },
        }
    }

    pub fn from_fix(o: &FixOutcome, feedback: &[Feedback]) -> Option<Lesson> {
        if o.verdict == "no_errors_before" {
            return None;
        }
        let f = &o.fix;
        let at = f.at.to_string();
        let player = player_of(feedback, |x| x.target.kind == "fix" && x.target.mod_id == f.mod_id && x.target.extra.get("fix_at") == Some(&at));
        Some(Lesson {
            id: format!("fix|{}|{}|{}", f.mod_id, f.action, f.at),
            kind: "fix".to_string(),
            mod_id: f.mod_id.clone(),
            since: f.at,
            code: f.code.clone(),
            key: f.key.clone(),
            action: f.action.clone(),
            verdict: o.verdict.clone(),
            sessions: o.after,
            bad: o.after_bad,
            confidence: fix_confidence(o).to_string(),
            player: player.map(|x| x.answer.clone()),
            text: format!("On {}, {} on {}: {} ({} of {} games after it with the error).", day(f.at), f.action, f.mod_id, o.verdict, o.after_bad, o.after),
            ..Lesson::default()
        })
    }

    pub fn derive(issues: &[LearnedIssue], outcomes: &[FixOutcome], feedback: &[Feedback]) -> Vec<Lesson> {
        let mut by_id: BTreeMap<String, Lesson> = BTreeMap::new();
        for i in issues {
            let l = from_issue(i, outcomes, feedback);
            if by_id.get(&l.id).is_none_or(|old| l.bad > old.bad) {
                by_id.insert(l.id.clone(), l);
            }
        }
        for l in outcomes.iter().filter_map(|o| from_fix(o, feedback)) {
            by_id.insert(l.id.clone(), l);
        }
        let mut out: Vec<Lesson> = by_id.into_values().collect();
        out.sort_by(|a, b| b.since.cmp(&a.since).then(a.id.cmp(&b.id)));
        out
    }
}

#[cfg(test)]
mod tests {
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

    pub(super) fn fix(at: u64, action: &str) -> FixRecord {
        FixRecord { at, mod_id: "A".into(), action: action.into(), code: "learned_issue".into(), key: Some("k1".into()) }
    }

    pub(super) fn outcome(f: FixRecord, verdict: &str, after: u32, after_bad: u32) -> FixOutcome {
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
        let observation = feedback::make(&l, target("observation", Some("k1")), "yes", 2).unwrap();
        assert!(observation.sessions.is_empty());
        assert_ne!(observation.target.id(), f.target.id());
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

    pub(super) fn issue(seen: u32, on: u32, closed: bool) -> LearnedIssue {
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
}
