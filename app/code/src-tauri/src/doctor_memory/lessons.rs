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
    let player = player_of(feedback, |f| f.target.kind != "fix" && f.target.mod_id == i.mod_id && f.target.key.as_deref() == Some(i.key.as_str()));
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
