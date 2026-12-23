use crate::sandbox::{self, launch_sandbox_and_watch, SandboxLaunchConfig};
use crate::steam_client::helper::{steam_answer, STEAM_PART_PREFIX};
use crate::vfs::{self, StudioPaths};
use crate::zomboid_folder::zomboid_dir_of;
use crate::{instance_manager, secrets, server_browser, steam_client, studio_link};

static SERVER_SEARCH: std::sync::Mutex<Option<std::process::Child>> = std::sync::Mutex::new(None);

#[tauri::command]
pub fn public_servers_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>) -> Result<usize, String> {
    use std::io::BufRead;
    use tauri::Emitter;
    stop_server_search_cmd();
    if steam_client::web_only() {
        let key = secrets::get(secrets::STEAM_WEB_API_KEY)?.ok_or("rights.serverKey")?;
        let list = server_browser::public_servers(&key, "", 10000)?;
        let _ = app_handle.emit("public-servers", &list);
        return Ok(list.len());
    }
    let exe = std::env::current_exe().map_err(|e| format!("Could not find the Studio's own program: {}", e))?;
    let mut command = std::process::Command::new(exe);
    command.arg("--steam-servers").arg(vfs::trusted_install_dir());
    command.stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).stdin(std::process::Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    let mut child = command.spawn().map_err(|e| format!("The Steam helper could not be started: {}", e))?;
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    if let Ok(mut slot) = SERVER_SEARCH.lock() {
        *slot = Some(child);
    }
    let mut found = 0usize;
    if let Some(out) = stdout {
        for line in std::io::BufReader::new(out).lines().map_while(Result::ok) {
            if let Some(json) = line.trim().strip_prefix(STEAM_PART_PREFIX) {
                if let Ok(batch) = serde_json::from_str::<Vec<steam_client::ListedServer>>(json) {
                    let list = server_browser::from_client_list(batch, "");
                    found += list.len();
                    let _ = app_handle.emit("public-servers", &list);
                }
            }
        }
    }
    let status = SERVER_SEARCH.lock().ok().and_then(|mut s| s.take()).and_then(|mut c| c.wait().ok());
    if found > 0 {
        return Ok(found);
    }
    let reason = stderr
        .and_then(|mut e| {
            let mut text = String::new();
            std::io::Read::read_to_string(&mut e, &mut text).ok()?;
            steam_answer(&text)
        })
        .unwrap_or_else(|| if status.map(|s| s.success()).unwrap_or(false) { "Steam listed no servers.".to_string() } else { "The search was stopped.".to_string() });
    match secrets::get(secrets::STEAM_WEB_API_KEY)? {
        Some(key) => {
            let list = server_browser::public_servers(&key, "", 10000)?;
            let _ = app_handle.emit("public-servers", &list);
            Ok(list.len())
        }
        None => Err(reason),
    }
}

#[tauri::command]
pub fn stop_server_search_cmd() {
    if let Ok(mut slot) = SERVER_SEARCH.lock() {
        if let Some(mut child) = slot.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[tauri::command]
pub fn server_rules_cmd(address: String) -> Result<server_browser::ServerRules, String> {
    server_browser::server_rules(&address)
}

#[tauri::command]
pub fn saved_servers_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths) -> Result<Vec<server_browser::SavedServer>, String> {
    let (list, changed) = server_browser::refresh_joins(&zomboid_dir_of(&paths)?);
    for profile in changed {
        let _ = tauri::Emitter::emit(&app_handle, studio_link::PROFILE_CHANGED_EVENT, profile);
    }
    Ok(list)
}

#[tauri::command]
pub fn save_server_cmd(paths: StudioPaths, server: server_browser::SavedServer, password: Option<String>) -> Result<Vec<server_browser::SavedServer>, String> {
    server_browser::save_server(&zomboid_dir_of(&paths)?, server, password.as_deref())
}

#[tauri::command]
pub fn forget_server_cmd(paths: StudioPaths, address: String) -> Result<Vec<server_browser::SavedServer>, String> {
    server_browser::forget_server(&zomboid_dir_of(&paths)?, &address)
}

#[tauri::command]
pub fn set_server_made_profile_cmd(paths: StudioPaths, address: String, name: String, profile_id: String) -> Result<Vec<server_browser::SavedServer>, String> {
    server_browser::set_made_profile(&zomboid_dir_of(&paths)?, &address, &name, &profile_id)
}

#[tauri::command]
pub fn join_server_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths, address: String, name: String, password: Option<String>, username: Option<String>, test_mode: Option<String>) -> Result<u32, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is already running. Close it first, then join from here (or use its Join screen).".to_string());
    }
    let extra_args = server_browser::join_args(&address, password.as_deref())?;
    if let Ok(z) = zomboid_dir_of(&paths) {
        let username = username.unwrap_or_default();
        let profile = instance_manager::active_profile(&paths.user_zomboid_dir).map(|(id, _)| id);
        let _ = server_browser::note_join(&z, &address, &name, &username, profile.as_deref());
        let kept = server_browser::read_saved(&z).into_iter().find(|s| s.address.eq_ignore_ascii_case(address.trim())).map(|s| s.username).unwrap_or_default();
        let _ = server_browser::write_join_file(&z, &address, &name, if username.trim().is_empty() { &kept } else { &username });
    }
    let config = SandboxLaunchConfig {
        pz_install_dir: vfs::trusted_install_dir(),
        user_zomboid_dir: paths.user_zomboid_dir.clone(),
        test_mode: test_mode.filter(|m| !m.trim().is_empty()).unwrap_or_else(|| "NORMAL".to_string()),
        extra_args,
    };
    let watcher = app_handle.clone();
    let pid = launch_sandbox_and_watch(app_handle, config)?;
    if let Ok(z) = zomboid_dir_of(&paths) {
        std::thread::spawn(move || {
            let mut seen_running = false;
            for round in 0..(12 * 60 * 2) {
                std::thread::sleep(std::time::Duration::from_secs(30));
                let running = sandbox::find_running_pz_pid().is_some();
                for profile in server_browser::refresh_joins(&z).1 {
                    let _ = tauri::Emitter::emit(&watcher, studio_link::PROFILE_CHANGED_EVENT, profile);
                }
                if running {
                    seen_running = true;
                } else if seen_running || round > 10 {
                    break;
                }
            }
        });
    }
    Ok(pid)
}
