use super::*;

pub fn find_running_pz_pid() -> Option<u32> {
    crate::platform::game_pids().into_iter().next()
}

pub fn configure_options_ini(user_zomboid_dir: &str, is_windowed: bool) {
    let Ok(user_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) else { return };
    let options_path = user_dir.join("options.ini");
    let Ok(content) = std::fs::read_to_string(&options_path) else { return };
    let mut new_lines = Vec::new();
    let mut found_fullscreen = false;
    for line in content.lines() {
        if line.starts_with("fullScreen=") {
            new_lines.push(format!("fullScreen={}", !is_windowed));
            found_fullscreen = true;
        } else {
            new_lines.push(line.to_string());
        }
    }
    if !found_fullscreen {
        new_lines.push(format!("fullScreen={}", !is_windowed));
    }
    let updated = new_lines.join("\r\n");
    if updated != content {
        let _ = crate::load_order::ini_parser::write_file_with_backup(&options_path, &updated, &user_dir.studio("PZModStudio_Backups"));
    }
}

pub(crate) fn forget_mp_test_automation(user_zomboid_dir: &str) {
    if let Ok(z) = crate::zomboid_folder::resolve(user_zomboid_dir) {
        let _ = std::fs::remove_file(z.join("Lua").join("PZModStudio_MpAuto.txt"));
        let _ = std::fs::remove_file(z.join("mod_storage/z_studiolink/PZModStudio_MpAuto.txt"));
    }
}

pub(crate) fn sync_java_agents_for_launch(install_dir: &Path, user_zomboid_dir: &str) {
    let Ok(z_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) else {
        return;
    };
    if let Some(active) = crate::load_order::ini_parser::try_parse_default_txt(&z_dir.join("mods").join("default.txt")) {
        if let Err(e) = crate::studio_link::sync_java_agents_when_free(install_dir, &z_dir, &active) {
            crate::diagnostics::error(format!("[StudioLink] {}", e));
        }
    }
    crate::game_memory::reapply_for_launch(install_dir, &z_dir);
    crate::claude_agent::refresh_if_installed(&z_dir);
    refresh_bridge_if_installed(&z_dir);
    let refreshed = crate::patch_generator::refresh_installed_polyfills(&z_dir);
    if !refreshed.is_empty() {
        crate::diagnostics::log("INFO", &format!("[Shim] {} package copies brought up to this build", refreshed.len()));
    }
    for dir in [z_dir.clone(), crate::server_manager::mp_test::second_dir(&z_dir)] {
        for done in crate::server_manager::java_mods::repair_copy_leftovers(&dir) {
            crate::diagnostics::log("INFO", &format!("[Copies] {}: {}", dir.display(), done));
        }
    }
}

pub fn launch_sandbox_and_watch<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    config: SandboxLaunchConfig,
) -> Result<u32, String> {
    launch_session(app_handle, config, false)
}

pub fn launch_session<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    config: SandboxLaunchConfig,
    isolated: bool,
) -> Result<u32, String> {
    launch_with_policy(app_handle, config, isolated, false, false)
}

