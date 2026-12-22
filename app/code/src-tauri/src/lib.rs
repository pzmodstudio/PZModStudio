pub mod api_lint;
pub mod app_docs;
pub mod app_docs_pages;
pub mod appearance;
pub mod media;
pub mod app_update;
pub mod bisect;
pub mod brain_kit;
pub mod catalog;
pub mod claude_agent;
pub mod compat;
pub mod devtools;
pub mod diagnostics;
pub mod diff_engine;
pub mod doctor_memory;
pub mod discord;
pub mod server_texts;
pub mod discord_commands;
pub mod disk_usage;
pub mod downloads;
pub mod error_report;
pub mod file_holders;
pub mod ui_recording;
pub mod game_archive;
pub mod game_builds;
pub mod game_news;
pub mod game_memory;
pub mod images;
pub mod instance_manager;
pub mod java_patches;
pub mod java_links;
pub mod java_seen;
pub mod jobs;
mod jobs_open;
pub mod integrity;
pub mod server_settings;
pub mod profile_saves;
pub mod zb_watermark;
pub mod zb_exclusions;
pub mod lists;
pub mod lua_gates;
pub mod live;
pub mod load_order;
pub mod map_cells;
pub mod mod_cache;
pub mod mod_changelog;
pub mod mod_meta;
pub mod mcp;
pub mod mod_install;
pub mod mplint;
pub mod nexus;
pub mod origins;
pub mod overrides;
pub mod patch_generator;
pub mod performance;
pub mod platform;
pub mod preset_manager;
pub mod profile_snapshots;
pub mod resources;
pub mod rules;
pub mod sandbox;
pub mod save_backup;
pub mod security;
pub mod scripts;
pub mod self_update;
pub mod secrets;
pub mod translate;
pub mod translation_drafts;
pub mod steam_client;
pub mod steam_downloads;
pub mod studio_copies;
pub mod studio_link;
pub mod studio_home;
pub mod studio_mods;
pub mod server_browser;
pub mod server_manager;
pub mod shared_fixes;
pub mod snapshots;
pub mod translations;
pub mod update_cycle;
pub mod vdf;
pub mod vfs;
pub mod whats_new;
pub mod window_prefs;
pub mod workshop;
pub mod workshop_publish;
pub mod zomboid_bridge;
#[cfg(test)]
mod brain_judge;

use diff_engine::lua::{three_way_merge_lua, validate_lua_syntax, LuaSyntaxCheckResult, MergeChunkResult};

use instance_manager::{activate_instance, create_instance, delete_instance, list_instances, save_master_load_order, set_own_saves, update_instance};
use load_order::ini_parser::{read_mod_list_ini, write_mod_list_ini, ModListData};
use load_order::mod_info::{scan_all_installed_mods, ModManifest};
use patch_generator::{generate_master_patch, MasterPatchRequest, MasterPatchResult};
use preset_manager::{check_missing_preset_mods, export_preset_file, import_preset_file};
use sandbox::{launch_sandbox_and_watch, SandboxLaunchConfig};
use server_manager::{check_server_mods, copy_workshop_mods_for_server, copy_zombiebuddy_to_dedicated_cmd};
use server_manager::{
    create_new_server_config, delete_server_config, get_connected_players,
    get_dedicated_server_logs, get_dedicated_server_status, get_server_quick_settings,
    launch_dedicated_server, list_server_configs, save_server_log_snapshot,
    save_server_quick_settings, send_server_command, stop_dedicated_server,
    sync_client_to_server,
};
use vfs::{auto_detect_paths, validate_paths, StudioPaths, VfsConflictRaw};

#[tauri::command(async)]
fn get_auto_paths() -> StudioPaths {
    auto_detect_paths()
}

#[tauri::command(async)]
fn set_and_validate_paths(custom_paths: StudioPaths) -> StudioPaths {
    let paths = validate_paths(custom_paths);
    vfs::remember_paths(&paths);
    paths
}

#[tauri::command(async)]
fn scan_conflicts_cmd(paths: StudioPaths, package_folder: Option<String>) -> Vec<VfsConflictRaw> {
    vfs::scan_conflicts_in(&paths, package_folder.as_deref())
}

#[tauri::command(async)]
fn validate_lua_syntax_cmd(code: String) -> LuaSyntaxCheckResult {
    validate_lua_syntax(&code)
}

#[tauri::command(async)]
fn three_way_merge_lua_cmd(base: String, target_a: String, target_b: String) -> MergeChunkResult {
    three_way_merge_lua(&base, &target_a, &target_b)
}

#[tauri::command(async)]
fn read_mod_list_ini_cmd(ini_path: String) -> Result<ModListData, String> {
    read_mod_list_ini(&ini_path)
}

#[tauri::command]
fn write_mod_list_ini_cmd(ini_path: String, active_mods: Vec<String>) -> Result<(), String> {
    write_mod_list_ini(&ini_path, &active_mods)
}

#[tauri::command(async)]
fn scan_all_installed_mods_cmd(app: tauri::AppHandle, paths: StudioPaths) -> Vec<ModManifest> {
    scan_installed_watched(paths, move |tick| {
        let _ = tauri::Emitter::emit(&app, load_order::scan_progress::SCAN_PROGRESS_EVENT, tick);
    })
}

fn scan_installed_watched(paths: StudioPaths, on_tick: impl Fn(load_order::scan_progress::ScanTick) + 'static) -> Vec<ModManifest> {
    // Now and then, Steam's own list of subscriptions: an item unsubscribed on Steam's site
    // leaves the profiles though Steam keeps its folder for a while. Asking Steam takes a second
    // or two (its API is started in a helper), so it runs beside the scan, not before it: what it
    // finds counts from the next scan.
    {
        let paths = paths.clone();
        std::thread::spawn(move || check_steam_subscriptions(&paths));
    }
    // What the app made of an unsubscribed item goes too (not while the game runs).
    clean_up_unsubscribed(&paths);
    let mods = {
        let _watching = load_order::scan_progress::watch(on_tick);
        scan_all_installed_mods(&paths)
    };
    // A mod no longer on disk is no longer in the app: out of the profiles and the game's list.
    if instance_manager::forget_missing::forget_missing_mods(&paths, &mods).is_empty() {
        mods
    } else {
        scan_all_installed_mods(&paths)
    }
}

/// The mod ids the scans took out of the profiles since the app last asked (unsubscribed, or gone from disk).
#[tauri::command]
fn take_forgotten_mods_cmd() -> instance_manager::forget_missing::Forgotten {
    instance_manager::forget_missing::take_forgotten()
}

/// Reads Steam's list of the account's subscriptions when it is due (see
/// `unsubscribed::take_check_turn`) and puts the items unsubscribed elsewhere on the record the
/// scan reads. Nothing when Steam is not running or does not answer.
fn check_steam_subscriptions(paths: &StudioPaths) {
    let running = sandbox::find_running_pz_pid().is_some();
    if !instance_manager::unsubscribed::take_check_turn(running) {
        return;
    }
    let install = vfs::trusted_install_dir();
    if !steam_client::is_ready(&install) {
        return;
    }
    // In a helper, with a time limit: Steam's API starts once per process and may hang.
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(steam_helper("--steam-subscribed", &install, &[]));
    });
    let Ok(Ok(answer)) = rx.recv_timeout(std::time::Duration::from_secs(25)) else { return };
    let Ok(items) = serde_json::from_str::<Vec<u64>>(&answer) else { return };
    // An item missing from the list counts only while Steam's Workshop still has it public: one
    // its author removed or hid left Steam, and the copies on this PC are the player's last ones.
    let added = instance_manager::unsubscribed::apply_steam_list(paths, &items, &instance_manager::unsubscribed::steam_public);
    if !added.is_empty() {
        eprintln!("Unsubscribed on Steam, left out of the app: {:?}", added);
    }
}

/// The versions the store kept by itself of the items the player unsubscribed from are dropped,
/// and local copies made from them moved to the backups; versions kept by hand stay. Waits for
/// the game to close.
fn clean_up_unsubscribed(paths: &StudioPaths) {
    let done = instance_manager::unsubscribed::clean_up(paths);
    if done.versions_dropped > 0 || !done.copies_moved.is_empty() {
        diagnostics::log("INFO", &format!("Unsubscribed items: {} kept versions dropped, copies moved to the backups: {:?}", done.versions_dropped, done.copies_moved));
    }
}

/// Read-only health check of `active` (mod ids in load order) against what is installed,
/// following the game's own rules. Returns the catalog too, so the UI can show details.
#[tauri::command(async)]
fn get_mod_health_cmd(paths: StudioPaths, active: Vec<String>, quick: Option<bool>) -> catalog::ModHealth {
    // quick: the order, dependency and rule findings now, the slow file-reading ones from the last full check.
    catalog::mod_health_checked(&paths, &active, quick.unwrap_or(false))
}

/// Java mods ZombieBuddy left out of the last session of the game ("game": console.txt) or the
/// Studio's server ("server": server-console.txt), and the addons that failed without them.
#[tauri::command(async)]
fn zb_exclusions_cmd(user_zomboid_dir: String, log: String) -> Vec<zb_exclusions::ExcludedMod> {
    let Some(z) = load_order::mod_info::get_existing_user_zomboid_dirs(&user_zomboid_dir).into_iter().next() else { return Vec::new() };
    let file = if log == "server" { "server-console.txt" } else { "console.txt" };
    sandbox::read_log_text(&z.join(file)).map(|t| zb_exclusions::analyze(&t, |_| Vec::new())).unwrap_or_default()
}

/// What a full check depends on (build, log, a stamp per active mod), read without opening mod files.
#[tauri::command(async)]
fn health_inputs_cmd(paths: StudioPaths, active: Vec<String>) -> catalog::HealthInputs {
    catalog::health_inputs(&paths, &active)
}

/// Merges the given shared files automatically (only those needing no decision) and publishes
/// the Studio package.
#[tauri::command(async)]
fn auto_merge_conflicts_cmd(paths: StudioPaths, relative_paths: Vec<String>) -> Result<vfs::AutoMergeResult, String> {
    vfs::auto_merge_conflicts(&paths, &relative_paths)
}

/// One page of Project Zomboid mods from Nexus Mods (public API, no key).
#[tauri::command(async)]
fn nexus_search_cmd(
    query: Option<String>,
    category: Option<String>,
    sort: nexus::NexusSort,
    offset: u64,
    count: u64,
) -> Result<nexus::NexusSearchResult, String> {
    nexus::search_mods(query.as_deref(), category.as_deref(), sort, offset, count)
}

/// Project Zomboid categories on Nexus with mod counts.
#[tauri::command(async)]
fn nexus_categories_cmd() -> Result<Vec<nexus::NexusCategory>, String> {
    nexus::categories()
}

/// Description, requirements and files of one Nexus mod.
#[tauri::command(async)]
fn nexus_mod_details_cmd(mod_id: u64) -> Result<nexus::NexusModDetails, String> {
    nexus::mod_details(mod_id)
}

/// Full description, screenshots and required items of one Workshop item (no key).
#[tauri::command(async)]
fn workshop_item_details_cmd(id: String) -> Result<workshop::WorkshopItemDetails, String> {
    workshop::item_details(&id)
}

/// One page of a Workshop item's public comments, newest first (`start` 0 = newest).
#[tauri::command(async)]
fn workshop_comments_cmd(id: String, start: u32, count: u32) -> Result<workshop::WorkshopComments, String> {
    workshop::comments(&id, start, count)
}

/// What subscribing to these items needs too: their "Required items", all the way down.
#[tauri::command(async)]
fn workshop_requirements_cmd(ids: Vec<String>) -> Result<workshop::RequiredChain, String> {
    workshop::required_chain(&ids)
}

/// Steam's list of Project Zomboid servers, sent as `public-servers` events while servers answer:
/// through the running Steam client (no key), or the Web API when a key is saved and the client
/// cannot be asked. Returns how many were found.
#[tauri::command(async)]
fn public_servers_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>) -> Result<usize, String> {
    use std::io::BufRead;
    use tauri::Emitter;
    stop_server_search_cmd();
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
    // The Steam client could not be asked: the Web API, when there is a key.
    match secrets::get(secrets::STEAM_WEB_API_KEY)? {
        Some(key) => {
            let list = server_browser::public_servers(&key, "", 10000)?;
            let _ = app_handle.emit("public-servers", &list);
            Ok(list.len())
        }
        None => Err(reason),
    }
}

/// Ends the server search running now, keeping what was found.
#[tauri::command]
fn stop_server_search_cmd() {
    if let Ok(mut slot) = SERVER_SEARCH.lock() {
        if let Some(mut child) = slot.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

/// What one server says about itself: description, version, mods, how fast it answers.
#[tauri::command(async)]
fn server_rules_cmd(address: String) -> Result<server_browser::ServerRules, String> {
    server_browser::server_rules(&address)
}

#[tauri::command(async)]
fn saved_servers_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths) -> Result<Vec<server_browser::SavedServer>, String> {
    let (list, changed) = server_browser::refresh_joins(&zomboid_dir_of(&paths)?);
    for profile in changed {
        let _ = tauri::Emitter::emit(&app_handle, studio_link::PROFILE_CHANGED_EVENT, profile);
    }
    Ok(list)
}

/// Keeps a server in the player's list; `password` Some("") forgets it, None leaves it.
#[tauri::command(async)]
fn save_server_cmd(paths: StudioPaths, server: server_browser::SavedServer, password: Option<String>) -> Result<Vec<server_browser::SavedServer>, String> {
    server_browser::save_server(&zomboid_dir_of(&paths)?, server, password.as_deref())
}

#[tauri::command(async)]
fn forget_server_cmd(paths: StudioPaths, address: String) -> Result<Vec<server_browser::SavedServer>, String> {
    server_browser::forget_server(&zomboid_dir_of(&paths)?, &address)
}

/// Keeps the profile just made from a server with it, for its pane to say so.
#[tauri::command(async)]
fn set_server_made_profile_cmd(paths: StudioPaths, address: String, name: String, profile_id: String) -> Result<Vec<server_browser::SavedServer>, String> {
    server_browser::set_made_profile(&zomboid_dir_of(&paths)?, &address, &name, &profile_id)
}

/// The save the next launch loads ("Custom" launch): the Link loads it once the main menu is
/// up. None clears it. Only a save that is on disk, and never a server's.
#[tauri::command(async)]
fn set_launch_save_cmd(paths: StudioPaths, save: Option<String>) -> Result<(), String> {
    studio_link::write_load_file(&zomboid_dir_of(&paths)?, save.as_deref())
}

/// Starts the game joining `address` (the kept password unless one is given). The game must be
/// closed: a running one cannot be told to join.
#[tauri::command(async)]
fn join_server_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths, address: String, name: String, password: Option<String>, username: Option<String>, test_mode: Option<String>) -> Result<u32, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is already running. Close it first, then join from here (or use its Join screen).".to_string());
    }
    let extra_args = server_browser::join_args(&address, password.as_deref())?;
    if let Ok(z) = zomboid_dir_of(&paths) {
        let username = username.unwrap_or_default();
        // The profile played on the server: what it loads goes into this one.
        let profile = instance_manager::active_profile(&paths.user_zomboid_dir).map(|(id, _)| id);
        let _ = server_browser::note_join(&z, &address, &name, &username, profile.as_deref());
        // The account the game's connect window asks for: the one typed now, else the one kept.
        let kept = server_browser::read_saved(&z).into_iter().find(|s| s.address.eq_ignore_ascii_case(address.trim())).map(|s| s.username).unwrap_or_default();
        let _ = server_browser::write_join_file(&z, &address, &name, if username.trim().is_empty() { &kept } else { &username });
    }
    let config = SandboxLaunchConfig {
        pz_install_dir: vfs::trusted_install_dir(),
        user_zomboid_dir: paths.user_zomboid_dir.clone(),
        // The launcher's mode when started from it ("Custom"), else the plain game.
        test_mode: test_mode.filter(|m| !m.trim().is_empty()).unwrap_or_else(|| "NORMAL".to_string()),
        extra_args,
    };
    let watcher = app_handle.clone();
    let pid = launch_sandbox_and_watch(app_handle, config)?;
    // While the game is on the server (and once when it closes): what the server loaded, read
    // from the log as soon as it is there, goes into the server's profile, and the app is told.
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

/// Whether a Steam Web API key is saved (the key itself never goes back to the UI).
#[tauri::command(async)]
fn steam_key_status_cmd() -> Result<bool, String> {
    Ok(secrets::get(secrets::STEAM_WEB_API_KEY)?.is_some())
}

/// Checks the key with a one-item Workshop search, then saves it in Windows Credential Manager.
#[tauri::command(async)]
fn set_steam_key_cmd(key: String) -> Result<(), String> {
    let key = key.trim();
    if key.len() != 32 || !key.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("A Steam Web API key is 32 characters, 0-9 and A-F.".to_string());
    }
    workshop::search(key, None, workshop::WorkshopSort::Trending, None, None, 1, 1)?;
    secrets::set(secrets::STEAM_WEB_API_KEY, key)
}

#[tauri::command(async)]
fn delete_steam_key_cmd() -> Result<(), String> {
    secrets::delete(secrets::STEAM_WEB_API_KEY)
}

/// Mod texts (Steam BBCode) in the app's language; translated once, then from disk.
#[tauri::command(async)]
fn translate_texts_cmd(texts: Vec<String>, target: String) -> Result<translate::Translation, String> {
    translate::translate_texts(&vfs::studio_paths().user_zomboid_dir, &texts, &target)
}

/// Whether a DeepL key is saved (the key itself never goes back to the UI).
#[tauri::command(async)]
fn deepl_key_status_cmd() -> Result<bool, String> {
    Ok(secrets::get(translate::DEEPL_KEY)?.is_some())
}

/// Checks the key with DeepL, then saves it in Windows Credential Manager.
#[tauri::command(async)]
fn set_deepl_key_cmd(key: String) -> Result<(), String> {
    translate::save_deepl_key(&key)
}

#[tauri::command(async)]
fn delete_deepl_key_cmd() -> Result<(), String> {
    secrets::delete(translate::DEEPL_KEY)
}

#[tauri::command(async)]
fn translation_cache_info_cmd() -> translate::CacheInfo {
    translate::cache_info(&vfs::studio_paths().user_zomboid_dir)
}

#[tauri::command(async)]
fn clear_translation_cache_cmd() -> Result<usize, String> {
    translate::clear_cache(&vfs::studio_paths().user_zomboid_dir)
}

