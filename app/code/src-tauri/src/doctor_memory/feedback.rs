use super::{append_lines, file, now_secs, read_lines, FEEDBACK};
use crate::rules::learned::{Learned, LearnedSession};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

pub const ANSWERS: &[&str] = &["yes", "no", "unsure"];
const EVIDENCE: usize = 5;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Target {
    pub kind: String,
    pub code: String,
    pub mod_id: String,
    #[serde(default)]
    pub key: Option<String>,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub extra: BTreeMap<String, String>,
}

impl Target {
    pub fn id(&self) -> String {
        let fix_at = self.extra.get("fix_at").map(String::as_str).unwrap_or("");
        [self.kind.as_str(), &self.code, &self.mod_id, self.key.as_deref().unwrap_or(""), fix_at].join("|")
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Feedback {
    pub at: u64,
    pub target: Target,
    pub answer: String,
    #[serde(default)]
    pub sessions: Vec<String>,
    #[serde(default)]
    pub app_version: String,
}

pub fn current(events: &[Feedback]) -> Vec<Feedback> {
    let mut out: Vec<Feedback> = Vec::new();
    for e in events {
        let id = e.target.id();
        out.retain(|f| f.target.id() != id);
        if !e.answer.is_empty() {
            out.push(e.clone());
        }
    }
    out
}

fn has_error(l: &Learned, s: &LearnedSession, mod_id: &str, key: Option<&str>) -> bool {
    s.errors.iter().filter_map(|i| l.errors.get(*i as usize)).any(|e| e.mod_id == mod_id && key.is_none_or(|k| e.key == k))
}

fn loaded(l: &Learned, s: &LearnedSession, mod_id: &str) -> bool {
    s.loaded.iter().any(|i| l.ids.get(*i as usize).is_some_and(|m| m == mod_id))
}

pub fn evidence(l: &Learned, t: &Target) -> Vec<String> {
    let pick = |f: &dyn Fn(&LearnedSession) -> bool| -> Vec<String> { l.sessions.iter().rev().filter(|s| f(s)).take(EVIDENCE).map(|s| s.id.clone()).collect() };
    if !t.mod_id.is_empty() {
        let key = t.key.as_deref().filter(|k| l.errors.iter().any(|e| e.mod_id == t.mod_id && e.key == *k));
        for found in [pick(&|s| has_error(l, s, &t.mod_id, key)), pick(&|s| loaded(l, s, &t.mod_id))] {
            if !found.is_empty() {
                return found;
            }
        }
    }
    pick(&|_| true)
}

pub fn make(l: &Learned, target: Target, answer: &str, at: u64) -> Result<Feedback, String> {
    if !answer.is_empty() && !ANSWERS.contains(&answer) {
        return Err(format!("answer is yes, no, unsure or empty (undo), not '{}'", answer));
    }
    if target.kind.is_empty() {
        return Err("target.kind is required".to_string());
    }
    let sessions = evidence(l, &target);
    Ok(Feedback { at, target, answer: answer.to_string(), sessions, app_version: env!("CARGO_PKG_VERSION").to_string() })
}

pub fn record(zomboid: &Path, l: &Learned, target: Target, answer: &str) -> Result<Feedback, String> {
    let f = make(l, target, answer, now_secs())?;
    append_lines(&file(zomboid, FEEDBACK), std::slice::from_ref(&f))?;
    Ok(f)
}

pub fn history(zomboid: &Path) -> Vec<Feedback> {
    read_lines(&file(zomboid, FEEDBACK))
}

pub fn load(zomboid: &Path) -> Vec<Feedback> {
    current(&history(zomboid))
}

pub fn about_mod<'a>(all: &'a [Feedback], mod_id: &str) -> impl Iterator<Item = &'a Feedback> + 'a {
    let mod_id = mod_id.to_string();
    all.iter().filter(move |f| f.target.mod_id == mod_id)
}
