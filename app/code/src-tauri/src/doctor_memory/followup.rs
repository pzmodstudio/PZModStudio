use super::feedback::{self, Target};
use super::{file, now_secs, read_json, write_json, ASKED};
use crate::rules::brain::{self, FixOutcome, FixRecord};
use crate::rules::learned::Learned;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

pub const PER_DAY: usize = 2;
pub const DAY: u64 = 86_400;
pub const MAX_AGE: u64 = 30 * DAY;
const KEPT: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FollowUp {
    pub fix: FixRecord,
    pub verdict: String,
    pub after: u32,
    pub after_bad: u32,
    pub before_bad: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Asked {
    pub fix_at: u64,
    pub mod_id: String,
    pub action: String,
    pub asked_at: u64,
}

pub fn fix_target(f: &FixRecord) -> Target {
    let mut extra = BTreeMap::new();
    extra.insert("fix_at".to_string(), f.at.to_string());
    extra.insert("action".to_string(), f.action.clone());
    Target { kind: "fix".to_string(), code: f.code.clone(), mod_id: f.mod_id.clone(), key: f.key.clone(), title: None, extra }
}

fn same(a: &Asked, f: &FixRecord) -> bool {
    a.fix_at == f.at && a.mod_id == f.mod_id && a.action == f.action
}

pub fn played_after(l: &Learned, at: u64, now: u64) -> u32 {
    l.sessions.iter().filter(|s| s.kind == "client" && s.started >= at && !s.is_live(now)).count() as u32
}

pub fn pick(outcomes: &[(FixOutcome, u32)], asked: &[Asked], answered: &BTreeSet<String>, now: u64, game_running: bool) -> Option<FollowUp> {
    if game_running || asked.iter().filter(|a| now.saturating_sub(a.asked_at) < DAY).count() >= PER_DAY {
        return None;
    }
    let mut ready: Vec<&(FixOutcome, u32)> = outcomes
        .iter()
        .filter(|(o, played)| {
            let f = &o.fix;
            let tried = if f.action == "disable_mod" { *played >= 1 } else { o.after >= 1 };
            tried && now.saturating_sub(f.at) <= MAX_AGE && !asked.iter().any(|a| same(a, f)) && !answered.contains(&fix_target(f).id())
        })
        .collect();
    ready.sort_by_key(|(o, _)| std::cmp::Reverse(o.fix.at));
    ready.first().map(|(o, _)| FollowUp { fix: o.fix.clone(), verdict: o.verdict.clone(), after: o.after, after_bad: o.after_bad, before_bad: o.before_bad })
}

pub fn mark(asked: &mut Vec<Asked>, f: &FixRecord, now: u64) -> bool {
    if asked.iter().any(|a| same(a, f)) {
        return false;
    }
    asked.push(Asked { fix_at: f.at, mod_id: f.mod_id.clone(), action: f.action.clone(), asked_at: now });
    if asked.len() > KEPT {
        let drop = asked.len() - KEPT;
        asked.drain(..drop);
    }
    true
}

pub fn outcomes(l: &Learned, fixes: &[FixRecord], now: u64) -> Vec<(FixOutcome, u32)> {
    fixes.iter().map(|f| (brain::fix_outcome(l, f), played_after(l, f.at, now))).collect()
}

pub fn next(paths: &crate::vfs::StudioPaths) -> Option<FollowUp> {
    let running = crate::sandbox::find_running_pz_pid().is_some();
    if running {
        return None;
    }
    let (z, catalog, _) = brain::context(paths, Some(vec![]))?;
    let mut l = crate::rules::learned::load(&z);
    let mut fixes = brain::load_fixes(&z);
    let renames = brain::renames(&l, &catalog);
    brain::under_ids_now(&mut l, &mut fixes, &renames);
    let now = now_secs();
    let asked: Vec<Asked> = read_json(&file(&z, ASKED));
    let answered: BTreeSet<String> = feedback::load(&z).iter().map(|f| f.target.id()).collect();
    pick(&outcomes(&l, &fixes, now), &asked, &answered, now, running)
}

pub fn shown(zomboid: &Path, f: &FixRecord) -> Result<(), String> {
    let path = file(zomboid, ASKED);
    let mut asked: Vec<Asked> = read_json(&path);
    if mark(&mut asked, f, now_secs()) {
        write_json(&path, &asked)?;
    }
    Ok(())
}
