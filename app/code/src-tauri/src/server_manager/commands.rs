use crate::vfs::{self, StudioPaths};
use crate::zomboid_folder::zomboid_dir_of;
use crate::{catalog, discord, discord_commands, jobs, sandbox, secrets, server_manager, server_settings};

#[tauri::command]
pub fn mp_test_status_cmd(paths: StudioPaths) -> Result<server_manager::mp_test::MpStatus, String> {
    let primary = zomboid_dir_of(&paths)?;
    Ok(server_manager::mp_test::status(&primary, std::path::Path::new(&vfs::trusted_install_dir())))
}

#[tauri::command]
pub fn mp_test_prepare_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths, server: String) -> Result<server_manager::mp_test::PrepareReport, String> {
    let primary = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let plan = server_manager::mp_places::plan(&catalog, &primary, &server);
    let spec = jobs::Spec::new("player2", &server)
        .from_to(primary.join("mods"), server_manager::mp_test::second_dir(&primary))
        .totals(plan.copy_bytes, 0)
        .steps((plan.to_copy.len() + plan.to_link.len()) as u64)
        .cancellable("keeps_done");
    jobs::run(spec, |job| {
        server_manager::mp_test::prepare_second_with(&catalog, &primary, &server, &mut |p| {
            job.step(p.done as u64, &p.name);
            let _ = tauri::Emitter::emit(&app_handle, server_manager::mp_test::PREPARE_PROGRESS_EVENT, &p);
        })
    })
}

#[tauri::command]
pub fn mp_test_start_cmd(paths: StudioPaths, server: String, memory_gb: Option<u32>, players: Option<u32>, admin_password: Option<String>, automation: Option<server_manager::mp_test::MpAutomation>) -> Result<u32, String> {
    let primary = zomboid_dir_of(&paths)?;
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is already running: close it first, the test opens its own.".to_string());
    }
    if server_manager::get_dedicated_server_status(paths.user_zomboid_dir.clone()).is_ok_and(|s| s.is_running) {
        return Err("A Studio server is already running: stop it first.".to_string());
    }
    let password = admin_password
        .filter(|p| !p.trim().is_empty())
        .or_else(|| secrets::get(&server_manager::admin_password_secret(&server)).ok().flatten());
    server_manager::mp_test::start(std::path::PathBuf::from(vfs::trusted_install_dir()), primary, server, memory_gb.unwrap_or(4).clamp(2, 32), players.unwrap_or(2), password, automation.unwrap_or_default())
}

#[tauri::command]
pub fn mp_test_open_second_dir_cmd(paths: StudioPaths) -> Result<(), String> {
    let primary = zomboid_dir_of(&paths)?;
    let dir = server_manager::mp_test::second_dir(&primary);
    if !dir.is_dir() {
        return Err(format!("{} does not exist yet: \"Prepare player 2\" makes it.", dir.display()));
    }
    open::that(&dir).map_err(|e| format!("Could not open {}: {}", dir.display(), e))
}

#[tauri::command]
pub fn mp_test_open_cmd(paths: StudioPaths, pid: u32, log: bool) -> Result<(), String> {
    let primary = zomboid_dir_of(&paths)?;
    let st = server_manager::mp_test::status(&primary, std::path::Path::new(&vfs::trusted_install_dir()));
    let target = if pid == 0 {
        st.second_dir.clone()
    } else {
        let p = st.processes.iter().find(|p| p.pid == pid).ok_or("That process is not part of the test any more.")?;
        if log { p.log_path.clone() } else { p.zomboid_dir.clone() }
    };
    open::that(&target).map_err(|e| format!("Could not open {}: {}", target, e))
}

#[tauri::command]
pub fn mp_test_player2_log_cmd(paths: StudioPaths, lines: Option<usize>, player: Option<u32>) -> Result<Vec<String>, String> {
    let primary = zomboid_dir_of(&paths)?;
    let dir = if player == Some(1) { primary.clone() } else { server_manager::mp_test::second_dir(&primary) };
    let log = dir.join("console.txt");
    let Ok(bytes) = std::fs::read(&log) else { return Ok(Vec::new()) };
    let text = String::from_utf8_lossy(&bytes);
    let all: Vec<&str> = text.lines().collect();
    let n = lines.unwrap_or(1500).min(5000);
    Ok(all[all.len().saturating_sub(n)..].iter().map(|l| l.to_string()).collect())
}

#[tauri::command]
pub fn mp_test_second_check_cmd(paths: StudioPaths, server: String) -> Result<server_manager::mp_test::SecondCheck, String> {
    let primary = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(server_manager::mp_test::check_second(&catalog, &primary, &server))
}

#[tauri::command]
pub fn mp_test_second_plan_cmd(paths: StudioPaths, server: String) -> Result<server_manager::mp_places::SecondPlan, String> {
    let primary = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let mut plan = server_manager::mp_places::plan(&catalog, &primary, &server);
    plan.admin_password_kept = secrets::get(&server_manager::admin_password_secret(&server)).ok().flatten().is_some_and(|p| !p.is_empty());
    Ok(plan)
}

