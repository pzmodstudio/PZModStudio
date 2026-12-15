use super::protocol::{McpTool, ToolCallResult, ToolContent};
use crate::brain_kit::{docs, mod_graph, perf_drift, search};
use serde_json::{json, Value};

pub fn tools() -> Vec<McpTool> {
    vec![
        McpTool {
            name: "brain_perf_drift".to_string(),
            description: "Where a mod's own Lua cost stepped up (or down) and stayed so, from the Mod Profiler's per-mod ms/s per game session (Zomboid/PZModStudio_Performance.json; only sessions where the profiler ran, the game alone left out; a mod outside a session's top five counts as at most the fifth's cost). A step is at least 1.5 times and 0.5 ms/s, with 2+ sessions on each side and no overlap between them. Each drift says what changed between the last session before it and the first after (the mod updated with versions, the game build, mods added/removed), a cause (mod_update, game_update, mod_added, other_change, nothing_seen) and an honesty tag (likely: slower right after the mod's own update or install; guess: anything else). With mod_id, also that mod's series. Findings-to-be: not shown in Diagnostics yet. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string", "description": "Also return this mod's series of ms/s per session" }
                }
            }),
        },
        McpTool {
            name: "brain_mod_graph".to_string(),
            description: "The mods next to some mods on this PC, by a graph of requires (mod.info), load order (next to each other in the order the game loaded them) and co-occurrence across the game sessions the brain read (on together far more than chance: lift 1.5+, so mods on in every session add nothing). From the given mods, activation spreads two steps (half each step, shared over a mod's links): each neighbour with its weight, hops, the mod it came through and why, said of the neighbour against the mod it came through (required_by_it: that mod requires it; requires_it: it requires that mod; requires_each_other; next_in_load_order; on_together). Meant for an error's mods: what else may be involved. Not used for suspects yet. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_ids": { "type": "array", "items": { "type": "string" }, "description": "The mods to start from (id= lines)" },
                    "limit": { "type": "integer", "description": "Neighbours returned (default 15)" }
                },
                "required": ["mod_ids"]
            }),
        },
        McpTool {
            name: "brain_search".to_string(),
            description: "Searches what the Studio's brain already stores on this PC, in the player's words in any of the app's 7 languages (\"se crashea\", \"no arranca\", \"laguea\", \"se traba al cargar\", \"stuck loading\", \"вылетает\"...): learned errors, insights (error onset, slower loading, game update, failed to start, out of memory), fixes and their outcome, Java crash reports, the pre-launch warning, the mod index's known issues and ficha signals for installed mods, the Studio's own notes on mods, and performance drifts. A symptom glossary maps the words to kinds (crash, failed_to_start, load, slow, freeze, oom, error); kinds returns them. Each hit has its score, what matched, source, mod and the stored record. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "query": { "type": "string", "description": "The question or symptom, as the player says it; a mod's name or id narrows it" },
                    "limit": { "type": "integer", "description": "Hits returned (default 10)" }
                },
                "required": ["query"]
            }),
        },
    ]
}

fn result(r: Result<Value, String>) -> ToolCallResult {
    match r {
        Ok(v) => ToolCallResult { content: vec![ToolContent { content_type: "text".to_string(), text: serde_json::to_string_pretty(&v).unwrap_or_default() }], is_error: false },
        Err(e) => ToolCallResult { content: vec![ToolContent { content_type: "text".to_string(), text: e }], is_error: true },
    }
}

fn limit(args: &Value, default: usize) -> usize {
    args.get("limit").and_then(Value::as_u64).map_or(default, |n| (n as usize).clamp(1, 100))
}

fn perf(args: &Value, paths: &crate::vfs::StudioPaths) -> Result<Value, String> {
    let drifts = perf_drift::drifts_for(paths);
    let mut out = json!({ "drifts": drifts });
    if let Some(id) = args.get("mod_id").and_then(Value::as_str).filter(|s| !s.is_empty()) {
        let z = crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("No Zomboid folder found")?;
        let s = perf_drift::series(&crate::performance::load(&z).sessions).into_iter().find(|s| s.mod_id == id);
        out["series"] = serde_json::to_value(s).map_err(|e| e.to_string())?;
    }
    Ok(out)
}

fn graph(args: &Value, paths: &crate::vfs::StudioPaths) -> Result<Value, String> {
    let seeds: Vec<String> = args.get("mod_ids").and_then(Value::as_array).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect()).unwrap_or_default();
    if seeds.is_empty() {
        return Err("mod_ids is required".into());
    }
    serde_json::to_value(mod_graph::report_for(paths, seeds, limit(args, 15))).map_err(|e| e.to_string())
}

fn find(args: &Value, paths: &crate::vfs::StudioPaths) -> Result<Value, String> {
    let query = args.get("query").and_then(Value::as_str).unwrap_or("").trim();
    if query.is_empty() {
        return Err("query is required".into());
    }
    serde_json::to_value(search::search(&docs::docs_for(paths), query, limit(args, 10))).map_err(|e| e.to_string())
}

pub fn execute(name: &str, args: &Value, paths: &crate::vfs::StudioPaths) -> Option<ToolCallResult> {
    Some(match name {
        "brain_perf_drift" => result(perf(args, paths)),
        "brain_mod_graph" => result(graph(args, paths)),
        "brain_search" => result(find(args, paths)),
        _ => return None,
    })
}
