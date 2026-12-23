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
mod tests {
    use super::*;
    use crate::rules::doubts;

    pub(crate) fn session(l: &mut Learned, started: u64, mods: &[&str], bad: bool) {
        let mut s = LearnedSession { id: started.to_string(), started, kind: "client".into(), build: "42.22.2".into(), reached: "game".into(), oom: bad, last_line: started + 600, ..Default::default() };
        for m in mods {
            let at = l.ids.iter().position(|x| x == m).unwrap_or_else(|| {
                l.ids.push(m.to_string());
                l.ids.len() - 1
            });
            s.loaded.push(at as u32);
        }
        l.sessions.push(s);
    }

    fn at() -> Replay {
        Replay::new(1_000_000, 9)
    }

    #[test]
    fn the_mod_on_in_the_sessions_that_fail_is_the_suspect() {
        let mut l = Learned::default();
        let base = ["A", "B", "C", "D", "E", "F"];
        let with_bad = ["A", "B", "C", "D", "E", "F", "Bad"];
        for n in 0..6 {
            session(&mut l, 100 + n, &base, false);
        }
        for n in 0..5 {
            session(&mut l, 200 + n, &with_bad, true);
        }
        session(&mut l, 300, &with_bad, false);
        let s = suspects(&l, "42.22", "any", None, &at());
        assert_eq!(s[0].mod_id, "Bad");
        assert_eq!((s[0].with, s[0].with_bad, s[0].without, s[0].without_bad, s[0].confidence.as_str()), (6, 5, 6, 0, "sure"));
        assert!(s.iter().all(|x| x.mod_id == "Bad"), "mods on in every session are never named");
        assert!(s[0].settle_off.is_empty(), "nothing left to settle");
    }

    #[test]
    fn mods_always_on_together_are_one_suspect_and_many_comparisons_raise_the_bar() {
        let mut l = Learned::default();
        for n in 0..6 {
            session(&mut l, 100 + n, &["A", "B"], false);
        }
        for n in 0..5 {
            session(&mut l, 200 + n, &["A", "B", "Pack1", "Pack2"], true);
        }
        let s = suspects(&l, "42.22", "any", None, &at());
        assert_eq!((s[0].mod_id.as_str(), s[0].together.clone()), ("Pack1", vec!["Pack2".to_string()]));
        assert_eq!(s[0].settle_off, "Pack1", "one game without one of them splits the pair");
        let mut l = Learned::default();
        for n in 0..40u64 {
            let own = format!("M{}", n);
            let mine: Vec<&str> = if n == 0 { vec!["X", own.as_str()] } else { vec![own.as_str()] };
            session(&mut l, 100 + n, &mine, false);
        }
        for n in 0..6u64 {
            session(&mut l, 300 + n, &["X", "P1", "P2", "P3", "P4", "P5"], n < 3);
        }
        for n in 0..9u64 {
            session(&mut l, 400 + n, &["Y", "Q1", "Q2", "Q3", "Q4", "Q5"], n == 0);
        }
        let s = suspects(&l, "42.22", "any", None, &at());
        assert!(s.iter().all(|x| x.confidence != "sure"), "3 of 7 among 40 mods is never sure: {:?}", s);
    }

    #[test]
    fn a_mod_often_on_beside_the_culprit_is_told_apart_or_called_a_twin() {
        let mut l = Learned::default();
        let mut rng = Replay::new(0, 3).rng(5);
        for n in 0..80u64 {
            let culprit = n % 2 == 0;
            let friend = if n % 10 == 0 { !culprit } else { culprit };
            let mut mods = vec!["Base"];
            if culprit {
                mods.push("Culprit");
            }
            if friend {
                mods.push("Friend");
            }
            let bad = rng.unit() < if culprit { 0.6 } else { 0.05 };
            session(&mut l, 1000 + n * 10, &mods, bad);
        }
        let s = suspects(&l, "42.22", "any", None, &at());
        assert_eq!(s[0].mod_id, "Culprit", "{:?}", s);
        let friend = s.iter().find(|x| x.mod_id == "Friend");
        assert!(friend.is_none_or(|f| f.chance < s[0].chance && f.confidence != "sure"), "{:?}", s);
    }

    #[test]
    fn one_bad_game_is_not_enough_and_says_what_would_settle_it() {
        let mut l = Learned::default();
        for n in 0..8 {
            session(&mut l, 100 + n, &["A"], false);
        }
        session(&mut l, 200, &["A", "New"], true);
        let s = suspects(&l, "42.22", "any", None, &at());
        assert!(s.is_empty(), "{:?}", s);
        let d = doubts::doubts(&l, "42.22", &at(), &[], &[]);
        assert_eq!(d[0].kind, "not_enough");
        assert_eq!(d[0].settle_off, "New");
    }

    #[test]
    fn the_same_input_and_clock_give_the_same_answer() {
        let mut l = Learned::default();
        for n in 0..10 {
            session(&mut l, 100 + n, &["A", "T1", "T2"][..if n % 3 == 0 { 1 } else { 3 }], n % 3 != 0 && n % 2 == 0);
        }
        let a = suspects(&l, "42.22", "any", None, &replay(&l, 1_000_000));
        let b = suspects(&l, "42.22", "any", None, &replay(&l, 1_000_000));
        assert_eq!(a, b);
        assert_eq!(replay(&l, 5), replay(&l, 5));
    }
}
