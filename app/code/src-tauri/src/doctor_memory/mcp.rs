use super::{diary, feedback, zomboid_of};
use crate::mcp::protocol::{McpTool, ToolCallResult, ToolContent};
use serde_json::{json, Value};

pub const READ_TOOLS: &[&str] = &["brain_feedback", "brain_diary"];

pub fn tools() -> Vec<McpTool> {
    let dir = json!({ "type": "string", "description": "Optional custom user Zomboid directory" });
    vec![
        McpTool {
            name: "brain_feedback".to_string(),
            description: "What the player answered to \"was it right?\" on this PC: one entry per judged thing (a Diagnostics finding, a Monitor card, a brain suspect, or a fix the Doctor followed up), the latest answer only (yes / no / unsure; an undone answer is left out). Each has the time, what was judged (kind, finding or card code, mod id, error key, title, extra such as fix_at and what the brain said), the sessions it was judged on and the app version. Optional filters: kind, mod_id. Read-only; nothing here changes scores yet.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": dir,
                    "kind": { "type": "string", "description": "finding, card, suspect or fix" },
                    "mod_id": { "type": "string" },
                    "history": { "type": "boolean", "description": "Every answer as given, undos included (default false)" }
                }
            }),
        },
        McpTool {
            name: "brain_diary".to_string(),
            description: "The Doctor's diary on this PC as last built (the Doctor area shows it): dated one-line lessons (a mod's error since a date, a fix and whether it worked, with confidence sure / likely / guess), the append-only journal of how each conclusion changed, and the player's own edits and deletions (which always win). Read-only: it does not rebuild.".to_string(),
            input_schema: json!({ "type": "object", "properties": { "user_zomboid_dir": dir } }),
        },
    ]
}

fn text(r: Result<Value, String>) -> ToolCallResult {
    match r {
        Ok(v) => ToolCallResult { content: vec![ToolContent { content_type: "text".to_string(), text: serde_json::to_string_pretty(&v).unwrap_or_default() }], is_error: false },
        Err(e) => ToolCallResult { content: vec![ToolContent { content_type: "text".to_string(), text: e }], is_error: true },
    }
}

fn arg<'a>(args: &'a Value, name: &str) -> &'a str {
    args.get(name).and_then(Value::as_str).unwrap_or("")
}

pub fn execute(name: &str, args: &Value, paths: &crate::vfs::StudioPaths) -> Option<ToolCallResult> {
    let z = zomboid_of(paths);
    Some(match name {
        "brain_feedback" => text(z.and_then(|z| {
            let all = if args.get("history").and_then(Value::as_bool).unwrap_or(false) { feedback::history(&z) } else { feedback::load(&z) };
            let (kind, mod_id) = (arg(args, "kind"), arg(args, "mod_id"));
            let shown: Vec<_> = all.into_iter().filter(|f| (kind.is_empty() || f.target.kind == kind) && (mod_id.is_empty() || f.target.mod_id == mod_id)).collect();
            serde_json::to_value(shown).map_err(|e| e.to_string())
        })),
        "brain_diary" => text(z.and_then(|z| serde_json::to_value(diary::read(&z)).map_err(|e| e.to_string()))),
        _ => return None,
    })
}
