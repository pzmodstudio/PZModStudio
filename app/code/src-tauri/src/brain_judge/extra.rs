use super::sessions::unix;
use super::{Case, Check};
use crate::brain_kit::{mod_graph, perf_drift};
use crate::performance::{Measurement, TopMod};
use serde::Deserialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
struct PerfSession {
    at: String,
    build: String,
    versions: BTreeMap<String, String>,
    top: BTreeMap<String, f64>,
    vanilla: bool,
    repeat: Option<u32>,
    every_hours: Option<u64>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
struct DriftSpec {
    #[serde(rename = "mod")]
    mod_id: String,
    direction: Option<String>,
    cause: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
struct NearSpec {
    from: Vec<String>,
    first: Option<String>,
    near: Vec<String>,
    not_near: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
struct GraphSpec {
    sessions: Vec<Vec<String>>,
    repeat: Option<u32>,
    requires: BTreeMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
struct ExtraExpect {
    drifts: Vec<DriftSpec>,
    no_drifts: Vec<String>,
    neighbours: Vec<NearSpec>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
struct Extra {
    perf: Vec<PerfSession>,
    graph: GraphSpec,
    expect: ExtraExpect,
}

fn read(case: &Case) -> Extra {
    let text = std::fs::read_to_string(case.dir.join("case.json")).unwrap_or_default();
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("{}: {}", case.dir.display(), e))
}

fn measurements(perf: &[PerfSession]) -> (Vec<Measurement>, BTreeMap<u64, BTreeMap<String, String>>) {
    let (mut out, mut versions) = (Vec::new(), BTreeMap::new());
    for p in perf {
        for i in 0..p.repeat.unwrap_or(1) as u64 {
            let at = unix(&p.at) + i * 3600 * p.every_hours.unwrap_or(24);
            let mods: Vec<String> = p.versions.keys().cloned().collect();
            let top = p.top.iter().map(|(id, ms)| TopMod { mod_id: Some(id.clone()), name: id.clone(), ms_per_s: *ms }).collect();
            out.push(Measurement { session: at, build: p.build.clone(), mods, vanilla: p.vanilla, profiler: true, minutes: 30.0, top_mods: top, ..Default::default() });
            versions.insert(at, p.versions.clone());
        }
    }
    (out, versions)
}

pub fn run_perf(case: &Case) -> Vec<Check> {
    let x = read(case);
    let (sessions, versions) = measurements(&x.perf);
    let by = |at: u64| versions.get(&at).cloned().unwrap_or_default();
    let changes = perf_drift::with_versions(&by);
    let found = perf_drift::drifts(&sessions, &changes);
    let mut out = Vec::new();
    for want in &x.expect.drifts {
        let got = found.iter().find(|d| d.mod_id == want.mod_id);
        let ok = got.is_some_and(|d| want.direction.as_ref().is_none_or(|w| *w == d.direction) && want.cause.as_ref().is_none_or(|w| *w == d.cause));
        let note = got.map_or("no drift".to_string(), |d| format!("{} {} {}", d.mod_id, d.direction, d.cause));
        out.push(Check::new("perf_drift", ok, format!("want {} {:?} {:?}, got {}", want.mod_id, want.direction, want.cause, note)));
    }
    for m in &x.expect.no_drifts {
        let got = found.iter().find(|d| d.mod_id == *m);
        out.push(Check::new("perf_drift", got.is_none(), format!("no drift for {}, got {:?}", m, got.map(|d| &d.direction))).alarm(got.is_some()));
    }
    out
}

pub fn run_graph(case: &Case) -> Vec<Check> {
    let x = read(case);
    let mut sessions = Vec::new();
    for _ in 0..x.graph.repeat.unwrap_or(1) {
        sessions.extend(x.graph.sessions.iter().cloned());
    }
    let g = mod_graph::build(&sessions, &x.graph.requires);
    let mut out = Vec::new();
    for want in &x.expect.neighbours {
        let n = mod_graph::neighbours(&g, &want.from, 20);
        let ids: Vec<&str> = n.iter().map(|m| m.mod_id.as_str()).collect();
        if let Some(first) = &want.first {
            out.push(Check::new("graph", ids.first() == Some(&first.as_str()), format!("{:?}: first {} got {:?}", want.from, first, ids.first())));
        }
        for m in &want.near {
            out.push(Check::new("graph", ids.contains(&m.as_str()), format!("{:?}: {} near", want.from, m)));
        }
        for m in &want.not_near {
            let near = ids.contains(&m.as_str());
            out.push(Check::new("graph", !near, format!("{:?}: {} not near", want.from, m)).alarm(near));
        }
    }
    out
}