/// Searches the Project Zomboid Workshop with the saved key.
#[tauri::command(async)]
fn workshop_search_cmd(query: workshop::BrowseQuery, via_steam: Option<bool>) -> Result<workshop::WorkshopSearchResult, String> {
    // Through the running Steam client when the player chose it (exact numbers, no web page);
    // the public page when Steam cannot (closed, the game running, collections).
    if via_steam.unwrap_or(false) && !query.collections && sandbox::find_running_pz_pid().is_none() {
        let install = vfs::studio_paths().pz_install_dir;
        if !install.is_empty() {
            match steam_client::search_workshop(&install, &query) {
                Ok(found) => return Ok(found),
                Err(e) => diagnostics::log("WARN", &format!("Workshop search through Steam failed, the web page is used: {}", e)),
            }
        }
    }
    // The public browse page needs no key; the Web API is the fallback when Steam changes it.
    let public = workshop::search_public(&query);
    let Err(err) = public else { return public };
    match secrets::get(secrets::STEAM_WEB_API_KEY)? {
        // The Web API cannot list collections, so the key only helps with mods.
        Some(key) if !query.collections => workshop::search(
            &key,
            query.text.as_deref(),
            query.sort.unwrap_or(workshop::WorkshopSort::Trending),
            query.build.as_deref(),
            query.category.as_deref(),
            query.page,
            if query.per_page == 0 { 30 } else { query.per_page.clamp(1, 30) },
        ),
        _ => Err(err),
    }
}

/// Subscribes or unsubscribes through the Steam client that is already signed in. No key.
/// Steam downloads or removes the files itself afterwards.
///
/// The work happens in a short-lived copy of this program, because Steam's API may only be
/// started once in a process and the window outlives many subscriptions.
#[tauri::command(async)]
fn workshop_subscribe_cmd(
    paths: StudioPaths,
    ids: Vec<String>,
    subscribe: bool,
    origin: Option<downloads::Origin>,
) -> Result<steam_client::SubscribeOutcome, String> {
    let flag = if subscribe { "--steam-subscribe" } else { "--steam-unsubscribe" };
    let output = steam_helper(flag, &vfs::trusted_install_dir(), &ids)?;
    let outcome: steam_client::SubscribeOutcome =
        serde_json::from_str(&output).map_err(|e| format!("Unexpected answer from the Steam helper: {}", e))?;
    if subscribe {
        instance_manager::unsubscribed::note_subscribed(&paths, &outcome.done);
        // Where each download came from, for the Downloads page.
        if let Some(origin) = origin.as_ref() {
            downloads::note_queued(&paths.user_zomboid_dir, &paths.workshop_dir, &outcome.done, &outcome.failed, origin);
        }
    } else if !outcome.done.is_empty() {
        downloads::note_removed(&paths.user_zomboid_dir, &outcome.done);
        // Gone for the app now, though Steam keeps the folder a while: out of every profile, the
        // groups and (when the game is not running) the saves.
        instance_manager::unsubscribed::note_unsubscribed(&paths, &outcome.done);
        clean_up_unsubscribed(&paths);
        let mods = scan_all_installed_mods(&paths);
        instance_manager::forget_missing::forget_missing_mods(&paths, &mods);
    }
    Ok(outcome)
}

/// Marks the Steam helper's own line, among whatever Steam's library prints.
pub const STEAM_ANSWER_PREFIX: &str = "PZMS-STEAM:";
/// Marks one part of a longer answer (a batch of servers), printed as it comes.
pub const STEAM_PART_PREFIX: &str = "PZMS-STEAM-PART:";

/// The server search running now, so Stop can end it.
static SERVER_SEARCH: std::sync::Mutex<Option<std::process::Child>> = std::sync::Mutex::new(None);

/// The helper's answer out of its output, ignoring Steam's chatter.
fn steam_answer(output: &str) -> Option<String> {
    output
        .lines()
        .rev()
        .find_map(|line| line.trim().strip_prefix(STEAM_ANSWER_PREFIX).map(|a| a.trim().to_string()))
}

/// Runs this program again with a `--steam-*` flag and returns what it printed.
fn steam_helper(flag: &str, pz_install_dir: &str, ids: &[String]) -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("Could not find the Studio's own program: {}", e))?;
    let mut command = std::process::Command::new(exe);
    command.arg(flag).arg(pz_install_dir).args(ids);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: no console flashes up
    }
    let done = command.output().map_err(|e| format!("The Steam helper could not be started: {}", e))?;
    let reason = || {
        steam_answer(&String::from_utf8_lossy(&done.stderr)).unwrap_or_else(|| "Steam refused the request.".to_string())
    };
    if !done.status.success() {
        return Err(reason());
    }
    steam_answer(&String::from_utf8_lossy(&done.stdout)).ok_or_else(reason)
}

/// Whether subscribing from here is possible right now (the game's Steam library and a running
/// Steam client). Does not start Steam's API, so it costs nothing and shows no in-game status.
#[tauri::command(async)]
fn steam_client_ready_cmd(paths: StudioPaths) -> Result<bool, String> {
    let _ = paths;
    Ok(steam_client::is_ready(&vfs::trusted_install_dir()))
}

/// What Steam is downloading for the game right now (Workshop items, phase, bytes).
#[tauri::command(async)]
fn steam_downloads_cmd(paths: StudioPaths) -> steam_downloads::SteamDownloads {
    steam_downloads::status(&paths.workshop_dir)
}

/// The Downloads page: every Workshop item waiting, downloading, installed or failed lately,
/// with where it came from.
#[tauri::command(async)]
fn downloads_view_cmd(paths: StudioPaths) -> downloads::DownloadsView {
    downloads::view(&paths.user_zomboid_dir, &paths.workshop_dir)
}

/// Asks Steam to download these before the rest. Returns the ids Steam took.
#[tauri::command(async)]
fn downloads_next_cmd(paths: StudioPaths, ids: Vec<String>) -> Result<Vec<String>, String> {
    let output = steam_helper("--steam-download-next", &vfs::trusted_install_dir(), &ids)?;
    let taken: Vec<String> = serde_json::from_str(&output).map_err(|e| format!("Unexpected answer from the Steam helper: {}", e))?;
    downloads::note_next(&paths.user_zomboid_dir, &taken);
    Ok(taken)
}

/// Takes rows off the Downloads page without touching Steam: the ones given, or every finished one.
#[tauri::command(async)]
fn downloads_hide_cmd(paths: StudioPaths, ids: Option<Vec<String>>) -> Result<(), String> {
    downloads::hide(&paths.user_zomboid_dir, &paths.workshop_dir, ids.as_deref())
}

/// A mod's own poster/icon as a data URL, so the webview can show a file on disk.
#[tauri::command(async)]
fn read_mod_image_cmd(paths: StudioPaths, path: String) -> Result<String, String> {
    images::read_as_data_url(&paths, &path)
}

/// Steam Workshop details for item ids (public Web API, no key).
#[tauri::command(async)]
fn workshop_details_cmd(ids: Vec<String>) -> Result<Vec<workshop::WorkshopItem>, String> {
    workshop::get_details(&ids)
}

/// The game's code kept per build (Zomboid/PZModStudio_GameArchive); `archive_now` keeps the installed build first when it is new.
#[tauri::command(async)]
fn game_archive_cmd(paths: StudioPaths, archive_now: bool) -> Result<game_archive::ArchiveStatus, String> {
    game_archive::status(&paths, archive_now)
}

/// The game's news and each Steam branch's build (Zomboid/PZModStudio_GameBuilds.json); `refresh` looks again first.
#[tauri::command(async)]
fn game_news_cmd(paths: StudioPaths, refresh: bool) -> Result<game_news::GameNews, String> {
    game_news::status(&paths, refresh)
}

/// What the game and the Studio server take from the PC now (memory against their limit, CPU), for the meter.
#[tauri::command(async)]
fn resources_cmd(paths: StudioPaths) -> resources::Resources {
    resources::read(&paths)
}

fn photos_dir(paths: &StudioPaths) -> Result<std::path::PathBuf, String> {
    load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or_else(|| "Zomboid folder not found".to_string())
}

/// Keeps a photo of a profile (made by the app); returns its file name.
#[tauri::command(async)]
fn profile_snapshot_save_cmd(paths: StudioPaths, profile_id: String, json: String) -> Result<String, String> {
    profile_snapshots::save(&photos_dir(&paths)?, &profile_id, &json)
}

/// A profile's photos, newest first.
#[tauri::command(async)]
fn profile_snapshot_list_cmd(paths: StudioPaths, profile_id: String) -> Result<Vec<profile_snapshots::SnapshotEntry>, String> {
    profile_snapshots::list(&photos_dir(&paths)?, &profile_id)
}

#[tauri::command(async)]
fn profile_snapshot_read_cmd(paths: StudioPaths, profile_id: String, file: String) -> Result<String, String> {
    profile_snapshots::read(&photos_dir(&paths)?, &profile_id, &file)
}

/// Every profile's photos: (how many, bytes).
#[tauri::command(async)]
fn profile_snapshot_info_cmd(paths: StudioPaths) -> Result<(usize, u64), String> {
    Ok(profile_snapshots::info(&photos_dir(&paths)?))
}

/// Deletes every profile's photos.
#[tauri::command(async)]
fn profile_snapshot_clear_cmd(paths: StudioPaths) -> Result<usize, String> {
    profile_snapshots::clear_all(&photos_dir(&paths)?)
}

#[tauri::command(async)]
fn profile_snapshot_delete_cmd(paths: StudioPaths, profile_id: String, file: String) -> Result<(), String> {
    profile_snapshots::delete(&photos_dir(&paths)?, &profile_id, &file)
}

/// Looks up pasted Workshop links / ids / a collection link.
#[tauri::command(async)]
fn workshop_lookup_cmd(input: String) -> Result<workshop::WorkshopLookup, String> {
    workshop::lookup(&input)
}

/// Installs the mod(s) in a downloaded .zip or an extracted folder into Zomboid/mods.
#[tauri::command(async)]
fn install_mods_cmd(
    source: String,
    paths: StudioPaths,
    replace_existing: bool,
    origin: Option<origins::ModOrigin>,
) -> Result<mod_install::InstallResult, String> {
    mod_install::install_mods(&source, &paths.user_zomboid_dir, &paths.workshop_dir, replace_existing, origin)
}

/// Copies a mod the installed build will not load into Zomboid/mods and adapts it.
#[tauri::command(async)]
fn make_compatible_copy_cmd(paths: StudioPaths, mod_id: String, replace_existing: bool) -> Result<compat::CompatResult, String> {
    let game = load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir)
        .ok_or("The installed game version is unknown: start Project Zomboid once so Zomboid/version.txt exists.")?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, Some(game));
    let original = catalog
        .mods
        .iter()
        .find(|m| m.id == mod_id && m.source != catalog::ModSource::Local)
        .ok_or_else(|| format!("{} is not installed from the Workshop.", mod_id))?;
    let workshop_id = match &original.source {
        catalog::ModSource::Workshop { workshop_id } => Some(workshop_id.clone()),
        _ => None,
    };
    // The module index of the game and the active mods, so the copy's moved require paths are
    // rewritten up front instead of failing at boot.
    let active: Vec<String> = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
        .map(|d| d.active_mods)
        .unwrap_or_default();
    let index = sandbox::requires::index_modules(&paths, &catalog, &active);
    let root = std::path::Path::new(&original.root_dir);
    let (bytes, files) = disk_usage::size_of(root);
    let dest = zomboid_dir_of(&paths)?.join("mods").join(root.file_name().unwrap_or_default());
    // A stop takes the half copy away and puts back the copy it replaced.
    let spec = jobs::Spec::new("compat_copy", &original.name).from_to(root, &dest).totals(bytes, files).cancellable("nothing");
    jobs::run(spec, |_| compat::make_compatible_copy_with_index(root, &paths.user_zomboid_dir, game, workshop_id, replace_existing, &index))
}

/// ZombieBuddy's list of Java mods over the main menu: hidden unless `show`, in the player's
/// Zomboid folder and in player 2's. Nothing is written while the game runs (it saves its
/// options over the file) or when `apply` is false.
#[tauri::command(async)]
fn zb_watermark_cmd(paths: StudioPaths, show: bool, apply: bool) -> Result<zb_watermark::WatermarkState, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let apply = apply && sandbox::find_running_pz_pid().is_none();
    let state = zb_watermark::set(&primary, show, apply)?;
    let _ = zb_watermark::set(&server_manager::mp_test::second_dir(&primary), show, apply);
    Ok(state)
}

/// Repeats on this PC the fixes a shared list (.pzpack) carries: compatible copies and patched jars.
#[tauri::command(async)]
fn apply_shared_fixes_cmd(paths: StudioPaths, fixes: Vec<shared_fixes::SharedFix>) -> Result<Vec<shared_fixes::FixOutcome>, String> {
    shared_fixes::apply(&paths, &fixes)
}

/// A note for the author of a mod the Studio keeps a compatible copy of: what works on this build.
#[tauri::command(async)]
fn compat_author_suggestion_cmd(paths: StudioPaths, mod_id: String) -> Result<String, String> {
    let game = load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir);
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, game);
    compat::author_suggestion(&catalog, &paths.user_zomboid_dir, &vfs::trusted_install_dir(), &mod_id, game)
}

/// Takes a mod that is only a folder in Zomboid/mods out of it (moved to the backups folder).
#[tauri::command(async)]
fn remove_local_mod_cmd(paths: StudioPaths, mod_id: String) -> Result<String, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first.".to_string());
    }
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    compat::remove_local_mod(&catalog, &paths.user_zomboid_dir, &mod_id, &active)
}

#[tauri::command(async)]
fn remove_compatible_copy_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    // A server's list keeps the copy in use (a server without Steam reads only Zomboid/mods).
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let ids: Vec<String> = catalog
        .mods
        .iter()
        .filter(|m| m.source == catalog::ModSource::Local && std::path::Path::new(&m.root_dir).file_name().is_some_and(|n| n.to_string_lossy() == folder))
        .map(|m| m.id.clone())
        .collect();
    for id in &ids {
        if let Some(servers) = catalog::listed_by_a_server(&paths.user_zomboid_dir, id) {
            return Err(format!("The copy of {} stays: the server {} lists it, and a server without Steam reads only Zomboid/mods. Take it out of that server's mods first.", id, servers));
        }
    }
    game_builds::judged::guard_mods_write(&paths.user_zomboid_dir)?;
    compat::remove_compatible_copy(&paths.user_zomboid_dir, &folder)
}

/// The multiplayer test on this PC: the server and the games, with memory, CPU, folder, log and state.
#[tauri::command(async)]
fn mp_test_status_cmd(paths: StudioPaths) -> Result<server_manager::mp_test::MpStatus, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    Ok(server_manager::mp_test::status(&primary, std::path::Path::new(&vfs::trusted_install_dir())))
}

/// The processes holding the files an error names (for "Windows would not allow that": who has
/// the file open). Read-only.
#[tauri::command(async)]
fn who_holds_cmd(text: String) -> Vec<file_holders::FileHolder> {
    file_holders::holders_in_text(&text)
}

/// Gets the second player's Zomboid folder ready for this server (its mods copied or linked).
/// Runs off the main thread (`async`), so each mod's progress event reaches the app while it copies.
#[tauri::command(async)]
fn mp_test_prepare_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths, server: String) -> Result<server_manager::mp_test::PrepareReport, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let plan = server_manager::mp_places::plan(&catalog, &primary, &server);
    // Each mod goes in whole or not at all: a stop keeps those copied, the rest come next time.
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

/// The Studio's copies: every place it stored one, measured, with what uses it now.
#[tauri::command(async)]
fn studio_copies_cmd(paths: StudioPaths, kinds: Option<Vec<String>>) -> Result<Vec<studio_copies::CopyPlace>, String> {
    studio_copies::list(&paths, kinds.as_deref())
}

/// One place to the Recycle Bin (`to`: recycle) or the Studio's bin (studio_bin); refused in use.
#[tauri::command(async)]
fn studio_copies_remove_cmd(paths: StudioPaths, key: String, to: String) -> Result<studio_copies::CopyPlace, String> {
    let kind = key.split(':').next().unwrap_or_default().to_string();
    studio_copies::remove::remove_with(&studio_copies::read_ctx(&paths, Some(&[kind]))?, &key, &to)
}

/// Puts a copy in the Studio's bin back where it was.
#[tauri::command(async)]
fn studio_copies_put_back_cmd(paths: StudioPaths, key: String) -> Result<(), String> {
    studio_copies::remove::put_back(&zomboid_dir_of(&paths)?, &key)
}

/// Opens a place's folder: only one the list itself found, never a path the page names.
#[tauri::command(async)]
fn studio_copies_open_cmd(paths: StudioPaths, key: String) -> Result<(), String> {
    let kind = key.split(':').next().unwrap_or_default().to_string();
    let place = studio_copies::list(&paths, Some(&[kind]))?.into_iter().find(|p| p.key == key).ok_or("That copy is not there any more.")?;
    open::that(&place.path).map_err(|e| format!("Could not open {}: {}", place.path, e))
}

/// Every copy and download the app makes (running, and ended in the last day).
#[tauri::command(async)]
fn jobs_list_cmd() -> Vec<jobs::Job> {
    jobs::list()
}

/// Asks a copy to stop; refused with the reason when stopping would leave half a copy.
#[tauri::command(async)]
fn jobs_cancel_cmd(id: String) -> Result<(), String> {
    jobs::cancel(&id)
}

/// Takes ended copies off the list (those ids, or all).
#[tauri::command(async)]
fn jobs_hide_cmd(ids: Option<Vec<String>>) {
    jobs::hide(ids)
}

#[tauri::command(async)]
fn jobs_open_cmd(id: String) -> Result<(), String> {
    jobs_open::open(&id)
}

/// Starts the test: the server without Steam, then the games once it says SERVER STARTED.
#[tauri::command(async)]
fn mp_test_start_cmd(paths: StudioPaths, server: String, memory_gb: Option<u32>, players: Option<u32>, admin_password: Option<String>, automation: Option<server_manager::mp_test::MpAutomation>) -> Result<u32, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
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

/// Opens the Zomboid folder or the log of one process of the test (by PID), or the second
/// player's folder (pid 0): only paths the status itself found, never one the page names.
/// Opens player 2's Zomboid folder (Zomboid2 beside the player's), made by the Studio: never a path the page names.
#[tauri::command(async)]
fn mp_test_open_second_dir_cmd(paths: StudioPaths) -> Result<(), String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let dir = server_manager::mp_test::second_dir(&primary);
    if !dir.is_dir() {
        return Err(format!("{} does not exist yet: \"Prepare player 2\" makes it.", dir.display()));
    }
    open::that(&dir).map_err(|e| format!("Could not open {}: {}", dir.display(), e))
}

#[tauri::command(async)]
fn mp_test_open_cmd(paths: StudioPaths, pid: u32, log: bool) -> Result<(), String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let st = server_manager::mp_test::status(&primary, std::path::Path::new(&vfs::trusted_install_dir()));
    let target = if pid == 0 {
        st.second_dir.clone()
    } else {
        let p = st.processes.iter().find(|p| p.pid == pid).ok_or("That process is not part of the test any more.")?;
        if log { p.log_path.clone() } else { p.zomboid_dir.clone() }
    };
    open::that(&target).map_err(|e| format!("Could not open {}: {}", target, e))
}

