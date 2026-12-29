use crate::instance_manager::{self, unsubscribed};
use crate::steam_client::helper::{steam_helper, steam_subscribe_limit, STEAM_LIST_LIMIT};
use crate::vfs::{self, StudioPaths};
use crate::{diagnostics, downloads, load_order, mod_install, nexus, origins, sandbox, secrets, steam_client, steam_downloads, translate, workshop};

#[tauri::command]
pub fn nexus_search_cmd(
    query: Option<String>,
    category: Option<String>,
    sort: nexus::NexusSort,
    offset: u64,
    count: u64,
) -> Result<nexus::NexusSearchResult, String> {
    nexus::search_mods(query.as_deref(), category.as_deref(), sort, offset, count)
}

#[tauri::command]
pub fn nexus_categories_cmd() -> Result<Vec<nexus::NexusCategory>, String> {
    nexus::categories()
}

#[tauri::command]
pub fn nexus_mod_details_cmd(mod_id: u64) -> Result<nexus::NexusModDetails, String> {
    nexus::mod_details(mod_id)
}

#[tauri::command]
pub fn workshop_item_details_cmd(id: String) -> Result<workshop::WorkshopItemDetails, String> {
    workshop::item_details(&id)
}

#[tauri::command]
pub fn workshop_comments_cmd(id: String, start: u32, count: u32) -> Result<workshop::WorkshopComments, String> {
    workshop::comments(&id, start, count)
}

#[tauri::command]
pub fn workshop_requirements_cmd(ids: Vec<String>) -> Result<workshop::RequiredChain, String> {
    workshop::required_chain(&ids)
}

#[tauri::command]
pub fn workshop_details_cmd(ids: Vec<String>) -> Result<Vec<workshop::WorkshopItem>, String> {
    workshop::get_details(&ids)
}

#[tauri::command]
pub fn workshop_lookup_cmd(input: String) -> Result<workshop::WorkshopLookup, String> {
    workshop::lookup(&input)
}

#[tauri::command]
pub fn steam_key_status_cmd() -> Result<bool, String> {
    Ok(secrets::get(secrets::STEAM_WEB_API_KEY)?.is_some())
}

#[tauri::command]
pub fn set_steam_key_cmd(key: String) -> Result<(), String> {
    let key = key.trim();
    if key.len() != 32 || !key.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("A Steam Web API key is 32 characters, 0-9 and A-F.".to_string());
    }
    workshop::search(key, None, workshop::WorkshopSort::Trending, None, None, 1, 1)?;
    secrets::set(secrets::STEAM_WEB_API_KEY, key)
}

#[tauri::command]
pub fn delete_steam_key_cmd() -> Result<(), String> {
    secrets::delete(secrets::STEAM_WEB_API_KEY)
}

#[tauri::command]
pub fn translate_texts_cmd(texts: Vec<String>, target: String) -> Result<translate::Translation, String> {
    translate::translate_texts(&vfs::studio_paths().user_zomboid_dir, &texts, &target)
}

#[tauri::command]
pub fn deepl_key_status_cmd() -> Result<bool, String> {
    Ok(secrets::get(translate::DEEPL_KEY)?.is_some())
}

#[tauri::command]
pub fn set_deepl_key_cmd(key: String) -> Result<(), String> {
    translate::save_deepl_key(&key)
}

#[tauri::command]
pub fn delete_deepl_key_cmd() -> Result<(), String> {
    secrets::delete(translate::DEEPL_KEY)
}

#[tauri::command]
pub fn translation_cache_info_cmd() -> translate::CacheInfo {
    translate::cache_info(&vfs::studio_paths().user_zomboid_dir)
}

#[tauri::command]
pub fn clear_translation_cache_cmd() -> Result<usize, String> {
    translate::clear_cache(&vfs::studio_paths().user_zomboid_dir)
}

