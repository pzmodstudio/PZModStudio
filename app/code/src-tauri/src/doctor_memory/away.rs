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
