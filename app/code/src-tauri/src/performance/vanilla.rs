//! The game alone, measured in a data folder of its own (`-cachedir`), beside the player's Zomboid
//! folder: `Zomboid_vanilla`. Its mod list holds only the Studio Link (the frame meter), its
//! options are a copy of the player's (the same screen and graphics settings), and the save made
//! there to walk around in stays there. The player's own Zomboid folder (its `mods/default.txt`,
//! the Studio's profiles, the saves) is only read: [`prepare`] reads `options.ini` from it and
//! writes nothing there.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

pub const MARKER: &str = "PZModStudio_VanillaFolder.json";

/// `<Zomboid>_vanilla` beside the player's Zomboid folder where it really is (a junction to
/// another drive followed, as for the pre-release's folder).
/// Once the player chose a Studio folder, a new one is made in its `data` folder; one the Studio
/// already made beside Zomboid stays where it is.
pub fn dir(primary: &Path) -> PathBuf {
    let pre = crate::game_builds::data_dir::beside(&crate::game_builds::data_dir::resolved(primary));
    let name = pre.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let base = name.strip_suffix("_prerelease").unwrap_or("Zomboid");
    let legacy = pre.with_file_name(format!("{}_vanilla", base));
    match crate::studio_home::data_folder(&format!("{}_vanilla", base)) {
        Some(home) if !is_studios(&legacy) => home,
        _ => legacy,
    }
}

/// The Studio made the folder for this.
pub fn is_studios(dir: &Path) -> bool {
    dir.join(MARKER).is_file()
}

/// Why the folder cannot be used, or None: the Studio's own folder always can; any other must be
/// new or empty and outside the Zomboid folder and the game's.
pub fn problem(dir: &Path, primary: &Path, game_dir: &Path) -> Option<String> {
    if is_studios(dir) {
        return None;
    }
    crate::game_builds::data_dir::problem(dir, primary, game_dir).map(|p| p.replace("the pre-release needs its own", "the game alone needs its own").replace("the pre-release's folder", "this folder"))
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
pub struct VanillaPlan {
    pub dir: String,
    pub exists: bool,
    pub prepared: bool,
    /// What the folder takes now (its test save grows it), bytes.
    pub size_now: u64,
    pub free_bytes: Option<u64>,
    pub problem: Option<String>,
    pub game_running: bool,
}

fn dir_size(dir: &Path) -> u64 {
    walkdir::WalkDir::new(dir).follow_links(false).into_iter().flatten().filter_map(|e| e.metadata().ok()).filter(|m| m.is_file()).map(|m| m.len()).sum()
}

pub fn plan(primary: &Path, game_dir: &Path) -> VanillaPlan {
    let d = dir(primary);
    let prepared = is_studios(&d);
    VanillaPlan {
        dir: d.to_string_lossy().to_string(),
        exists: d.exists(),
        prepared,
        size_now: if prepared { dir_size(&d) } else { 0 },
        free_bytes: crate::save_backup::disk_space(d.parent().unwrap_or(&d)).map(|(f, _)| f),
        problem: problem(&d, primary, game_dir),
        game_running: false,
    }
}

/// The list the game alone runs with: only the Studio Link, which measures the frames.
pub fn mod_list() -> Vec<String> {
    vec![crate::studio_link::LINK_MOD_ID.to_string()]
}

/// Makes the folder ready (or again): the marker, the player's options as they are now, a list
/// with only the Link, the Link's files. Nothing is written in `primary`.
pub fn prepare(primary: &Path, dir: &Path) -> Result<(), String> {
    let mods = dir.join("mods");
    std::fs::create_dir_all(&mods).map_err(|e| format!("Cannot make {}: {}", mods.display(), e))?;
    let _ = std::fs::create_dir_all(dir.join("Lua"));
    let marker = serde_json::json!({ "made_for": "vanilla-baseline", "made_at": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) });
    std::fs::write(dir.join(MARKER), serde_json::to_string_pretty(&marker).unwrap_or_default()).map_err(|e| e.to_string())?;
    // The same screen and graphics settings as the player's game, taken again each time.
    let options = primary.join("options.ini");
    if options.is_file() {
        std::fs::copy(&options, dir.join("options.ini")).map_err(|e| format!("Cannot copy options.ini: {}", e))?;
    }
    let text = crate::load_order::ini_parser::build_default_txt(&mod_list(), &[]);
    crate::load_order::ini_parser::atomic_write(mods.join("default.txt"), text).map_err(|e| e.to_string())?;
    crate::studio_link::install_link_files_at(dir)?;
    Ok(())
}

/// The game's arguments for the folder: its -cachedir, and the local mods first (its Link over an
/// older Workshop copy) unless the launch already gives the folder order (`already`).
pub fn launch_args(dir: &Path, already: &[String]) -> Vec<String> {
    let mut a = vec![format!("-cachedir={}", dir.to_string_lossy().replace('\\', "/"))];
    if !already.iter().any(|x| x == "-modfolders") {
        a.extend(crate::compat::LOCAL_FIRST_ARG.iter().map(|s| s.to_string()));
    }
    a
}

/// Starts the game alone, only when the player asks. Refused while a game runs. Once the game is
/// open the Java agents (ZombieBuddy) are left for when it closes: the watcher then puts back the
/// ones the player's own list needs (`studio_link`'s pending agents).
#[tauri::command(async)]
pub fn performance_vanilla_start_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: crate::vfs::StudioPaths) -> Result<u32, String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("game_running: The game is already running. Close it first, then measure the game alone.".into());
    }
    let primary = crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("no_zomboid: The Zomboid folder was not found.")?;
    if paths.pz_install_dir.trim().is_empty() {
        return Err("no_game: The game's folder is not known; set it in Settings.".into());
    }
    let d = dir(&primary);
    if let Some(p) = problem(&d, &primary, Path::new(&paths.pz_install_dir)) {
        return Err(p);
    }
    prepare(&primary, &d)?;
    let data = d.to_string_lossy().to_string();
    let config = crate::sandbox::SandboxLaunchConfig {
        pz_install_dir: paths.pz_install_dir.clone(),
        user_zomboid_dir: data.clone(),
        test_mode: "NORMAL".into(),
        extra_args: launch_args(&d, &crate::compat::launch_args(&data)),
    };
    let pid = crate::sandbox::launch_sandbox_and_watch(app_handle, config)?;
    // The launch set the Java agents for the empty list; the player's come back once it closes.
    let _ = crate::load_order::ini_parser::atomic_write(primary.studio(crate::studio_link::AGENTS_PENDING_FILE), "The game alone was measured; the list's Java agents come back when it closes.\n");
    Ok(pid)
}

#[tauri::command(async)]
pub fn performance_vanilla_plan_cmd(paths: crate::vfs::StudioPaths) -> Result<VanillaPlan, String> {
    let primary = crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("no_zomboid: The Zomboid folder was not found.")?;
    let mut p = plan(&primary, Path::new(&paths.pz_install_dir));
    p.game_running = crate::sandbox::find_running_pz_pid().is_some();
    Ok(p)
}

#[tauri::command(async)]
pub fn performance_view_cmd(paths: crate::vfs::StudioPaths) -> super::PerformanceView {
    super::view_for(&paths)
}
