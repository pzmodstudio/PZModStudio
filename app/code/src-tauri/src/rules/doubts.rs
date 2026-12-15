use serde::{Deserialize, Serialize};

use super::learned::{self, Learned, LearnedIssue};
use super::stats::{entropy, Replay, Rng};
use super::suspects::{self, Evidence, GUESS};

const MAX_DOUBTS: usize = 6;
const THIN: usize = 3;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Doubt {
    pub kind: String,
    pub mods: Vec<String>,
    #[serde(default)]
    pub with: u32,
    #[serde(default)]
    pub with_bad: u32,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub settle_off: String,
    #[serde(default)]
    pub games: u32,
}

fn hypotheses(ev: &Evidence, cands: &[usize]) -> Vec<(f64, Option<usize>)> {
    let mut hs: Vec<(f64, Option<usize>)> = cands.iter().map(|c| (ev.groups[*c].chance.max(1e-3), Some(*c))).collect();
    let sum: f64 = hs.iter().map(|h| h.0).sum();
    hs.push(((1.0 - sum).max(0.05), None));
    let total: f64 = hs.iter().map(|h| h.0).sum();
    hs.iter_mut().for_each(|h| h.0 /= total);
    hs
}

fn bad_with_off(ev: &Evidence, h: Option<usize>, off: usize) -> f64 {
    match h {
        None => ev.base_rate(),
        Some(c) if c == off => {
            let g = &ev.groups[c];
            let k = g.members.len() as f64;
            g.rate_without() / k + g.rate_with() * (1.0 - 1.0 / k)
        }
        Some(c) => ev.groups[c].rate_with(),
    }
}

pub fn information(ev: &Evidence, cands: &[usize], off: usize) -> f64 {
    let hs = hypotheses(ev, cands);
    let p: f64 = hs.iter().map(|(w, h)| w * bad_with_off(ev, *h, off)).sum();
    entropy(p) - hs.iter().map(|(w, h)| w * entropy(bad_with_off(ev, *h, off))).sum::<f64>()
}

pub fn next_best(ev: &Evidence, cands: &[usize], rng: &mut Rng) -> Option<(String, f64)> {
    let scored: Vec<(usize, f64)> = cands.iter().map(|c| (*c, information(ev, cands, *c))).collect();
    let best = scored.iter().map(|s| s.1).fold(f64::NEG_INFINITY, f64::max);
    let ties: Vec<&(usize, f64)> = scored.iter().filter(|s| (s.1 - best).abs() < 1e-9).collect();
    let pick = ties.get(rng.below(ties.len()))?;
    Some((ev.groups[pick.0].members[0].clone(), pick.1))
}

fn suspect_doubts(ev: &Evidence, at: &Replay) -> Vec<Doubt> {
    let mut out = Vec::new();
    let listed = suspects::listed(ev);
    for s in suspects::from_evidence(ev, at) {
        let tied = !s.together.is_empty() || !s.twins.is_empty();
        if s.confidence == "sure" && !tied {
            continue;
        }
        let mods = std::iter::once(s.mod_id.clone()).chain(s.together.clone()).chain(s.twins.clone()).collect();
        let kind = if tied { "tell_apart" } else { "not_enough" };
        out.push(Doubt { kind: kind.into(), mods, with: s.with, with_bad: s.with_bad, settle_off: s.settle_off, games: 1 });
    }
    let mut rng = at.rng(2);
    let mut thin: Vec<usize> = (0..ev.groups.len())
        .filter(|i| !listed.contains(i))
        .filter(|i| {
            let g = &ev.groups[*i];
            g.with_bad > 0 && (g.chance < GUESS || g.with_bad < 2) && g.rate_with() > g.rate_without() && g.with_bad as f64 / g.with as f64 >= 0.3
        })
        .collect();
    thin.sort_by(|a, b| ev.groups[*b].chance.partial_cmp(&ev.groups[*a].chance).unwrap_or(std::cmp::Ordering::Equal).then(ev.groups[*a].members.cmp(&ev.groups[*b].members)));
    let thin: Vec<usize> = thin.into_iter().take(THIN).collect();
    if !thin.is_empty() {
        let settle = next_best(ev, &thin, &mut rng).map(|(m, _)| m).unwrap_or_default();
        let mods: Vec<String> = thin.iter().flat_map(|i| ev.groups[*i].members.iter().take(2).cloned()).collect();
        let with_bad = thin.iter().map(|i| ev.groups[*i].with_bad).max().unwrap_or(0);
        out.push(Doubt { kind: "not_enough".into(), mods, with: ev.total, with_bad, settle_off: settle, games: 1 });
    }
    out
}

fn issue_doubts(issues: &[LearnedIssue], active: &[String]) -> Vec<Doubt> {
    issues
        .iter()
        .filter(|i| !i.closed && i.clean_after > 0 && active.contains(&i.mod_id))
        .map(|i| Doubt { kind: "stopped".into(), mods: vec![i.mod_id.clone()], with: i.on, with_bad: i.seen, settle_off: String::new(), games: i.clean_needed.saturating_sub(i.clean_after).max(1) })
        .collect()
}

pub fn doubts(l: &Learned, build: &str, at: &Replay, issues: &[LearnedIssue], active: &[String]) -> Vec<Doubt> {
    let ev = suspects::evidence(l, build, "any", None, at);
    let mut out = suspect_doubts(&ev, at);
    out.extend(issue_doubts(issues, active));
    out.truncate(MAX_DOUBTS);
    out
}

pub fn doubts_for(paths: &crate::vfs::StudioPaths) -> Vec<Doubt> {
    let Some((z, catalog, active)) = super::brain::context(paths, None) else { return vec![] };
    let l = super::brain::learned_under_ids_now(&z, &catalog);
    let build = catalog.game_version.clone().unwrap_or_default();
    let issues = learned::current_issues(&z, &catalog);
    let at = suspects::replay(&l, super::brain::now_secs());
    doubts(&l, &build, &at, &issues, &active)
}
