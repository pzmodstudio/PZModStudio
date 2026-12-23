use super::lessons::{self, Lesson};
use super::{append_lines, feedback, file, now_secs, read_json, read_lines, write_json, EDITS, JOURNAL, LESSONS};
use crate::rules::{brain, learned};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct JournalEntry {
    pub id: String,
    pub at: u64,
    pub lesson: String,
    pub mod_id: String,
    pub was: String,
    pub now: String,
    pub was_confidence: String,
    pub now_confidence: String,
    pub sessions_was: u32,
    pub sessions_now: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Edit {
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub deleted: bool,
    pub at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Index {
    pub built_at: u64,
    pub lessons: Vec<Lesson>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct View {
    pub lessons: Vec<Lesson>,
    pub journal: Vec<JournalEntry>,
    pub edits: BTreeMap<String, Edit>,
}

pub fn changes(old: Option<&[Lesson]>, new: &[Lesson], now: u64) -> Vec<JournalEntry> {
    let Some(old) = old else { return vec![] };
    let mut out = Vec::new();
    for l in new {
        let before = old.iter().find(|o| o.id == l.id);
        if before.is_some_and(|o| o.verdict == l.verdict && o.confidence == l.confidence) {
            continue;
        }
        out.push(JournalEntry {
            id: format!("j{}-{}", now, out.len()),
            at: now,
            lesson: l.id.clone(),
            mod_id: l.mod_id.clone(),
            was: before.map(|o| o.verdict.clone()).unwrap_or_default(),
            now: l.verdict.clone(),
            was_confidence: before.map(|o| o.confidence.clone()).unwrap_or_default(),
            now_confidence: l.confidence.clone(),
            sessions_was: before.map(|o| o.sessions).unwrap_or(0),
            sessions_now: l.sessions,
        });
    }
    out
}

pub fn apply_edit(edits: &mut BTreeMap<String, Edit>, id: &str, text: Option<String>, deleted: bool, now: u64) {
    let text = text.map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
    if text.is_none() && !deleted {
        edits.remove(id);
    } else {
        edits.insert(id.to_string(), Edit { text, deleted, at: now });
    }
}

pub fn derive_now(zomboid: &Path, catalog: &crate::catalog::ModCatalog) -> Vec<Lesson> {
    let issues = learned::current_issues(zomboid, catalog);
    let mut l = learned::load(zomboid);
    let mut fixes = brain::load_fixes(zomboid);
    let renames = brain::renames(&l, catalog);
    brain::under_ids_now(&mut l, &mut fixes, &renames);
    let outcomes: Vec<brain::FixOutcome> = fixes.iter().map(|f| brain::fix_outcome(&l, f)).collect();
    lessons::derive(&issues, &outcomes, &feedback::load(zomboid))
}

pub fn read(zomboid: &Path) -> View {
    let index: Index = read_json(&file(zomboid, LESSONS));
    View { lessons: index.lessons, journal: read_lines(&file(zomboid, JOURNAL)), edits: read_json(&file(zomboid, EDITS)) }
}

pub fn refresh(paths: &crate::vfs::StudioPaths, rebuild: bool) -> Result<View, String> {
    let (z, catalog, _) = brain::context(paths, Some(vec![])).ok_or("The Zomboid folder was not found.")?;
    if rebuild {
        learned::learn(&z, &catalog)?;
    }
    let lessons = derive_now(&z, &catalog);
    let index_path = file(&z, LESSONS);
    let old: Option<Index> = index_path.is_file().then(|| read_json(&index_path));
    let now = now_secs();
    append_lines(&file(&z, JOURNAL), &changes(old.as_ref().map(|i| i.lessons.as_slice()), &lessons, now))?;
    if old.as_ref().is_none_or(|o| o.lessons != lessons) || rebuild {
        write_json(&index_path, &Index { built_at: now, lessons })?;
    }
    Ok(read(&z))
}

pub fn edit(zomboid: &Path, id: &str, text: Option<String>, deleted: bool) -> Result<(), String> {
    let path = file(zomboid, EDITS);
    let mut edits: BTreeMap<String, Edit> = read_json(&path);
    apply_edit(&mut edits, id, text, deleted, now_secs());
    write_json(&path, &edits)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::doctor_memory::tests::{fix, issue, outcome};

    #[test]
    fn the_journal_notes_each_change_of_mind_and_nothing_on_the_first_build() {
        let before = lessons::derive(&[issue(3, 6, false)], &[], &[]);
        let after = lessons::derive(&[issue(4, 9, true)], &[outcome(fix(9, "disable_mod"), "mod_off", 0, 0)], &[]);
        assert!(changes(None, &after, 50).is_empty());
        assert!(changes(Some(&before), &before, 50).is_empty());
        let j = changes(Some(&before), &after, 50);
        assert_eq!(j.len(), 2);
        let err = j.iter().find(|e| e.lesson == "error|A|k1").unwrap();
        assert_eq!((err.was.as_str(), err.now.as_str(), err.sessions_was, err.sessions_now), ("fails", "stopped", 6, 9));
        assert!(j.iter().any(|e| e.was.is_empty() && e.now == "mod_off"));
        assert_ne!(j[0].id, j[1].id);
    }

    #[test]
    fn the_players_edits_are_kept_and_an_empty_edit_restores_the_line() {
        let mut edits: BTreeMap<String, Edit> = BTreeMap::new();
        apply_edit(&mut edits, "a", Some("  mine ".into()), false, 1);
        apply_edit(&mut edits, "b", None, true, 2);
        assert_eq!(edits["a"].text.as_deref(), Some("mine"));
        assert!(edits["b"].deleted);
        apply_edit(&mut edits, "a", Some(" ".into()), false, 3);
        assert!(!edits.contains_key("a"));
    }
}