/// The last lines of player 2's console (Zomboid2/console.txt), for the Monitor's "Game 2" tab;
/// empty when that folder has none.
#[tauri::command(async)]
fn mp_test_player2_log_cmd(paths: StudioPaths, lines: Option<usize>, player: Option<u32>) -> Result<Vec<String>, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    // Player 1's console when asked (a game the app did not start streams nothing), else player 2's.
    let dir = if player == Some(1) { primary.clone() } else { server_manager::mp_test::second_dir(&primary) };
    let log = dir.join("console.txt");
    let Ok(bytes) = std::fs::read(&log) else { return Ok(Vec::new()) };
    let text = String::from_utf8_lossy(&bytes);
    let all: Vec<&str> = text.lines().collect();
    let n = lines.unwrap_or(1500).min(5000);
    Ok(all[all.len().saturating_sub(n)..].iter().map(|l| l.to_string()).collect())
}

/// Whether player 2's folder has what the server needs (for the "Get player 2 ready" button).
#[tauri::command(async)]
fn mp_test_second_check_cmd(paths: StudioPaths, server: String) -> Result<server_manager::mp_test::SecondCheck, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(server_manager::mp_test::check_second(&catalog, &primary, &server))
}

/// What "Get player 2 ready" would make, copy and link, measured (nothing is made), the free
/// space on that drive, whether the admin password is kept, and every place the test uses.
#[tauri::command(async)]
fn mp_test_second_plan_cmd(paths: StudioPaths, server: String) -> Result<server_manager::mp_places::SecondPlan, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let mut plan = server_manager::mp_places::plan(&catalog, &primary, &server);
    plan.admin_password_kept = secrets::get(&server_manager::admin_password_secret(&server)).ok().flatten().is_some_and(|p| !p.is_empty());
    Ok(plan)
}

/// Opens the folder of one place the test uses (by key, from the plan): never a path the page names.
#[tauri::command(async)]
fn mp_test_open_place_cmd(paths: StudioPaths, server: String, key: String) -> Result<(), String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let path = server_manager::mp_places::place_path(&primary, &server, &key).ok_or("That is not a place the test uses.")?;
    let dir = if path.is_dir() { path } else { path.parent().map(|p| p.to_path_buf()).ok_or("No folder to open.")? };
    if !dir.is_dir() {
        return Err(format!("{} does not exist yet.", dir.display()));
    }
    open::that(&dir).map_err(|e| format!("Could not open {}: {}", dir.display(), e))
}

/// Starts one game of the running test again (the server and the other game keep running).
#[tauri::command(async)]
fn mp_test_restart_cmd(paths: StudioPaths, slot: u32) -> Result<u32, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    let server = server_manager::get_dedicated_server_status(paths.user_zomboid_dir.clone()).ok().and_then(|s| s.server_name).unwrap_or_default();
    let password = secrets::get(&server_manager::admin_password_secret(&server)).ok().flatten();
    server_manager::mp_test::restart_player(std::path::PathBuf::from(vfs::trusted_install_dir()), primary, slot, password)
}

/// Ends the test: the server quits (it saves) and the games are closed.
#[tauri::command(async)]
fn mp_test_stop_cmd(paths: StudioPaths) -> Result<Vec<u32>, String> {
    let primary = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    server_manager::mp_test::stop(&primary)
}

/// The copies of Workshop mods in Zomboid/mods among the active list.
fn active_mod_copies(paths: &StudioPaths) -> Vec<server_manager::java_mods::ModCopy> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    server_manager::java_mods::mod_copies(&catalog, &active)
}

/// Lets the Studio keep a copy of a Workshop mod made by hand in Zomboid/mods (a marker is
/// written into it), so a Workshop update shows in Mod Health.
#[tauri::command(async)]
fn adopt_workshop_copy_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let copy = active_mod_copies(&paths).into_iter().find(|c| c.folder == folder).ok_or_else(|| format!("Zomboid/mods/{} is not a copy of a Workshop mod in your list.", folder))?;
    server_manager::java_mods::adopt_copy(&copy)
}

/// Copies a Workshop mod into Zomboid/mods again, over the Studio's outgrown copy.
#[tauri::command(async)]
fn recopy_workshop_cmd(paths: StudioPaths, mod_id: String) -> Result<Vec<String>, String> {
    let copy = active_mod_copies(&paths).into_iter().find(|c| c.id == mod_id).ok_or_else(|| format!("{} has no copy in Zomboid/mods.", mod_id))?;
    let zomboid = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next().ok_or("Zomboid folder not found")?;
    server_manager::java_mods::recopy(&zomboid, &copy)
}

/// Keeps a copy of the mod as it is installed today, for when an update breaks a save.
#[tauri::command(async)]
fn keep_mod_version_cmd(paths: StudioPaths, mod_id: String) -> Result<snapshots::KeptVersion, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let (name, from) = catalog.resolve(&mod_id).map(|m| (m.name.clone(), m.root_dir.clone())).unwrap_or((mod_id.clone(), String::new()));
    let store = snapshots::store::Store::at(&zomboid_dir_of(&paths)?).root;
    let spec = jobs::Spec::new("keep_version", &name).from_to(&from, &store).cancellable("nothing");
    jobs::run(spec, |_| snapshots::keep_mod(&catalog, &paths.user_zomboid_dir, &paths.workshop_dir, &mod_id))
}

/// What a batch "keep today's versions" did.
#[derive(serde::Serialize)]
struct KeepBatchOutcome {
    kept: Vec<String>,
    failed: Vec<(String, String)>,
    cancelled: bool,
}

/// Keeps today's version of each mod, one job for all: a stop ends after the mod being kept
/// (what was kept stays, nothing is half kept).
#[tauri::command(async)]
fn keep_mod_versions_cmd(paths: StudioPaths, mod_ids: Vec<String>, title: String) -> Result<KeepBatchOutcome, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let store = snapshots::store::Store::at(&zomboid_dir_of(&paths)?).root;
    let spec = jobs::Spec::new("keep_versions", &title).from_to(&paths.workshop_dir, &store).steps(mod_ids.len() as u64).cancellable("keeps_done");
    let mut out = KeepBatchOutcome { kept: Vec::new(), failed: Vec::new(), cancelled: false };
    let _ = jobs::run(spec, |job| {
        for (i, id) in mod_ids.iter().enumerate() {
            if job.cancelled() {
                out.cancelled = true;
                return Err("cancelled".to_string());
            }
            job.step(i as u64, &catalog.resolve(id).map(|m| m.name.clone()).unwrap_or_else(|| id.clone()));
            match snapshots::keep_mod(&catalog, &paths.user_zomboid_dir, &paths.workshop_dir, id) {
                Ok(_) => out.kept.push(id.clone()),
                Err(_) if job.cancelled() => {
                    out.cancelled = true;
                    return Err("cancelled".to_string());
                }
                Err(e) => out.failed.push((id.clone(), e)),
            }
        }
        job.step(mod_ids.len() as u64, "");
        Ok(())
    });
    Ok(out)
}

/// "Back to the Workshop version": the kept version in use as a local copy goes to the backups.
#[tauri::command(async)]
fn back_to_workshop_version_cmd(paths: StudioPaths, mod_id: String) -> Result<String, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first, it holds the mod's files.".to_string());
    }
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    if let Some(servers) = catalog::listed_by_a_server(&paths.user_zomboid_dir, &mod_id) {
        return Err(format!("The kept version of {} stays: the server {} lists it, and a server without Steam reads only Zomboid/mods. Take it out of that server's mods first.", mod_id, servers));
    }
    snapshots::back_to_workshop(&catalog, &paths.user_zomboid_dir, &mod_id)
}

/// About how much the first round would keep (Steam's size of the Workshop items the profiles use).
#[tauri::command(async)]
fn kept_versions_estimate_cmd(paths: StudioPaths) -> u64 {
    snapshots::estimate_bytes(&paths)
}

/// The kept-versions store: its settings and what its last round found.
#[tauri::command(async)]
fn kept_versions_summary_cmd(paths: StudioPaths) -> Result<snapshots::StoreSummary, String> {
    snapshots::summary(&paths.user_zomboid_dir)
}

#[tauri::command(async)]
fn set_kept_versions_settings_cmd(paths: StudioPaths, enabled: bool, cap_bytes: u64) -> Result<snapshots::StoreSummary, String> {
    snapshots::set_settings(&paths.user_zomboid_dir, enabled, cap_bytes)
}

/// Moves the kept-versions store to another folder (Settings' "Choose folder").
#[tauri::command(async)]
fn set_kept_versions_folder_cmd(paths: StudioPaths, folder: String) -> Result<snapshots::FolderMoved, String> {
    snapshots::set_folder(&paths, &folder)
}

/// A round of keeping now (Settings' "Keep now"), then the summary.
#[tauri::command(async)]
fn kept_versions_round_cmd(paths: StudioPaths) -> Result<snapshots::StoreSummary, String> {
    snapshots::keep_round(&paths, true)?;
    snapshots::summary(&paths.user_zomboid_dir)
}

/// Mod Health's warnings for the game's Mods screen (the Link mod draws them on each mod):
/// `(severity, mod id, text, issue code)`, the text already in the player's language.
#[tauri::command(async)]
fn write_link_health_cmd(paths: StudioPaths, lines: Vec<(String, String, String, String)>) -> Result<(), String> {
    let Some(z_dir) = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next() else {
        return Ok(());
    };
    studio_link::write_health_file(&z_dir, &lines)
}

/// Each mod's origin, library flag and tags for the game's Mods screen filters (see
/// `studio_link::MODS_FILE`), already in the player's language.
#[tauri::command(async)]
fn write_link_mods_cmd(paths: StudioPaths, text: String) -> Result<(), String> {
    let Some(z_dir) = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next() else {
        return Ok(());
    };
    studio_link::write_mods_file(&z_dir, &text)
}

#[tauri::command]
fn backup_preferences_cmd(paths: StudioPaths, choice: Option<(String, bool)>) -> Result<(String, bool), String> {
    let root = zomboid_dir_of(&paths)?;
    if let Some((mode, exit)) = choice {
        if !matches!(mode.as_str(), "auto" | "ask" | "off") {
            return Err("Invalid backup setting".into());
        }
        let dir = root.join("Lua");
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        crate::load_order::ini_parser::atomic_write(dir.join("PZModStudio_Backups.txt"), format!("{}\n{}\n", mode, if exit { "on" } else { "off" })).map_err(|e| e.to_string())?;
    }
    Ok(studio_link::backup_preferences(&root))
}

fn zomboid_dir_of(paths: &StudioPaths) -> Result<std::path::PathBuf, String> {
    load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir)
        .into_iter()
        .next()
        .ok_or_else(|| "The Zomboid folder was not found.".to_string())
}

/// What switching this list on would change in the game's launch file (Java agents such as
/// ZombieBuddy's), without changing it; and whether the game is running, so it would wait.
#[tauri::command(async)]
fn java_agents_plan_cmd(paths: StudioPaths, active_mod_ids: Vec<String>) -> Result<(studio_link::AgentChanges, bool), String> {
    let z = zomboid_dir_of(&paths)?;
    // The game folder the Studio saved or detected, never one the page names.
    let install = vfs::studio_paths().pz_install_dir;
    if install.is_empty() {
        return Ok((studio_link::AgentChanges::default(), false));
    }
    let plan = studio_link::plan_java_agents(std::path::Path::new(&install), &z, &active_mod_ids)?;
    Ok((plan, sandbox::find_running_pz_pid().is_some()))
}

/// What's new since the game was last played: Workshop mods updated since, or waiting in Steam.
/// `with_notes` reads their change notes too (cached); without, nothing leaves the PC.
#[tauri::command(async)]
fn whats_new_cmd(paths: StudioPaths, with_notes: bool, since: Option<u64>) -> Result<whats_new::WhatsNew, String> {
    let workshop = vfs::studio_paths().workshop_dir;
    Ok(whats_new::whats_new(&zomboid_dir_of(&paths)?, &workshop, with_notes, since))
}

/// The game's world and every installed map mod's cells, and where two of them clash.
#[tauri::command(async)]
fn map_cells_cmd(paths: StudioPaths) -> Result<map_cells::MapCells, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    Ok(map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z))
}

/// The real map under the grid: the game's world and each map mod with an image pyramid, put
/// together at about `px_per_cell` pixels per cell (cached).
#[tauri::command(async)]
fn map_images_cmd(paths: StudioPaths, px_per_cell: u32) -> Result<Vec<map_cells::images::MapImage>, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    Ok(map_cells::images::map_images(&saved.pz_install_dir, &map_cells::image_dirs(&cells), &z, px_per_cell.clamp(4, 64)))
}

/// The PNG of one map image made by map_images_cmd, as raw bytes.
#[tauri::command(async)]
fn map_image_bytes_cmd(paths: StudioPaths, id: String) -> Result<tauri::ipc::Response, String> {
    let z = zomboid_dir_of(&paths)?;
    Ok(tauri::ipc::Response::new(map_cells::images::image_bytes(&z, &id)?))
}

/// Which Mods screen the game uses when another mod manager is on: (choice, that manager).
#[tauri::command(async)]
fn link_screen_choice_cmd(paths: StudioPaths) -> Result<(String, String), String> {
    Ok(studio_link::screen_choice(&zomboid_dir_of(&paths)?))
}

#[tauri::command(async)]
fn set_link_screen_choice_cmd(paths: StudioPaths, screen: String) -> Result<(), String> {
    let z = zomboid_dir_of(&paths)?;
    let (_, other) = studio_link::screen_choice(&z);
    studio_link::set_screen_choice(&z, &screen, &other)
}

/// The player's notes on mods and groups of mods.
#[tauri::command(async)]
fn mod_meta_cmd(paths: StudioPaths) -> Result<mod_meta::ModMeta, String> {
    let z = zomboid_dir_of(&paths)?;
    let meta = mod_meta::try_read(&z)?;
    // The Link's copy, in case the game's folder came after the note.
    mod_meta::write_link_copy(&z, &meta);
    Ok(meta)
}

#[tauri::command(async)]
fn set_mod_note_cmd(paths: StudioPaths, mod_id: String, note: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_note(&zomboid_dir_of(&paths)?, &mod_id, &note)
}

#[tauri::command(async)]
fn set_in_mod_group_cmd(paths: StudioPaths, group: String, mod_ids: Vec<String>, inside: bool) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_in_group(&zomboid_dir_of(&paths)?, &group, &mod_ids, inside)
}

#[tauri::command(async)]
fn rename_mod_group_cmd(paths: StudioPaths, from: String, to: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::rename_group(&zomboid_dir_of(&paths)?, &from, &to)
}

#[tauri::command(async)]
fn set_mod_group_note_cmd(paths: StudioPaths, name: String, note: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_note(&zomboid_dir_of(&paths)?, &name, &note)
}

#[tauri::command(async)]
fn delete_mod_group_cmd(paths: StudioPaths, name: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::delete_group(&zomboid_dir_of(&paths)?, &name)
}

/// Hides mods from the active profile's Mod List (or shows them again); they stay on.
#[tauri::command(async)]
fn set_mods_hidden_cmd(paths: StudioPaths, mod_ids: Vec<String>, hidden: bool) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_mods_hidden(&zomboid_dir_of(&paths)?, &mod_ids, hidden)
}

/// Hides a group of the active profile from the Mod List (or shows it again).
#[tauri::command(async)]
fn set_mod_group_hidden_cmd(paths: StudioPaths, name: String, hidden: bool) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_hidden(&zomboid_dir_of(&paths)?, &name, hidden)
}

/// A group's picture: the file picked is copied into the media folder's `pictures/groups`.
#[tauri::command(async)]
fn set_mod_group_image_cmd(paths: StudioPaths, name: String, source: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_image(&zomboid_dir_of(&paths)?, &name, std::path::Path::new(&source))
}

#[tauri::command(async)]
fn clear_mod_group_image_cmd(paths: StudioPaths, name: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::clear_group_image(&zomboid_dir_of(&paths)?, &name)
}

/// A group's picture as a data URL (`file`: the group's `image`).
#[tauri::command(async)]
fn mod_group_image_cmd(paths: StudioPaths, file: String) -> Result<String, String> {
    mod_meta::group_image_data_url(&zomboid_dir_of(&paths)?, &file)
}

/// A group's accent colour (a palette name), or none.
#[tauri::command(async)]
fn set_mod_group_color_cmd(paths: StudioPaths, name: String, color: Option<String>) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_group_color(&zomboid_dir_of(&paths)?, &name, color.as_deref())
}

/// How the Studio's window opens and what its close button does.
#[tauri::command]
fn window_prefs_cmd() -> window_prefs::WindowPrefs {
    window_prefs::prefs()
}

#[tauri::command]
fn set_window_prefs_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, prefs: window_prefs::WindowPrefs) {
    window_prefs::set_prefs(&app_handle, prefs);
}

/// Everything a bug report needs, as text, with the user name and the PC's name masked.
#[tauri::command(async)]
fn diagnostics_report_cmd(paths: StudioPaths) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    Ok(diagnostics::report(&z, &saved.pz_install_dir, &saved.workshop_dir))
}

/// A line from the window into the Studio's log (the errors it shows).
#[tauri::command]
fn log_from_window_cmd(level: String, text: String) {
    let level = if level == "ERROR" || level == "WARN" { level } else { "INFO".to_string() };
    diagnostics::log(&level, &text.chars().take(2000).collect::<String>());
}

/// Opens the folder of the Studio's log.
#[tauri::command(async)]
fn open_studio_log_folder_cmd() -> Result<(), String> {
    let dir = diagnostics::log_path().and_then(|p| p.parent().map(|d| d.to_path_buf())).ok_or("The Zomboid folder was not found.")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    open::that(&dir).map_err(|e| e.to_string())
}

/// Every save, its backups, and the room on the disk that holds them.
#[tauri::command(async)]
fn saves_overview_cmd(paths: StudioPaths) -> Result<save_backup::SavesOverview, String> {
    Ok(save_backup::overview(&zomboid_dir_of(&paths)?))
}

/// What every installed mod takes on the disk, and which of them nothing uses.
#[tauri::command(async)]
fn disk_report_cmd(paths: StudioPaths) -> Result<disk_usage::DiskReport, String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(disk_usage::report(&paths.pz_install_dir, &paths.workshop_dir, &z_dir, &catalog))
}

/// An unused local mod folder or leftover Workshop folder to the Recycle Bin. The report is made
/// again here, so only a folder that is unused right now can go.
#[tauri::command(async)]
fn disk_recycle_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let report = disk_usage::report(&paths.pz_install_dir, &paths.workshop_dir, &z_dir, &catalog);
    disk_usage::recycle(&report, &folder, sandbox::find_running_pz_pid().is_some())
}

/// What the cleanup can give back: the Studio's rebuildable cache and the second player's folder.
#[tauri::command(async)]
fn cleanup_info_cmd(paths: StudioPaths) -> Result<disk_usage::Cleanup, String> {
    Ok(disk_usage::cleanup_info(&zomboid_dir_of(&paths)?))
}

