use serde_json::{json, Value};
use std::time::Duration;

fn local_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 200
        && !name.to_ascii_lowercase().contains("cloud")
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-/:".contains(&b))
}

fn installed(tags: &Value) -> Vec<&str> {
    tags["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|m| m["name"].as_str())
        .filter(|n| local_name(n))
        .collect()
}

fn has_weights(info: &Value) -> bool {
    info.get("remote_host").is_none()
        && info.get("remote_model").is_none()
        && info["model_info"]["general.parameter_count"]
            .as_u64()
            .unwrap_or_default()
            > 0
}

fn run(model: Option<String>, prompt: Option<String>) -> Result<Value, ()> {
    let agent = ureq::Agent::config_builder()
        .proxy(None)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(120)))
        .build()
        .new_agent();
    let read = |mut response: ureq::http::Response<ureq::Body>| {
        if !response.status().is_success() {
            return Err(());
        }
        response
            .body_mut()
            .with_config()
            .limit(4_000_000)
            .read_json::<Value>()
            .map_err(|_| ())
    };
    let tags = read(
        agent
            .get("http://127.0.0.1:11434/api/tags")
            .call()
            .map_err(|_| ())?,
    )?;
    let names = installed(&tags);
    let Some(model) = model else {
        return Ok(json!({"models":names}));
    };
    let prompt = prompt
        .filter(|p| !p.trim().is_empty() && p.chars().count() <= 8000)
        .ok_or(())?;
    if !names.contains(&model.as_str()) {
        return Err(());
    }
    let info = read(
        agent
            .post("http://127.0.0.1:11434/api/show")
            .send_json(json!({"model":model}))
            .map_err(|_| ())?,
    )?;
    if !has_weights(&info) {
        return Err(());
    }
    let result = read(agent.post("http://127.0.0.1:11434/api/generate").send_json(json!({
        "model":model,"prompt":prompt,"stream":false,"keep_alive":0,
        "system":"Help with Project Zomboid modding in the user's language. Distinguish evidence from advice. You cannot operate Studio. Return single-file client Lua drafts in a fenced lua block. For a multi-file B42 project, give all files in one answer. Use separate fenced blocks with opening lines like ```pzmod 1/2 42/media/lua/shared/Example.lua and ```pzmod 2/2 42/media/lua/client/ExampleUI.lua, consecutive i/N, each closed by three backticks. No plain lua blocks for projects. Allowed under 42/media/ only: lua/{client,server,shared}/*.lua, scripts/*.txt, lua/shared/Translate/<language>/*.json or .txt, maps/<name>/map.info, spawnpoints.lua, spawnregions.lua and objects.lua. Plain ASCII names. No mod.info or poster, Studio adds those. Max 16 files, 16000 characters per file, 64000 total. Never pretend to generate map geometry, binaries or textures. Explain remaining requirements, including TileZed and WorldEd for map exports, and how to test. If not feasible, explain instead of emitting incomplete files.",
        "options":{"num_predict":1500}
    })).map_err(|_| ())?)?;
    let reply = result["response"]
        .as_str()
        .filter(|s| !s.trim().is_empty())
        .ok_or(())?;
    Ok(json!({"reply":reply}))
}

#[tauri::command]
pub fn doctor_local_cmd(model: Option<String>, prompt: Option<String>) -> Result<Value, ()> {
    static BUSY: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = BUSY.try_lock().map_err(|_| ())?;
    run(model, prompt)
}

#[test]
fn filters_remote_and_unknown() {
    let tags = json!({"models":[{"name":"a:cloud"},{"name":"local:7b"}]});
    assert_eq!(installed(&tags), vec!["local:7b"]);
    let mut info = json!({"model_info":{"general.parameter_count":200}});
    assert!(has_weights(&info));
    info["remote_host"] = json!("example");
    assert!(!has_weights(&info));
    assert!(!has_weights(&json!({})));
}
