use crate::rules::learned::{Learned, LearnedSession};
use crate::rules::stats::{Replay, Rng};
use crate::rules::suspects::{replay, suspects};
use std::collections::BTreeMap;

const PCS: u64 = 300;
const WORDS: [&str; 3] = ["sure", "likely", "guess"];

struct Pc {
    learned: Learned,
    culprit: Option<String>,
}

fn add(l: &mut Learned, started: u64, mods: &[String], bad: bool) {
    let mut s = LearnedSession { id: started.to_string(), started, kind: "client".into(), build: "42.22.2".into(), reached: "game".into(), oom: bad, last_line: started + 3600, ..Default::default() };
    for m in mods {
        let at = l.ids.iter().position(|x| x == m).unwrap_or_else(|| {
            l.ids.push(m.clone());
            l.ids.len() - 1
        });
        s.loaded.push(at as u32);
    }
    l.sessions.push(s);
}

fn pc(rng: &mut Rng) -> Pc {
    let mods = 6 + rng.below(20);
    let sessions = 15 + rng.below(70);
    let base = 0.03 + rng.unit() * 0.1;
    let on_rate: Vec<f64> = (0..mods).map(|_| 0.3 + rng.unit() * 0.65).collect();
    let twin_of: Vec<Option<usize>> = (0..mods).map(|i| (i > 0 && rng.unit() < 0.25).then(|| i - 1)).collect();
    let culprit = (rng.unit() < 0.6).then(|| (rng.below(mods), 0.3 + rng.unit() * 0.5));
    let mut l = Learned::default();
    for n in 0..sessions {
        let mut on: Vec<bool> = Vec::with_capacity(mods);
        for i in 0..mods {
            let v = match twin_of[i] {
                Some(t) if rng.unit() < 0.9 => on[t],
                _ => rng.unit() < on_rate[i],
            };
            on.push(v);
        }
        let rate = match culprit {
            Some((c, r)) if on[c] => r,
            _ => base,
        };
        let bad = rng.unit() < rate;
        let mut list: Vec<String> = vec!["Lib".into(), "Map".into()];
        list.extend((0..mods).filter(|i| on[*i]).map(|i| format!("M{:02}", i)));
        add(&mut l, 1_000_000 + n as u64 * 7200, &list, bad);
    }
    Pc { learned: l, culprit: culprit.map(|(c, _)| format!("M{:02}", c)) }
}

pub fn tally() -> BTreeMap<&'static str, (u32, u32)> {
    let mut out: BTreeMap<&'static str, (u32, u32)> = WORDS.iter().map(|w| (*w, (0, 0))).collect();
    for n in 0..PCS {
        let mut rng = Replay::new(0, 0xCA1B + n).rng(0);
        let Pc { learned, culprit } = pc(&mut rng);
        let now = learned.sessions.last().map(|s| s.last_line).unwrap_or(0) + 86_400;
        for s in suspects(&learned, "42.22", "any", None, &replay(&learned, now)) {
            let right = culprit.as_ref().is_some_and(|c| *c == s.mod_id || s.together.contains(c));
            if let Some(e) = WORDS.iter().position(|w| *w == s.confidence).and_then(|i| out.get_mut(WORDS[i])) {
                e.0 += right as u32;
                e.1 += 1;
            }
        }
    }
    out
}

pub fn line() -> String {
    let t = tally();
    let part = |w: &str, label: &str| {
        let (right, said) = t.get(w).copied().unwrap_or((0, 0));
        let pct = if said == 0 { "-".to_string() } else { format!("{}%", right * 100 / said) };
        format!("{} right {}/{} ({})", label, right, said, pct)
    };
    format!(
        "Calibration ({} simulated PCs, seeded; target: \"sure\" right about 90% of the time): {}; {}; {}.",
        PCS,
        part("sure", "\"sure\""),
        part("likely", "\"likely\""),
        part("guess", "\"a guess\"")
    )
}