/// Clears the parts of the Studio's cache it builds again by itself; returns the bytes freed.
#[tauri::command(async)]
fn cleanup_clear_cache_cmd(paths: StudioPaths) -> Result<u64, String> {
    disk_usage::clear_cache(&zomboid_dir_of(&paths)?)
}

/// The second player's Zomboid folder (multiplayer test) to the Recycle Bin, unless a game or
/// server is using it.
#[tauri::command(async)]
fn cleanup_remove_second_cmd(paths: StudioPaths) -> Result<(), String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let second = server_manager::mp_test::second_dir(&z_dir);
    let norm = |p: &std::path::Path| p.to_string_lossy().replace('/', "\\").trim_end_matches('\\').to_lowercase();
    let status = server_manager::mp_test::status(&z_dir, std::path::Path::new(&vfs::trusted_install_dir()));
    let in_use = status.processes.iter().any(|p| norm(std::path::Path::new(&p.zomboid_dir)) == norm(&second));
    disk_usage::remove_second_player(&z_dir, in_use)
}

/// For each save whose own list names mods that are not installed: those mods.
#[tauri::command(async)]
fn save_missing_mods_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, Vec<save_backup::MissingMod>>, String> {
    let z_dir = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok(save_backup::missing_mods(&z_dir, &catalog))
}

/// For each save that misses a map its own mods bring (a map or interiors mod switched on after
/// the save was made): the folders it loads and the ones it misses, with the bare chunks already
/// generated in their cells.
#[tauri::command(async)]
fn save_missing_maps_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, save_backup::maps::SaveMaps>, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    Ok(save_backup::maps::missing_maps(&z, &saved.pz_install_dir, &cells))
}

/// Gives a save the maps its mods bring (in front of its list, as a new game would have them) and
/// moves the bare chunks of their cells out of the save, after a backup. Refused while the game runs.
/// The active package's copies of mod files beside the mod's own: which are out of date.
#[tauri::command(async)]
fn package_file_states_cmd(paths: StudioPaths, active: Vec<String>) -> Vec<patch_generator::stale::PackageFileState> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    patch_generator::stale::package_file_states(&catalog, &active)
}

/// For each console line given: whether its shape was seen in an earlier session, in how many,
/// and since when.
#[tauri::command(async)]
fn error_history_cmd(paths: StudioPaths, lines: Vec<String>) -> Result<sandbox::history::ErrorHistoryView, String> {
    let z = zomboid_dir_of(&paths)?;
    Ok(sandbox::history::lookup(&z, &lines))
}

/// What one mod's Java declares it changes (ZombieBuddy `@Patch` classes read from its jar), for
/// the Mod List's inspector. None: the mod has no Java.
#[tauri::command(async)]
fn java_patches_mod_cmd(paths: StudioPaths, mod_id: String) -> Result<Option<java_patches::ModJavaView>, String> {
    let z = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let Some(m) = catalog.resolve(mod_id.trim()) else { return Ok(None) };
    let Some(patches) = java_patches::read_mod(&z, m, catalog.game_version_int()) else { return Ok(None) };
    // Beside the other active mods, when it is one of them.
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    let is_active = active.iter().filter_map(|e| catalog.resolve(e.trim())).any(|a| a.id == m.id);
    let shared = if is_active { java_patches::shared_with(&java_patches::radar(&z, &catalog, &active), &m.id) } else { Vec::new() };
    Ok(Some(java_patches::ModJavaView { patches, shared }))
}

/// What the active mods (or `mod_ids`) could do beyond modding: programs shipped, Java that runs
/// programs or reaches the net, Lua that does what the game's never does. Heuristics, cached per mod.
#[tauri::command(async)]
fn scan_mod_security_cmd(paths: StudioPaths, mod_ids: Option<Vec<String>>) -> Result<Vec<security::ModScan>, String> {
    let z = zomboid_dir_of(&paths)?;
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let ids: Vec<String> = match mod_ids {
        Some(ids) if !ids.is_empty() => ids,
        _ => load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    Ok(security::scan_mods(&z, &catalog, &ids))
}

/// The characters and vehicles of a save, with positions and the item types they carry.
#[tauri::command(async)]
fn save_inside_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::inside::SaveInside, String> {
    let z = zomboid_dir_of(&paths)?;
    save_backup::inside::read(&z, &save_id)
}

#[tauri::command(async)]
fn save_add_maps_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::maps::SaveMapsFix, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    let result = save_backup::maps::add_maps(&z, &saved.pz_install_dir, &cells, &save_id, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

/// For each save of the active profile (or of none): the mods the profile has on that its own
/// list lacks, and which of them bring map folders.
#[tauri::command(async)]
fn save_profile_mods_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, save_backup::profile_mods::ProfileModsForSave>, String> {
    let z = zomboid_dir_of(&paths)?;
    let saved = vfs::studio_paths();
    let cells = map_cells::map_cells(&saved.pz_install_dir, &saved.workshop_dir, &z);
    Ok(studio_link::profile_mods_not_in_saves(&z, Some(&cells)))
}

/// Adds the active profile's mods a save lacks to its own list (in the profile's order, with the
/// map folders they bring), after a backup. Refused while the game runs.
#[tauri::command(async)]
fn save_add_profile_mods_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::profile_mods::AddedToSave, String> {
    let z = zomboid_dir_of(&paths)?;
    if sandbox::find_running_pz_pid().is_some() {
        return Err("Project Zomboid is running: close it first, the game writes the save while it runs.".to_string());
    }
    studio_link::add_profile_mods_to_save(&z, &save_id, None)
}

/// For each save with a recorded session: mods added, removed and updated since.
#[tauri::command(async)]
fn save_session_diffs_cmd(paths: StudioPaths) -> Result<std::collections::BTreeMap<String, studio_link::SessionDiff>, String> {
    Ok(studio_link::session_diffs(&zomboid_dir_of(&paths)?))
}

/// The saves on disk by name, and how many wait in the bin: cheap, for the Saves screen to notice
/// a save made, deleted or renamed outside the Studio (in the game, for one) without reading them all.
#[tauri::command(async)]
fn save_names_cmd(paths: StudioPaths) -> Result<Vec<String>, String> {
    let z = zomboid_dir_of(&paths)?;
    let mut names = save_backup::list_saves(&z);
    names.push(format!("bin:{}", save_backup::removed_saves_count(&z)));
    Ok(names)
}

/// Takes a save out of the saves folder (moved to the backups folder, not deleted).
#[tauri::command(async)]
fn remove_save_cmd(paths: StudioPaths, save_id: String) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    // A server's world while that server runs is in use.
    if let Some(why) = server_manager::running_world_refusal(&paths.user_zomboid_dir, &save_id) {
        return Err(why);
    }
    let result = save_backup::remove_save(&z, &save_id, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

/// Deletes for good the backups of a save that is no longer on disk.
#[tauri::command(async)]
fn delete_lost_backups_cmd(paths: StudioPaths, save_id: String) -> Result<u64, String> {
    let z = zomboid_dir_of(&paths)?;
    save_backup::delete_lost_backups(&z, &save_id)
}

/// Puts a removed save back among the saves.
#[tauri::command(async)]
fn restore_removed_save_cmd(paths: StudioPaths, mode: String, folder: String) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first.".to_string());
    }
    let result = save_backup::restore_removed_save(&z, &mode, &folder);
    studio_link::write_saves_file(&z);
    result
}

/// Deletes removed saves for good: one, or (with no folder) every one in the bin.
#[tauri::command(async)]
fn delete_removed_saves_cmd(paths: StudioPaths, mode: Option<String>, folder: Option<String>) -> Result<u64, String> {
    let z = zomboid_dir_of(&paths)?;
    match (mode.as_deref(), folder.as_deref()) {
        (Some(m), Some(f)) => save_backup::delete_removed_saves(&z, Some((m, f))),
        (None, None) => save_backup::delete_removed_saves(&z, None),
        _ => Err("Both the mode and the folder, or neither.".to_string()),
    }
}

/// Gives a save another name (its backups and what the Studio remembers follow it).
#[tauri::command(async)]
fn rename_save_cmd(paths: StudioPaths, save_id: String, new_name: String) -> Result<String, String> {
    let z = zomboid_dir_of(&paths)?;
    let result = save_backup::rename_save(&z, &save_id, &new_name, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

/// A backup the player asked for: kept until they remove it.
#[tauri::command(async)]
fn backup_save_cmd(paths: StudioPaths, save_id: String) -> Result<save_backup::BackupOutcome, String> {
    let z = zomboid_dir_of(&paths)?;
    let result = save_backup::backup_save(&z, &save_id, save_backup::REASON_MANUAL, true);
    studio_link::write_saves_file(&z);
    result
}

/// Puts a backup back as the save (backing the save up first). Refused while the game runs.
#[tauri::command(async)]
fn restore_save_backup_cmd(paths: StudioPaths, save_id: String, file: String) -> Result<Option<save_backup::BackupOutcome>, String> {
    let z = zomboid_dir_of(&paths)?;
    if let Some(why) = server_manager::running_world_refusal(&paths.user_zomboid_dir, &save_id) {
        return Err(why);
    }
    let result = save_backup::restore_backup(&z, &save_id, &file, sandbox::find_running_pz_pid().is_some());
    studio_link::write_saves_file(&z);
    result
}

#[tauri::command(async)]
fn delete_save_backup_cmd(paths: StudioPaths, save_id: String, file: String) -> Result<(), String> {
    let z = zomboid_dir_of(&paths)?;
    let result = save_backup::delete_backup(&z, &save_id, &file);
    studio_link::write_saves_file(&z);
    result
}

/// Opens the folder the save backups go to (made if it is not there yet).
#[tauri::command(async)]
fn open_backups_folder_cmd(paths: StudioPaths) -> Result<(), String> {
    let dir = zomboid_dir_of(&paths)?.join(save_backup::BACKUP_DIR);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    open::that(&dir).map_err(|e| e.to_string())
}

/// Kept: never taken out to make room for newer automatic backups.
#[tauri::command(async)]
fn set_save_backup_kept_cmd(paths: StudioPaths, save_id: String, file: String, kept: bool) -> Result<save_backup::BackupEntry, String> {
    save_backup::set_kept(&zomboid_dir_of(&paths)?, &save_id, &file, kept)
}

/// Where the player is in the game (as the Link mod last wrote it) and what each save last ran with.
#[tauri::command(async)]
fn link_status_cmd(paths: StudioPaths) -> studio_link::LinkStatus {
    match load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next() {
        Some(z_dir) => studio_link::link_status(&z_dir),
        None => studio_link::LinkStatus::default(),
    }
}

/// What each mod did to the last session's log: exceptions and warnings the game laid at its door.
#[tauri::command(async)]
fn mod_error_stats_cmd(paths: StudioPaths) -> Vec<sandbox::ModErrorStat> {
    sandbox::error_stats_from_console(&paths.user_zomboid_dir)
}

/// Whether a (canonical) path is inside the game, Workshop or Zomboid folder the Studio saved.
/// The page's own idea of those folders is not asked: a page that could name them could open,
/// or have the editor open, anything on the disk.
/// A mod folder linked into Zomboid/mods (a junction to a mod in development, which the game
/// loads) counts too: canonical paths land on the link's target, outside those folders.
fn inside_studio_folders(target: &std::path::Path) -> bool {
    let paths = vfs::studio_paths();
    let inside = [&paths.workshop_dir, &paths.user_zomboid_dir, &paths.pz_install_dir]
        .iter()
        .filter(|d| !d.is_empty())
        .filter_map(|d| std::fs::canonicalize(d).ok())
        .any(|root| target.starts_with(root));
    // The kept versions of mods, wherever the player put them.
    let store = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir)
        .into_iter()
        .next()
        .and_then(|z| std::fs::canonicalize(snapshots::store::Store::at(&z).root).ok())
        .is_some_and(|root| target.starts_with(root));
    inside || store || vfs::linked_mod_roots(&paths.user_zomboid_dir).iter().any(|root| target.starts_with(root))
}

/// The names a mod's Lua calls that the installed build does not have (globals, methods,
/// events), by file and line, with the other active mods' definitions counted as known.
#[tauri::command(async)]
fn api_lint_mod_cmd(paths: StudioPaths, mod_id: String, root_dir: String) -> Result<api_lint::ModApiReport, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    // The game's files of the build this folder plays, as Diagnostics reads them.
    api_lint::check_mod(&game_builds::judged::judged_paths(&paths), &catalog, &mod_id, &root, &active)
}

/// The player's own Workshop items (`Zomboid/Workshop/<item>`), as their workshop.txt says.
#[tauri::command(async)]
fn workshop_uploads_cmd(paths: StudioPaths) -> Result<Vec<workshop_publish::WorkshopItemMeta>, String> {
    Ok(workshop_publish::list_uploads(&zomboid_dir_of(&paths)?, &paths.workshop_dir))
}

/// Writes an item's title, description, tags and visibility to its workshop.txt.
#[tauri::command(async)]
fn workshop_upload_save_meta_cmd(paths: StudioPaths, folder: String, title: String, description: String, tags: Vec<String>, visibility: String) -> Result<workshop_publish::WorkshopItemMeta, String> {
    workshop_publish::save_meta(&zomboid_dir_of(&paths)?, &folder, &title, &description, &tags, &visibility)
}

/// Makes a Workshop item folder for a mod that has none: the mod copied under Contents/mods, a
/// workshop.txt, its poster as the preview.
#[tauri::command(async)]
fn workshop_upload_prepare_cmd(paths: StudioPaths, root_dir: String) -> Result<workshop_publish::WorkshopItemMeta, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    workshop_publish::prepare_upload(&zomboid_dir_of(&paths)?, &paths.workshop_dir, &root)
}

/// Takes an item folder out of Zomboid/Workshop (to the Recycle Bin). Nothing on Steam changes.
#[tauri::command(async)]
fn workshop_upload_remove_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    workshop_publish::remove_item(&zomboid_dir_of(&paths)?, &folder)
}

/// The files an upload would send, with what changed since the last upload from here.
#[tauri::command(async)]
fn workshop_upload_preview_cmd(paths: StudioPaths, folder: String) -> Result<workshop_publish::UploadPreview, String> {
    workshop_publish::preview(&zomboid_dir_of(&paths)?, &paths.workshop_dir, &folder)
}

/// Publishes the item through the running Steam client; progress as `workshop-upload-progress` events.
#[tauri::command(async)]
fn workshop_publish_cmd(app: tauri::AppHandle, paths: StudioPaths, folder: String, change_note: String) -> Result<workshop_publish::PublishOutcome, String> {
    let z = zomboid_dir_of(&paths)?;
    workshop_publish::publish(&paths.pz_install_dir, &z, &paths.workshop_dir, &folder, &change_note, |p| {
        let _ = tauri::Emitter::emit(&app, "workshop-upload-progress", p);
    })
}

/// A mod's translation languages: the source language and how much of it each language has.
#[tauri::command(async)]
fn translation_drafts_status_cmd(root_dir: String) -> Result<translation_drafts::DraftStatus, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    translation_drafts::status(&root)
}

/// Writes the missing keys of those languages, translated from the mod's source language.
#[tauri::command(async)]
fn write_translation_drafts_cmd(root_dir: String, langs: Vec<String>) -> Result<translation_drafts::DraftReport, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    translation_drafts::write_drafts(&vfs::studio_paths().user_zomboid_dir, &root, &langs)
}

/// Every Lua and script file of a mod, checked: one row per problem with file, line and column.
#[tauri::command(async)]
fn validate_mod_cmd(paths: StudioPaths, root_dir: String) -> Result<devtools::ModValidation, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    let _ = &paths;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    if !devtools::looks_like_a_mod(&root) {
        return Err("That folder has no mod.info.".to_string());
    }
    devtools::validate_mod(&root)
}

/// Opens a file of a mod at a line: VS Code when it is on the PATH, else Notepad for text; never runs the file.
#[tauri::command(async)]
fn open_in_editor_cmd(paths: StudioPaths, file: String, line: Option<u32>, col: Option<u32>) -> Result<String, String> {
    let target = std::fs::canonicalize(&file).map_err(|_| format!("{} is not there.", file))?;
    let _ = &paths;
    if !inside_studio_folders(&target) {
        return Err("That file is outside your game and Zomboid folders.".to_string());
    }
    devtools::open_in_editor(&target, line, col)
}

/// The multiplayer check of one mod folder.
#[tauri::command(async)]
fn mp_check_mod_cmd(paths: StudioPaths, root_dir: String) -> Result<mplint::MpReport, String> {
    let root = std::fs::canonicalize(&root_dir).map_err(|_| format!("{} is not there any more.", root_dir))?;
    let _ = &paths;
    if !inside_studio_folders(&root) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    let game = (!paths.pz_install_dir.is_empty()).then(|| std::path::PathBuf::from(&paths.pz_install_dir));
    // The description the game reads for this build's folder, then common/, then the root.
    let description = ["42/mod.info", "common/mod.info", "mod.info"]
        .iter()
        .find_map(|rel| std::fs::read_to_string(root.join(rel)).ok())
        .map(|text| crate::catalog::modinfo::parse_game_mod_info(&text).description);
    mplint::assess(&root, game.as_deref(), description.as_deref())
}

/// One report per mod, by id, for the mods named (the active list, usually).
#[derive(serde::Serialize)]
struct MpModReport {
    mod_id: String,
    name: String,
    report: mplint::MpReport,
}

#[tauri::command(async)]
fn mp_check_mods_cmd(paths: StudioPaths, mod_ids: Vec<String>) -> Vec<MpModReport> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let game = (!paths.pz_install_dir.is_empty()).then(|| std::path::PathBuf::from(&paths.pz_install_dir));
    mod_ids
        .iter()
        .filter(|id| !id.starts_with("Z_PZModStudio_"))
        .filter_map(|id| catalog.resolve(id.trim()))
        .filter_map(|m| {
            mplint::assess(std::path::Path::new(&m.root_dir), game.as_deref(), Some(m.info.description.as_str()))
                .ok()
                .map(|report| MpModReport { mod_id: m.id.clone(), name: m.name.clone(), report })
        })
        .collect()
}

/// What a description says about multiplayer, as the check above reads mod.info: for a Workshop
/// item not installed yet (its page's description). ["sp_only" | "mp_ok", the words], or null.
#[tauri::command]
fn mp_declared_cmd(text: String) -> Option<(mplint::MpDeclared, String)> {
    mplint::declared_mp(&text)
}

/// Where TileZed and WorldEd are, if anywhere: the named folder first, then the usual places.
#[tauri::command(async)]
fn map_tools_cmd(configured: Vec<String>) -> devtools::MapTools {
    devtools::find_map_tools(&configured)
}

