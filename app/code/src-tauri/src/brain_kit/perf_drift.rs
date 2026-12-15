use crate::performance::{list_changes, Measurement};
use crate::rules::brain::Change;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

pub const MIN_SIDE: usize = 2;
pub const MIN_FACTOR: f64 = 1.5;
pub const MIN_STEP_MS: f64 = 0.5;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Point {
    pub session: u64,
    pub ms_per_s: f64,
    pub below_top: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Series {
    pub mod_id: String,
    pub name: String,
    pub points: Vec<Point>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Drift {
    pub code: String,
    pub mod_id: String,
    pub name: String,
    pub direction: String,
    pub cause: String,
    pub honesty: String,
    pub since: u64,
    pub before_session: u64,
    pub before: f64,
    pub after: f64,
    pub factor: f64,
    pub sessions_before: usize,
    pub sessions_after: usize,
    pub changes: Vec<Change>,
}

fn usable(m: &Measurement) -> bool {
    m.profiler && !m.vanilla && !m.top_mods.is_empty()
}

pub fn series(sessions: &[Measurement]) -> Vec<Series> {
    let mut order: Vec<&Measurement> = sessions.iter().filter(|m| usable(m)).collect();
    order.sort_by_key(|m| m.session);
    let mut names: BTreeMap<String, String> = BTreeMap::new();
    for m in &order {
        for t in &m.top_mods {
            if let Some(id) = &t.mod_id {
                names.entry(id.clone()).or_insert_with(|| t.name.clone());
            }
        }
    }
    names
        .into_iter()
        .map(|(id, name)| {
            let points = order
                .iter()
                .filter_map(|m| match m.top_mods.iter().find(|t| t.mod_id.as_deref() == Some(id.as_str())) {
                    Some(t) => Some(Point { session: m.session, ms_per_s: t.ms_per_s, below_top: false }),
                    None if m.mods.contains(&id) => {
                        let floor = m.top_mods.iter().map(|t| t.ms_per_s).fold(f64::INFINITY, f64::min);
                        Some(Point { session: m.session, ms_per_s: floor, below_top: true })
                    }
                    None => None,
                })
                .collect();
            Series { mod_id: id, name, points }
        })
        .collect()
}

fn median(v: &[f64]) -> f64 {
    let mut s = v.to_vec();
    s.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = s.len();
    if n == 0 {
        0.0
    } else if n % 2 == 1 {
        s[n / 2]
    } else {
        (s[n / 2 - 1] + s[n / 2]) / 2.0
    }
}

fn spread(v: &[f64]) -> f64 {
    let m = median(v);
    median(&v.iter().map(|x| (x - m).abs()).collect::<Vec<_>>())
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

pub struct Step {
    pub at: usize,
    pub before: f64,
    pub after: f64,
    pub up: bool,
}

pub fn changepoint(points: &[Point]) -> Option<Step> {
    let mut best: Option<(f64, Step)> = None;
    for k in MIN_SIDE..=points.len().saturating_sub(MIN_SIDE) {
        let (b, a) = points.split_at(k);
        let bv: Vec<f64> = b.iter().map(|p| p.ms_per_s).collect();
        let av: Vec<f64> = a.iter().map(|p| p.ms_per_s).collect();
        let (mb, ma) = (median(&bv), median(&av));
        let up = ma > mb;
        let (lo, hi) = if up { (mb, ma) } else { (ma, mb) };
        if hi - lo < MIN_STEP_MS || hi < MIN_FACTOR * lo.max(0.05) {
            continue;
        }
        let clean = if up {
            a.iter().all(|p| !p.below_top) && av.iter().cloned().fold(f64::INFINITY, f64::min) > bv.iter().cloned().fold(0.0, f64::max)
        } else {
            b.iter().all(|p| !p.below_top) && bv.iter().cloned().fold(f64::INFINITY, f64::min) > av.iter().cloned().fold(0.0, f64::max)
        };
        if !clean {
            continue;
        }
        let score = (hi - lo) / (spread(&bv) + spread(&av) + 0.1);
        if best.as_ref().is_none_or(|(s, _)| score > *s) {
            best = Some((score, Step { at: k, before: mb, after: ma, up }));
        }
    }
    best.map(|(_, s)| s)
}

fn cause(mod_id: &str, changes: &[Change]) -> &'static str {
    if changes.iter().any(|c| c.kind == "updated" && c.mod_id == mod_id) {
        "mod_update"
    } else if changes.iter().any(|c| c.kind == "build") {
        "game_update"
    } else if changes.iter().any(|c| c.kind == "added" && c.mod_id == mod_id) {
        "mod_added"
    } else if changes.is_empty() {
        "nothing_seen"
    } else {
        "other_change"
    }
}

pub fn drifts(sessions: &[Measurement], changes_at: &dyn Fn(&Measurement, &Measurement) -> Vec<Change>) -> Vec<Drift> {
    let by_session: BTreeMap<u64, &Measurement> = sessions.iter().map(|m| (m.session, m)).collect();
    let mut out = Vec::new();
    for s in series(sessions) {
        let Some(step) = changepoint(&s.points) else { continue };
        let (prev, cur) = (&s.points[step.at - 1], &s.points[step.at]);
        let changes = match (by_session.get(&prev.session), by_session.get(&cur.session)) {
            (Some(p), Some(c)) => changes_at(p, c),
            _ => Vec::new(),
        };
        let cause = cause(&s.mod_id, &changes).to_string();
        let direction = if step.up { "slower" } else { "faster" };
        let honesty = if step.up && (cause == "mod_update" || cause == "mod_added") { "likely" } else { "guess" };
        out.push(Drift {
            code: format!("perf_drift_{}", direction),
            mod_id: s.mod_id.clone(),
            name: s.name.clone(),
            direction: direction.into(),
            cause,
            honesty: honesty.into(),
            since: cur.session,
            before_session: prev.session,
            before: round1(step.before),
            after: round1(step.after),
            factor: if step.before > 0.0 { round1(step.after / step.before) } else { 0.0 },
            sessions_before: step.at,
            sessions_after: s.points.len() - step.at,
            changes,
        });
    }
    out.sort_by(|a, b| (b.direction == "slower").cmp(&(a.direction == "slower")).then(b.factor.partial_cmp(&a.factor).unwrap_or(std::cmp::Ordering::Equal)));
    out
}

pub fn with_versions(versions: &dyn Fn(u64) -> BTreeMap<String, String>) -> impl Fn(&Measurement, &Measurement) -> Vec<Change> + '_ {
    move |a, b| {
        let mut out = list_changes(a, b);
        let (va, vb) = (versions(a.session), versions(b.session));
        let both: BTreeSet<&String> = va.keys().filter(|k| vb.contains_key(*k)).collect();
        for id in both {
            if va[id] != vb[id] {
                out.push(Change { kind: "updated".into(), mod_id: id.clone(), from: va[id].clone(), to: vb[id].clone() });
            }
        }
        out
    }
}

pub fn drifts_for(paths: &crate::vfs::StudioPaths) -> Vec<Drift> {
    let Some(z) = crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next() else {
        return Vec::new();
    };
    let file = crate::performance::load(&z);
    let learned = crate::rules::learned::load(&z);
    let versions = |at: u64| -> BTreeMap<String, String> {
        learned
            .sessions
            .iter()
            .filter(|s| s.kind == "client" && s.started.abs_diff(at) <= 900)
            .min_by_key(|s| s.started.abs_diff(at))
            .map(|s| crate::rules::learned::known_versions(&learned, &s.id))
            .unwrap_or_default()
    };
    let changes = with_versions(&versions);
    let out = drifts(&file.sessions, &changes);
    out
}
