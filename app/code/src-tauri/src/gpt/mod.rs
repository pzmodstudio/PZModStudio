pub mod local;
mod reads;
mod transport;
mod question;
mod models;

use serde_json::{json, Value};
use std::sync::{atomic::{AtomicBool, Ordering}, Mutex};
use transport::Server;

static LOCK: Mutex<()> = Mutex::new(());
static CANCEL: AtomicBool = AtomicBool::new(false);
type Result<T> = std::result::Result<T, &'static str>;

fn account(data: &Value) -> Result<Value> {
    match data.get("account") {
        Some(Value::Null) => Ok(json!({"connected":false})),
        Some(a) if a["type"] == "chatgpt" => Ok(json!({"connected":true,"plan":a["planType"].as_str()})),
        _ => Err("blocked"),
    }
}

fn status(server: &mut Server) -> Result<Value> {
    account(&server.call("account/read", json!({"refreshToken":false}))?)
}

fn login_url(raw: &str) -> Result<tauri::Url> {
    let url = tauri::Url::parse(raw).map_err(|_| "blocked")?;
    if url.scheme() == "https" && url.port().is_none() && url.username().is_empty() && url.password().is_none()
        && matches!(url.host_str(), Some("auth.openai.com" | "chatgpt.com")) {
        Ok(url)
    } else { Err("blocked") }
}

fn login(server: &mut Server) -> Result<Value> {
    let start = server.call("account/login/start", json!({"type":"chatgpt"}))?;
    let id = start["loginId"].as_str().ok_or("failed")?;
    let url = login_url(start["authUrl"].as_str().ok_or("failed")?)?;
    open::that(url.as_str()).map_err(|_| "browser")?;
    server.timeout(300);
    loop {
        let event = server.next()?;
        if event["method"] == "account/login/completed" && event["params"]["loginId"] == id {
            if event["params"]["success"] != true { return Err("login"); }
            return status(server);
        }
    }
}

#[tauri::command]
pub fn studio_gpt_cmd(action: String, model: Option<String>, effort: Option<String>, prompt: Option<String>, allow_reads: Option<bool>, profile_read: Option<crate::mcp::profile_read::Snapshot>) -> std::result::Result<Value, String> {
    request(&action, prompt.as_deref().unwrap_or("").trim(), allow_reads.unwrap_or(false), profile_read.as_ref(),model.as_deref(),effort.as_deref()).map_err(str::to_string)
}

#[cfg(test)]
fn run(action: &str, prompt: &str, allow_reads: bool) -> Result<Value> {
    request(action,prompt,allow_reads,None,None,None)
}

fn request(action: &str, prompt: &str, allow_reads: bool, profile: Option<&crate::mcp::profile_read::Snapshot>, model: Option<&str>, effort: Option<&str>) -> Result<Value> {
    if action == "cancel" {
        CANCEL.store(true, Ordering::SeqCst);
        return Ok(json!({}));
    }
    if !matches!(action, "status" | "login" | "logout" | "ask") || (action == "ask" && (prompt.is_empty() || prompt.chars().count() > 8000)) { return Err("invalid"); }
    let _guard = LOCK.try_lock().map_err(|_| "busy")?;
    CANCEL.store(false, Ordering::SeqCst);
    let mut server = Server::start()?;
    let info = status(&mut server)?;
    if info["connected"] == true && matches!(action, "status" | "login") {
        return Ok(models::attach(&mut server, info));
    }
    match (action, info["connected"] == true) {
        ("login", false) => { let res=login(&mut server)?; Ok(models::attach(&mut server,res)) },
        ("logout", true) => {
            server.call("account/logout", json!({}))?;
            status(&mut server)
        }
        ("ask", true) => {
            if model.is_some() || effort.is_some() {
                models::validate(&models::list(&mut server)?,model,effort)?;
            }
            question::answer(&mut server, prompt, allow_reads, profile,model,effort)
        },
        ("ask", false) => Err("login"),
        _ => Ok(info),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chatgpt_only() {
        assert_eq!(account(&json!({"account":{"type":"apiKey"}})), Err("blocked"));
        assert_eq!(account(&json!({"account":{"type":"chatgpt","email":"test","planType":"plus"}})), Ok(json!({"connected":true,"plan":"plus"})));
        assert_eq!(run("ask", "", false), Err("invalid"));
        assert_eq!(run("ask", &"x".repeat(8001), false), Err("invalid"));
        assert_eq!(run("execute", "", false), Err("invalid"));
    }

    #[test]
    fn browser_and_thread_boundaries() {
        for bad in ["http://chatgpt.com/", "https://chatgpt.com.example.org/", "https://user@auth.openai.com/", "file:///tmp/a"] { assert!(login_url(bad).is_err()); }
        assert!(login_url("https://auth.openai.com/oauth/authorize").is_ok());
        let mut r = json!({"modelProvider":"openai","thread":{"id":"1","ephemeral":true}});
        assert!(question::verified_thread(&r).is_err());
        r["isolatedDynamicTools"] = json!(true);
        assert_eq!(question::verified_thread(&r), Ok("1"));
        r["thread"]["ephemeral"] = json!(false);
        assert!(question::verified_thread(&r).is_err());
    }

    #[ignore]
    #[test]
    fn local_protocol() {
        assert!(run("status", "", false).unwrap()["connected"].is_boolean());
    }
}

#[cfg(test)]
#[test]
#[ignore]
fn live_doctor_mcp() {
    if std::env::var("PZMS_LIVE_GPT").as_deref() != Ok("read_counts") { return; }
    let dir = std::env::var("PZMS_ZOMBOID_DIR").unwrap();
    let _choice = crate::zomboid_folder::test_chosen(&dir);
    let _home = crate::zomboid_folder::empty_test_home();
    let env = crate::studio_home::Env {
        config_dir: dirs_next::config_dir().map(|d| d.join("PZModStudio")),
        ..Default::default()
    };
    crate::studio_home::with_test_env(env, || {
        let mut used = Vec::new();
        for name in ["get_game_status", "brain_overview"] {
            let result = reads::call(true, &json!({"tool":name,"arguments":{}}), &mut used).unwrap();
            println!("{name} {}", result["contentItems"][0]["text"]);
        }
        let response = run("ask", "Consultá get_game_status y brain_overview una vez cada una. Respondé en español en una frase si está abierto el juego y cuántas sesiones hay en total y en la versión instalada.", true).unwrap();
        println!("{response}");
        assert_eq!(response["used"].as_array().unwrap().len(), 2);
    });
}