/// Starts TileZed or WorldEd (only those) from its own folder.
#[tauri::command(async)]
fn launch_map_tool_cmd(exe: String) -> Result<(), String> {
    devtools::launch_map_tool(&exe)
}

/// A new mod under Zomboid/mods, laid out the way Build 42 reads it.
#[tauri::command(async)]
fn create_mod_cmd(user_zomboid_dir: String, new_mod: devtools::NewMod) -> Result<devtools::CreatedMod, String> {
    devtools::create_mod(&user_zomboid_dir, &new_mod)
}

/// The mod's Lua files changed after a moment (unix ms); all of them for 0.
#[tauri::command(async)]
fn changed_lua_files_cmd(root_dir: String, since_ms: u64) -> Vec<devtools::ChangedFile> {
    devtools::changed_lua_files(std::path::Path::new(&root_dir), since_ms)
}

/// Starts watching a mod's folder: every Lua file saved under it is checked and reloaded in the
/// running game, each stage sent as a `dev-reload` event.
#[tauri::command(async)]
fn dev_watch_start_cmd(app: tauri::AppHandle, paths: StudioPaths, root_dir: String) -> Result<(), String> {
    devtools::start_dev_watch(app, std::path::PathBuf::from(root_dir), paths.user_zomboid_dir)
}

#[tauri::command(async)]
fn dev_watch_stop_cmd(paths: StudioPaths) {
    devtools::stop_dev_watch(&paths.user_zomboid_dir);
}

/// Reloads every Lua file of the mod now (the same stages as the watcher, as events).
#[tauri::command(async)]
fn dev_reload_all_cmd(app: tauri::AppHandle, paths: StudioPaths, root_dir: String) {
    let files = devtools::changed_lua_files(std::path::Path::new(&root_dir), 0);
    std::thread::spawn(move || {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        devtools::send_reload(&app, &paths.user_zomboid_dir, files, now);
    });
}

/// A mod's own changelog (its entries, newest first, and its author's support links), if it ships one.
#[tauri::command(async)]
fn mod_changelog_cmd(paths: StudioPaths, mod_id: String) -> Option<mod_changelog::ModChangelog> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let m = catalog.mods.iter().find(|m| m.id == mod_id && m.shadowed_by.is_none())?;
    mod_changelog::for_mod(std::path::Path::new(&m.root_dir))
}

/// What's new: a local mod's changelog entries are read.
#[tauri::command(async)]
fn changelog_mark_read_cmd(paths: StudioPaths, mod_id: String) -> Result<(), String> {
    whats_new::mark_changelog_read(&zomboid_dir_of(&paths)?, &mod_id)
}

/// A server's Discord settings, and whether a webhook is stored for it.
#[tauri::command(async)]
fn discord_view_cmd(paths: StudioPaths, server: String) -> Result<discord::DiscordView, String> {
    Ok(discord::view(&zomboid_dir_of(&paths)?, &server))
}

/// Saves them; `webhook` "" forgets the stored address, a new one replaces it, none keeps it.
#[tauri::command(async)]
fn discord_save_cmd(paths: StudioPaths, server: String, settings: discord::DiscordSettings, webhook: Option<String>) -> Result<discord::DiscordView, String> {
    discord::save(&zomboid_dir_of(&paths)?, &server, settings, webhook)
}

/// A server `.ini` of this Zomboid folder's `Server/` (nothing else is read or written as one).
fn server_ini_of(paths: &StudioPaths, file_path: &str) -> Result<std::path::PathBuf, String> {
    let dir = zomboid_dir_of(paths)?.join("Server");
    let path = std::path::PathBuf::from(file_path);
    let inside = path.parent().and_then(|p| p.canonicalize().ok()) == dir.canonicalize().ok();
    if !inside || path.extension().and_then(|e| e.to_str()) != Some("ini") || !path.is_file() {
        return Err(format!("{} is not a server .ini of Zomboid/Server.", file_path));
    }
    Ok(path)
}

/// What a server's `.ini` says about the game's own Discord bot (never the token).
#[tauri::command(async)]
fn game_bot_cmd(paths: StudioPaths, file_path: String) -> Result<discord::GameBot, String> {
    discord::game_bot(&server_ini_of(&paths, &file_path)?)
}

/// Writes the game's own Discord bot settings into the server's `.ini`.
#[tauri::command(async)]
fn save_game_bot_cmd(paths: StudioPaths, file_path: String, enabled: bool, token: Option<String>, chat_channel: String, log_channel: String, clear_command_channel: bool) -> Result<discord::GameBot, String> {
    let ini = server_ini_of(&paths, &file_path)?;
    discord::save_game_bot(&zomboid_dir_of(&paths)?, &ini, enabled, token, &chat_channel, &log_channel, clear_command_channel)
}

/// Posts a test message to the server's channel.
/// How the Discord commands are doing (None while they are off).
#[tauri::command]
fn discord_commands_status_cmd() -> Option<discord_commands::CommandsStatus> {
    discord_commands::status()
}

/// Kick, ban or message the players of a server this Studio runs, over RCON. `action` is "kick",
/// "ban" or "message"; the server's answer comes back.
#[tauri::command(async)]
fn server_player_action_cmd(paths: StudioPaths, server: String, action: String, player: Option<String>, text: Option<String>) -> Result<String, String> {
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

#[tauri::command(async)]
fn discord_test_cmd(paths: StudioPaths, server: String) -> Result<(), String> {
    discord::send_test(&zomboid_dir_of(&paths)?, &server)
}

/// Every server and sandbox option as the game last listed them (the Studio Link writes the list at
/// the main menu), or null before it ever did.
#[tauri::command(async)]
fn server_settings_schema_cmd(paths: StudioPaths) -> Option<server_settings::Schema> {
    zomboid_dir_of(&paths).ok().and_then(|z| server_settings::schema(&z))
}

/// One server's option values, from its .ini and _SandboxVars.lua.
#[tauri::command(async)]
fn server_settings_values_cmd(paths: StudioPaths, name: String) -> Result<server_settings::ServerValues, String> {
    server_settings::read_values(&zomboid_dir_of(&paths)?, &name)
}

/// Sets options of one server (both files backed up first). Returns the options written.
#[tauri::command(async)]
fn server_settings_write_cmd(
    paths: StudioPaths,
    name: String,
    server: std::collections::BTreeMap<String, String>,
    sandbox: std::collections::BTreeMap<String, String>,
) -> Result<Vec<String>, String> {
    server_settings::write_values(&zomboid_dir_of(&paths)?, &name, &server, &sandbox)
}

/// The single-player saves of each set: the shared ones and each profile's own (mode/world).
#[tauri::command(async)]
fn profile_saves_cmd(paths: StudioPaths, set: String) -> Vec<String> {
    zomboid_dir_of(&paths).map(|z| profile_saves::worlds_of(&z, &set)).unwrap_or_default()
}

/// What isolating profiles left shared because it was too big to copy (a file over 20 MB or a
/// folder over 50 MB that is not a setting): the same for every profile.
#[tauri::command(async)]
fn profile_left_shared_cmd(paths: StudioPaths) -> Vec<profile_saves::LeftShared> {
    zomboid_dir_of(&paths).map(|z| profile_saves::left_shared(&z)).unwrap_or_default()
}

/// Whether ProjectZomboid64.exe is running, and its pid.
#[tauri::command(async)]
fn game_status_cmd() -> Option<u32> {
    sandbox::find_running_pz_pid()
}

/// The player's lists of mods (Favorites first), from Zomboid/PZModStudio_Lists.json.
#[tauri::command(async)]
fn mod_lists_cmd(user_zomboid_dir: String) -> Vec<lists::ModList> {
    lists::load_lists(&user_zomboid_dir)
}

#[tauri::command(async)]
fn create_mod_list_cmd(user_zomboid_dir: String, name: String) -> Result<lists::ModList, String> {
    lists::create_list(&user_zomboid_dir, &name)
}

#[tauri::command(async)]
fn rename_mod_list_cmd(user_zomboid_dir: String, list_id: String, name: String) -> Result<lists::ModList, String> {
    lists::rename_list(&user_zomboid_dir, &list_id, &name)
}

#[tauri::command(async)]
fn delete_mod_list_cmd(user_zomboid_dir: String, list_id: String) -> Result<Vec<lists::ModList>, String> {
    lists::delete_list(&user_zomboid_dir, &list_id)
}

#[tauri::command(async)]
fn add_to_mod_list_cmd(user_zomboid_dir: String, list_id: String, item: lists::ListItem) -> Result<lists::ModList, String> {
    lists::add_to_list(&user_zomboid_dir, &list_id, item)
}

#[tauri::command(async)]
fn remove_from_mod_list_cmd(user_zomboid_dir: String, list_id: String, key: String) -> Result<lists::ModList, String> {
    lists::remove_from_list(&user_zomboid_dir, &list_id, &key)
}

/// Favorites and the game's own stars made one list (see `lists::sync_game_favourites`).
#[tauri::command(async)]
fn sync_game_favourites_cmd(user_zomboid_dir: String, installed: Vec<lists::InstalledMod>) -> Result<Vec<lists::ModList>, String> {
    lists::sync_game_favourites(&user_zomboid_dir, &installed)
}

/// How long each mod's files took to load in the last session, from the game's DebugLog.
#[tauri::command(async)]
fn mod_load_times_cmd(paths: StudioPaths) -> sandbox::load_times::LoadTimes {
    sandbox::load_times::from_logs(&paths.user_zomboid_dir)
}

/// The memory the game's Java may use, the PC's, and what the Studio suggests.
#[tauri::command(async)]
fn game_memory_cmd(paths: StudioPaths) -> game_memory::GameMemory {
    game_memory::status(&paths.pz_install_dir, &paths.user_zomboid_dir)
}

/// Gives the game this much memory (MB) from its next start.
#[tauri::command(async)]
fn set_game_memory_cmd(paths: StudioPaths, mb: u64) -> Result<game_memory::GameMemory, String> {
    game_memory::set(&paths.pz_install_dir, &paths.user_zomboid_dir, mb)
}

/// The game's last starts, stage by stage, newest first (from its DebugLogs).
#[tauri::command(async)]
fn boot_history_cmd(paths: StudioPaths) -> Vec<sandbox::load_times::BootTimes> {
    sandbox::load_times::boot_history(&paths.user_zomboid_dir, 12)
}

/// The game as it runs now: frames, memory, CPU, the mods whose Lua takes the most time, the
/// session's errors, and the last minutes (crate::live).
#[tauri::command(async)]
fn game_live_cmd(paths: StudioPaths) -> live::LiveSnapshot {
    live::snapshot(&paths)
}

/// Whether the in-game profiler is on, and what it measured last.
#[tauri::command(async)]
fn profiler_status_cmd(paths: StudioPaths) -> sandbox::profiler::ProfilerStatus {
    sandbox::profiler::status(&paths.user_zomboid_dir, &paths.workshop_dir)
}

/// What Viewpoint's Smooth Frames mod wrote to the console this session: frame times by the
/// minute and the Lua handlers, per mod, that cost the most. None when it wrote nothing.
#[tauri::command(async)]
fn smooth_frames_cmd(paths: StudioPaths) -> Option<sandbox::smooth_frames::SmoothFramesReport> {
    sandbox::smooth_frames::read(&paths.user_zomboid_dir)
}

/// Puts the profiler first in the mod list (and in the last save's) or takes it out.
#[tauri::command(async)]
fn profiler_set_cmd(paths: StudioPaths, on: bool) -> Result<sandbox::profiler::ProfilerStatus, String> {
    sandbox::profiler::set_on(&paths.user_zomboid_dir, &paths.workshop_dir, on)
}

/// The active profile was just played: remember on which build.
#[tauri::command(async)]
fn mark_profile_played_cmd(user_zomboid_dir: String, instance_id: String) -> Result<Option<String>, String> {
    instance_manager::mark_instance_played(user_zomboid_dir, instance_id)
}

#[tauri::command(async)]
fn list_kept_versions_cmd(paths: StudioPaths) -> Vec<snapshots::KeptVersion> {
    snapshots::list_kept_versions(&paths.user_zomboid_dir, &paths.workshop_dir)
}

/// Puts a kept version back as a local copy that wins over the Workshop original.
#[tauri::command(async)]
fn restore_kept_version_cmd(paths: StudioPaths, path: String) -> Result<snapshots::KeptVersion, String> {
    if sandbox::find_running_pz_pid().is_some() {
        return Err("The game is running: close it first, it holds the mod's files.".to_string());
    }
    snapshots::restore_kept_version(&paths.user_zomboid_dir, &path)
}

#[tauri::command(async)]
fn delete_kept_version_cmd(paths: StudioPaths, path: String) -> Result<(), String> {
    snapshots::delete_kept_version(&paths.user_zomboid_dir, &path)
}

/// Game-exact load-order sort of the whole list (enabled and disabled), keeping the user's order
/// wherever no require/loadModAfter/loadModBefore rule forces a change.
#[tauri::command(async)]
fn sort_load_order_cmd(paths: StudioPaths, order: Vec<String>) -> catalog::SortResult {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    catalog::sort_load_order_with_rules(catalog, &paths.user_zomboid_dir, &order)
}

/// The Studio's mod index as the app carries it, less the issues this player dismissed: it is small.
#[tauri::command(async)]
fn community_index_cmd(paths: StudioPaths) -> rules::index::CommunityIndex {
    rules::index::current(&paths.user_zomboid_dir)
}

/// The brain's view of this PC's sessions (insights, fixes, the pre-launch warning).
#[tauri::command(async)]
fn brain_overview_cmd(paths: StudioPaths, active: Option<Vec<String>>) -> rules::brain::BrainOverview {
    rules::brain::overview_for(&paths, active)
}

/// One mod's history on this PC.
#[tauri::command(async)]
fn brain_mod_history_cmd(paths: StudioPaths, mod_id: String) -> rules::brain::ModHistory {
    rules::brain::mod_history_for(&paths, &mod_id)
}

/// The warning to show before launching this list, when its last sessions went badly.
#[tauri::command(async)]
fn brain_prelaunch_cmd(paths: StudioPaths, active: Option<Vec<String>>) -> Option<rules::brain::Prelaunch> {
    rules::brain::prelaunch_for(&paths, active)
}

/// The mods on in the sessions that went wrong far more than in the others (`what`: any,
/// failed_to_start, crash), since `since` when given.
#[tauri::command(async)]
fn brain_suspects_cmd(paths: StudioPaths, what: String, since: Option<u64>) -> Vec<rules::brain::Suspect> {
    rules::brain::suspects_for(&paths, &what, since)
}

#[tauri::command(async)]
fn brain_doubts_cmd(paths: StudioPaths) -> Vec<rules::doubts::Doubt> {
    rules::doubts::doubts_for(&paths)
}

/// The moments the player marked in the game (the Link's diary), each with what the log says then.
#[tauri::command(async)]
fn brain_marks_cmd(paths: StudioPaths) -> Vec<rules::brain::MarkReport> {
    rules::brain::marks_for(&paths, 10)
}

/// What the Doctor says first, for the game's main menu card (the Studio Link shows it).
#[tauri::command(async)]
fn write_link_doctor_cmd(paths: StudioPaths, lines: Vec<(String, String)>) -> Result<(), String> {
    let Some(z_dir) = load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next() else {
        return Ok(());
    };
    studio_link::write_doctor_file(&z_dir, &lines)
}

/// What happened since `since`: sessions, how many went badly, crashes, new errors, fixes, changes.
#[tauri::command(async)]
fn brain_period_cmd(paths: StudioPaths, since: u64) -> rules::brain::PeriodReport {
    rules::brain::period_report_for(&paths, since)
}

/// The app's guide, searched: the sections that best answer a question, in the given language.
#[tauri::command]
fn app_docs_search_cmd(query: String, language: String) -> Vec<app_docs::DocHit> {
    app_docs::search(&query, &language, 3)
}

/// What changed from the last game session before `since` (unix seconds) to the latest one.
#[tauri::command(async)]
fn brain_changes_since_cmd(paths: StudioPaths, since: u64) -> Option<rules::brain::Onset> {
    rules::brain::changes_since_for(&paths, since)
}

/// Notes a fix Diagnostics applied, so later sessions can tell whether it worked.
#[tauri::command(async)]
fn brain_note_fix_cmd(paths: StudioPaths, mod_id: String, action: String, code: String, key: Option<String>) -> Result<(), String> {
    rules::brain::note_fix(&zomboid_dir_of(&paths)?, &mod_id, &action, &code, key.as_deref())
}

/// The Studio's note on a mod (empty removes it); the player's note is never touched.
#[tauri::command(async)]
fn set_studio_note_cmd(paths: StudioPaths, mod_id: String, note: String) -> Result<mod_meta::ModMeta, String> {
    mod_meta::set_studio_note(&zomboid_dir_of(&paths)?, &mod_id, &note)
}

/// The MCP server's tools as its tools/list gives them: name and description (English).
#[tauri::command(async)]
fn mcp_tool_list_cmd() -> Vec<serde_json::Value> {
    mcp::tools::get_available_tools().into_iter().map(|t| serde_json::json!({ "name": t.name, "description": t.description })).collect()
}

/// One of the app's MCP tools, run for the Doctor's chat: the reading ones by themselves, the
/// ones that change the Studio's notes, groups and rules only with `confirmed`.
#[tauri::command(async)]
fn doctor_tool_cmd(tool: String, args: serde_json::Value, confirmed: bool) -> Result<serde_json::Value, String> {
    let read = mcp::tools::DOCTOR_READ_TOOLS.contains(&tool.as_str());
    let change = mcp::tools::DOCTOR_CONFIRM_TOOLS.contains(&tool.as_str());
    if !read && !change {
        return Err(format!("The Doctor does not use {}.", tool));
    }
    if change && !confirmed {
        return Err(format!("{} changes something: it needs the player's yes.", tool));
    }
    let result = mcp::tools::execute_tool(&tool, args);
    let text = result.content.into_iter().map(|c| c.text).collect::<Vec<_>>().join("\n");
    if result.is_error {
        return Err(text);
    }
    Ok(serde_json::from_str(&text).unwrap_or(serde_json::Value::String(text)))
}

/// What this PC learned from its own sessions: sessions read and the errors seen in three or more.
#[tauri::command(async)]
fn learned_summary_cmd(paths: StudioPaths) -> rules::learned::LearnedSummary {
    match load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next() {
        Some(z) => rules::learned::summary(&z, &catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None)),
        None => rules::learned::LearnedSummary::default(),
    }
}

/// Shows again every known issue this player dismissed; how many.
#[tauri::command(async)]
fn restore_index_issues_cmd(paths: StudioPaths) -> Result<usize, String> {
    rules::index::clear_dismissed(&paths.user_zomboid_dir)
}

/// Marks a known issue of the index as no longer happening on this machine, or brings it back.
#[tauri::command(async)]
fn dismiss_index_issue_cmd(paths: StudioPaths, mod_id: String, title: String, dismissed: bool) -> Result<(), String> {
    rules::index::set_dismissed(&paths.user_zomboid_dir, &mod_id, &title, dismissed)
}

