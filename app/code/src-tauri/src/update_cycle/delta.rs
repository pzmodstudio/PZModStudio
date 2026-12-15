//! "3 → 7 ready": the mods ready for a build each time readiness is read, kept with the set
//! before the last change, so what changed since then can be named.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct ReadySnap {
    pub at: u64,
    pub total: u32,
    /// Mods that load on the build (a folder for it, or nothing in the way).
    pub ready: Vec<String>,
    /// Of them, the ones shipping a folder for it.
    pub ships: Vec<String>,
    /// The set before the last change, and when it was seen.
    pub before: Option<Vec<String>>,
    pub before_at: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct ReadyDelta {
    pub target: String,
    pub checked_at: u64,
    pub total: u32,
    pub now: u32,
    /// None: the first reading.
    pub before: Option<u32>,
    pub before_at: Option<u64>,
    pub newly: Vec<String>,
    pub lost: Vec<String>,
    pub ships: Vec<String>,
}

fn sorted(mut v: Vec<String>) -> Vec<String> {
    v.sort();
    v.dedup();
    v
}

pub fn delta_of(target: &str, s: &ReadySnap) -> ReadyDelta {
    let before = s.before.as_ref();
    ReadyDelta {
        target: target.into(),
        checked_at: s.at,
        total: s.total,
        now: s.ready.len() as u32,
        before: before.map(|b| b.len() as u32),
        before_at: s.before_at,
        newly: before.map(|b| s.ready.iter().filter(|m| !b.contains(m)).cloned().collect()).unwrap_or_default(),
        lost: before.map(|b| b.iter().filter(|m| !s.ready.contains(m)).cloned().collect()).unwrap_or_default(),
        ships: s.ships.clone(),
    }
}

/// Keeps this reading; the set before moves back only when the ready set changed.
pub fn record(snaps: &mut BTreeMap<String, ReadySnap>, target: &str, ready: Vec<String>, ships: Vec<String>, total: u32, at: u64) -> ReadyDelta {
    let (ready, ships) = (sorted(ready), sorted(ships));
    let snap = snaps.entry(target.to_string()).or_default();
    if snap.at > 0 && snap.ready != ready {
        snap.before = Some(std::mem::take(&mut snap.ready));
        snap.before_at = Some(snap.at);
    }
    snap.ready = ready;
    snap.ships = ships;
    snap.total = total;
    snap.at = at;
    delta_of(target, snap)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn the_delta_names_what_became_ready_since_the_last_change() {
        let mut snaps = BTreeMap::new();
        let first = record(&mut snaps, "42.24", ids(&["A", "B", "C"]), ids(&["A"]), 9, 100);
        assert_eq!((first.now, first.before, first.newly.len()), (3, None, 0));
        // The same set read again: the change before stays what it was.
        let same = record(&mut snaps, "42.24", ids(&["C", "B", "A"]), ids(&["A"]), 9, 200);
        assert_eq!((same.now, same.before), (3, None));
        let more = record(&mut snaps, "42.24", ids(&["A", "B", "C", "D", "E", "F", "G"]), ids(&["A", "D"]), 9, 300);
        assert_eq!((more.before, more.now, more.before_at), (Some(3), 7, Some(200)));
        assert_eq!(more.newly, ids(&["D", "E", "F", "G"]));
        assert!(more.lost.is_empty());
        let again = record(&mut snaps, "42.24", ids(&["A", "B", "C", "D", "E", "F", "G"]), ids(&["A", "D"]), 9, 400);
        assert_eq!((again.before, again.newly.len(), again.checked_at), (Some(3), 4, 400));
        let lost = record(&mut snaps, "42.24", ids(&["A", "B", "C", "D", "E", "F"]), ids(&["A", "D"]), 9, 500);
        assert_eq!((lost.before, lost.lost.clone()), (Some(7), ids(&["G"])));
        // Another build has its own count.
        assert_eq!(record(&mut snaps, "42.25", ids(&["A"]), vec![], 9, 600).before, None);
    }
}
