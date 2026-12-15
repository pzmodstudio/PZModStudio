use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use super::brain::{loaded_ids, mod_on, went_wrong};
use super::doubts::next_best;
use super::learned::{self, Learned, LearnedSession};
use super::stats::{self, Fit, Replay};

pub const SURE: f64 = 0.9;
pub const LIKELY: f64 = 0.6;
pub const GUESS: f64 = 0.3;
const PRECISION: f64 = 0.25;
const MAX_FEATURES: usize = 400;
const TWIN_CORR: f64 = -0.3;
const REPEATED: u32 = 2;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Suspect {
    pub mod_id: String,
    pub with: u32,
    pub with_bad: u32,
    pub without: u32,
    pub without_bad: u32,
    pub confidence: String,
    #[serde(default)]
    pub chance: f64,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub together: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub twins: Vec<String>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub settle_off: String,
}

#[derive(Debug, Clone)]
pub struct Group {
    pub members: Vec<String>,
    pub with: u32,
    pub with_bad: u32,
    pub without: u32,
    pub without_bad: u32,
    pub chance: f64,
}

impl Group {
    pub fn rate_with(&self) -> f64 {
        (1.0 + self.with_bad as f64) / (2.0 + self.with as f64)
    }
    pub fn rate_without(&self) -> f64 {
        (1.0 + self.without_bad as f64) / (2.0 + self.without as f64)
    }
}

pub struct Evidence {
    pub groups: Vec<Group>,
    pub fit: Option<Fit>,
    pub bad: u32,
    pub total: u32,
}

impl Evidence {
    pub fn base_rate(&self) -> f64 {
        (1.0 + self.bad as f64) / (2.0 + self.total as f64)
    }
}

pub fn replay(l: &Learned, now: u64) -> Replay {
    let last = l.sessions.last().map(|s| s.started).unwrap_or(0);
    Replay::new(now, (l.sessions.len() as u64).wrapping_mul(0x100_0000_01B3) ^ last)
}

fn one_per_fatal<'a>(l: &Learned, sessions: Vec<&'a LearnedSession>) -> Vec<&'a LearnedSession> {
    let mut seen: BTreeSet<&str> = BTreeSet::new();
    sessions
        .into_iter()
        .filter(|s| {
            let fatal = s.errors.iter().filter_map(|i| l.errors.get(*i as usize)).find(|e| e.mod_id == learned::NO_MOD);
            fatal.is_none_or(|e| seen.insert(e.key.as_str()))
        })
        .collect()
}

pub fn evidence(l: &Learned, build: &str, what: &str, since: Option<u64>, at: &Replay) -> Evidence {
    let sessions: Vec<&LearnedSession> = l
        .sessions
        .iter()
        .filter(|s| s.kind == "client" && learned::same_build(&s.build, build) && !s.is_live(at.now) && !s.aborted() && since.is_none_or(|x| s.started >= x))
        .collect();
    let sessions = one_per_fatal(l, sessions);
    let bad: Vec<bool> = sessions.iter().map(|s| went_wrong(l, s, what, at.now)).collect();
    let total_bad = bad.iter().filter(|b| **b).count() as u32;
    let mut ev = Evidence { groups: vec![], fit: None, bad: total_bad, total: sessions.len() as u32 };
    if total_bad == 0 {
        return ev;
    }
    let mut ids: BTreeSet<&str> = BTreeSet::new();
    for s in &sessions {
        ids.extend(loaded_ids(l, s));
    }
    let mut patterns: BTreeMap<Vec<bool>, Vec<&str>> = BTreeMap::new();
    for id in ids {
        let on: Vec<bool> = sessions.iter().map(|s| mod_on(l, s, id)).collect();
        if on.iter().any(|x| *x) && on.iter().any(|x| !*x) {
            patterns.entry(on).or_default().push(id);
        }
    }
    let prior = 1.0 / (patterns.len() as f64 + 1.0);
    let mut ons: Vec<Vec<bool>> = Vec::new();
    for (on, members) in patterns {
        let mut g = Group { members: members.iter().map(|m| m.to_string()).collect(), with: 0, with_bad: 0, without: 0, without_bad: 0, chance: 0.0 };
        for (o, b) in on.iter().zip(&bad) {
            if *o {
                g.with += 1;
                g.with_bad += *b as u32;
            } else {
                g.without += 1;
                g.without_bad += *b as u32;
            }
        }
        g.chance = stats::culprit_chance(g.with_bad, g.with, g.without_bad, g.without, prior);
        ev.groups.push(g);
        ons.push(on);
    }
    if ev.groups.len() <= MAX_FEATURES {
        let rows: Vec<Vec<usize>> = (0..sessions.len()).map(|i| (0..ons.len()).filter(|g| ons[*g][i]).collect()).collect();
        ev.fit = stats::logistic_fit(&rows, &bad, ev.groups.len(), PRECISION);
    }
    if let Some(fit) = &ev.fit {
        for (i, g) in ev.groups.iter_mut().enumerate() {
            g.chance *= fit.above_zero(i);
        }
    }
    ev
}

pub fn word(chance: f64) -> &'static str {
    if chance >= SURE {
        "sure"
    } else if chance >= LIKELY {
        "likely"
    } else if chance >= GUESS {
        "guess"
    } else {
        "not_enough"
    }
}

pub fn twins_of(ev: &Evidence, g: usize) -> Vec<usize> {
    let Some(fit) = &ev.fit else { return vec![] };
    (0..ev.groups.len()).filter(|h| *h != g && fit.corr(g, *h) <= TWIN_CORR && ev.groups[*h].with_bad > 0 && ev.groups[*h].rate_with() > ev.groups[*h].rate_without()).collect()
}

pub fn listed(ev: &Evidence) -> Vec<usize> {
    let mut idx: Vec<usize> = (0..ev.groups.len()).filter(|i| ev.groups[*i].chance >= GUESS && ev.groups[*i].with_bad >= REPEATED).collect();
    idx.sort_by(|a, b| {
        let (ga, gb) = (&ev.groups[*a], &ev.groups[*b]);
        gb.chance.partial_cmp(&ga.chance).unwrap_or(std::cmp::Ordering::Equal).then(gb.with_bad.cmp(&ga.with_bad)).then(ga.members.cmp(&gb.members))
    });
    idx.truncate(8);
    idx
}

pub fn from_evidence(ev: &Evidence, at: &Replay) -> Vec<Suspect> {
    let mut rng = at.rng(1);
    listed(ev)
        .into_iter()
        .map(|i| {
            let g = &ev.groups[i];
            let twins = twins_of(ev, i);
            let cands: Vec<usize> = std::iter::once(i).chain(twins.iter().copied()).collect();
            let settle = if g.chance < SURE || cands.len() > 1 || g.members.len() > 1 { next_best(ev, &cands, &mut rng).map(|(m, _)| m).unwrap_or_default() } else { String::new() };
            Suspect {
                mod_id: g.members[0].clone(),
                with: g.with,
                with_bad: g.with_bad,
                without: g.without,
                without_bad: g.without_bad,
                confidence: word(g.chance).to_string(),
                chance: (g.chance * 100.0).round() / 100.0,
                together: g.members[1..].to_vec(),
                twins: twins.iter().map(|h| ev.groups[*h].members[0].clone()).collect(),
                settle_off: settle,
            }
        })
        .collect()
}

pub fn suspects(l: &Learned, build: &str, what: &str, since: Option<u64>, at: &Replay) -> Vec<Suspect> {
    from_evidence(&evidence(l, build, what, since, at), at)
}

#[cfg(test)]
#[path = "suspects_tests.rs"]
mod tests;
