use super::sessions::{self, expand_list, unix};
use super::{cards, Case, Check};
use crate::rules::brain::{self as real, FixRecord, ModsNow};
use crate::rules::learned::{self, Learned, ModNow};
use serde_json::Value;

fn version_of(case: &Case, id: &str) -> String {
    case.mods.get(id).and_then(|m| m.version.clone()).unwrap_or_else(|| "1.0".to_string())
}

fn changed_of(case: &Case, id: &str) -> u64 {
    case.mods.get(id).and_then(|m| m.changed.as_deref()).map(unix).unwrap_or(0)
}

fn mods_now(case: &Case, l: &Learned) -> ModsNow {
    let mut ids: Vec<String> = l.ids.clone();
    ids.extend(case.mods.keys().cloned());
    ModsNow {
        version: ids.iter().map(|m| (m.clone(), version_of(case, m))).collect(),
        changed: ids.iter().map(|m| (m.clone(), changed_of(case, m))).collect(),
        requires: case.mods.iter().map(|(k, v)| (k.clone(), v.requires.clone())).collect(),
    }
}

pub struct Run {
    pub learned: Learned,
    pub now: u64,
    pub verdicts: Vec<(String, Option<bool>, bool)>,
}

pub fn learn(case: &Case) -> Run {
    let built = sessions::build(case);
    let installed = |id: &str| -> Option<ModNow> {
        let name = case.mods.get(id).and_then(|m| m.name.clone()).unwrap_or_else(|| id.to_string());
        Some(ModNow { version: version_of(case, id), changed: changed_of(case, id), name, skip: false })
    };
    let mut l = Learned::default();
    let mut ids = Vec::new();
    for b in &built {
        let facts = learned::session_facts(&b.text, b.server);
        if std::env::var_os("BRAIN_JUDGE_SHOW").is_some() {
            let named: Vec<&str> = facts.cards.iter().filter_map(|c| c.mod_name.as_deref()).collect();
            println!("  {} {}: reached {:?} clean {} oom {} mods {} named {:?}", case.id, b.label, facts.reached, facts.clean_exit, facts.oom, facts.loaded.len(), named);
        }
        learned::record(&mut l, &facts, &installed);
        ids.push(format!("{}|{}", if b.server { "server" } else { "client" }, facts.stamp));
    }
    let now = l.sessions.iter().map(|s| s.last_line).max().unwrap_or(0) + 86_400;
    let verdicts = built
        .iter()
        .zip(&ids)
        .map(|(b, id)| {
            let went = l.sessions.iter().find(|s| &s.id == id).is_some_and(|s| real::went_wrong(&l, s, "any", now));
            (b.label.clone(), b.bad, went)
        })
        .collect();
    Run { learned: l, now, verdicts }
}

fn suspect_check(want: &Value, l: &Learned, build: &str, now: u64) -> Check {
    let got = real::suspects(l, build, "any", None, &real::replay(l, now));
    let named: Vec<String> = got.first().map(|s| std::iter::once(s.mod_id.clone()).chain(s.together.clone()).collect()).unwrap_or_default();
    let said = got.first().map(|s| format!("{} ({}, {}/{} bad with it)", s.mod_id, s.confidence, s.with_bad, s.with)).unwrap_or_else(|| "none".into());
    match want.as_str().filter(|m| *m != "none") {
        None => {
            let mut check = Check::new("suspect", got.is_empty(), format!("want none, brain: {}", said)).alarm(!got.is_empty());
            check.abstention = true;
            check
        }
        Some(m) => Check::new("suspect", named.iter().any(|n| n == m), format!("want {}, brain: {}", m, said)),
    }
}

fn change_name(c: &real::Change) -> String {
    if c.kind == "build" {
        "build".into()
    } else {
        format!("{}:{}", c.kind, c.mod_id)
    }
}

