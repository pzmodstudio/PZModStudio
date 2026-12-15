use super::{Case, CardSpec, Check};
use serde_json::{json, Value};

pub fn monitor_cards(case: &Case, log: &str) -> Vec<Value> {
    let path = case.dir.join(log);
    assert!(path.is_file(), "{}: {}: no such log", case.id, log);
    let result = crate::mcp::tools::execute_tool("cards_from_log", json!({ "path": path.to_string_lossy() }));
    let body = result.content.first().map(|c| c.text.clone()).unwrap_or_default();
    let v: Value = serde_json::from_str(&body).unwrap_or(Value::Null);
    let cards = v.get("diagnosed_error_cards").and_then(Value::as_array).cloned().unwrap_or_default();
    if std::env::var_os("BRAIN_JUDGE_SHOW").is_some() {
        for c in &cards {
            let title: String = c.get("title").and_then(Value::as_str).unwrap_or("").chars().take(70).collect();
            println!("  {} {}: {} [{}] {}", case.id, log, said(c), c.get("code").and_then(Value::as_str).unwrap_or(""), title);
        }
    }
    cards
}

fn matches(card: &Value, spec: &CardSpec) -> bool {
    let mod_ok = match &spec.mod_name {
        None => true,
        Some(Value::Null) => card.get("mod_name").is_none_or(Value::is_null),
        Some(want) => card.get("mod_name") == Some(want),
    };
    let text_ok = spec.text.as_deref().is_none_or(|t| {
        let mut c = card.clone();
        if let Some(o) = c.as_object_mut() {
            o.remove("occurrences");
        }
        let all = c.to_string();
        t.split("&&").all(|part| all.contains(part))
    });
    mod_ok && text_ok
}

fn describe(spec: &CardSpec) -> String {
    let m = match &spec.mod_name {
        None => "any mod".to_string(),
        Some(Value::Null) => "no mod".to_string(),
        Some(v) => v.as_str().unwrap_or("?").to_string(),
    };
    format!("[{}{}]", m, spec.text.as_deref().map(|t| format!(", \"{}\"", t)).unwrap_or_default())
}

fn said(card: &Value) -> String {
    let m = card.get("mod_name").and_then(Value::as_str).unwrap_or("no mod");
    let n = card.get("occurrences").and_then(Value::as_u64).unwrap_or(0);
    format!("{} x{}", m, n)
}

pub fn checks(case: &Case, first_log: Option<&str>) -> Vec<Check> {
    let mut out = Vec::new();
    let specs: Vec<(&CardSpec, bool)> = case.expect.cards.iter().map(|c| (c, true)).chain(case.expect.no_cards.iter().map(|c| (c, false))).collect();
    let mut cache: Vec<(String, Vec<Value>)> = Vec::new();
    if let (Some(log), true) = (first_log, specs.is_empty() && std::env::var_os("BRAIN_JUDGE_SHOW").is_some()) {
        monitor_cards(case, log);
    }
    for (spec, wanted) in specs {
        let Some(log) = spec.log.as_deref().or(first_log) else { continue };
        if !cache.iter().any(|(l, _)| l == log) {
            cache.push((log.to_string(), monitor_cards(case, log)));
        }
        let cards = &cache.iter().find(|(l, _)| l == log).expect("cached").1;
        let hits: Vec<&Value> = cards.iter().filter(|c| matches(c, spec)).collect();
        if !wanted {
            let note = format!("forbid {}: {}", describe(spec), hits.iter().map(|c| said(c)).collect::<Vec<_>>().join(", "));
            out.push(Check::new("card", hits.is_empty(), note).alarm(!hits.is_empty()));
            continue;
        }
        let Some(card) = hits.first() else {
            out.push(Check::new("card", false, format!("want {}: missing ({} cards)", describe(spec), cards.len())));
            continue;
        };
        out.push(Check::new("card", true, format!("want {}: {}", describe(spec), said(card))));
        if let Some(want) = spec.count {
            let got: u64 = hits.iter().filter_map(|c| c.get("occurrences").and_then(Value::as_u64)).sum();
            out.push(Check::new("card_count", got == want, format!("{}: want x{}, Monitor x{} in {} card(s)", describe(spec), want, got, hits.len())));
        }
    }
    out
}