/// Whether a newer PZ Mod Studio is out (asked of GitHub once a day while the check is on);
/// `force` is Settings' "Check now".
#[tauri::command(async)]
fn app_update_status_cmd(user_zomboid_dir: String, force: bool) -> app_update::UpdateStatus {
    app_update::check(&user_zomboid_dir, force)
}

/// "Update now": the release `version` is downloaded, checked (signed checksums, then the zip's
/// SHA-256) and put in place of the running app, which then starts the new one and closes.
#[tauri::command(async)]
fn self_update_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, version: String) -> Result<(), String> {
    let exe = self_update::install(&version)?;
    std::process::Command::new(&exe).spawn().map_err(|e| format!("The new version is in place but did not start: {}. Open it again by hand.", e))?;
    app_handle.exit(0);
    Ok(())
}

#[tauri::command(async)]
fn set_app_update_check_cmd(user_zomboid_dir: String, enabled: bool) -> Result<app_update::UpdateStatus, String> {
    app_update::set_enabled(&user_zomboid_dir, enabled)
}

/// "Not now" on the notice: quiet until the next version.
#[tauri::command(async)]
fn dismiss_app_update_cmd(user_zomboid_dir: String, version: String) -> Result<(), String> {
    app_update::dismiss(&user_zomboid_dir, &version)
}

#[tauri::command(async)]
fn list_load_rules_cmd(paths: StudioPaths) -> Vec<rules::UserRule> {
    rules::load_rules(&paths.user_zomboid_dir)
}

#[tauri::command(async)]
fn add_load_rule_cmd(paths: StudioPaths, mod_id: String, after: String, note: Option<String>) -> Result<Vec<rules::UserRule>, String> {
    rules::add_rule(&paths.user_zomboid_dir, &mod_id, &after, note)
}

#[tauri::command(async)]
fn remove_load_rule_cmd(paths: StudioPaths, mod_id: String, after: String) -> Result<Vec<rules::UserRule>, String> {
    rules::remove_rule(&paths.user_zomboid_dir, &mod_id, &after)
}

#[tauri::command(async)]
fn launch_sandbox_cmd<R: tauri::Runtime>(
    app_handle: tauri::AppHandle<R>,
    mut config: SandboxLaunchConfig,
) -> Result<u32, String> {
    config.pz_install_dir = vfs::trusted_install_dir();
    launch_sandbox_and_watch(app_handle, config)
}

/// The hunt in progress, if the player left one running.
/// Things two or more active mods declare (the same item, recipe or vehicle in different files).
/// Read-only, and asked for on its own because it reads every script of every active mod.
#[tauri::command(async)]
fn script_conflicts_cmd(paths: StudioPaths, active: Vec<String>) -> Vec<catalog::HealthIssue> {
    catalog::script_definition_issues(&paths, &active)
}

/// Every earlier version of the mod list the Studio kept, newest first.
/// What the Build 42 shim covers, read from the shim that ships inside merge packages.
/// What a link offers, worked out without downloading it.
/// The player's own sandbox presets, so one can be put into a pack.
/// The text files of one installed mod, to pick one to patch.
/// For each `require("...") failed` asked about, where that module really is.
///
/// Indexing every Lua file of the game and the active mods takes a moment, so the whole set is
/// answered in one call rather than one card at a time.
#[tauri::command(async)]
fn resolve_failed_requires_cmd(
    paths: StudioPaths,
    wanted: Vec<String>,
) -> Vec<sandbox::requires::RequireAnswer> {
    let active: Vec<String> = load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
        .map(|d| d.active_mods)
        .unwrap_or_default();
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let index = sandbox::requires::index_modules(&paths, &catalog, &active);
    wanted
        .iter()
        .map(|w| {
            let mut answer = sandbox::requires::answer_for(w, &index);
            // Nowhere among the game and the mods on: a mod that is installed and off may have it.
            if answer.candidates.is_empty() {
                answer.installed_off = sandbox::requires::installed_off_with(w, &catalog, &active);
            }
            answer
        })
        .collect()
}

#[tauri::command(async)]
fn mod_files_cmd(paths: StudioPaths, mod_id: String) -> Result<Vec<vfs::mod_patch::ModFile>, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    vfs::mod_patch::files_of_mod(&catalog, &mod_id)
}

/// The files of a mod that `require` this module: where a known path fix has to go.
#[tauri::command(async)]
fn mod_files_requiring_cmd(paths: StudioPaths, mod_id: String, module: String) -> Result<Vec<vfs::mod_patch::ModFile>, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    vfs::mod_patch::files_requiring(&catalog, &mod_id, &module)
}

/// Every file of every active mod that `require`s this module: the log does not always say which.
#[tauri::command(async)]
fn active_mods_files_requiring_cmd(paths: StudioPaths, module: String) -> Vec<vfs::mod_patch::AskingFile> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = patch_generator::get_active_mod_ids_from_disk(&paths.user_zomboid_dir, &paths.mod_list_ini_path);
    vfs::mod_patch::files_requiring_in_active_mods(&catalog, &active, &module)
}

/// One file out of a package, published in place: the game reads the mod's own copy again.
#[tauri::command(async)]
fn remove_file_from_package_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    package_folder_name: String,
    file: String,
) -> Result<MasterPatchResult, String> {
    patch_generator::refuse_package_change_while_game_runs()?;
    patch_generator::remove_file_from_package(&user_zomboid_dir, &mod_list_ini_path, &package_folder_name, &file)
}

/// One mod's file, in the shape the Merger edits and saves into the package.
#[tauri::command(async)]
fn mod_file_to_patch_cmd(
    paths: StudioPaths,
    mod_id: String,
    relative_path: String,
) -> Result<vfs::VfsConflictRaw, String> {
    let catalog = catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    vfs::mod_patch::conflict_for_mod_file(&catalog, &paths, &mod_id, &relative_path)
}

#[tauri::command(async)]
fn sandbox_presets_cmd(
    user_zomboid_dir: String,
) -> Vec<preset_manager::sandbox_presets::SandboxPresetInfo> {
    preset_manager::sandbox_presets::list(&user_zomboid_dir)
}

/// Writes a pack's sandbox settings into `Zomboid/Sandbox Presets`, never over one of the
/// player's own. Returns the name the game will show.
#[tauri::command(async)]
fn write_sandbox_preset_cmd(
    user_zomboid_dir: String,
    sandbox: preset_manager::sandbox_presets::PresetSandbox,
) -> Result<String, String> {
    preset_manager::sandbox_presets::write_from_pack(&user_zomboid_dir, &sandbox)
}

#[tauri::command(async)]
fn resolve_url_install_cmd(url: String) -> Result<mod_install::from_url::UrlInstallPlan, String> {
    mod_install::from_url::resolve(&url)
}

/// Downloads a link and installs the mod(s) in it, recording where they came from.
#[tauri::command(async)]
fn install_from_url_cmd(
    paths: StudioPaths,
    url: String,
    replace_existing: bool,
) -> Result<mod_install::InstallResult, String> {
    mod_install::from_url::install_from_url(
        &url,
        &paths.user_zomboid_dir,
        &paths.workshop_dir,
        replace_existing,
    )
}

#[tauri::command(async)]
fn polyfill_sections_cmd() -> Vec<patch_generator::PolyfillSection> {
    patch_generator::polyfill_sections()
}

/// The shim's per-mod patches with their switches.
#[tauri::command(async)]
fn shim_patches_cmd(user_zomboid_dir: String) -> Vec<patch_generator::ShimPatch> {
    patch_generator::shim_patches(&user_zomboid_dir)
}

/// Switches one per-mod patch and writes the switches into every Studio package on disk.
#[tauri::command(async)]
fn set_shim_patch_cmd(user_zomboid_dir: String, name: String, enabled: bool) -> Result<usize, String> {
    patch_generator::set_patch_switch(&user_zomboid_dir, &name, enabled)
}

#[tauri::command(async)]
fn mod_list_history_cmd(paths: StudioPaths) -> Vec<load_order::ini_parser::ModListVersion> {
    load_order::ini_parser::list_mod_list_history(&paths.mod_list_ini_path, &paths.user_zomboid_dir)
}

/// Puts one of them back, and says which mods it switches on.
#[tauri::command(async)]
fn restore_mod_list_version_cmd(paths: StudioPaths, backup_file: String) -> Result<Vec<String>, String> {
    load_order::ini_parser::restore_mod_list_version(
        &paths.mod_list_ini_path,
        &paths.user_zomboid_dir,
        &backup_file,
    )
}

#[tauri::command(async)]
fn bisect_state_cmd(paths: StudioPaths) -> Option<bisect::BisectSession> {
    bisect::load(&paths.user_zomboid_dir)
}

/// Starts halving the list. The mods switched on now are the suspects; the list is replaced by
/// the first trial and kept in the session to be put back at the end.
/// What this PC already suspects is tried first: mods its sessions went wrong with far more often
/// than without (the brain's suspects), and mods with an error that repeats (what it learned).
#[tauri::command(async)]
fn bisect_start_cmd(
    paths: StudioPaths,
    mods: Vec<bisect::BisectMod>,
    flaky: Option<bool>,
    target: Option<String>,
) -> Result<bisect::BisectSession, String> {
    let mut priors: std::collections::BTreeMap<String, f64> = std::collections::BTreeMap::new();
    for s in rules::brain::suspects_for(&paths, "any", None) {
        let w = match s.confidence.as_str() {
            "sure" => 8.0,
            "likely" => 4.0,
            _ => 1.0,
        };
        *priors.entry(s.mod_id).or_insert(1.0) += w;
    }
    if let Some((z, catalog, _)) = rules::brain::context(&paths, Some(vec![])) {
        for issue in rules::learned::current_issues(&z, &catalog) {
            *priors.entry(issue.mod_id).or_insert(1.0) += 3.0;
        }
    }
    let options = bisect::BisectOptions { priors, flaky: flaky.unwrap_or(false), target };
    bisect::start_with(&paths.mod_list_ini_path, &paths.user_zomboid_dir, &mods, &options)
}

/// Did it still happen? Narrows the suspects and switches the next trial on.
#[tauri::command(async)]
fn bisect_answer_cmd(
    paths: StudioPaths,
    still_happens: bool,
) -> Result<bisect::BisectSession, String> {
    bisect::answer(&paths.mod_list_ini_path, &paths.user_zomboid_dir, still_happens)
}

/// Gives up and puts the player's own list back, optionally without one mod.
#[tauri::command(async)]
fn bisect_stop_cmd(paths: StudioPaths, switch_off: Option<String>) -> Result<Vec<String>, String> {
    bisect::stop(
        &paths.mod_list_ini_path,
        &paths.user_zomboid_dir,
        switch_off.as_deref(),
    )
}

#[tauri::command(async)]
fn generate_master_patch_cmd(req: MasterPatchRequest) -> Result<MasterPatchResult, String> {
    generate_master_patch(req)
}

#[tauri::command]
fn pick_folder_cmd(default_path: Option<String>) -> Option<String> {
    let mut dialog = rfd::FileDialog::new();
    if let Some(start) = default_path.as_deref().and_then(picker_start) {
        dialog = dialog.set_directory(start);
    }
    dialog.pick_folder().map(|p| p.to_string_lossy().to_string())
}

/// Where a folder picker opens for a suggested path: the nearest folder of it that exists. Windows
/// opens a picker given a folder that is not there yet in the app's working directory (the
/// portable exe's folder), and "Select folder" there picked that folder instead of the suggestion.
fn picker_start(path: &str) -> Option<std::path::PathBuf> {
    let mut probe = std::path::PathBuf::from(path.trim());
    if !probe.is_absolute() {
        return None;
    }
    while !probe.is_dir() {
        probe = probe.parent()?.to_path_buf();
    }
    Some(probe)
}

#[cfg(test)]
mod picker_start_tests {
    #[test]
    fn a_folder_not_made_yet_opens_its_nearest_existing_parent() {
        let t = std::env::temp_dir().join(format!("pzms_picker_{}", std::process::id()));
        std::fs::create_dir_all(&t).unwrap();
        let wanted = t.join("Zomboid_prerelease").join("deeper");
        assert_eq!(super::picker_start(&wanted.to_string_lossy()), Some(t.clone()));
        assert_eq!(super::picker_start(&t.to_string_lossy()), Some(t.clone()));
        assert_eq!(super::picker_start(""), None, "never the working directory");
        assert_eq!(super::picker_start("Zomboid_prerelease"), None, "a relative path is not a place");
        let _ = std::fs::remove_dir_all(&t);
    }
}

#[tauri::command]
fn pick_save_file_cmd(
    default_name: Option<String>,
    filter_name: Option<String>,
    filter_ext: Option<String>,
) -> Option<String> {
    let mut dialog = rfd::FileDialog::new();
    if let (Some(ref fname), Some(ref fext)) = (filter_name, filter_ext) {
        dialog = dialog.add_filter(fname, &[fext.as_str()]);
    } else {
        dialog = dialog.add_filter("PZ Mod Studio File", &["pzmerge", "pzpack", "json"]);
    }
    if let Some(name) = default_name {
        dialog = dialog.set_file_name(&name);
    }
    dialog.save_file().map(|p| p.to_string_lossy().to_string())
}

/// The player's own background picture: copied into the app's folder, handed back as a data URL.
#[tauri::command(async)]
fn appearance_background_set_cmd(source: String) -> Result<String, String> {
    appearance::set(&source)
}

#[tauri::command(async)]
fn appearance_background_get_cmd() -> Result<Option<String>, String> {
    appearance::get()
}

#[tauri::command]
fn appearance_background_clear_cmd() -> Result<(), String> {
    appearance::clear()
}

/// A module tile's own picture: copied into the media folder's `pictures/modules`.
#[tauri::command(async)]
fn module_tile_set_cmd(id: String, source: String) -> Result<String, String> {
    appearance::tile_set(&id, &source)
}

#[tauri::command(async)]
fn module_tile_get_cmd(id: String) -> Result<Option<String>, String> {
    appearance::tile_get(&id)
}

#[tauri::command]
fn module_tile_clear_cmd(id: String) -> Result<(), String> {
    appearance::tile_clear(&id)
}

#[tauri::command]
fn module_tiles_folder_cmd() -> Result<String, String> {
    appearance::tiles_folder_path()
}

/// A window's or a module screen's own picture (`place`: windows or screens).
#[tauri::command(async)]
fn look_image_set_cmd(place: String, key: String, source: String) -> Result<String, String> {
    appearance::look_set(&place, &key, &source)
}

#[tauri::command(async)]
fn look_image_get_cmd(place: String, key: String) -> Result<Option<String>, String> {
    appearance::look_get(&place, &key)
}

#[tauri::command]
fn look_image_clear_cmd(place: String, key: String) -> Result<(), String> {
    appearance::look_clear(&place, &key)
}

#[tauri::command]
fn look_images_folder_cmd(place: String) -> Result<String, String> {
    appearance::look_folder(&place)
}

/// The media folder: where it is, how big, each kind's folder, the bin, what nothing uses.
/// This Zomboid folder's old group pictures are moved in first.
#[tauri::command(async)]
fn media_info_cmd(paths: Option<StudioPaths>) -> Result<media::MediaInfo, String> {
    let root = media::root()?;
    if let Some(z) = paths.as_ref().and_then(|p| zomboid_dir_of(p).ok()) {
        let _ = media::migrate_groups(&root, &z);
    }
    Ok(media::info(&root))
}

/// What is in one kind's folder (`backgrounds`, `modules`, `screens`, `windows`, `groups`, `sounds`...).
#[tauri::command(async)]
fn media_list_cmd(kind: String) -> Result<Vec<media::MediaFile>, String> {
    media::list(&media::root()?, &kind)
}

#[tauri::command(async)]
fn media_data_url_cmd(kind: String, name: String) -> Result<String, String> {
    media::data_url(&media::root()?, &kind, &name)
}

/// A file the Studio copied in, to the media folder's bin (refused while something uses it).
#[tauri::command(async)]
fn media_remove_cmd(kind: String, name: String) -> Result<(), String> {
    media::remove(&media::root()?, &kind, &name)
}

/// Every file the Studio copied in that nothing uses, to the bin; how many.
#[tauri::command(async)]
fn media_tidy_cmd() -> Result<usize, String> {
    media::tidy(&media::root()?)
}

#[tauri::command(async)]
fn media_bin_cmd() -> Result<Vec<media::BinFile>, String> {
    Ok(media::bin_list(&media::root()?))
}

#[tauri::command(async)]
fn media_restore_cmd(id: String) -> Result<(), String> {
    media::restore(&media::root()?, &id)
}

/// Deletes the media bin's files for good.
#[tauri::command(async)]
fn media_empty_bin_cmd() -> Result<usize, String> {
    media::empty_bin(&media::root()?)
}

/// The Studio folder: where it is (or the usual places), a first start, a move cut short.
#[tauri::command(async)]
fn studio_home_status_cmd(paths: StudioPaths) -> studio_home::app::Status {
    studio_home::app::status(&paths)
}

/// A Zomboid folder that moved: what the Studio adopted, or the parts the player picks from.
#[tauri::command(async)]
fn studio_home_adopt_cmd(paths: StudioPaths) -> studio_home::adopt::Report {
    studio_home::adopt::check(&studio_home::app::zomboid_dirs(&paths))
}

/// The player's pick among the parts a moved Zomboid folder could be.
#[tauri::command(async)]
fn studio_home_adopt_pick_cmd(paths: StudioPaths, zomboid: String, key: String) -> Result<studio_home::adopt::Adoption, String> {
    studio_home::adopt::pick(&studio_home::app::zomboid_dirs(&paths), std::path::Path::new(&zomboid), &key)
}

/// Places offered for the Studio folder, each drive with its free space.
#[tauri::command(async)]
fn studio_home_suggestions_cmd(paths: StudioPaths) -> Vec<studio_home::app::Suggestion> {
    studio_home::app::suggestions(&paths)
}

/// What a move into `chosen` would do (read-only): what moves, sizes, room, what stays.
#[tauri::command(async)]
fn studio_home_plan_cmd(app: tauri::AppHandle, paths: StudioPaths, chosen: String) -> studio_home::moving::Plan {
    studio_home::app::plan_watched(&paths, &chosen, move |tick| {
        let _ = tauri::Emitter::emit(&app, studio_home::measure::MEASURE_EVENT, tick);
    })
}

/// Copies, checks and switches to the Studio folder the player chose; the app then starts again.
#[tauri::command(async)]
fn studio_home_move_cmd(paths: StudioPaths, chosen: String) -> Result<studio_home::moving::Outcome, String> {
    studio_home::app::move_now(&paths, &chosen)
}

/// Undoes a move cut short before it switched (the originals were never touched).
#[tauri::command(async)]
fn studio_home_cancel_cmd() -> Result<u64, String> {
    studio_home::app::cancel()
}

