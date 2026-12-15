use serde::Deserialize;
use std::collections::BTreeMap;
use std::sync::OnceLock;

const GLOSSARY: &str = include_str!("../../../src/utils/symptomGlossary.json");
pub const LANGUAGES: &[&str] = &["es", "en", "pt", "fr", "de", "ru", "zh"];

#[derive(Debug, Clone, Deserialize)]
pub struct Kind {
    pub chip: String,
    pub words: BTreeMap<String, Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Glossary {
    pub version: u32,
    pub kinds: BTreeMap<String, Kind>,
}

pub fn glossary() -> &'static Glossary {
    static G: OnceLock<Glossary> = OnceLock::new();
    G.get_or_init(|| serde_json::from_str(GLOSSARY).expect("symptomGlossary.json"))
}

fn keys() -> &'static Vec<(String, String)> {
    static K: OnceLock<Vec<(String, String)>> = OnceLock::new();
    K.get_or_init(|| {
        let mut out: Vec<(String, String)> =
            glossary().kinds.iter().flat_map(|(kind, k)| k.words.values().flatten().map(move |w| (fold(w), kind.clone()))).collect();
        out.sort_by(|a, b| b.0.chars().count().cmp(&a.0.chars().count()).then(a.cmp(b)));
        out.dedup();
        out
    })
}

fn base(c: char) -> char {
    match c {
        'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        'ñ' => 'n',
        'й' => 'и',
        'ё' => 'е',
        '\'' | '’' | '-' => ' ',
        c => c,
    }
}

pub fn fold(s: &str) -> String {
    let lower: String = s.to_lowercase().chars().filter(|c| *c != '¿' && *c != '¡').map(base).collect();
    lower.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn is_cjk(s: &str) -> bool {
    s.chars().any(|c| ('\u{3040}'..='\u{30ff}').contains(&c) || ('\u{3400}'..='\u{9fff}').contains(&c))
}

fn letter(c: Option<char>) -> bool {
    c.is_some_and(|c| c.is_alphanumeric())
}

fn spans(text: &str, key: &str) -> Vec<(usize, usize)> {
    let whole = !is_cjk(key) && key.chars().count() <= 3;
    let mut out = Vec::new();
    let mut from = 0;
    while let Some(i) = text[from..].find(key) {
        let at = from + i;
        let end = at + key.len();
        let before = text[..at].chars().next_back();
        let after = text[end..].chars().next();
        if is_cjk(key) || (!letter(before) && (!whole || !letter(after))) {
            out.push((at, end));
        }
        from = at + key.chars().next().map_or(1, char::len_utf8);
    }
    out
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Hit {
    pub kind: String,
    pub words: String,
}

pub fn hits(text: &str) -> Vec<Hit> {
    let t = fold(text);
    let mut taken: Vec<(usize, usize)> = Vec::new();
    let mut out: Vec<(usize, Hit)> = Vec::new();
    for (key, kind) in keys() {
        for (a, b) in spans(&t, key) {
            if taken.iter().any(|(x, y)| a < *y && *x < b) {
                continue;
            }
            taken.push((a, b));
            out.push((a, Hit { kind: kind.clone(), words: t[a..b].to_string() }));
        }
    }
    out.sort_by_key(|(a, _)| *a);
    out.into_iter().map(|(_, h)| h).collect()
}

pub fn kinds_of(text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for h in hits(text) {
        if !out.contains(&h.kind) {
            out.push(h.kind);
        }
    }
    out
}

pub fn chip_of(kind: &str) -> Option<&'static str> {
    glossary().kinds.get(kind).map(|k| k.chip.as_str())
}
