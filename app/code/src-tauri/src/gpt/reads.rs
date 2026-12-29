use super::Result;
use serde_json::{json, Value};

const GAME: &str = "get_game_status";
const HISTORY: &str = "brain_overview";

pub fn specs(enabled: bool) -> Value {
    if !enabled {
        return json!([]);
    }
    Value::Array([
        (GAME, "Check whether Project Zomboid is running now. Read only."),
        (HISTORY, "Read the Doctor's local history for this game data folder: total recorded sessions and sessions on the installed build. Counts only, across profiles, not proof of compatibility.")
    ].into_iter().map(|(name, description)| json!({
        "type":"function", "name":name, "description":description, "deferLoading":false,
        "inputSchema":{"type":"object","properties":{},"additionalProperties":false,"required":[]}
    })).collect())
}

fn filtered(name: &str, raw: &Value) -> Result<Value> {
    match name {
        GAME => Ok(json!({"running":raw["is_running"].as_bool().ok_or("failed")?})),
        HISTORY => {
            let s = &raw["summary"];
            if s["build"].as_str().unwrap_or_default().is_empty() {
                return Err("failed");
            }
            Ok(
                json!({"recorded_sessions":s["sessions"].as_u64().ok_or("failed")?,
                "sessions_on_installed_build":s["sessions_on_build"].as_u64().ok_or("failed")?}),
            )
        }
        _ => Err("blocked"),
    }
}

pub fn call(enabled: bool, params: &Value, used: &mut Vec<String>) -> Result<Value> {
    let name = params["tool"].as_str().ok_or("blocked")?;
    if !enabled
        || !matches!(name, GAME | HISTORY)
        || !params["namespace"].is_null()
        || !params["arguments"]
            .as_object()
            .is_some_and(|args| args.is_empty())
        || used.iter().any(|n| n == name)
        || !crate::mcp::tools::DOCTOR_READ_TOOLS.contains(&name)
    {
        return Err("blocked");
    }
    let raw = crate::mcp::commands::doctor_tool_cmd(name.into(), json!({}), false)
        .map_err(|_| "failed")?;
    let value = filtered(name, &raw)?;
    used.push(name.to_string());
    Ok(json!({"success":true,"contentItems":[{"type":"inputText","text":value.to_string()}]}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn denies_extra_capabilities() {
        assert_eq!(specs(false), json!([]));
        let mut used = vec![];
        let mut p = json!({"tool":GAME,"arguments":{}});
        assert_eq!(call(false, &p, &mut used), Err("blocked"));
        for name in [
            "launch_game",
            "agent_eval_lua",
            "list_mod_profiles",
            "get_error_report",
            "brain_search",
        ] {
            p["tool"] = json!(name);
            assert_eq!(call(true, &p, &mut used), Err("blocked"));
        }
        p["tool"] = json!(HISTORY);
        p["arguments"] = json!({"user_zomboid_dir":"other"});
        assert_eq!(call(true, &p, &mut used), Err("blocked"));
        p["arguments"] = json!({});
        used.push(HISTORY.into());
        assert_eq!(call(true, &p, &mut used), Err("blocked"));
    }
    #[test]
    fn only_numbers_and_game_flag_leave_studio() {
        assert_eq!(
            filtered(GAME, &json!({"is_running":false,"process_id":123})).unwrap(),
            json!({"running":false})
        );
        assert_eq!(filtered(HISTORY,&json!({"names":["private"],"summary":{"build":"42","sessions":15,"sessions_on_build":4,"issues":["log"]}})).unwrap(),json!({"recorded_sessions":15,"sessions_on_installed_build":4}));
        assert!(filtered(HISTORY, &json!({})).is_err());
    }
}
