use super::*;

pub fn find_running_pz_pid() -> Option<u32> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new("tasklist");
        cmd.args(&["/FI", "IMAGENAME eq ProjectZomboid64.exe", "/FO", "CSV", "/NH"]);
        cmd.creation_flags(0x08000000);

        let Ok(output) = crate::child_process::run_with_deadline(&mut cmd, crate::child_process::QUICK_TOOL) else {
            return crate::resources::processes_named("ProjectZomboid64.exe").into_iter().next();
        };
        let text = String::from_utf8_lossy(&output.stdout);
        for line in text.lines() {
            if line.contains("ProjectZomboid64.exe") {
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() >= 2 {
                    let pid_str = parts[1].trim().trim_matches('"');
                    if let Ok(pid) = pid_str.parse::<u32>() {
                        return Some(pid);
                    }
                }
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Some(pid) = crate::platform::game_pids().into_iter().next() {
            return Some(pid);
        }
    }
    None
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
    sync_java_agents_for_launch(install_dir, &config.user_zomboid_dir);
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
        cmd.args(crate::compat::launch_args(&config.user_zomboid_dir));
        cmd.args(&config.extra_args);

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
        if let Some(p) = pid {
            cmd.args(&["/FI", "IMAGENAME eq ProjectZomboid64.exe", "/PID", &p.to_string()]);
        } else {
            cmd.args(&["/IM", "ProjectZomboid64.exe"]);
        }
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
    for arg in extra_args {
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