pub(super) fn launch_with_policy<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    config: SandboxLaunchConfig,
    isolated: bool,
    approved_java_only: bool,
    review_java: bool,
) -> Result<u32, String> {
    let install_dir = Path::new(&config.pz_install_dir);
    let exe_path = crate::platform::game_launcher(install_dir);

    if !exe_path.exists() {
        return Err(format!("{} not found at: {}", crate::platform::GAME_EXE, exe_path.display()));
    }

    let is_normal = config.test_mode.contains("NORMAL");
    let is_windowed = config.test_mode.contains("WINDOWED");

    if is_windowed || config.test_mode.contains("FULLSCREEN") {
        configure_options_ini(&config.user_zomboid_dir, is_windowed);
    }
    if !isolated { sync_java_agents_for_launch(install_dir, &config.user_zomboid_dir); }
    forget_mp_test_automation(&config.user_zomboid_dir);

    let is_already_running = find_running_pz_pid().is_some();
    let pid = if let Some(existing_pid) = find_running_pz_pid() {
        existing_pid
    } else {
        let mut cmd = Command::new(&exe_path);
        cmd.current_dir(install_dir);

        if !is_normal {
            cmd.arg("-debug");
        }

        if is_windowed {
            cmd.arg("-windowed");
        } else if config.test_mode.contains("FULLSCREEN") {
            cmd.arg("-fullscreen");
        }
        if isolated {
            let folder = crate::zomboid_folder::resolve(&config.user_zomboid_dir).map_err(|_| "invalid")?;
            let ids = crate::load_order::ini_parser::try_parse_default_txt(&folder.join("mods/default.txt")).ok_or("missing list")?;
            let java = ids.iter().any(|id| id.rsplit('/').next().unwrap_or(id).eq_ignore_ascii_case("ZombieBuddy"));
            let settings = std::fs::read_to_string(install_dir.join("ProjectZomboid64.json")).unwrap_or_default();
            let env = std::env::var("_JAVA_OPTIONS").unwrap_or_default();
            if java && !settings.contains("-agentlib:zbNative") && !env.contains("-agentlib:zbNative") {
                cmd.env("_JAVA_OPTIONS", format!("{} {}",env,crate::server_manager::java_mods::ZOMBIEBUDDY_AGENT_ARG));
            }
        } else {
            if approved_java_only || review_java {
                let folder = crate::zomboid_folder::resolve(&config.user_zomboid_dir).map_err(|_| "invalid")?;
                let ids = crate::load_order::ini_parser::try_parse_default_txt(&folder.join("mods/default.txt")).ok_or("missing list")?;
                if crate::server_manager::java_mods::launcher_warning(install_dir, &folder, &ids) == Some("loaderOption") {
                    let env = std::env::var("_JAVA_OPTIONS").unwrap_or_default();
                    let agent = if approved_java_only { crate::server_manager::java_mods::ZOMBIEBUDDY_AGENT_ARG } else { "-agentlib:zbNative" };
                    cmd.env("_JAVA_OPTIONS", format!("{} {}", env, agent));
                }
            }
            cmd.args(crate::zomboid_folder::resolve(&config.user_zomboid_dir).ok().and_then(|dir| linked_cache_arg(&dir, &config.extra_args)));
            cmd.args(crate::compat::launch_args(&config.user_zomboid_dir));
        }
        cmd.args(cache_safe_args(&config.user_zomboid_dir, &config.extra_args));

        cmd.stdin(std::process::Stdio::null());
        cmd.stdout(std::process::Stdio::null());
        cmd.stderr(std::process::Stdio::null());

        let child = cmd.spawn().map_err(|e| format!("Failed to launch {}: {}", crate::platform::GAME_EXE, e))?;
        let child_pid = child.id();
        if is_windowed {
            crate::claude_agent::start_fit_window_guard();
        }
        thread::sleep(Duration::from_millis(300));
        find_running_pz_pid().unwrap_or(child_pid)
    };

    let app = app_handle.clone();
    let mode_desc = match config.test_mode.as_str() {
        "DEBUG_FULLSCREEN" | "MONITORED" => "Debug Mode (Fullscreen)",
        "DEBUG_WINDOWED" | "WINDOWED" | "WINDOWED_DEEP" => "Debug Mode (Windowed)",
        "NORMAL_FULLSCREEN" => "Normal Game (Fullscreen)",
        "NORMAL_WINDOWED" | "NORMAL" | "NORMAL_DIRECT" => "Normal Game (Windowed)",
        _ => "Custom Mode",
    };

    if is_already_running {
        let _ = app.emit("sandbox-log", LogLinePayload {
            line: format!("[PZ Monitor Center] Project Zomboid is ALREADY RUNNING (PID: {}). Attached to active session! ({})", pid, mode_desc),
            is_error: false,
        });
    } else {
        let _ = app.emit("sandbox-log", LogLinePayload {
            line: format!("[PZ Monitor Center] Launched new {} session! PID: {} | {}", crate::platform::GAME_EXE, pid, mode_desc),
            is_error: false,
        });
    }

    watch_console_log(app);

    Ok(pid)
}

