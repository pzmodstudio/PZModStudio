use super::protocol::{McpTool, ToolCallResult, ToolContent};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Snapshot {
    mods: Vec<Entry>,
    findings: Vec<Finding>,
    incomplete: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Entry {
    id: String,
    name: String,
    enabled: bool,
    missing: bool,
    requires: Vec<String>,
    incompatible: Vec<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Finding {
    code: String,
    state: String,
    certainty: String,
    owner: Option<String>,
    related: Vec<String>,
    conflict: bool,
    options: Vec<String>,
}

#[derive(Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
struct Filter {
    query: String,
    offset: usize,
}

const LIST: &str = "profile_mods";
const DEPS: &str = "profile_dependencies";
const CONFLICTS: &str = "doctor_conflicts";
const FIXES: &str = "doctor_findings";

pub fn tools() -> Vec<McpTool> {
    [
        (LIST,"Search mods by ID or name in the current profile, including disabled and missing entries. Empty query lists in profile order."),
        (DEPS,"Search by mod name or ID for direct requirements, reverse dependants and declared incompatibilities. A disabled dependency may be loaded implicitly."),
        (CONFLICTS,"Read the Doctor's conflict category for this profile, including intentional overrides and handled findings. Filter by mod or code."),
        (FIXES,"Review Doctor findings and offered actions by mod or code. With empty query read priorities first. Options are action types, not instructions or executed changes. No option means no offered fix.")
    ].into_iter().map(|(name,description)|McpTool{name:name.into(),description:description.into(),input_schema:json!({
        "type":"object","additionalProperties":false,"properties":{
            "query":{"type":"string","description":"Optional substring, empty for all","maxLength":120},
            "offset":{"type":"integer","minimum":0,"maximum":100000,"description":"Use next_offset for another page"}
        }
    })}).collect()
}

fn label(s: &str) -> bool {
    s.len() <= 512 && !s.contains(['\\', '/', '@']) && !s.chars().any(char::is_control)
}
fn code(s: &str) -> bool {
    !s.is_empty() && s.len() <= 90 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
}
fn ids(v: &[String]) -> Value {
    json!({"count":v.len(),"ids":v.iter().filter(|s|label(s)).take(40).collect::<Vec<_>>()})
}

impl Snapshot {
    pub fn read(&self, name: &str, args: Value) -> Option<ToolCallResult> {
        let f: Filter = serde_json::from_value(args).ok()?;
        if f.query.chars().count() > 120
            || f.offset > 100000
            || !matches!(name, LIST | DEPS | CONFLICTS | FIXES)
        {
            return None;
        }
        let q = f.query.trim().to_lowercase();
        let hit = |s: &str| s.to_lowercase().contains(&q);
        let matches = |m: &Entry| hit(&m.id) || hit(&m.name);
        let mut rows = Vec::new();
        let mut total = 0;
        let mut size = 0;
        let mut full = false;
        let mut add = |row: Value| {
            total += 1;
            if total <= f.offset || full {
                return;
            }
            size += row.to_string().len();
            if !rows.is_empty() && (size > 12000 || rows.len() >= 25) {
                full = true;
                return;
            }
            rows.push(row)
        };
        if matches!(name, LIST | DEPS) {
            for (pos, m) in self
                .mods
                .iter()
                .filter(|m| matches(m) && label(&m.id))
                .enumerate()
            {
                let mut row = json!({"id":m.id,"name":label(&m.name).then_some(&m.name),"enabled":m.enabled,"missing":m.missing});
                if name == DEPS && pos >= f.offset && pos < f.offset + 25 {
                    let users = self
                        .mods
                        .iter()
                        .filter(|d| d.requires.contains(&m.id))
                        .map(|d| d.id.clone())
                        .collect::<Vec<_>>();
                    row["requires"] = ids(&m.requires);
                    row["required_by"] = ids(&users);
                    row["incompatible"] = ids(&m.incompatible);
                }
                add(row)
            }
        } else {
            let relevant =
                |id: &String| hit(id) || self.mods.iter().any(|m| m.id == *id && hit(&m.name));
            for (index, i) in self.findings.iter().enumerate() {
                if name == CONFLICTS && !i.conflict {
                    continue;
                }
                if !hit(&i.code)
                    && !i.owner.as_ref().is_some_and(relevant)
                    && !i.related.iter().any(relevant)
                {
                    continue;
                }
                if !code(&i.code) || !code(&i.state) || !code(&i.certainty) {
                    continue;
                }
                add(
                    json!({"ref":index,"code":i.code,"state":i.state,"certainty":i.certainty,
                    "mod":i.owner.as_ref().filter(|s|label(s)),"related":ids(&i.related),
                    "options":i.options.iter().filter(|s|code(s)).take(12).collect::<Vec<_>>()}),
                )
            }
        }
        let next = f.offset + rows.len();
        let out = json!({"partial_check":self.incomplete,"matches":total,"next_offset":(next<total).then_some(next),"rows":rows});
        Some(ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".into(),
                text: out.to_string(),
            }],
            is_error: false,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profile_is_scoped_and_filtered() {
        let s:Snapshot=serde_json::from_value(json!({"incomplete":true,"mods":[
            {"id":"A","name":"Example","enabled":true,"missing":false,"requires":["B"],"incompatible":["C"]},
            {"id":"B","name":"C:/secret","enabled":false,"missing":false,"requires":[],"incompatible":[]}
        ],"findings":[{"code":"file_conflict","owner":"A","related":["B","C:/secret"],"options":["open_in_merger"],"conflict":true,"state":"info","certainty":"rule"}]})).unwrap();
        assert!(s.read("launch_game", json!({})).is_none());
        assert!(s.read(LIST, json!({"path":"other"})).is_none());
        let read = |n: &str, q: &str| {
            s.read(n, json!({"query":q})).unwrap().content[0]
                .text
                .clone()
        };
        assert!(read(DEPS, "B").contains("\"ids\":[\"A\"]"));
        assert!(!read(LIST, "").contains("secret"));
        assert!(read(CONFLICTS, "example").contains("open_in_merger"));
        assert!(!read(FIXES, "").contains("secret"));
    }
}
