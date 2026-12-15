//! "After the update": each active mod's errors in the game sessions on the build before and on
//! the new one, from what the brain learned. Broke (errors only on the new build), fixed by
//! themselves (errors only before, played since without), still failing, quiet.

use crate::rules::learned::{same_build, Learned, LearnedSession};
use serde::{Deserialize, Serialize};

/// Sessions of each build looked at, newest first.
const LOOK: usize = 10;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct AfterSummary {
    pub from: String,
    pub to: String,
    pub sessions_before: u32,
    pub sessions_after: u32,
    pub broke: Vec<String>,
    pub fixed: Vec<String>,
    pub still: Vec<String>,
    /// On in the new build's sessions with no error on either build.
    pub quiet: u32,
    /// Active mods not played on the new build yet.
    pub not_played: u32,
}

fn on(l: &Learned, s: &LearnedSession, id: &str) -> bool {
    s.loaded.iter().any(|i| l.ids.get(*i as usize).is_some_and(|m| m == id)) || s.mods.iter().any(|i| l.mods.get(*i as usize).is_some_and(|(m, _)| m == id))
}

fn failed(l: &Learned, s: &LearnedSession, id: &str) -> bool {
    s.errors.iter().filter_map(|i| l.errors.get(*i as usize)).any(|e| e.mod_id == id)
}

fn of_build<'a>(l: &'a Learned, build: &str) -> Vec<&'a LearnedSession> {
    l.sessions.iter().rev().filter(|s| s.kind == "client" && same_build(&s.build, build)).take(LOOK).collect()
}

pub fn summarize(l: &Learned, from: &str, to: &str, active: &[String]) -> AfterSummary {
    let (old, new) = (of_build(l, from), of_build(l, to));
    let mut out = AfterSummary { from: from.into(), to: to.into(), sessions_before: old.len() as u32, sessions_after: new.len() as u32, ..Default::default() };
    for raw in active {
        let id = raw.trim().trim_start_matches('\\');
        let old_on: Vec<_> = old.iter().filter(|s| on(l, s, id)).collect();
        let new_on: Vec<_> = new.iter().filter(|s| on(l, s, id)).collect();
        if new_on.is_empty() {
            out.not_played += 1;
            continue;
        }
        let was = old_on.iter().any(|s| failed(l, s, id));
        let is = new_on.iter().any(|s| failed(l, s, id));
        match (was, is) {
            (false, true) => out.broke.push(id.into()),
            (true, false) => out.fixed.push(id.into()),
            (true, true) => out.still.push(id.into()),
            (false, false) => out.quiet += 1,
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rules::learned::LearnedError;

    fn err(id: &str) -> LearnedError {
        LearnedError { mod_id: id.into(), version: "1".into(), key: format!("k-{}", id), title: String::new(), code: String::new(), params: Default::default(), file: None, line: None, sample: String::new() }
    }

    fn session(started: u64, build: &str, loaded: Vec<u32>, errors: Vec<u32>) -> LearnedSession {
        LearnedSession { id: started.to_string(), started, kind: "client".into(), build: build.into(), loaded, errors, ..Default::default() }
    }

    #[test]
    fn mods_are_told_apart_by_their_errors_before_and_after_the_update() {
        let ids = ["Broke", "Fixed", "Still", "Quiet", "Unplayed"];
        let mut l = Learned { ids: ids.iter().map(|s| s.to_string()).collect(), errors: vec![err("Fixed"), err("Still"), err("Broke")], ..Default::default() };
        l.sessions = vec![
            session(1, "42.23.1", vec![0, 1, 2, 3, 4], vec![0, 1]),
            session(2, "42.23.1", vec![0, 1, 2, 3, 4], vec![1]),
            session(3, "42.24.0", vec![0, 1, 2, 3], vec![1, 2]),
            session(4, "42.24.0", vec![0, 1, 2, 3], vec![]),
        ];
        let active: Vec<String> = ids.iter().map(|s| s.to_string()).collect();
        let s = summarize(&l, "42.23", "42.24", &active);
        assert_eq!((s.sessions_before, s.sessions_after), (2, 2));
        assert_eq!(s.broke, ["Broke"]);
        assert_eq!(s.fixed, ["Fixed"]);
        assert_eq!(s.still, ["Still"]);
        assert_eq!((s.quiet, s.not_played), (1, 1));
    }
}