/// "Keep everything where it is" (asked again only from Settings).
#[tauri::command(async)]
fn studio_home_decline_cmd() -> Result<(), String> {
    studio_home::app::decline()?;
    start_learning_in_background();
    Ok(())
}

/// Every place the Studio keeps things, with drive and size.
#[tauri::command(async)]
fn studio_home_places_cmd(paths: StudioPaths) -> Vec<studio_home::app::Place> {
    studio_home::app::places(&paths)
}

#[tauri::command(async)]
fn studio_home_open_cmd(paths: StudioPaths, path: String) -> Result<(), String> {
    studio_home::app::open(&paths, &path)
}

/// Starts the app again (the window's data and every part use the Studio folder from the start).
#[tauri::command]
fn studio_home_restart_cmd(app: tauri::AppHandle) {
    app.restart();
}

#[tauri::command(async)]
fn studio_home_back_status_cmd() -> Option<studio_home::back_app::BackStatus> {
    studio_home::back_app::status()
}

#[tauri::command(async)]
fn studio_home_folder_plan_cmd(paths: StudioPaths, chosen: String) -> studio_home::relocate::BackPlan {
    studio_home::back_app::plan_folder(&paths, &chosen)
}

#[tauri::command(async)]
fn studio_home_folder_move_cmd(paths: StudioPaths, chosen: String) -> Result<studio_home::moving::Journal, String> {
    studio_home::back_app::move_folder(&paths, &chosen)
}

#[tauri::command(async)]
fn studio_home_standard_plan_cmd(paths: StudioPaths) -> studio_home::relocate::BackPlan {
    studio_home::back_app::plan_standard(&paths)
}

#[tauri::command(async)]
fn studio_home_standard_move_cmd(paths: StudioPaths) -> Result<studio_home::moving::Journal, String> {
    studio_home::back_app::to_standard(&paths)
}

#[tauri::command(async)]
fn studio_home_back_undo_cmd(paths: StudioPaths) -> Result<String, String> {
    studio_home::back_app::undo(&paths)
}

#[tauri::command(async)]
fn zomboid_bridge_back_plan_cmd(paths: StudioPaths) -> Result<zomboid_bridge::back::BackPlan, String> {
    zomboid_bridge::app::back_plan(&paths)
}

#[tauri::command(async)]
fn zomboid_bridge_back_cmd(paths: StudioPaths) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::bring_back(&paths)
}

#[tauri::command(async)]
fn zomboid_bridge_status_cmd(paths: StudioPaths) -> zomboid_bridge::app::Status {
    zomboid_bridge::app::status(&paths)
}

#[tauri::command(async)]
fn zomboid_bridge_plan_cmd(paths: StudioPaths, base: String) -> Result<zomboid_bridge::Plan, String> {
    zomboid_bridge::app::plan(&paths, &base)
}

#[tauri::command(async)]
fn zomboid_bridge_move_cmd(paths: StudioPaths, base: String) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::move_now(&paths, &base)
}

#[tauri::command(async)]
fn zomboid_bridge_finish_cmd(paths: StudioPaths) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::finish(&paths)
}

#[tauri::command(async)]
fn zomboid_bridge_undo_cmd(paths: StudioPaths) -> Result<zomboid_bridge::Journal, String> {
    zomboid_bridge::app::undo(&paths)
}

static LEARNING_STARTED: std::sync::Once = std::sync::Once::new();

/// The installed build's code archive and what this PC learns from its logs: they write in the
/// Studio's places, so on a first start they wait for the player's choice.
fn start_learning_in_background() {
    LEARNING_STARTED.call_once(|| {
        game_archive::archive_in_background();
        rules::learned::learn_in_background();
    });
}

#[tauri::command(async)]
fn media_open_folder_cmd(kind: Option<String>) -> Result<(), String> {
    let root = media::root()?;
    let dir = match kind {
        Some(k) => media::kind_dir(&root, &k)?,
        None => root,
    };
    open::that(&dir).map_err(|e| e.to_string())
}

fn media_forbidden(paths: &StudioPaths) -> Vec<(std::path::PathBuf, &'static str)> {
    match zomboid_dir_of(paths) {
        Ok(z) => snapshots::place::forbidden_dirs(paths, &z),
        Err(_) => Vec::new(),
    }
}

/// Where moving the media folder to `chosen` puts it, how much it takes, and why not when refused.
#[tauri::command(async)]
fn media_move_plan_cmd(paths: StudioPaths, chosen: String) -> Result<media::MovePlan, String> {
    Ok(media::plan_move(&media::root()?, std::path::Path::new(&chosen), &media_forbidden(&paths)))
}

/// Moves the media folder: copied, read back, then the old one removed.
#[tauri::command(async)]
fn media_move_cmd(paths: StudioPaths, chosen: String) -> Result<media::MoveOutcome, String> {
    media::move_root(&media::root()?, std::path::Path::new(&chosen), &media_forbidden(&paths))
}

/// The player's own interface sound for `kind`, copied into the media folder's `sounds`.
#[tauri::command(async)]
fn ui_sound_set_cmd(kind: String, source: String) -> Result<String, String> {
    appearance::sound_set(&kind, &source)
}

#[tauri::command(async)]
fn ui_sound_clear_cmd(kind: String) -> Result<(), String> {
    appearance::sound_clear(&kind)
}

#[tauri::command(async)]
fn ui_sounds_cmd() -> Result<Vec<appearance::OwnSound>, String> {
    appearance::sounds()
}

/// A font of the player's for the app's text, copied into the media folder's `fonts`.
#[tauri::command(async)]
fn ui_font_add_cmd(source: String) -> Result<appearance::OwnFont, String> {
    appearance::font_add(&source)
}

#[tauri::command(async)]
fn ui_font_remove_cmd(name: String) -> Result<(), String> {
    appearance::font_remove(&name)
}

#[tauri::command(async)]
fn ui_fonts_cmd() -> Result<Vec<appearance::OwnFont>, String> {
    appearance::fonts()
}

#[tauri::command]
fn pick_open_file_cmd(
    filter_name: Option<String>,
    filter_ext: Option<String>,
) -> Option<String> {
    let mut dialog = rfd::FileDialog::new();
    if let (Some(ref fname), Some(ref fext)) = (filter_name, filter_ext) {
        // "zip,7z": one filter, several extensions.
        let exts: Vec<&str> = fext.split(',').map(str::trim).filter(|e| !e.is_empty()).collect();
        dialog = dialog.add_filter(fname, &exts);
    } else {
        dialog = dialog.add_filter("PZ Mod Studio File", &["pzmerge", "pzpack", "json"]);
    }
    dialog.pick_file().map(|p| p.to_string_lossy().to_string())
}

/// Builds one Markdown file describing an error: what broke, on which build, in which mod, with
/// the code. Meant to be handed to a person or an AI agent that was not at the machine.
#[tauri::command(async)]
fn error_report_cmd(paths: StudioPaths, request: error_report::ErrorReportRequest) -> Result<String, String> {
    error_report::build(&paths, &request)
}

/// Writes that report where the user chose.
#[tauri::command(async)]
fn save_text_file_cmd(path: String, contents: String) -> Result<(), String> {
    // Only a text report: a page that could call this with any name could otherwise drop a
    // .bat or .lnk anywhere the user can write (the Startup folder, say).
    if !has_extension(&path, &["md", "txt"]) {
        return Err("Only .md and .txt files can be saved here.".to_string());
    }
    std::fs::write(&path, contents).map_err(|e| format!("The file could not be saved: {}", e))
}

fn has_extension(path: &str, allowed: &[&str]) -> bool {
    std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| allowed.iter().any(|a| e.eq_ignore_ascii_case(a)))
}

/// Where the Studio's own MCP server sits, so the config the user copies is one that works.
#[tauri::command(async)]
fn mcp_server_path_cmd() -> Result<String, String> {
    // An AppImage runs from a mount that changes every start: the AppImage file itself (with --mcp).
    if let Some(appimage) = std::env::var_os("APPIMAGE").filter(|_| !cfg!(windows)) {
        return Ok(appimage.to_string_lossy().to_string());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let beside = exe.with_file_name(if cfg!(windows) { "pz-mcp-server.exe" } else { "pz-mcp-server" });
    // In a portable copy the console server sits next to the app; falling back to the app itself
    // is still right, because it serves MCP with --mcp.
    Ok(if beside.is_file() { beside } else { exe }.to_string_lossy().to_string())
}

/// Shows a mod's folder in Explorer. The path comes from the UI, so it is checked against the
/// folders the user configured first: this opens mods, not anywhere on the disk.
#[tauri::command(async)]
fn open_mod_folder_cmd(paths: StudioPaths, folder: String) -> Result<(), String> {
    let target = std::fs::canonicalize(&folder).map_err(|_| format!("{} is not there any more.", folder))?;
    let _ = &paths;
    if !inside_studio_folders(&target) {
        return Err("That folder is outside your game and Zomboid folders.".to_string());
    }
    // A file would be opened with its own program, which runs a .bat or .exe.
    if !target.is_dir() {
        return Err(format!("{} is not a folder.", folder));
    }
    open::that(&target).map_err(|e| format!("Windows could not open that folder: {}", e))?;
    Ok(())
}

#[tauri::command(async)]
fn open_package_folder_cmd(user_zomboid_dir: String, package_folder_name: String) -> Result<bool, String> {
    // One plain folder name in the package namespace, under the Zomboid folder the Studio saved:
    // the page cannot point this at another folder, or at a program to open.
    let _ = user_zomboid_dir;
    let clean_pkg_name = patch_generator::to_package_folder(&package_folder_name)?;

    let user_dirs = crate::load_order::mod_info::get_all_user_zomboid_dirs(&vfs::studio_paths().user_zomboid_dir);
    if user_dirs.is_empty() {
        return Err("User Zomboid folder not found.".to_string());
    }

    let pkg_dir = user_dirs[0].join("mods").join(&clean_pkg_name);
    let _ = std::fs::create_dir_all(&pkg_dir);

    open::that(&pkg_dir).map_err(|e| format!("Error opening physical folder: {}", e))?;
    Ok(true)
}

#[tauri::command]
fn open_logs_folder_cmd(user_zomboid_dir: String) -> Result<bool, String> {
    let user_dirs = crate::load_order::mod_info::get_all_user_zomboid_dirs(&user_zomboid_dir);
    let target = if !user_dirs.is_empty() {
        let logs_dir = user_dirs[0].join("Logs");
        if logs_dir.exists() {
            logs_dir
        } else {
            user_dirs[0].clone()
        }
    } else {
        if let Some(home) = dirs_next::home_dir() {
            let p = home.join("Zomboid").join("Logs");
            if p.exists() { p } else { home.join("Zomboid") }
        } else {
            return Err("Zomboid folder not found.".to_string());
        }
    };

    open::that(&target).map_err(|e| format!("Error opening logs folder: {}", e))?;
    Ok(true)
}

#[tauri::command(async)]
fn list_available_log_files_cmd(user_zomboid_dir: String) -> Vec<sandbox::LogFileInfo> {
    sandbox::list_available_log_files(&user_zomboid_dir)
}

#[tauri::command(async)]
fn read_log_file_cmd(file_path: String, max_lines: Option<usize>) -> Result<Vec<String>, String> {
    if !has_extension(&file_path, &["txt", "log"]) {
        return Err("Only .txt and .log files are read as logs.".to_string());
    }
    sandbox::read_log_file(&file_path, max_lines)
}

#[tauri::command]
fn open_external_url_cmd(url: String) -> Result<(), String> {
    let url = validate_external_url(&url)?;
    open::that(url).map_err(|e| format!("Failed to open URL in browser: {}", e))
}

/// Only plain http(s) links are opened. URLs come from mod.info `url=` lines, which mod
/// authors control, so anything else (file:, ms-settings:, shell metacharacters...) is refused.
fn validate_external_url(url: &str) -> Result<&str, String> {
    let url = url.trim();
    let lower = url.to_ascii_lowercase();
    let has_web_scheme = lower.starts_with("https://") || lower.starts_with("http://");
    let has_control_chars = url.chars().any(|c| c.is_control() || c == '"');
    if !has_web_scheme || has_control_chars || url.len() > 2048 {
        return Err(format!("Refusing to open non-web URL: {}", url));
    }
    Ok(url)
}

#[tauri::command(async)]
fn clean_master_patch_cmd(req: MasterPatchRequest) -> Result<bool, String> {
    patch_generator::clean_master_patch(req)
}

/// One more file into a package, published in place: what it held stays, packaged stays packaged.
#[tauri::command(async)]
fn publish_file_into_package_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    package_folder_name: String,
    relative_path: String,
    content: String,
) -> Result<MasterPatchResult, String> {
    patch_generator::refuse_package_change_while_game_runs()?;
    patch_generator::publish_file_into_package(
        &user_zomboid_dir,
        &mod_list_ini_path,
        &package_folder_name,
        &relative_path,
        &content,
    )
}

#[tauri::command(async)]
fn get_master_patch_status_cmd(user_zomboid_dir: String, mod_list_ini_path: String, package_folder_name: Option<String>) -> patch_generator::MasterPatchStatusInfo {
    patch_generator::get_master_patch_status(&user_zomboid_dir, &mod_list_ini_path, package_folder_name)
}

#[tauri::command(async)]
fn list_merged_packages_cmd(user_zomboid_dir: String, mod_list_ini_path: String) -> Vec<patch_generator::MergedPackageInfo> {
    patch_generator::list_merged_packages(&user_zomboid_dir, &mod_list_ini_path)
}

#[tauri::command]
fn create_merged_package_cmd(user_zomboid_dir: String, mod_list_ini_path: String, name: String, description: Option<String>) -> Result<patch_generator::MergedPackageInfo, String> {
    patch_generator::create_merged_package(&user_zomboid_dir, &mod_list_ini_path, &name, description.as_deref())
}

#[tauri::command]
fn rename_merged_package_cmd(user_zomboid_dir: String, mod_list_ini_path: String, old_folder: String, new_name: String, description: Option<String>) -> Result<patch_generator::MergedPackageInfo, String> {
    patch_generator::rename_merged_package(&user_zomboid_dir, &mod_list_ini_path, &old_folder, &new_name, description.as_deref())
}

#[tauri::command(async)]
fn delete_merged_package_cmd(user_zomboid_dir: String, mod_list_ini_path: String, folder_name: String) -> Result<patch_generator::PackageDeleted, String> {
    patch_generator::delete_merged_package(&user_zomboid_dir, &mod_list_ini_path, &folder_name)
}

#[tauri::command]
fn save_draft_resolution_cmd(
    user_zomboid_dir: String,
    package_folder_name: String,
    relative_path: String,
    resolved_content: String,
    status: String,
) -> Result<bool, String> {
    patch_generator::save_draft_resolution(
        &user_zomboid_dir,
        &package_folder_name,
        &relative_path,
        &resolved_content,
        &status,
    )
}

#[tauri::command]
fn clear_draft_resolutions_cmd(
    user_zomboid_dir: String,
    package_folder_name: String,
) -> Result<bool, String> {
    patch_generator::clear_draft_resolutions(&user_zomboid_dir, &package_folder_name)
}

#[tauri::command(async)]
fn export_merged_package_cmd(
    user_zomboid_dir: String,
    package_folder_name: String,
    target_file_path: String,
) -> Result<bool, String> {
    patch_generator::export_merged_package(&user_zomboid_dir, &package_folder_name, &target_file_path)
}

#[tauri::command(async)]
fn import_merged_package_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    source_file_path: String,
) -> Result<patch_generator::MergedPackageInfo, String> {
    patch_generator::import_merged_package(&user_zomboid_dir, &mod_list_ini_path, &source_file_path)
}