#[tauri::command]
pub fn workshop_search_cmd(query: workshop::BrowseQuery, via_steam: Option<bool>) -> Result<workshop::WorkshopSearchResult, String> {
    if !steam_client::web_only() && via_steam.unwrap_or(false) && !query.collections && sandbox::find_running_pz_pid().is_none() {
        let install = vfs::studio_paths().pz_install_dir;
        if !install.is_empty() {
            match steam_client::search_workshop(&install, &query) {
                Ok(found) => return Ok(found),
                Err(e) => diagnostics::log("WARN", &format!("Workshop search through Steam failed, the web page is used: {}", e)),
            }
        }
    }
    let key = if !query.collections && query.days.unwrap_or(7) == 7 {
        secrets::get(secrets::STEAM_WEB_API_KEY).ok().flatten()
    } else {
        None
    };
    match key {
        Some(key) => workshop::search(
            &key,
            query.text.as_deref(),
            query.sort.unwrap_or(workshop::WorkshopSort::Trending),
            query.build.as_deref(),
            query.category.as_deref(),
            query.page,
            if query.per_page == 0 { 30 } else { query.per_page.clamp(1, 30) },
        ),
        _ => workshop::search_public(&query),
    }
}

#[tauri::command]
pub fn workshop_subscribe_cmd(
    paths: StudioPaths,
    ids: Vec<String>,
    subscribe: bool,
    origin: Option<downloads::Origin>,
    required_by: Option<std::collections::HashMap<String, Vec<String>>>,
) -> Result<steam_client::SubscribeOutcome, String> {
    if steam_client::web_only() { return Err("rights.webOnly".into()); }
    let flag = if subscribe { "--steam-subscribe" } else { "--steam-unsubscribe" };
    let output = steam_helper(flag, &vfs::trusted_install_dir(), &ids, steam_subscribe_limit(ids.len()))?;
    let outcome: steam_client::SubscribeOutcome =
        serde_json::from_str(&output).map_err(|e| format!("Unexpected answer from the Steam helper: {}", e))?;
    if subscribe {
        unsubscribed::note_subscribed(&paths, &outcome.done);
        if let Some(origin) = origin.as_ref() {
            downloads::note_queued(&paths.user_zomboid_dir, &paths.workshop_dir, &outcome.done, &outcome.failed, origin, &required_by.unwrap_or_default());
        }
    } else if !outcome.done.is_empty() {
        downloads::note_removed(&paths.user_zomboid_dir, &outcome.done);
        unsubscribed::note_unsubscribed(&paths, &outcome.done);
        unsubscribed::clean_up_unsubscribed(&paths);
        let mods = load_order::mod_info::scan_all_installed_mods(&paths);
        instance_manager::forget_missing::forget_missing_mods(&paths, &mods);
    }
    Ok(outcome)
}

#[tauri::command]
pub fn steam_client_ready_cmd(paths: StudioPaths) -> Result<bool, String> {
    let _ = paths;
    Ok(steam_client::is_ready(&vfs::trusted_install_dir()))
}

#[tauri::command]
pub fn steam_downloads_cmd(paths: StudioPaths) -> steam_downloads::SteamDownloads {
    steam_downloads::status(&paths.workshop_dir)
}

#[tauri::command]
pub fn downloads_view_cmd(paths: StudioPaths) -> downloads::DownloadsView {
    downloads::view(&paths.user_zomboid_dir, &paths.workshop_dir)
}

#[tauri::command]
pub fn downloads_next_cmd(paths: StudioPaths, ids: Vec<String>) -> Result<Vec<String>, String> {
    if steam_client::web_only() { return Err("rights.webOnly".into()); }
    let output = steam_helper("--steam-download-next", &vfs::trusted_install_dir(), &ids, STEAM_LIST_LIMIT)?;
    let taken: Vec<String> = serde_json::from_str(&output).map_err(|e| format!("Unexpected answer from the Steam helper: {}", e))?;
    downloads::note_next(&paths.user_zomboid_dir, &taken);
    Ok(taken)
}

#[tauri::command]
pub fn downloads_hide_cmd(paths: StudioPaths, ids: Option<Vec<String>>) -> Result<(), String> {
    downloads::hide(&paths.user_zomboid_dir, &paths.workshop_dir, ids.as_deref())
}

#[tauri::command]
pub fn install_mods_cmd(
    source: String,
    paths: StudioPaths,
    replace_existing: bool,
    origin: Option<origins::ModOrigin>,
) -> Result<mod_install::InstallResult, String> {
    mod_install::install_mods(&source, &paths.user_zomboid_dir, &paths.workshop_dir, replace_existing, origin)
}

#[tauri::command]
pub fn resolve_url_install_cmd(url: String) -> Result<mod_install::from_url::UrlInstallPlan, String> {
    mod_install::from_url::resolve(&url)
}

#[tauri::command]
pub fn install_from_url_cmd(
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
