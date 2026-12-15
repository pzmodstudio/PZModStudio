use super::search::{doc, Doc};
use crate::rules::brain::BrainOverview;
use crate::rules::index::CommunityIndex;
use crate::rules::learned::LearnedIssue;
use serde_json::{json, to_value, Value};
use std::collections::BTreeMap;

fn val<T: serde::Serialize>(v: &T) -> Value {
    to_value(v).unwrap_or(Value::Null)
}

fn insight_kind(code: &str) -> &'static [&'static str] {
    match code {
        "error_onset" | "game_update" => &["error"],
        "load_slower" => &["load"],
        "failed_to_start" => &["failed_to_start"],
        "out_of_memory" => &["oom", "crash"],
        _ => &[],
    }
}

pub fn from_issues(issues: &[LearnedIssue]) -> Vec<Doc> {
    issues
        .iter()
        .map(|i| {
            let text = format!("{} {} {}", i.sample, i.file.clone().unwrap_or_default(), if i.closed { "closed" } else { "open" });
            doc("learned_error", &i.mod_id, &i.title, &text, &["error"], Some(i.last_seen), val(i))
        })
        .collect()
}

pub fn from_overview(o: &BrainOverview) -> Vec<Doc> {
    let mut out = Vec::new();
    for i in &o.insights {
        let params: Vec<String> = i.params.iter().map(|(k, v)| format!("{} {}", k, v)).collect();
        let text = format!("{} {}", params.join(" "), i.mods.join(" "));
        let at = i.onset.as_ref().map(|x| x.first_bad);
        out.push(doc("insight", &i.mod_id, &i.code, &text, insight_kind(&i.code), at, val(i)));
    }
    for f in &o.fixes {
        let text = format!("{} {} {}", f.fix.action, f.fix.code, f.verdict);
        out.push(doc("fix", &f.fix.mod_id, &format!("fix {}", f.verdict), &text, &["error"], Some(f.fix.at), val(f)));
    }
    for c in &o.crashes {
        let base: &[&str] = if c.kind == "out_of_memory" { &["oom", "crash"] } else { &["crash"] };
        out.push(doc("java_crash", "", &c.kind, &format!("{} {} {}", c.reason, c.frame, c.cause), base, Some(c.at), val(c)));
    }
    if let Some(p) = &o.prelaunch {
        out.push(doc("prelaunch", "", "prelaunch", "", &["failed_to_start", "oom"], None, val(p)));
    }
    for d in out.iter_mut() {
        if let Some(n) = o.names.get(&d.mod_id) {
            d.name = n.clone();
        }
    }
    out
}

pub fn from_index(index: &CommunityIndex, installed: &BTreeMap<String, String>) -> Vec<Doc> {
    let mut out = Vec::new();
    for (id, name) in installed {
        let Some(r) = index.get(id) else { continue };
        for i in r.known_issues() {
            let text = format!("{} {}", i.note.clone().unwrap_or_default(), i.log.clone().unwrap_or_default());
            let mut d = doc("index_issue", id, &i.title, &text, &["error"], None, val(i));
            d.name = name.clone();
            out.push(d);
        }
        for s in r.ficha.iter().flat_map(|f| f.signals.iter()) {
            let text = format!("{} {} {}", s.signature.clone().unwrap_or_default(), s.with.join(" "), s.author_says.clone().unwrap_or_default());
            let mut d = doc("ficha_signal", id, &s.kind, &text, &[], None, val(s));
            d.name = name.clone();
            out.push(d);
        }
    }
    out
}

pub fn from_notes(studio_notes: &BTreeMap<String, String>, names: &BTreeMap<String, String>) -> Vec<Doc> {
    studio_notes
        .iter()
        .filter(|(_, t)| !t.trim().is_empty())
        .map(|(id, t)| {
            let mut d = doc("studio_note", id, "studio note", t, &[], None, json!({ "mod_id": id, "note": t }));
            d.name = names.get(id).cloned().unwrap_or_default();
            d
        })
        .collect()
}

pub fn from_drifts(drifts: &[super::perf_drift::Drift]) -> Vec<Doc> {
    drifts
        .iter()
        .map(|x| {
            let text = format!("{} {} {} ms/s", x.direction, x.cause, x.after);
            let mut d = doc("perf_drift", &x.mod_id, &x.code, &text, &["slow"], Some(x.since), val(x));
            d.name = x.name.clone();
            d
        })
        .collect()
}

pub fn docs_for(paths: &crate::vfs::StudioPaths) -> Vec<Doc> {
    let Some((z, catalog, _)) = crate::rules::brain::context(paths, Some(vec![])) else { return Vec::new() };
    let names: BTreeMap<String, String> = catalog.mods.iter().filter(|m| m.shadowed_by.is_none()).map(|m| (m.id.clone(), m.name.clone())).collect();
    let mut out = from_issues(&crate::rules::learned::current_issues(&z, &catalog));
    for d in out.iter_mut() {
        d.name = names.get(&d.mod_id).cloned().unwrap_or_default();
    }
    out.extend(from_overview(&crate::rules::brain::overview_for(paths, None)));
    out.extend(from_index(&crate::rules::index::current(&paths.user_zomboid_dir), &names));
    out.extend(from_notes(&crate::mod_meta::read(&z).studio_notes, &names));
    out.extend(from_drifts(&super::perf_drift::drifts_for(paths)));
    out
}