#[tauri::command(async)]
fn toggle_package_in_modlist_cmd(
    user_zomboid_dir: String,
    mod_list_ini_path: String,
    folder_name: String,
    enabled: bool,
) -> Result<bool, String> {
    patch_generator::toggle_package_in_modlist(&user_zomboid_dir, &mod_list_ini_path, &folder_name, enabled)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use tauri::Manager;
    // The Studio folder, before the window: its window data, a first start, a move to tidy.
    studio_home::app::at_start();
    zomboid_bridge::app::at_start();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // Every long copy tells the window how far it is.
            let jobs_handle = app.handle().clone();
            jobs::set_emitter(move |job| {
                let _ = tauri::Emitter::emit(&jobs_handle, jobs::JOB_EVENT, job);
            });
            // What a previous "Update now" renamed aside.
            self_update::remove_old_copies();
            // A panic anywhere is logged with where it happened, and the window is told.
            let handle = app.handle().clone();
            diagnostics::install_panic_hook(move |text| {
                let _ = tauri::Emitter::emit(&handle, diagnostics::PANIC_EVENT, text);
            });
            diagnostics::log("INFO", &format!("PZ Mod Studio {} started", env!("CARGO_PKG_VERSION")));
            // The installed build's Lua and scripts, kept once per build (for what a game update changes),
            // and what this PC learns from its own sessions; on a first start, once the player chose
            // where the Studio keeps things.
            if !studio_home::app::waiting_for_choice() {
                start_learning_in_background();
            }
            // The game's news and its branches' builds: a new pre-release, a new stable, the game updated.
            game_news::watch_in_background();
            // A switch of profiles' saves cut short (the PC went off) is finished first.
            if let Some(z) = crate::load_order::mod_info::get_existing_user_zomboid_dirs(&crate::vfs::studio_paths().user_zomboid_dir).into_iter().next() {
                if let Err(e) = profile_saves::recover(&z) {
                    diagnostics::log("WARN", &format!("Could not finish moving profiles' saves: {}", e));
                }
                // A multiplayer test's account left in a game's folder (the game never connected).
                let z2 = z.clone();
                std::thread::spawn(move || server_manager::mp_test::forget_logins_left(&z2));
            }
            // What changes on disk while the game runs (its own folder, Zomboid, ZombieBuddy's).
            integrity::watch_in_background();
            // The installed version of every used Workshop mod, kept before Steam replaces it.
            snapshots::watch_in_background();
            // Follow console.txt from the start: the game is often launched from Steam.
            sandbox::watch_console_log(app.handle().clone());
            // The Studio server's and player 2's logs make cards too, marked with their log.
            sandbox::watch_other_logs(app.handle().clone());
            // What the game's Mods screen changes comes back to the active profile.
            studio_link::watch_mod_list(app.handle().clone());
            // The hosted server's news to its Discord channel, when the player set one.
            discord::watch();
            discord_commands::watch();
            // Scheduled, mod-update and asked restarts of the Studio's server, and its crash restarts.
            server_manager::restarts::watch();
            // The window opens where and how it was left (it starts hidden so it does not jump).
            if let Some(window) = app.get_webview_window("main").filter(|w| !ui_recording::show_in_background(w)) {
                window_prefs::restore(&window);
                let _ = window.show();
                window_prefs::restore_state(&window);
            }
            if window_prefs::prefs().close_to_tray {
                window_prefs::ensure_tray(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            let Some(webview) = window.app_handle().get_webview_window(window.label()) else { return };
            match event {
                tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => window_prefs::remember(&webview),
                tauri::WindowEvent::CloseRequested { api, .. } => window_prefs::on_close_requested(&webview, api),
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            ui_recording::save_ui_recording_cmd,
            jobs_list_cmd,
            jobs_cancel_cmd,
            jobs_hide_cmd,
            jobs_open_cmd,
            studio_copies_cmd,
            studio_copies_remove_cmd,
            studio_copies_put_back_cmd,
            studio_copies_open_cmd,
            keep_mod_versions_cmd,
            profile_snapshot_save_cmd,
            profile_snapshot_list_cmd,
            profile_snapshot_read_cmd,
            profile_snapshot_delete_cmd,
            profile_snapshot_info_cmd,
            profile_snapshot_clear_cmd,
            resources_cmd,
            mp_test_open_second_dir_cmd,
            game_archive_cmd,
            game_news_cmd,
            get_auto_paths,
            set_and_validate_paths,
            scan_conflicts_cmd,
            validate_lua_syntax_cmd,
            three_way_merge_lua_cmd,
            read_mod_list_ini_cmd,
            write_mod_list_ini_cmd,
            scan_all_installed_mods_cmd,
            take_forgotten_mods_cmd,
            get_mod_health_cmd,
            health_inputs_cmd,
            zb_exclusions_cmd,
            auto_merge_conflicts_cmd,
            sort_load_order_cmd,
            list_load_rules_cmd,
            community_index_cmd,
            dismiss_index_issue_cmd,
            learned_summary_cmd,
            brain_overview_cmd,
            brain_mod_history_cmd,
            brain_prelaunch_cmd,
            brain_note_fix_cmd,
            brain_changes_since_cmd,
            brain_suspects_cmd,
            brain_doubts_cmd,
            brain_marks_cmd,
            write_link_doctor_cmd,
            brain_period_cmd,
            app_docs_search_cmd,
            set_studio_note_cmd,
            doctor_tool_cmd,
            mcp_tool_list_cmd,
            restore_index_issues_cmd,
            app_update_status_cmd,
            self_update_cmd,
            server_player_action_cmd,
            set_app_update_check_cmd,
            dismiss_app_update_cmd,
            add_load_rule_cmd,
            remove_load_rule_cmd,
            make_compatible_copy_cmd,
            apply_shared_fixes_cmd,
            remove_compatible_copy_cmd,
            remove_local_mod_cmd,
            compat_author_suggestion_cmd,
            zb_watermark_cmd,
            adopt_workshop_copy_cmd,
            mp_test_status_cmd,
            mp_test_prepare_cmd,
            who_holds_cmd,
            mp_test_start_cmd,
            mp_test_stop_cmd,
            mp_test_open_cmd,
            mp_test_player2_log_cmd,
            mp_test_second_check_cmd,
            mp_test_second_plan_cmd,
            mp_test_open_place_cmd,
            mp_test_restart_cmd,
            recopy_workshop_cmd,
            keep_mod_version_cmd,
            list_kept_versions_cmd,
            mark_profile_played_cmd,
            mod_error_stats_cmd,
            write_link_health_cmd,
            write_link_mods_cmd,
            link_status_cmd,
            saves_overview_cmd,
            map_cells_cmd,
            mod_meta_cmd,
            set_mods_hidden_cmd,
            set_mod_group_hidden_cmd,
            set_mod_note_cmd,
            set_in_mod_group_cmd,
            rename_mod_group_cmd,
            delete_mod_group_cmd,
            set_mod_group_image_cmd,
            clear_mod_group_image_cmd,
            mod_group_image_cmd,
            set_mod_group_color_cmd,
            set_mod_group_note_cmd,
            link_screen_choice_cmd,
            set_link_screen_choice_cmd,
            window_prefs_cmd,
            set_window_prefs_cmd,
            public_servers_cmd,
            stop_server_search_cmd,
            server_rules_cmd,
            saved_servers_cmd,
            save_server_cmd,
            forget_server_cmd,
            set_server_made_profile_cmd,
            join_server_cmd,
            map_images_cmd,
            map_image_bytes_cmd,
            diagnostics_report_cmd,
            log_from_window_cmd,
            open_studio_log_folder_cmd,
            whats_new_cmd,
            save_session_diffs_cmd,
            save_missing_mods_cmd,
            save_missing_maps_cmd,
            save_add_maps_cmd,
            save_profile_mods_cmd,
            save_add_profile_mods_cmd,
            save_inside_cmd,
            scan_mod_security_cmd,
            java_patches_mod_cmd,
            error_history_cmd,
            package_file_states_cmd,
            set_launch_save_cmd,
            disk_report_cmd,
            disk_recycle_cmd,
            cleanup_info_cmd,
            cleanup_clear_cache_cmd,
            cleanup_remove_second_cmd,
            java_agents_plan_cmd,
            backup_save_cmd,
            save_names_cmd,
            remove_save_cmd,
            rename_save_cmd,
            delete_lost_backups_cmd,
            restore_removed_save_cmd,
            delete_removed_saves_cmd,
            restore_save_backup_cmd,
            delete_save_backup_cmd,
            set_save_backup_kept_cmd,
            open_backups_folder_cmd,
            mod_load_times_cmd,
            profiler_status_cmd,
            game_live_cmd,
            performance::vanilla::performance_view_cmd,
            performance::vanilla::performance_vanilla_plan_cmd,
            performance::vanilla::performance_vanilla_start_cmd,
            smooth_frames_cmd,
            boot_history_cmd,
            game_memory_cmd,
            set_game_memory_cmd,
            profiler_set_cmd,
            mod_lists_cmd,
            validate_mod_cmd,
            api_lint_mod_cmd,
            workshop_uploads_cmd,
            workshop_upload_save_meta_cmd,
            workshop_upload_prepare_cmd,
            workshop_upload_preview_cmd,
            workshop_upload_remove_cmd,
            workshop_publish_cmd,
            translation_drafts_status_cmd,
            write_translation_drafts_cmd,
            open_in_editor_cmd,
            game_status_cmd,
            server_settings_schema_cmd,
            server_settings_values_cmd,
            server_settings_write_cmd,
            create_mod_cmd,
            map_tools_cmd,
            mp_check_mod_cmd,
            mp_check_mods_cmd,
            mp_declared_cmd,
            launch_map_tool_cmd,
            changed_lua_files_cmd,
            dev_watch_start_cmd,
            discord_view_cmd,
            game_bot_cmd,
            save_game_bot_cmd,
            mod_changelog_cmd,
            changelog_mark_read_cmd,
            discord_save_cmd,
            discord_test_cmd,
            discord_commands_status_cmd,
            dev_watch_stop_cmd,
            dev_reload_all_cmd,
            create_mod_list_cmd,
            rename_mod_list_cmd,
            delete_mod_list_cmd,
            add_to_mod_list_cmd,
            remove_from_mod_list_cmd,
            sync_game_favourites_cmd,
            restore_kept_version_cmd,
            delete_kept_version_cmd,
            back_to_workshop_version_cmd,
            kept_versions_summary_cmd,
            kept_versions_estimate_cmd,
            set_kept_versions_settings_cmd,
            set_kept_versions_folder_cmd,
            kept_versions_round_cmd,
            nexus_search_cmd,
            nexus_categories_cmd,
            nexus_mod_details_cmd,
            workshop_item_details_cmd,
            workshop_comments_cmd,
            workshop_requirements_cmd,
            install_mods_cmd,
            workshop_details_cmd,
            workshop_lookup_cmd,
            steam_key_status_cmd,
            set_steam_key_cmd,
            delete_steam_key_cmd,
            translate_texts_cmd,
            deepl_key_status_cmd,
            set_deepl_key_cmd,
            delete_deepl_key_cmd,
            translation_cache_info_cmd,
            clear_translation_cache_cmd,
            workshop_search_cmd,
            read_mod_image_cmd,
            workshop_subscribe_cmd,
            steam_client_ready_cmd,
            steam_downloads_cmd,
            downloads_view_cmd,
            downloads_next_cmd,
            downloads_hide_cmd,
            launch_sandbox_cmd,
            script_conflicts_cmd,
            resolve_failed_requires_cmd,
            mod_files_cmd,
            mod_files_requiring_cmd,
            active_mods_files_requiring_cmd,
            remove_file_from_package_cmd,
            mod_file_to_patch_cmd,
            sandbox_presets_cmd,
            write_sandbox_preset_cmd,
            resolve_url_install_cmd,
            install_from_url_cmd,
            polyfill_sections_cmd,
            shim_patches_cmd,
            set_shim_patch_cmd,
            mod_list_history_cmd,
            restore_mod_list_version_cmd,
            bisect_state_cmd,
            bisect_start_cmd,
            bisect_answer_cmd,
            bisect_stop_cmd,
            generate_master_patch_cmd,
            clean_master_patch_cmd,
            publish_file_into_package_cmd,
            get_master_patch_status_cmd,
            list_merged_packages_cmd,
            create_merged_package_cmd,
            rename_merged_package_cmd,
            delete_merged_package_cmd,
            toggle_package_in_modlist_cmd,
            save_draft_resolution_cmd,
            clear_draft_resolutions_cmd,
            export_merged_package_cmd,
            import_merged_package_cmd,
            open_package_folder_cmd,
            open_mod_folder_cmd,
            mcp_server_path_cmd,
            error_report_cmd,
            save_text_file_cmd,
            open_logs_folder_cmd,
            list_available_log_files_cmd,
            read_log_file_cmd,
            pick_folder_cmd,
            pick_save_file_cmd,
            pick_open_file_cmd,
            appearance_background_set_cmd,
            appearance_background_get_cmd,
            appearance_background_clear_cmd,
            module_tile_set_cmd,
            module_tile_get_cmd,
            module_tile_clear_cmd,
            module_tiles_folder_cmd,
            look_image_set_cmd,
            look_image_get_cmd,
            look_image_clear_cmd,
            look_images_folder_cmd,
            media_info_cmd,
            media_list_cmd,
            media_data_url_cmd,
            media_remove_cmd,
            media_tidy_cmd,
            media_bin_cmd,
            media_restore_cmd,
            media_empty_bin_cmd,
            media_open_folder_cmd,
            studio_home_status_cmd,
            studio_home_adopt_cmd,
            studio_home_adopt_pick_cmd,
            studio_home_suggestions_cmd,
            studio_home_plan_cmd,
            studio_home_move_cmd,
            studio_home_cancel_cmd,
            studio_home_decline_cmd,
            studio_home_places_cmd,
            studio_home_open_cmd,
            studio_home_restart_cmd,
            studio_home_back_status_cmd,
            studio_home_folder_plan_cmd,
            studio_home_folder_move_cmd,
            studio_home_standard_plan_cmd,
            studio_home_standard_move_cmd,
            studio_home_back_undo_cmd,
            zomboid_bridge_back_plan_cmd,
            zomboid_bridge_back_cmd,
            zomboid_bridge_status_cmd,
            zomboid_bridge_plan_cmd,
            zomboid_bridge_move_cmd,
            zomboid_bridge_finish_cmd,
            zomboid_bridge_undo_cmd,
            media_move_plan_cmd,
            media_move_cmd,
            ui_sound_set_cmd,
            ui_sound_clear_cmd,
            ui_sounds_cmd,
            ui_font_add_cmd,
            ui_font_remove_cmd,
            ui_fonts_cmd,
            open_external_url_cmd,
            export_preset_file,
            import_preset_file,
            check_missing_preset_mods,
            list_server_configs,
            sync_client_to_server,
            check_server_mods,
            copy_workshop_mods_for_server,
            copy_zombiebuddy_to_dedicated_cmd,
            create_new_server_config,
            delete_server_config,
            launch_dedicated_server,
            stop_dedicated_server,
            get_dedicated_server_status,
            get_dedicated_server_logs,
            save_server_log_snapshot,
            get_connected_players,
            send_server_command,
            get_server_quick_settings,
            save_server_quick_settings,
            game_builds::commands::game_builds_view_cmd,
            doctor_memory::commands::doctor_feedback_list_cmd,
            doctor_memory::commands::doctor_feedback_answer_cmd,
            doctor_memory::commands::doctor_followup_cmd,
            doctor_memory::commands::doctor_followup_shown_cmd,
            doctor_memory::commands::doctor_diary_cmd,
            doctor_memory::commands::doctor_diary_edit_cmd,
            doctor_memory::commands::doctor_away_cmd,
            doctor_memory::commands::doctor_checks_cmd,
            doctor_memory::commands::doctor_check_add_cmd,
            doctor_memory::commands::doctor_check_recheck_cmd,
            doctor_memory::commands::doctor_check_answer_cmd,
            update_cycle::commands::update_cycle_view_cmd,
            update_cycle::commands::update_cycle_readiness_cmd,
            update_cycle::commands::update_cycle_keep_plan_cmd,
            update_cycle::commands::update_cycle_doctor_cmd,
            update_cycle::commands::update_cycle_cleanup_cmd,
            update_cycle::commands::update_cycle_remove_data_folder_cmd,
            update_cycle::commands::update_cycle_mark_cmd,
            game_builds::commands::game_builds_freeze_plan_cmd,
            game_builds::commands::game_builds_freeze_start_cmd,
            game_builds::commands::game_builds_freeze_progress_cmd,
            game_builds::commands::game_builds_freeze_cancel_cmd,
            game_builds::commands::game_builds_check_cmd,
            game_builds::commands::game_builds_remove_cmd,
            game_builds::commands::game_builds_data_plan_cmd,
            game_builds::commands::preview_saves_cmd,
            backup_preferences_cmd,
            game_builds::commands::game_builds_data_create_cmd,
            game_builds::commands::game_builds_readiness_cmd,
            game_builds::commands::game_builds_launch_cmd,
            game_builds::commands::game_builds_launch_check_cmd,
            game_builds::commands::game_builds_open_steam_cmd,
            game_builds::commands::game_builds_steamcmd_open_cmd,
            game_builds::commands::game_builds_steamcmd_download_cmd,
            game_builds::commands::steam_branches_cmd,
            game_builds::commands::game_builds_judged_cmd,
            game_builds::commands::game_builds_set_judged_cmd,
            game_builds::commands::game_builds_prerelease_log_cmd,
            server_manager::dedicated::dedicated_server_view,
            server_manager::dedicated::dedicated_server_set,
            server_manager::dedicated::dedicated_server_install,
            server_manager::dedicated::dedicated_server_cancel,
            server_manager::restarts::server_restarts_view,
            server_manager::restarts::server_schedule_save,
            server_manager::restarts::server_restart_request,
            list_instances,
            create_instance,
            activate_instance,
            delete_instance,
            update_instance,
            set_own_saves,
            profile_saves_cmd,
            profile_left_shared_cmd,
            save_master_load_order,
            instance_manager::set_profile_members
        ])
        // A dedicated server outlives this window on purpose: people close the Studio and keep
        // playing. Stopping it is the Servers tab's button, where the user means it.

        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_helpers_answer_is_found_among_steams_chatter() {
        let output = "Setting breakpad minidump AppID = 108600\nSteamInternal_SetMinidumpSteamID: ...\nPZMS-STEAM:{\"done\":[\"7\"]}\n";
        assert_eq!(super::steam_answer(output).as_deref(), Some("{\"done\":[\"7\"]}"));
        assert_eq!(super::steam_answer("only steam noise\n"), None);
    }

    use super::validate_external_url;

    #[test]
    fn only_web_urls_are_opened() {
        assert!(validate_external_url("https://steamcommunity.com/sharedfiles/filedetails/?id=1&b=2").is_ok());
        assert!(validate_external_url(" HTTP://example.com ").is_ok());
        for bad in ["steam://url/CommunityFilePage/2699828474", "steam://run/108600", "ftp://x&calc", "file:///C:/Windows/System32/calc.exe", "calc.exe", "ms-settings:", "https://x\"&calc", "https://x\r\ncalc"] {
            assert!(validate_external_url(bad).is_err(), "accepted {:?}", bad);
        }
    }
}

#[cfg(test)]
mod fixture_dump {
    /// Writes what the app's main commands answer on this machine to PZMS_DUMP (JSON), for
    /// screenshots with the real data. Read-only. PZMS_ZOMBOID_DIR, PZMS_DUMP.
    #[test]
    #[ignore]
    fn dump_the_main_commands() {
        let (Ok(_), Ok(out)) = (std::env::var("PZMS_ZOMBOID_DIR"), std::env::var("PZMS_DUMP")) else { return };
        let paths = crate::vfs::auto_detect_paths();
        let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
        let dump = serde_json::json!({
            "paths": paths,
            "scan_all_installed_mods_cmd": super::scan_installed_watched(paths.clone(), |_| {}),
            "get_mod_health_cmd": super::get_mod_health_cmd(paths.clone(), active.clone(), None),
            "scan_conflicts_cmd": super::scan_conflicts_cmd(paths.clone(), None),
            "scan_conflicts_for_package": super::scan_conflicts_cmd(paths.clone(), Some("Z_PZModStudio_MergedPatch".to_string())),
            "list_merged_packages_cmd": super::list_merged_packages_cmd(paths.user_zomboid_dir.clone(), paths.mod_list_ini_path.clone()),
            "mod_error_stats_cmd": super::mod_error_stats_cmd(paths.clone()),
            "mod_load_times_cmd": super::mod_load_times_cmd(paths.clone()),
            "polyfill_sections_cmd": super::polyfill_sections_cmd(),
            "shim_patches_cmd": super::shim_patches_cmd(paths.user_zomboid_dir.clone()),
            "community_index_cmd": super::community_index_cmd(paths.clone()),
            "list_instances": crate::instance_manager::list_instances(paths.user_zomboid_dir.clone()).unwrap_or_default(),
            "mod_lists_cmd": super::mod_lists_cmd(paths.user_zomboid_dir.clone()),
        });
        std::fs::write(out, serde_json::to_string(&dump).unwrap()).unwrap();
    }

    /// One page of the public Workshop browse, mods and collections, for the Browse screenshots.
    #[test]
    #[ignore]
    fn dump_a_workshop_page() {
        let Ok(out) = std::env::var("PZMS_DUMP_WS") else { return };
        let mods: crate::workshop::BrowseQuery = serde_json::from_value(serde_json::json!({"perPage": 12, "sort": "trending", "build": "42", "days": 7, "collections": false, "page": 1})).unwrap();
        let colls: crate::workshop::BrowseQuery = serde_json::from_value(serde_json::json!({"perPage": 8, "sort": "trending", "days": 7, "collections": true, "page": 1})).unwrap();
        let dump = serde_json::json!({
            "mods": super::workshop_search_cmd(mods, None).ok(),
            "collections": super::workshop_search_cmd(colls, None).ok(),
        });
        std::fs::write(out, serde_json::to_string(&dump).unwrap()).unwrap();
    }}