pub fn kill_pz_game(pid: Option<u32>, force: bool) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new("taskkill");
        if force {
            cmd.arg("/F");
        }
        let clients = crate::platform::game_clients();
        let ids: Vec<u32> = clients.iter().map(|client| client.pid).collect();
        let targets = close_targets(pid, &ids)?;
        let Some(client) = clients.iter().find(|client| targets.contains(&client.pid)) else {
            return Ok("Project Zomboid is not running.".to_string());
        };
        cmd.args(["/FI", &format!("IMAGENAME eq {}", client.image), "/PID", &client.pid.to_string()]);
        cmd.creation_flags(0x08000000);

        let output = crate::child_process::run_with_deadline(&mut cmd, crate::child_process::QUICK_TOOL).map_err(|e| format!("Failed to execute taskkill: {}", e))?;
        if output.status.success() {
            let msg = String::from_utf8_lossy(&output.stdout).trim().to_string();
            Ok(if msg.is_empty() { "Project Zomboid process terminated successfully.".to_string() } else { msg })
        } else {
            let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
            if find_running_pz_pid().is_none() {
                Ok("Project Zomboid is not running.".to_string())
            } else {
                Err(format!("Taskkill error: {}", err))
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let games = crate::platform::game_pids();
        let targets: Vec<u32> = match pid {
            Some(p) if games.contains(&p) => vec![p],
            Some(p) => return Err(format!("Process {} is not Project Zomboid.", p)),
            None => games,
        };
        if targets.is_empty() {
            return Ok("Project Zomboid is not running.".to_string());
        }
        for p in &targets {
            crate::platform::kill(*p, true, force)?;
        }
        Ok("Project Zomboid process terminated successfully.".to_string())
    }
}

pub fn close_targets(pid: Option<u32>, running: &[u32]) -> Result<Vec<u32>, String> {
    match pid {
        Some(p) if running.contains(&p) => Ok(vec![p]),
        Some(_) if running.is_empty() => Ok(Vec::new()),
        Some(p) => Err(format!("Process {} is not Project Zomboid; the game runs as {:?}.", p, running)),
        None if running.len() > 1 => Err(format!(
            "{} games are running ({:?}): give the pid of the one to close, or end a multiplayer test with mp_test_stop.",
            running.len(),
            running
        )),
        None => Ok(running.to_vec()),
    }
}

pub fn close_pz_game(pid: Option<u32>, force: bool, wait_secs: u64) -> Result<String, String> {
    let targets = close_targets(pid, &crate::platform::game_pids())?;
    if targets.is_empty() {
        return Ok("Project Zomboid is not running.".to_string());
    }
    let gone = || !crate::platform::game_pids().iter().any(|p| targets.contains(p));
    if !force {
        for p in &targets {
            let _ = kill_pz_game(Some(*p), false);
        }
        let until = std::time::Instant::now() + Duration::from_secs(wait_secs);
        while std::time::Instant::now() < until {
            if gone() {
                return Ok("Project Zomboid closed normally (it saves on the way out).".to_string());
            }
            thread::sleep(Duration::from_millis(500));
        }
    }
    for p in &targets {
        kill_pz_game(Some(*p), true)?;
    }
    Ok(if force {
        "Project Zomboid was ended at once (force): what it had not saved yet is lost.".to_string()
    } else {
        format!("Project Zomboid did not close within {} s, so it was ended at once: what it had not saved yet is lost.", wait_secs)
    })
}

fn physical_cache_arg(given: &str, physical: &str, extra: &[String]) -> Option<String> {
    if extra.iter().any(|a| a.split('=').next().is_some_and(|k| k.eq_ignore_ascii_case("-cachedir"))) {
        return None;
    }
    let original = given.replace('\\', "/");
    let target = physical.replace('\\', "/");
    if original.trim_end_matches('/').eq_ignore_ascii_case(target.trim_end_matches('/'))
        || !target.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
        || target.as_bytes().get(1..3) != Some(b":/")
    {
        return None;
    }
    let parts: Vec<_> = target[3..].split('/').filter(|s| !s.is_empty()).collect();
    let path = match parts.as_slice() {
        [] => return None,
        [name] => format!("{}/././{name}", &target[..2]),
        [parent, name] => format!("{}/{parent}/./{name}", &target[..2]),
        _ => target,
    };
    Some(format!("-cachedir={path}"))
}