pub fn run(case: &Case) -> Vec<Check> {
    let Run { learned: l, now: clock, verdicts } = learn(case);
    let build = case.build.as_str();
    let now = mods_now(case, &l);
    let mut out = Vec::new();
    for (label, want, went) in &verdicts {
        if let Some(want) = want {
            out.push(Check::new("session", want == went, format!("{}: want bad={}, brain bad={}", label, want, went)).alarm(*went && !want));
        }
    }
    if let Some(want) = &case.expect.suspect {
        out.push(suspect_check(want, &l, build, clock));
    }
    let installed_version = |id: &str| Some(version_of(case, id));
    let found = learned::issues(&l, build, &installed_version);
    for spec in &case.expect.issues {
        let issue = found.iter().find(|i| i.mod_id == spec.mod_id);
        let want_found = spec.found.unwrap_or(true);
        if want_found != issue.is_some() {
            let note = format!("{}: want found={}, brain found={}", spec.mod_id, want_found, issue.is_some());
            out.push(Check::new("closed", false, note).alarm(issue.is_some()));
            continue;
        }
        if let (Some(want), Some(i)) = (spec.closed, issue) {
            let note = format!("{}: want closed={}, brain closed={} ({} of {})", spec.mod_id, want, i.closed, i.seen, i.on);
            out.push(Check::new("closed", want == i.closed, note).early(i.closed && !want));
        } else {
            out.push(Check::new("closed", true, format!("{}: found={}", spec.mod_id, want_found)));
        }
    }
    if let Some(spec) = &case.expect.onset {
        let key = l.errors.iter().find(|e| e.mod_id == spec.mod_id).map(|e| e.key.clone());
        let onset = key.and_then(|k| real::error_onset(&l, &spec.mod_id, &k, &now));
        let names: Vec<String> = onset.as_ref().map(|o| o.changes.iter().map(change_name).collect()).unwrap_or_default();
        let total = names.len() + onset.as_ref().map(|o| o.more as usize).unwrap_or(0);
        let first = names.first().cloned().unwrap_or_else(|| "nothing".into());
        let ok = (spec.first.is_empty() || first == spec.first) && spec.max_changes.is_none_or(|m| total <= m);
        out.push(Check::new("onset", ok, format!("{}: want first {} (at most {:?} changes), brain first {} of {}", spec.mod_id, spec.first, spec.max_changes, first, total)));
    }
    for f in &case.fixes {
        let key = if f.keyed { l.errors.iter().find(|e| e.mod_id == f.mod_id).map(|e| e.key.clone()) } else { None };
        let rec = FixRecord { at: unix(&f.at), mod_id: f.mod_id.clone(), action: f.action.clone(), code: "learned_issue".into(), key };
        let o = real::fix_outcome(&l, &rec);
        let said = o.verdict == "worked";
        let note = format!("{} {}: want worked={}, brain {} ({} after, {}/{} bad before)", f.mod_id, f.action, f.worked, o.verdict, o.after, o.before_bad, o.before);
        let mut check = Check::new("fix", said == f.worked, note).early(said && !f.worked);
        check.expected_success = f.worked;
        out.push(check);
    }
    if let Some(want) = &case.expect.game_update {
        let got = real::game_update(&l, build, &now).map(|i| i.mods).unwrap_or_default();
        let ok = got == *want;
        out.push(Check::new("game_update", ok, format!("want {:?}, brain {:?}", want, got)).alarm(want.is_empty() && !got.is_empty()));
    }
    if let Some(want) = case.expect.block_play {
        let active = expand_list(case, &case.active);
        let warn = real::prelaunch(&l, &active, build, &now, &real::replay(&l, clock));
        let said = warn.as_ref().map(|w| format!("warns ({} of {} bad)", w.bad, w.looked_at)).unwrap_or_else(|| "silent".into());
        out.push(Check::new("play", want == warn.is_some(), format!("want warn={}, brain {}", want, said)).alarm(warn.is_some() && !want));
    }
    out.extend(cards::checks(case, case.sessions.iter().find_map(|s| s.log.as_deref())));
    out
}
