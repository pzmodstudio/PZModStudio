use super::glossary::{fold, kinds_of};
use serde::Serialize;
use serde_json::Value;

const SKIP: &[&str] = &["mods", "juego", "game", "este", "esta", "that", "this", "with", "como", "porque", "when", "cuando", "desde", "since", "what", "which"];

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Doc {
    pub source: String,
    pub mod_id: String,
    pub name: String,
    pub title: String,
    pub text: String,
    pub kinds: Vec<String>,
    pub at: Option<u64>,
    pub data: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Found {
    pub score: f64,
    pub matched: Vec<String>,
    #[serde(flatten)]
    pub doc: Doc,
}

#[derive(Debug, Clone, Serialize)]
pub struct SearchResult {
    pub query: String,
    pub kinds: Vec<String>,
    pub searched: usize,
    pub found: Vec<Found>,
}

pub fn doc(source: &str, mod_id: &str, title: &str, text: &str, base: &[&str], at: Option<u64>, data: Value) -> Doc {
    let mut kinds: Vec<String> = base.iter().map(|s| s.to_string()).collect();
    for k in kinds_of(&format!("{} {}", title, text)) {
        if !kinds.contains(&k) {
            kinds.push(k);
        }
    }
    Doc { source: source.into(), mod_id: mod_id.into(), title: title.into(), text: text.into(), kinds, at, data, ..Default::default() }
}

fn tokens(q: &str) -> Vec<String> {
    fold(q).split(|c: char| !c.is_alphanumeric() && c != '_').filter(|w| w.chars().count() >= 4 && !SKIP.contains(w)).map(str::to_string).collect()
}

pub fn search(docs: &[Doc], query: &str, limit: usize) -> SearchResult {
    let kinds = kinds_of(query);
    let q = fold(query);
    let words = tokens(query);
    let mut found: Vec<Found> = docs
        .iter()
        .filter_map(|d| {
            let mut score = 0.0;
            let mut matched = Vec::new();
            for k in kinds.iter().filter(|k| d.kinds.contains(k)) {
                score += 2.0;
                matched.push(format!("kind:{}", k));
            }
            let names = [fold(&d.mod_id), fold(&d.name)];
            if names.iter().any(|n| n.chars().count() >= 3 && q.contains(n.as_str())) {
                score += 3.0;
                matched.push(format!("mod:{}", d.mod_id));
            }
            let hay = fold(&format!("{} {} {} {}", d.mod_id, d.name, d.title, d.text));
            for w in &words {
                if hay.split(|c: char| !c.is_alphanumeric() && c != '_').any(|h| h.starts_with(w.as_str())) {
                    score += 1.0;
                    matched.push(w.clone());
                }
            }
            (score > 0.0).then(|| Found { score, matched, doc: d.clone() })
        })
        .collect();
    found.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal).then(b.doc.at.cmp(&a.doc.at)));
    found.truncate(limit);
    SearchResult { query: query.into(), kinds, searched: docs.len(), found }
}
