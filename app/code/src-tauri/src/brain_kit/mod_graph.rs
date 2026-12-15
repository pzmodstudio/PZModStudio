use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

pub const SESSIONS_USED: usize = 400;
pub const REQUIRES_W: f64 = 1.0;
pub const ORDER_W: f64 = 0.3;
pub const TOGETHER_W: f64 = 0.5;
pub const MIN_LIFT: f64 = 1.5;
pub const DECAY: f64 = 0.5;
pub const STEPS: usize = 2;

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Edge {
    pub a: String,
    pub b: String,
    pub requires: Option<String>,
    pub order: f64,
    pub together: f64,
    pub weight: f64,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct ModGraph {
    pub sessions: usize,
    pub nodes: BTreeSet<String>,
    pub edges: BTreeMap<(String, String), Edge>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Neighbour {
    pub mod_id: String,
    pub weight: f64,
    pub hops: usize,
    pub via: String,
    pub why: Vec<String>,
}

fn key(a: &str, b: &str) -> (String, String) {
    if a <= b {
        (a.to_string(), b.to_string())
    } else {
        (b.to_string(), a.to_string())
    }
}

fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}

pub fn build(sessions: &[Vec<String>], requires: &BTreeMap<String, Vec<String>>) -> ModGraph {
    let recent = &sessions[sessions.len().saturating_sub(SESSIONS_USED)..];
    let n = recent.len();
    let mut g = ModGraph { sessions: n, ..Default::default() };
    let mut present: BTreeMap<&str, Vec<u64>> = BTreeMap::new();
    let mut adjacent: BTreeMap<(String, String), u32> = BTreeMap::new();
    for (i, s) in recent.iter().enumerate() {
        for m in s {
            g.nodes.insert(m.clone());
            let bits = present.entry(m.as_str()).or_insert_with(|| vec![0; n.div_ceil(64)]);
            bits[i / 64] |= 1 << (i % 64);
        }
        for w in s.windows(2) {
            *adjacent.entry(key(&w[0], &w[1])).or_default() += 1;
        }
    }
    let count = |a: &[u64]| a.iter().map(|x| x.count_ones()).sum::<u32>() as f64;
    let both = |a: &[u64], b: &[u64]| a.iter().zip(b).map(|(x, y)| (x & y).count_ones()).sum::<u32>() as f64;
    let ids: Vec<&str> = present.keys().cloned().collect();
    for (i, a) in ids.iter().enumerate() {
        for b in &ids[i + 1..] {
            let (pa, pb) = (&present[a], &present[b]);
            let (na, nb, nab) = (count(pa), count(pb), both(pa, pb));
            let order = adjacent.get(&key(a, b)).map_or(0.0, |c| *c as f64 / nab.max(1.0));
            let lift = if na > 0.0 && nb > 0.0 { nab * n as f64 / (na * nb) } else { 0.0 };
            let together = if nab >= 2.0 && lift >= MIN_LIFT { nab / na.min(nb) } else { 0.0 };
            if order > 0.0 || together > 0.0 {
                g.edges.insert(key(a, b), Edge { a: a.to_string(), b: b.to_string(), order: round3(order), together: round3(together), ..Default::default() });
            }
        }
    }
    for (m, needs) in requires {
        for r in needs.iter().filter(|r| *r != m) {
            g.nodes.insert(m.clone());
            g.nodes.insert(r.clone());
            let k = key(m, r);
            let e = g.edges.entry(k.clone()).or_insert_with(|| Edge { a: k.0.clone(), b: k.1.clone(), ..Default::default() });
            let dir = if *m == e.a { "a_needs_b" } else { "b_needs_a" };
            e.requires = Some(match e.requires.as_deref() {
                Some(d) if d != dir => "both".to_string(),
                _ => dir.to_string(),
            });
        }
    }
    for e in g.edges.values_mut() {
        e.weight = round3(if e.requires.is_some() { REQUIRES_W } else { 0.0 } + ORDER_W * e.order + TOGETHER_W * e.together);
    }
    g
}

fn why(e: &Edge, from: &str) -> Vec<String> {
    let mut out = Vec::new();
    if let Some(r) = &e.requires {
        let from_is_a = from == e.a;
        out.push(match (r.as_str(), from_is_a) {
            ("both", _) => "requires_each_other",
            ("a_needs_b", true) | ("b_needs_a", false) => "required_by_it",
            _ => "requires_it",
        }
        .into());
    }
    if e.order > 0.0 {
        out.push("next_in_load_order".into());
    }
    if e.together > 0.0 {
        out.push("on_together".into());
    }
    out
}

pub fn neighbours(g: &ModGraph, seeds: &[String], limit: usize) -> Vec<Neighbour> {
    let mut links: BTreeMap<&str, Vec<(&str, &Edge)>> = BTreeMap::new();
    for e in g.edges.values().filter(|e| e.weight > 0.0) {
        links.entry(e.a.as_str()).or_default().push((e.b.as_str(), e));
        links.entry(e.b.as_str()).or_default().push((e.a.as_str(), e));
    }
    let mut act: BTreeMap<&str, f64> = seeds.iter().map(|s| (s.as_str(), 1.0)).collect();
    let mut best: BTreeMap<&str, (f64, usize, &str, Vec<String>)> = BTreeMap::new();
    let mut frontier: BTreeMap<&str, f64> = act.clone();
    for hop in 1..=STEPS {
        let mut next: BTreeMap<&str, f64> = BTreeMap::new();
        for (from, a) in &frontier {
            let Some(out) = links.get(from) else { continue };
            let total: f64 = out.iter().map(|(_, e)| e.weight).sum::<f64>().max(1.0);
            for (to, e) in out {
                if seeds.iter().any(|s| s == to) {
                    continue;
                }
                let gain = DECAY * a * e.weight / total;
                *next.entry(to).or_default() += gain;
                let slot = best.entry(to).or_insert((0.0, hop, from, Vec::new()));
                if gain > slot.0 {
                    *slot = (gain, slot.1.min(hop), from, why(e, from));
                }
            }
        }
        for (k, v) in &next {
            *act.entry(k).or_default() += v;
        }
        frontier = next;
    }
    let mut out: Vec<Neighbour> = best
        .into_iter()
        .map(|(m, (_, hops, via, why))| Neighbour { mod_id: m.to_string(), weight: round3(act[m]), hops, via: via.to_string(), why })
        .filter(|n| n.weight > 0.0)
        .collect();
    out.sort_by(|a, b| b.weight.partial_cmp(&a.weight).unwrap_or(std::cmp::Ordering::Equal).then(a.mod_id.cmp(&b.mod_id)));
    out.truncate(limit);
    out
}

pub fn sessions_of(l: &crate::rules::learned::Learned) -> Vec<Vec<String>> {
    let mut s: Vec<&crate::rules::learned::LearnedSession> = l.sessions.iter().filter(|s| s.kind == "client" && !s.loaded.is_empty()).collect();
    s.sort_by_key(|s| s.started);
    s.iter()
        .map(|s| s.loaded.iter().filter_map(|i| l.ids.get(*i as usize)).filter(|m| !crate::studio_mods::is_studio_mod(m)).cloned().collect())
        .collect()
}

#[derive(Debug, Clone, Serialize)]
pub struct GraphReport {
    pub seeds: Vec<String>,
    pub sessions: usize,
    pub mods: usize,
    pub edges: usize,
    pub neighbours: Vec<Neighbour>,
}

pub fn report_for(paths: &crate::vfs::StudioPaths, seeds: Vec<String>, limit: usize) -> GraphReport {
    let g = match crate::rules::brain::context(paths, Some(vec![])) {
        Some((z, catalog, _)) => build(&sessions_of(&crate::rules::learned::load(&z)), &crate::rules::brain::ModsNow::of(&catalog).requires),
        None => ModGraph::default(),
    };
    GraphReport { neighbours: neighbours(&g, &seeds, limit), seeds, sessions: g.sessions, mods: g.nodes.len(), edges: g.edges.len() }
}