#[tauri::command]
pub fn mp_test_open_place_cmd(paths: StudioPaths, server: String, key: String) -> Result<(), String> {
    let primary = zomboid_dir_of(&paths)?;
    let path = server_manager::mp_places::place_path(&primary, &server, &key).ok_or("That is not a place the test uses.")?;
    let dir = if path.is_dir() { path } else { path.parent().map(|p| p.to_path_buf()).ok_or("No folder to open.")? };
    if !dir.is_dir() {
        return Err(format!("{} does not exist yet.", dir.display()));
    }
    open::that(&dir).map_err(|e| format!("Could not open {}: {}", dir.display(), e))
}

#[tauri::command]
pub fn mp_test_restart_cmd(paths: StudioPaths, slot: u32) -> Result<u32, String> {
    let primary = zomboid_dir_of(&paths)?;
    let server = server_manager::get_dedicated_server_status(paths.user_zomboid_dir.clone()).ok().and_then(|s| s.server_name).unwrap_or_default();
    let password = secrets::get(&server_manager::admin_password_secret(&server)).ok().flatten();
    server_manager::mp_test::restart_player(std::path::PathBuf::from(vfs::trusted_install_dir()), primary, slot, password)
}

#[tauri::command]
pub fn mp_test_stop_cmd(paths: StudioPaths) -> Result<Vec<u32>, String> {
    let primary = zomboid_dir_of(&paths)?;
    server_manager::mp_test::stop(&primary)
}

#[tauri::command]
pub fn discord_view_cmd(paths: StudioPaths, server: String) -> Result<discord::DiscordView, String> {
    Ok(discord::view(&zomboid_dir_of(&paths)?, &server))
}

#[tauri::command]
pub fn discord_save_cmd(paths: StudioPaths, server: String, settings: discord::DiscordSettings, webhook: Option<String>) -> Result<discord::DiscordView, String> {
    discord::save(&zomboid_dir_of(&paths)?, &server, settings, webhook)
}

fn server_ini_of(paths: &StudioPaths, file_path: &str) -> Result<std::path::PathBuf, String> {
    let dir = zomboid_dir_of(paths)?.join("Server");
    let path = std::path::PathBuf::from(file_path);
    let inside = path.parent().and_then(|p| p.canonicalize().ok()) == dir.canonicalize().ok();
    if !inside || path.extension().and_then(|e| e.to_str()) != Some("ini") || !path.is_file() {
        return Err(format!("{} is not a server .ini of Zomboid/Server.", file_path));
    }
    Ok(path)
}

#[tauri::command]
pub fn game_bot_cmd(paths: StudioPaths, file_path: String) -> Result<discord::GameBot, String> {
    discord::game_bot(&server_ini_of(&paths, &file_path)?)
}

#[tauri::command]
pub fn save_game_bot_cmd(paths: StudioPaths, file_path: String, enabled: bool, token: Option<String>, chat_channel: String, log_channel: String, clear_command_channel: bool) -> Result<discord::GameBot, String> {
    let ini = server_ini_of(&paths, &file_path)?;
    discord::save_game_bot(&zomboid_dir_of(&paths)?, &ini, enabled, token, &chat_channel, &log_channel, clear_command_channel)
}

#[tauri::command]
pub fn discord_commands_status_cmd() -> Option<discord_commands::CommandsStatus> {
    discord_commands::status()
}

#[tauri::command]
pub fn server_player_action_cmd(paths: StudioPaths, server: String, action: String, player: Option<String>, text: Option<String>) -> Result<String, String> {
    use server_manager::PlayerAction;
    let player = player.unwrap_or_default();
    let text = text.unwrap_or_default();
    let action = match action.as_str() {
        "kick" => PlayerAction::Kick { user: &player, reason: &text },
        "ban" => PlayerAction::Ban { user: &player, reason: &text },
        "message" => PlayerAction::Message { text: &text },
        other => return Err(format!("Unknown action: {}", other)),
    };
    server_manager::player_action(&zomboid_dir_of(&paths)?, &server, &action)
}

#[tauri::command]
pub fn discord_test_cmd(paths: StudioPaths, server: String) -> Result<(), String> {
    discord::send_test(&zomboid_dir_of(&paths)?, &server)
}

#[tauri::command]
pub fn server_settings_schema_cmd(paths: StudioPaths) -> Option<server_settings::Schema> {
    zomboid_dir_of(&paths).ok().and_then(|z| server_settings::schema(&z))
}

#[tauri::command]
pub fn server_settings_values_cmd(paths: StudioPaths, name: String) -> Result<server_settings::ServerValues, String> {
    server_settings::read_values(&zomboid_dir_of(&paths)?, &name)
}

#[tauri::command]
pub fn server_settings_write_cmd(
    paths: StudioPaths,
    name: String,
    server: std::collections::BTreeMap<String, String>,
    sandbox: std::collections::BTreeMap<String, String>,
) -> Result<Vec<String>, String> {
    server_settings::write_values(&zomboid_dir_of(&paths)?, &name, &server, &sandbox)
}