fn cache_safe_args(given: &str, extra: &[String]) -> Vec<String> {
    let mut args = extra.to_vec();
    if !cfg!(windows) || !args.iter().any(|a| a.to_ascii_lowercase().starts_with("-cachedir=")) {
        return args;
    }
    let Ok(dir) = crate::zomboid_folder::resolve(given) else { return args };
    let physical = crate::game_builds::data_dir::resolved(&dir);
    let Some(target) = physical.to_str() else { return args };
    for arg in &mut args {
        if let Some((flag, value)) = arg.split_once('=') {
            if flag.eq_ignore_ascii_case("-cachedir") && value.replace('\\', "/").trim_end_matches('/').eq_ignore_ascii_case(target.replace('\\', "/").trim_end_matches('/')) {
                if let Some(safe) = linked_cache_arg(&dir, &[]) {
                    *arg = safe;
                }
            }
        }
    }
    args
}

pub(crate) fn linked_cache_arg(dir: &Path, extra: &[String]) -> Option<String> {
    if !cfg!(windows) || !dir.is_absolute() || !dir.is_dir() {
        return None;
    }
    let physical = crate::game_builds::data_dir::resolved(dir);
    let arg = physical_cache_arg(dir.to_str()?, physical.to_str()?, extra)?;
    crate::load_order::ini_parser::same_folder(dir, Path::new(arg.strip_prefix("-cachedir=")?)).then_some(arg)
}

#[test]
fn physical_cache_respects_explicit_paths_and_shallow_zombie_buddy_folders() {
    let user = r"C:\Users\Player\Zomboid";
    let linked = r"F:\Juegos\Project Zomboid - Datos";
    assert_eq!(physical_cache_arg(user, linked, &[]).as_deref(), Some("-cachedir=F:/Juegos/./Project Zomboid - Datos"));
    assert_eq!(physical_cache_arg(user, r"F:\Games\PZ\Data", &[]).as_deref(), Some("-cachedir=F:/Games/PZ/Data"));
    assert_eq!(physical_cache_arg(user, r"F:\Zomboid", &[]).as_deref(), Some("-cachedir=F:/././Zomboid"));
    assert_eq!(physical_cache_arg(user, user, &[]), None);
    assert_eq!(physical_cache_arg(user, r"\\server\share\Zomboid", &[]), None);
    for opt in ["-cachedir=F:/Other", "-CacheDir=C:/Frozen", "-cachedir"] {
        assert_eq!(physical_cache_arg(user, linked, &[opt.to_string()]), None);
    }
}

pub fn launch_pz_direct(
    pz_install_dir: &str,
    user_zomboid_dir: &str,
    debug: bool,
    windowed: bool,
    nosteam: bool,
    extra_args: &[String],
) -> Result<u32, String> {
    let install_path = Path::new(pz_install_dir);
    let exe_path = crate::platform::game_launcher(install_path);

    if !exe_path.exists() {
        return Err(format!("{} not found at: {}", crate::platform::GAME_EXE, exe_path.display()));
    }

    if windowed {
        configure_options_ini(user_zomboid_dir, true);
    }
    sync_java_agents_for_launch(install_path, user_zomboid_dir);
    forget_mp_test_automation(user_zomboid_dir);

    let mut cmd = Command::new(&exe_path);
    cmd.current_dir(install_path);

    if debug {
        cmd.arg("-debug");
    }
    if nosteam {
        cmd.arg("-nosteam");
    }
    cmd.args(crate::zomboid_folder::resolve(user_zomboid_dir).ok().and_then(|dir| linked_cache_arg(&dir, extra_args)));
    for arg in cache_safe_args(user_zomboid_dir, extra_args) {
        cmd.arg(arg);
    }
    if !extra_args.iter().any(|a| a == "-modfolders") {
        cmd.args(crate::compat::launch_args(user_zomboid_dir));
    }

    cmd.stdin(std::process::Stdio::null());
    cmd.stdout(std::process::Stdio::null());
    cmd.stderr(std::process::Stdio::null());

    let child = cmd.spawn().map_err(|e| format!("Failed to spawn {}: {}", crate::platform::GAME_EXE, e))?;
    let child_pid = child.id();
    thread::sleep(Duration::from_millis(300));
    Ok(find_running_pz_pid().unwrap_or(child_pid))
}
