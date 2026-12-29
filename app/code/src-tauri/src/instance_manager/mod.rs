pub mod doctor_plan;
pub mod independent;
pub mod commands;
pub mod forget_missing;
pub mod unsubscribed;

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::fs;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppInstance {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub created_at: String,
    pub is_active: bool,
    pub active_mod_ids: Vec<String>,
    pub load_order: Vec<String>,
    /// The game build this profile was last played on from the Studio ("42.21"), if ever.
    /// Saves do not cross builds, so a profile played on one build is worth a word when the
    /// installed game is another.
    #[serde(default)]
    pub last_played_build: Option<String>,
    /// The major build this profile is meant for ("41", "42"), set by hand for a profile not yet
    /// played; None means "whatever it was last played on".
    #[serde(default)]
    pub target_build: Option<String>,
    /// The mods that belong to the profile, on or off; every other installed mod is outside it
    /// and neither the Mod List nor the game's Mods screen shows it. None for a profile from
    /// before this existed: its mods are the ones it has on.
    #[serde(default)]
    pub members: Option<Vec<String>>,
    /// The memory (MB) the game gets with this profile on (`-Xmx`); None: whatever was chosen last.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub game_memory_mb: Option<u64>,
    /// An isolated profile ("Isolate this profile"; the name is from when it was saves only): its
    /// single-player saves, game options and mod settings are its own, put in place when it is
    /// switched on and put away when another is (profile_saves). The mods themselves are shared.
    /// Written only when true: a profile file from before this field reads and writes back the same.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub own_saves: bool,
}

impl AppInstance {
    /// The profile's mods, on or off, in its load order (mods it has but cannot place go last).
    pub fn member_ids(&self) -> Vec<String> {
        let mut set: Vec<String> = self.members.clone().unwrap_or_else(|| self.active_mod_ids.clone());
        for id in &self.active_mod_ids {
            if !set.contains(id) {
                set.push(id.clone());
            }
        }
        let mut out: Vec<String> = self.load_order.iter().filter(|id| set.contains(id)).cloned().collect();
        for id in set {
            if !out.contains(&id) {
                out.push(id);
            }
        }
        out
    }

    /// The Studio Link mod is on in every profile and belongs to it.
    fn with_link(&mut self) {
        let link = crate::studio_link::LINK_MOD_ID.to_string();
        if !self.active_mod_ids.contains(&link) {
            self.active_mod_ids.push(link.clone());
        }
        let mut members = self.members.clone().unwrap_or_else(|| self.active_mod_ids.clone());
        if !members.contains(&link) {
            members.push(link);
        }
        self.members = Some(members);
    }

    /// The major build the profile is for: the one set by hand, else the one it was last played on.
    pub fn build_major(&self) -> Option<String> {
        self.target_build
            .clone()
            .or_else(|| self.last_played_build.as_ref().map(|b| b.split('.').next().unwrap_or(b).to_string()))
    }
}

/// What the game needs for the active profile: the Link mod installed, the file it reads, and
/// the Java agents of the profile's mods (Zombie Buddy) in or out of the game's launch file.
fn apply_link(z_dir: &std::path::Path, instance: &AppInstance) {
    if let Err(e) = crate::studio_link::install_link_mod(z_dir) {
        crate::diagnostics::error(format!("[StudioLink] {}", e));
    }
    // The Agent comes with the Link for everyone, switched off: a profile turns it on.
    if let Err(e) = crate::claude_agent::ensure_installed(z_dir) {
        crate::diagnostics::error(format!("[ClaudeAgent] {}", e));
    }
    // Groups are each profile's own: the game shows this one's.
    crate::mod_meta::refresh_link_copy(z_dir);
    // What the other profiles hold, so the game can tell a mod that is in no profile at all.
    let mut others: Vec<String> = Vec::new();
    if let Ok(entries) = fs::read_dir(z_dir.studio("PZModStudio_Instances")) {
        for path in entries.flatten().map(|e| e.path()) {
            if path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            if let Some(other) = read_instance(&path).filter(|p| p.id != instance.id) {
                for id in other.member_ids() {
                    if !others.contains(&id) {
                        others.push(id);
                    }
                }
            }
        }
    }
    if let Err(e) = crate::studio_link::write_link_file(z_dir, &instance.id, &instance.name, &instance.member_ids(), &others) {
        crate::diagnostics::error(format!("[StudioLink] {}", e));
    }
    // Tests run on throwaway folders and must never edit the real game's launch file.
    let install = if cfg!(test) { String::new() } else { crate::vfs::studio_paths().pz_install_dir };
    if !install.is_empty() {
        if let Err(e) = crate::studio_link::sync_java_agents_when_free(std::path::Path::new(&install), z_dir, &instance.active_mod_ids) {
            crate::diagnostics::error(format!("[StudioLink] {}", e));
        }
        // The profile's memory; while the game runs, its next start from the Studio sets it.
        if instance.is_active && crate::sandbox::find_running_pz_pid().is_none() {
            crate::game_memory::reapply_for_launch(std::path::Path::new(&install), z_dir);
        }
    }
}

/// Held by every read-change-write of the profile files, the master list and the game's list
/// done here: the window, the default.txt watcher, the Link's requests and a server join all
/// write them, and two at once would lose one change (or mix two profiles' saves). Taken once, at
/// the outer call: the functions below that take it never call one another while holding it.
static PROFILE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

const PROFILE_LOCK_PATIENCE: std::time::Duration = std::time::Duration::from_secs(20);

pub(crate) struct ProfilesHeld {
    _across_processes: crate::file_lock::Held,
    _in_process: std::sync::MutexGuard<'static, ()>,
}

pub(crate) fn lock_profiles(z_dir: &std::path::Path) -> Result<ProfilesHeld, String> {
    let in_process = PROFILE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let across = crate::file_lock::hold_in(z_dir, "profiles.lock", PROFILE_LOCK_PATIENCE)?;
    Ok(ProfilesHeld { _across_processes: across, _in_process: in_process })
}

fn lock_profiles_of(user_zomboid_dir: &str) -> Result<ProfilesHeld, String> {
    lock_profiles(&crate::zomboid_folder::resolve(user_zomboid_dir)?)
}

/// What a write of the active list says while a search for the guilty mod runs: the game's list
/// is the hunt's trial until it ends.
pub const LIST_HELD_BY_HUNT: &str = "A search for the guilty mod is running: the mod list stays as the search set it until you stop the search.";
/// What a profile switch says while a search for the guilty mod runs.
pub const SWITCH_HELD_BY_HUNT: &str = "A search for the guilty mod is running: stop the search before switching profile.";

/// A search for the guilty mod is going on in this Zomboid folder.
fn hunt_running(z_dir: &std::path::Path) -> bool {
    crate::bisect::running(z_dir).is_some()
}

/// A profile of that id exists in this Zomboid folder.
pub fn profile_exists(user_zomboid_dir: &str, instance_id: &str) -> bool {
    get_instances_dir(user_zomboid_dir).and_then(|dir| instance_file_path(&dir, instance_id)).is_ok_and(|p| p.is_file())
}

fn read_instance(path: &std::path::Path) -> Option<AppInstance> {
    fs::read_to_string(path).ok().and_then(|c| serde_json::from_str::<AppInstance>(&c).ok())
}

fn write_instance(path: &std::path::Path, instance: &AppInstance) -> Result<(), String> {
    let json = serde_json::to_string_pretty(instance).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(path, json).map_err(|e| e.to_string())
}

/// The active profile and its file, if there is one. Should two be marked active (a switch cut
/// short), the one the master list names wins, not whichever the folder lists first.
fn find_active(dir: &std::path::Path) -> Option<(std::path::PathBuf, AppInstance)> {
    let named = crate::studio_home::zomboid_of(dir, "PZModStudio_Instances")
        .and_then(|z| fs::read_to_string(z.studio("PZModStudio_MasterLoadOrder.json")).ok())
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v["active_profile_id"].as_str().map(str::to_string));
    if let Some(path) = named.and_then(|id| instance_file_path(dir, &id).ok()) {
        if let Some(inst) = read_instance(&path).filter(|i| i.is_active) {
            return Some((path, inst));
        }
    }
    fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find_map(|path| {
        if path.extension().and_then(|s| s.to_str()) != Some("json") {
            return None;
        }
        read_instance(&path).filter(|i| i.is_active).map(|i| (path, i))
    })
}

/// The Studio's saved list (`PZModStudio_MasterLoadOrder.json`), written from the active profile:
/// a copy of it, never its own source.
fn write_master(z_dir: &std::path::Path, inst: &AppInstance) {
    let master = serde_json::json!({
        "load_order": inst.load_order,
        "active_mod_ids": inst.active_mod_ids,
        "active_profile_id": inst.id,
        "active_profile_name": inst.name
    });
    let _ = crate::load_order::ini_parser::atomic_write(z_dir.studio("PZModStudio_MasterLoadOrder.json"), serde_json::to_string_pretty(&master).unwrap_or_default());
}

/// The one writer of the active list once the active profile changed: the game's `default.txt`
/// (unless the game itself just wrote it), the Studio's saved list and the Link's files, all from
/// the profile, so none of them is left saying a mod is on that the profile took out. Called
/// with the profile lock held.
fn write_list(z_dir: &std::path::Path, inst: &AppInstance, game_list: bool) -> Result<(), String> {
    if game_list {
        let _ = fs::create_dir_all(z_dir.join("mods"));
        crate::load_order::ini_parser::write_mod_list_ini(&z_dir.join("ModListData.ini").to_string_lossy(), &inst.active_mod_ids)?;
    }
    write_master(z_dir, inst);
    apply_link(z_dir, inst);
    Ok(())
}

/// A write of the game's list made outside the Mod List (a package switched on or taken out, the
/// profiler first, mods forgotten): `default.txt`, then the active profile and the saved list
/// take it at once, as they do when the game writes it, instead of at the next scan. During a
/// search for the guilty mod only `default.txt` is written: the profile keeps the player's list.
pub fn write_game_list(mod_list_ini_path: &str, active_mods: &[String]) -> Result<(), String> {
    let (_, z_dir) = crate::load_order::ini_parser::list_in_chosen_folder(mod_list_ini_path)?;
    let _held = lock_profiles(&z_dir)?;
    crate::load_order::ini_parser::write_mod_list_ini(mod_list_ini_path, active_mods)?;
    let written = crate::load_order::ini_parser::parse_default_txt(&z_dir.join("mods").join("default.txt"));
    take_mod_list_held(&z_dir, &written).map(|_| ())
}

/// The game wrote `default.txt` (its Mods screen was accepted): the active profile takes the
/// mods it switched on and their order, and every mod switched on becomes one of its mods.
/// Returns the profile when it changed; None when it already matched (the Studio's own write).
/// While a search for the guilty mod runs, default.txt is its trial, not the player's list: the
/// profile does not take it.
pub fn take_mod_list_from_game(z_dir: &std::path::Path, game_active: &[String]) -> Result<Option<AppInstance>, String> {
    let _held = lock_profiles(z_dir)?;
    take_mod_list_held(z_dir, game_active)
}

pub fn take_mod_list_if_current(z_dir: &std::path::Path, game_active: &[String], current: impl FnOnce() -> Option<Vec<String>>) -> Result<Option<AppInstance>, String> {
    let _held = lock_profiles(z_dir)?;
    if current().as_deref() != Some(game_active) {
        return Ok(None);
    }
    take_mod_list_held(z_dir, game_active)
}

fn take_mod_list_held(z_dir: &std::path::Path, game_active: &[String]) -> Result<Option<AppInstance>, String> {
    if hunt_running(z_dir) {
        return Ok(None);
    }
    let dir = z_dir.studio("PZModStudio_Instances");
    let Some((path, mut inst)) = find_active(&dir) else { return Ok(None) };
    if inst.active_mod_ids == game_active {
        return Ok(None);
    }
    inst.load_order = crate::studio_link::merge_game_order(&inst.load_order, game_active);
    inst.active_mod_ids = game_active.to_vec();
    let mut members = inst.member_ids();
    for id in game_active {
        if !members.contains(id) {
            members.push(id.clone());
        }
    }
    inst.members = Some(members);
    write_instance(&path, &inst)?;
    // The Studio's saved order follows, so the Mod List opens the way the game left it.
    write_list(z_dir, &inst, false)?;
    Ok(Some(inst))
}

/// Mods the game asked to add to the active profile (the Link mod's "add the new ones"): they
/// join it switched off, at the end of its order. Returns the profile when it changed.
pub fn add_members_to_active(z_dir: &std::path::Path, ids: &[String]) -> Result<Option<AppInstance>, String> {
    let _held = lock_profiles(z_dir)?;
    let dir = z_dir.studio("PZModStudio_Instances");
    let Some((path, mut inst)) = find_active(&dir) else { return Ok(None) };
    let mut members = inst.member_ids();
    let mut changed = false;
    for id in ids {
        if !members.contains(id) {
            members.push(id.clone());
            changed = true;
        }
        if !inst.load_order.contains(id) {
            inst.load_order.push(id.clone());
        }
    }
    if !changed {
        return Ok(None);
    }
    inst.members = Some(members);
    write_instance(&path, &inst)?;
    write_list(z_dir, &inst, false)?;
    Ok(Some(inst))
}

/// Mods a save uses that the active profile lacks, added to it switched on (the Link's "Add to
/// profile" on a save with mods outside the profile): members, load order and the active list,
/// and the game's list written as on a profile switch, so the profile now matches the save.
pub fn add_members_to_active_on(z_dir: &std::path::Path, ids: &[String]) -> Result<Option<AppInstance>, String> {
    let _held = lock_profiles(z_dir)?;
    if hunt_running(z_dir) {
        return Err(LIST_HELD_BY_HUNT.to_string());
    }
    let dir = z_dir.studio("PZModStudio_Instances");
    let Some((path, mut inst)) = find_active(&dir) else { return Ok(None) };
    let mut members = inst.member_ids();
    let mut changed = false;
    for id in ids {
        if !members.contains(id) {
            members.push(id.clone());
            changed = true;
        }
        if !inst.load_order.contains(id) {
            inst.load_order.push(id.clone());
            changed = true;
        }
        if !inst.active_mod_ids.contains(id) {
            inst.active_mod_ids.push(id.clone());
            changed = true;
        }
    }
    if !changed {
        return Ok(None);
    }
    inst.members = Some(members);
    // The game's list first, as a profile switch does: if it cannot be written, the profile stays as it was.
    let _ = std::fs::create_dir_all(z_dir.join("mods"));
    crate::load_order::ini_parser::write_mod_list_ini(&z_dir.join("ModListData.ini").to_string_lossy(), &inst.active_mod_ids)?;
    write_instance(&path, &inst)?;
    write_list(z_dir, &inst, false)?;
    Ok(Some(inst))
}

/// The profile a server was joined with becomes what the server loaded: those mods in it and on,
/// in the server's order and first in the load order (the ones the game had the player download
/// too); any other mod it holds stays in it, off, as the server does not load it. `also_off`
/// joins it switched off: the other mods of the Workshop items the server had downloaded, so they
/// are in a profile. `keep_on` stay on when they were: mods that run only on the player's side
/// (ZombieBuddy and its client-only Java mods), which the server does not list and does not need.
/// None when it already was so.
pub fn take_server_mods(user_zomboid_dir: &str, instance_id: &str, server_mods: &[String], also_off: &[String], keep_on: &[String]) -> Result<Option<AppInstance>, String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(user_zomboid_dir)?;
    let path = instance_file_path(&dir, instance_id)?;
    let Some(mut inst) = read_instance(&path) else { return Ok(None) };
    if inst.is_active && crate::studio_home::zomboid_of(&dir, "PZModStudio_Instances").is_some_and(|z| hunt_running(&z)) {
        return Err(LIST_HELD_BY_HUNT.to_string());
    }
    let mut active: Vec<String> = Vec::new();
    for id in server_mods.iter().map(|id| id.trim().trim_start_matches('\\').to_string()).filter(|id| !id.is_empty()) {
        if !active.contains(&id) {
            active.push(id);
        }
    }
    for id in keep_on {
        if inst.active_mod_ids.contains(id) && !active.contains(id) {
            active.push(id.clone());
        }
    }
    let mut members = inst.members.clone().unwrap_or_else(|| inst.active_mod_ids.clone());
    for id in active.iter().chain(also_off) {
        if !members.contains(id) {
            members.push(id.clone());
        }
    }
    let mut order = active.clone();
    for id in &inst.load_order {
        if !order.contains(id) {
            order.push(id.clone());
        }
    }
    let before = (inst.active_mod_ids.clone(), inst.members.clone(), inst.load_order.clone());
    inst.active_mod_ids = active;
    inst.members = Some(members);
    inst.load_order = order;
    inst.with_link();
    if (inst.active_mod_ids.clone(), inst.members.clone(), inst.load_order.clone()) == before {
        return Ok(None);
    }
    write_instance(&path, &inst)?;
    if inst.is_active {
        if let Ok(z_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) {
            write_list(&z_dir, &inst, true)?;
        }
    }
    Ok(Some(inst))
}

/// Sets which mods belong to a profile. A mod taken out of it is switched off too.
#[tauri::command]
pub fn set_profile_members(user_zomboid_dir: String, instance_id: String, members: Vec<String>) -> Result<AppInstance, String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let path = instance_file_path(&dir, &instance_id)?;
    let mut inst = read_instance(&path).ok_or_else(|| "Selected profile does not exist.".to_string())?;
    if inst.is_active && crate::studio_home::zomboid_of(&dir, "PZModStudio_Instances").is_some_and(|z| hunt_running(&z)) {
        return Err(LIST_HELD_BY_HUNT.to_string());
    }
    let mut members = members;
    let link = crate::studio_link::LINK_MOD_ID.to_string();
    if !members.contains(&link) {
        members.push(link);
    }
    inst.active_mod_ids.retain(|id| members.contains(id));
    for id in &members {
        if !inst.load_order.contains(id) {
            inst.load_order.push(id.clone());
        }
    }
    inst.members = Some(members);
    write_instance(&path, &inst)?;
    if inst.is_active {
        if let Ok(z_dir) = crate::zomboid_folder::resolve(&user_zomboid_dir) {
            write_list(&z_dir, &inst, true)?;
        }
    }
    Ok(inst)
}

/// Path of a profile's JSON file. Profile IDs come from the UI and are joined onto a folder
/// path, so anything other than a plain identifier is refused.
fn instance_file_path(dir: &std::path::Path, instance_id: &str) -> Result<std::path::PathBuf, String> {
    let valid = !instance_id.is_empty()
        && instance_id.len() <= 64
        && instance_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    if !valid {
        return Err(format!("Invalid profile id: '{}'", instance_id));
    }
    Ok(dir.join(format!("{}.json", instance_id)))
}

/// Keeps `mb` as the active profile's game memory. Returns the profile's name, or None when no
/// profile is active.
pub fn set_active_memory(z_dir: &std::path::Path, mb: u64) -> Result<Option<String>, String> {
    let _held = lock_profiles(z_dir)?;
    let Some((path, mut instance)) = find_active(&z_dir.studio("PZModStudio_Instances")) else { return Ok(None) };
    instance.game_memory_mb = Some(mb);
    write_instance(&path, &instance)?;
    Ok(Some(instance.name))
}

/// The active profile's game memory and name, if one is active.
pub fn active_memory(z_dir: &std::path::Path) -> Option<(Option<u64>, String)> {
    find_active(&z_dir.studio("PZModStudio_Instances")).map(|(_, i)| (i.game_memory_mb, i.name))
}

/// The active profile's id, name and the mods it has on, in its load order.
pub fn active_profile_on(z_dir: &std::path::Path) -> Option<(String, String, Vec<String>)> {
    find_active(&z_dir.studio("PZModStudio_Instances")).map(|(_, i)| (i.id, i.name, i.active_mod_ids))
}

/// The active profile's id and name, if one is active.
pub fn active_profile(user_zomboid_dir: &str) -> Option<(String, String)> {
    find_active(&get_instances_dir(user_zomboid_dir).ok()?).map(|(_, i)| (i.id, i.name))
}

fn get_instances_dir(user_zomboid_dir: &str) -> Result<std::path::PathBuf, String> {
    Ok(crate::zomboid_folder::resolve(user_zomboid_dir)?.studio("PZModStudio_Instances"))
}

#[tauri::command]
pub fn list_instances(user_zomboid_dir: String) -> Result<Vec<AppInstance>, String> {
    let Ok(dir) = get_instances_dir(&user_zomboid_dir) else { return Ok(Vec::new()) };
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let mut instances = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json") {
                if let Ok(content) = fs::read_to_string(&path) {
                    if let Ok(inst) = serde_json::from_str::<AppInstance>(&content) {
                        instances.push(inst);
                    }
                }
            }
        }
    }

    instances.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(instances)
}

fn next_profile_id(dir: &std::path::Path, mut stamp: u128) -> Result<String, String> {
    loop {
        let id = format!("inst_{}", stamp);
        match fs::symlink_metadata(dir.join(format!("{}.json", id))) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(id),
            Err(e) => return Err(e.to_string()),
            Ok(_) => stamp = stamp.checked_add(1).ok_or("Profile ID unavailable")?,
        }
    }
}

#[test]
fn profile_ids_skip_occupied_milliseconds() {
    let dir = std::env::temp_dir().join(format!("pzms-id-check-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    for stamp in [100, 101] {
        fs::write(dir.join(format!("inst_{}.json", stamp)), "existing").unwrap();
    }
    assert_eq!(next_profile_id(&dir, 100).unwrap(), "inst_102");
    fs::remove_dir_all(dir).unwrap();
}

#[tauri::command]
pub fn create_instance(
    user_zomboid_dir: String,
    name: String,
    description: Option<String>,
    active_mod_ids: Vec<String>,
    load_order: Vec<String>,
) -> Result<AppInstance, String> {
    create_with_packages(user_zomboid_dir, name, description, active_mod_ids, load_order, |_| Ok(()))
}

pub(crate) fn create_with_packages(
    user_zomboid_dir: String, name: String, description: Option<String>,
    active_mod_ids: Vec<String>, load_order: Vec<String>,
    prepare: impl FnOnce(&AppInstance) -> Result<(), String>,
) -> Result<AppInstance, String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let clean_name = name.trim();
    if clean_name.is_empty() {
        return Err("Instance name cannot be empty.".to_string());
    }

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let timestamp = now.as_secs();
    let id = next_profile_id(&dir, now.as_millis())?;
    let created_at = format!("{}", timestamp);

    // A new profile holds the mods it starts with switched on, and the Studio Link mod.
    let active_count = active_mod_ids.len();
    let mut instance = AppInstance {
        id: id.clone(),
        name: clean_name.to_string(),
        description,
        created_at,
        is_active: false,
        members: Some(active_mod_ids.clone()),
        active_mod_ids,
        load_order,
        last_played_build: None,
        target_build: None,
        game_memory_mb: Some(independent::memory(active_count)),
        own_saves: true,
    };
    instance.with_link();

    let file_path = dir.join(format!("{}.json", id));
    let json = serde_json::to_string_pretty(&instance).map_err(|e| e.to_string())?;
    let z = crate::zomboid_folder::resolve(&user_zomboid_dir)?;
    crate::profile_saves::transfer::empty(&z, &instance.id)?;
    prepare(&instance)?;
    crate::load_order::ini_parser::atomic_write(&file_path, json).map_err(|e| e.to_string())?;

    Ok(instance)
}

#[tauri::command]
pub fn activate_instance(user_zomboid_dir: String, instance_id: String) -> Result<(), String> {
    // One switch at a time: two at once would both move saves in and out.
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let instance_file = instance_file_path(&dir, &instance_id)?;
    if !instance_file.exists() {
        return Err("Selected instance does not exist.".to_string());
    }

    let content = fs::read_to_string(&instance_file).map_err(|e| e.to_string())?;
    let mut target_instance: AppInstance = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    target_instance.is_active = true;
    target_instance.with_link();

    let z_dir = crate::zomboid_folder::resolve(&user_zomboid_dir)?;
    // A search for the guilty mod owns the game's list until it ends; only the profile it started
    // on may be switched on again (to answer or stop it).
    if let Some(hunt) = crate::bisect::running(&z_dir) {
        if hunt.profile_id.as_deref() != Some(instance_id.as_str()) {
            return Err(SWITCH_HELD_BY_HUNT.to_string());
        }
    }
    // 0. Its saves in place (own, or the shared ones): refused while the game runs, before anything.
    if target_instance.own_saves {
        let mods = z_dir.join("mods");
        fs::create_dir_all(&mods).map_err(|e| e.to_string())?;
        let marker = mods.join("reset-mods-42_00.txt");
        if !marker.is_file() {
            fs::File::create_new(marker).map_err(|e| e.to_string())?;
        }
    }
    let saves_before = crate::profile_saves::state(&z_dir).current;
    let moved = crate::profile_saves::switch_to(&z_dir, &crate::profile_saves::set_of(target_instance.own_saves, &target_instance.id))?;

    // 1. The game's list: if it cannot be written, the saves go back and nothing has switched; the
    // profile still marked active is the one whose mods and saves are in place.
    let _ = fs::create_dir_all(z_dir.join("mods"));
    if let Err(e) = crate::load_order::ini_parser::write_mod_list_ini(
        &z_dir.join("ModListData.ini").to_string_lossy(),
        &target_instance.active_mod_ids,
    ) {
        let back = if moved { crate::profile_saves::switch_to(&z_dir, &saves_before).err() } else { None };
        return Err(match back {
            None => format!("The game's mod list (mods/default.txt) could not be written, so the profile was not switched and its saves stayed as they were: {}. Close what may hold the file (the game, an antivirus scan, OneDrive) and switch again.", e),
            Some(b) => format!("The game's mod list (mods/default.txt) could not be written ({}), and the saves could not be put back ({}). Switch to this profile again once the file is free: that finishes the move.", e, b),
        });
    }

    // 2. The target marked active first, then the others cleared: a switch cut short leaves two
    // marked (find_active then takes the one the master names), never none.
    crate::load_order::ini_parser::atomic_write(&instance_file, serde_json::to_string_pretty(&target_instance).unwrap_or_default())
        .map_err(|e| e.to_string())?;
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json") {
                if let Ok(c) = fs::read_to_string(&path) {
                    if let Ok(mut inst) = serde_json::from_str::<AppInstance>(&c) {
                        // Only the files whose mark changes: the others stay byte for byte.
                        if inst.is_active != (inst.id == instance_id) {
                            inst.is_active = inst.id == instance_id;
                            let _ = crate::load_order::ini_parser::atomic_write(&path, serde_json::to_string_pretty(&inst).unwrap_or_default());
                        }
                    }
                }
            }
        }
    }

    {
        // 3. PZModStudio_MasterLoadOrder.json and the Link (default.txt was step 1).
        write_list(&z_dir, &target_instance, false)?;
    }

    Ok(())
}

#[tauri::command]
pub fn save_master_load_order(
    user_zomboid_dir: String,
    load_order: Vec<String>,
    active_mod_ids: Vec<String>,
    forget: Option<Vec<String>>,
) -> Result<(), String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    save_master_load_order_held(user_zomboid_dir, load_order, active_mod_ids, forget)
}

/// save_master_load_order with the profile lock already held.
fn save_master_load_order_held(
    user_zomboid_dir: String,
    load_order: Vec<String>,
    active_mod_ids: Vec<String>,
    forget: Option<Vec<String>>,
) -> Result<(), String> {
    // Not-installed mods the player took out of the list on purpose: the profile lets them go.
    let forget: std::collections::HashSet<String> = forget.unwrap_or_default().into_iter().collect();
    let z_dir = crate::zomboid_folder::resolve(&user_zomboid_dir)?;
    // The game's list is the hunt's trial until it ends, and the profile keeps the player's own.
    if hunt_running(&z_dir) {
        return Err(LIST_HELD_BY_HUNT.to_string());
    }

    // With a profile active, the Studio Link mod stays on whatever the list says.
    let dir = get_instances_dir(&user_zomboid_dir)?;
    // A Studio package (Z_PZModStudio_*) with no folder any more was deleted or renamed: the
    // profile does not keep it (no screen could show it, so no one could take it out), and an id
    // is in the list once.
    let gone_package = |id: &str| id.starts_with("Z_PZModStudio_") && !z_dir.join("mods").join(id).is_dir();
    let mut seen_ids = std::collections::HashSet::new();
    let mut active_mod_ids: Vec<String> = active_mod_ids.into_iter().filter(|id| !gone_package(id) && seen_ids.insert(id.clone())).collect();
    let link = crate::studio_link::LINK_MOD_ID.to_string();
    if find_active(&dir).is_some() && !active_mod_ids.contains(&link) {
        active_mod_ids.push(link);
    }

    // 1. The active profile first, so that when default.txt changes it already matches and the
    // watcher does not take the Studio's own write for one made in the game.
    let mut active_named: Option<(String, String)> = None;
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json") {
                if let Ok(c) = fs::read_to_string(&path) {
                    if let Ok(mut inst) = serde_json::from_str::<AppInstance>(&c) {
                        if inst.is_active {
                            // `load_order` only holds what is installed right now. Anything the
                            // profile knew about and cannot see — a mod temporarily
                            // unsubscribed, or one the machine never had — is kept, otherwise
                            // the profile quietly forgets it and can never be taken elsewhere.
                            let installed: std::collections::HashSet<&String> = load_order.iter().collect();
                            let remembered: Vec<String> = inst
                                .load_order
                                .iter()
                                .filter(|id| !installed.contains(id) && !forget.contains(*id) && !gone_package(id))
                                .cloned()
                                .collect();
                            let still_wanted: Vec<String> = inst
                                .active_mod_ids
                                .iter()
                                .filter(|id| !installed.contains(id) && !forget.contains(*id) && !gone_package(id) && !active_mod_ids.contains(id))
                                .cloned()
                                .collect();

                            inst.load_order = load_order.clone();
                            inst.load_order.extend(remembered);
                            inst.active_mod_ids = active_mod_ids.clone();
                            inst.active_mod_ids.extend(still_wanted);
                            let mut once = std::collections::HashSet::new();
                            inst.active_mod_ids.retain(|id| once.insert(id.clone()));
                            let mut once = std::collections::HashSet::new();
                            inst.load_order.retain(|id| once.insert(id.clone()));
                            // A mod switched on is one of the profile's mods from then on.
                            let mut members = inst.member_ids();
                            members.retain(|id| !forget.contains(id) && !gone_package(id));
                            for id in &inst.active_mod_ids {
                                if !members.contains(id) {
                                    members.push(id.clone());
                                }
                            }
                            inst.members = Some(members);
                            let _ = crate::load_order::ini_parser::atomic_write(&path, serde_json::to_string_pretty(&inst).unwrap_or_default());
                            apply_link(&z_dir, &inst);
                            active_named = Some((inst.id.clone(), inst.name.clone()));
                        }
                    }
                }
            }
        }
    }

    // 2. mods/default.txt, the list the game reads
    crate::load_order::ini_parser::write_mod_list_ini(
        &z_dir.join("ModListData.ini").to_string_lossy(),
        &active_mod_ids,
    )?;

    // 3. Write PZModStudio_MasterLoadOrder.json
    let master_order_path = z_dir.studio("PZModStudio_MasterLoadOrder.json");
    let mut master_json = serde_json::json!({
        "load_order": load_order,
        "active_mod_ids": active_mod_ids
    });
    // Which profile it is, kept: find_active goes by it.
    if let Some((id, name)) = active_named {
        master_json["active_profile_id"] = serde_json::json!(id);
        master_json["active_profile_name"] = serde_json::json!(name);
    }
    let _ = crate::load_order::ini_parser::atomic_write(master_order_path, serde_json::to_string_pretty(&master_json).unwrap_or_default());

    Ok(())
}

#[tauri::command]
pub fn delete_instance(user_zomboid_dir: String, instance_id: String) -> Result<(), String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let instance_file = instance_file_path(&dir, &instance_id)?;
    if !instance_file.exists() {
        return Ok(());
    }
    let stored = read_instance(&instance_file);
    let was_active = stored.as_ref().is_some_and(|i| i.is_active);
    // Isolated: its saves become shared ones first and its settings go to the backups: deleting a
    // profile never loses a world or a setting.
    if stored.as_ref().is_some_and(|i| i.own_saves) {
        if let Some(z) = crate::studio_home::zomboid_of(&dir, "PZModStudio_Instances") {
            crate::profile_saves::give_back(&z, &instance_id)?;
        }
    }
    // Kept in the backups, not gone: a profile is a whole mod list put together by hand.
    let backups = crate::studio_home::zomboid_of(&dir, "PZModStudio_Instances").map(|z| z.studio("PZModStudio_Backups/profiles"));
    let kept = backups.as_ref().is_some_and(|b| {
        let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
        fs::create_dir_all(b).is_ok()
            && fs::rename(&instance_file, b.join(format!("{}.{}.json", instance_id, stamp))).is_ok()
    });
    if !kept {
        fs::remove_file(&instance_file).map_err(|e| e.to_string())?;
    }
    if was_active {
        // Without a profile the game's Mods screen and saves are no longer held to its mods.
        if let Some(z_dir) = crate::studio_home::zomboid_of(&dir, "PZModStudio_Instances") {
            let _ = fs::remove_file(z_dir.join("Lua").join(crate::studio_link::LINK_FILE));
        }
    }
    Ok(())
}

#[tauri::command]
pub fn update_instance(
    user_zomboid_dir: String,
    instance: AppInstance,
) -> Result<AppInstance, String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let instance_file = instance_file_path(&dir, &instance.id)?;
    if !instance_file.exists() {
        return Err("The instance to update does not exist.".to_string());
    }
    if let Some(b) = instance.target_build.as_deref() {
        if b.len() != 2 || !b.chars().all(|c| c.is_ascii_digit()) {
            return Err(format!("A target build is a major build like 41 or 42, not \"{}\".", b));
        }
    }

    // The screen's copy may be older than the game memory set since: kept unless it says another.
    let mut instance = instance;
    let stored = read_instance(&instance_file);
    if instance.game_memory_mb.is_none() {
        instance.game_memory_mb = stored.as_ref().and_then(|s| s.game_memory_mb);
    }
    // Isolation changes only with set_own_saves (worlds and settings are moved then).
    instance.own_saves = stored.as_ref().is_some_and(|s| s.own_saves);
    let json = serde_json::to_string_pretty(&instance).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(&instance_file, json).map_err(|e| e.to_string())?;

    // If updating active instance, also sync master load order
    if instance.is_active {
        let _ = save_master_load_order_held(user_zomboid_dir, instance.load_order.clone(), instance.active_mod_ids.clone(), None);
    }

    Ok(instance)
}


/// A profile is isolated (`bring`: shared worlds that go with it; it starts with a copy of the
/// options and mod settings in place) or stops being so (its worlds become shared, its settings
/// are kept in the backups).
#[tauri::command]
pub fn set_own_saves(user_zomboid_dir: String, instance_id: String, own: bool, bring: Vec<String>) -> Result<AppInstance, String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let instance_file = instance_file_path(&dir, &instance_id)?;
    let mut instance = read_instance(&instance_file).ok_or_else(|| "The profile does not exist.".to_string())?;
    let z = crate::studio_home::zomboid_of(&dir, "PZModStudio_Instances").ok_or_else(|| "Zomboid folder not found".to_string())?.to_path_buf();
    if own == instance.own_saves {
        return Ok(instance);
    }
    if own {
        if instance.id != instance_id { return Err("profile".into()); }
        crate::profile_saves::transfer::backup(&z, &instance.id, &instance_file)?;
        crate::profile_saves::take_own(&z, &instance.id, instance.is_active, &bring)?;
        instance.game_memory_mb = instance.game_memory_mb.or_else(|| crate::game_memory::read_last_chosen(&z)).or_else(|| Some(independent::memory(instance.active_mod_ids.len())));
    } else {
        crate::profile_saves::give_back(&z, &instance.id)?;
    }
    instance.own_saves = own;
    crate::load_order::ini_parser::atomic_write(&instance_file, serde_json::to_string_pretty(&instance).unwrap_or_default()).map_err(|e| e.to_string())?;
    Ok(instance)
}

/// Notes the build a profile was just played on: the one in Zomboid/version.txt now.
pub fn mark_instance_played(user_zomboid_dir: String, instance_id: String) -> Result<Option<String>, String> {
    let _held = lock_profiles_of(&user_zomboid_dir)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let instance_file = instance_file_path(&dir, &instance_id)?;
    let text = fs::read_to_string(&instance_file).map_err(|e| e.to_string())?;
    let mut instance: AppInstance = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let build = crate::load_order::mod_info::read_installed_game_version(&user_zomboid_dir)
        .map(crate::catalog::modinfo::format_game_version);
    instance.last_played_build = build.clone();
    let json = serde_json::to_string_pretty(&instance).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(&instance_file, json).map_err(|e| e.to_string())?;
    Ok(build)
}

#[cfg(test)]
mod build_tests {
    use super::*;

    #[test]
    fn a_profile_file_without_the_new_field_still_reads_and_the_build_is_target_or_played() {
        let text = r#"{"id":"a","name":"A","created_at":"","is_active":false,"active_mod_ids":[],"load_order":[],"last_played_build":"42.21"}"#;
        let mut p: AppInstance = serde_json::from_str(text).unwrap();
        assert_eq!(p.target_build, None);
        assert_eq!(p.build_major().as_deref(), Some("42"));
        p.target_build = Some("41".into());
        assert_eq!(p.build_major().as_deref(), Some("41"), "set by hand wins over played");
        p.last_played_build = None;
        p.target_build = None;
        assert_eq!(p.build_major(), None);
    }

    fn ids(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn an_old_profile_holds_the_mods_it_has_on_in_load_order() {
        let text = r#"{"id":"a","name":"A","created_at":"","is_active":false,"active_mod_ids":["C","A"],"load_order":["A","B","C"]}"#;
        let p: AppInstance = serde_json::from_str(text).unwrap();
        assert_eq!(p.member_ids(), ids(&["A", "C"]));
    }

    const RACE_ROUNDS: usize = 40;

    #[test]
    #[ignore]
    fn child_adds_members_to_the_active_profile() {
        let Some(z) = crate::file_lock::race::dir() else { return };
        let _home = crate::zomboid_folder::empty_test_home();
        crate::file_lock::race::wait_for_go(&z);
        for i in 0..RACE_ROUNDS {
            add_members_to_active(&z, &[format!("P{}_{}", std::process::id(), i)]).unwrap();
        }
    }

    #[test]
    #[ignore]
    fn child_writes_the_game_list() {
        let Some(z) = crate::file_lock::race::dir() else { return };
        let _home = crate::zomboid_folder::empty_test_home();
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let ini = z.join("ModListData.ini").to_string_lossy().to_string();
        crate::file_lock::race::wait_for_go(&z);
        let mut disagreed = 0;
        for i in 0..RACE_ROUNDS {
            write_game_list(&ini, &[format!("P{}_{}", std::process::id(), i)]).unwrap();
            let _held = lock_profiles(&z).unwrap();
            let game = crate::load_order::ini_parser::parse_default_txt(&z.join("mods").join("default.txt"));
            if find_active(&z.join("PZModStudio_Instances")).unwrap().1.active_mod_ids != game {
                disagreed += 1;
            }
        }
        assert_eq!(disagreed, 0, "the game's list and the profile disagreed while no one was writing");
    }

    #[test]
    fn two_processes_writing_the_game_list_leave_it_and_the_profile_agreeing() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-list-procs-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        fs::create_dir_all(z.join("mods")).unwrap();
        let active: AppInstance = serde_json::from_str(r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":[],"load_order":[],"members":[]}"#).unwrap();
        write_instance(&dir.join("a.json"), &active).unwrap();
        crate::file_lock::race::in_processes("instance_manager::build_tests::child_writes_the_game_list", &z, 2);
        let game = crate::load_order::ini_parser::parse_default_txt(&z.join("mods").join("default.txt"));
        let after = read_instance(&dir.join("a.json")).unwrap();
        assert_eq!(after.active_mod_ids, game);
        assert_eq!(after.member_ids().len(), 2 * RACE_ROUNDS);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn two_processes_adding_members_lose_none() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-profile-procs-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        let active: AppInstance = serde_json::from_str(r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":[],"load_order":[],"members":[]}"#).unwrap();
        write_instance(&dir.join("a.json"), &active).unwrap();
        crate::file_lock::race::in_processes("instance_manager::build_tests::child_adds_members_to_the_active_profile", &z, 2);
        let after = read_instance(&dir.join("a.json")).unwrap();
        assert_eq!(after.member_ids().len(), 2 * RACE_ROUNDS, "{:?}", after.member_ids());
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn mods_the_game_asks_to_add_join_the_active_profile_switched_off() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-profile-add-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        let active: AppInstance = serde_json::from_str(
            r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A"],"load_order":["A"],"members":["A"]}"#,
        ).unwrap();
        let other: AppInstance = serde_json::from_str(
            r#"{"id":"b","name":"B","created_at":"","is_active":false,"active_mod_ids":["X"],"load_order":["X"],"members":["X","Y"]}"#,
        ).unwrap();
        write_instance(&dir.join("a.json"), &active).unwrap();
        write_instance(&dir.join("b.json"), &other).unwrap();

        let after = add_members_to_active(&z, &ids(&["N", "A"])).unwrap().expect("changed");
        assert_eq!(after.active_mod_ids, ids(&["A"]), "added switched off");
        assert_eq!(after.member_ids(), ids(&["A", "N"]));
        // Asking again changes nothing.
        assert!(add_members_to_active(&z, &ids(&["N"])).unwrap().is_none());
        // The Link file names the other profile's mods, so the game can tell the new ones.
        let link = fs::read_to_string(z.join("Lua").join(crate::studio_link::LINK_FILE)).unwrap();
        assert!(link.contains("member=N\n") && link.contains("other=X\n") && link.contains("other=Y\n"), "{}", link);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn the_agent_comes_with_the_link_switched_off() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-profile-agent-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        let active: AppInstance = serde_json::from_str(
            r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A"],"load_order":["A"],"members":["A"]}"#,
        ).unwrap();
        write_instance(&dir.join("a.json"), &active).unwrap();
        apply_link(&z, &active);
        let agent = z.join("mods").join(crate::claude_agent::MOD_ID);
        assert!(agent.join("42").join("mod.info").is_file() && agent.join("common").is_dir(), "installed");
        assert!(fs::read_to_string(agent.join("mod.info")).unwrap().contains("name=PZ Mod Studio - Agent"));
        let profile = read_instance(&dir.join("a.json")).unwrap();
        assert!(!profile.active_mod_ids.iter().chain(profile.member_ids().iter()).any(|m| m == crate::claude_agent::MOD_ID), "never put in a profile");
        let list = fs::read_to_string(z.join("mods").join("default.txt")).unwrap_or_default();
        assert!(!list.contains(crate::claude_agent::MOD_ID), "never switched on: {}", list);
        assert!(!crate::claude_agent::ensure_installed(&z).unwrap(), "already this build's: nothing written");
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn a_saves_mods_added_to_the_profile_come_on_so_it_matches_the_save() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-profile-addon-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        let active: AppInstance = serde_json::from_str(
            r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A"],"load_order":["A","B"],"members":["A","B"]}"#,
        ).unwrap();
        write_instance(&dir.join("a.json"), &active).unwrap();

        // N is new; B was in the profile but off: both come on.
        let after = add_members_to_active_on(&z, &ids(&["N", "B"])).unwrap().expect("changed");
        assert_eq!(after.active_mod_ids, ids(&["A", "N", "B"]));
        assert_eq!(after.member_ids(), ids(&["A", "B", "N"]));
        // The game's list holds them too.
        let list = fs::read_to_string(z.join("mods").join("default.txt")).unwrap_or_default() + &fs::read_to_string(z.join("ModListData.ini")).unwrap_or_default();
        assert!(list.contains('N') && list.contains('B'), "{}", list);
        assert!(add_members_to_active_on(&z, &ids(&["N"])).unwrap().is_none(), "asking again changes nothing");
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn a_studio_package_with_no_folder_leaves_the_profile_and_ids_are_kept_once() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-profile-ghost-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        fs::create_dir_all(z.join("mods").join("Z_PZModStudio_Real")).unwrap();
        // As seen on a test profile: the generic package id, gone from disk, twice.
        let p: AppInstance = serde_json::from_str(
            r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A","Z_PZModStudio_MergedPatch","Gone","Z_PZModStudio_MergedPatch"],"load_order":["A","Z_PZModStudio_MergedPatch","Gone"],"members":["A","Z_PZModStudio_MergedPatch","Gone"]}"#,
        ).unwrap();
        write_instance(&dir.join("a.json"), &p).unwrap();
        let user = z.to_string_lossy().to_string();
        save_master_load_order(user, ids(&["A", "Z_PZModStudio_Real"]), ids(&["A", "Z_PZModStudio_MergedPatch", "Z_PZModStudio_Real", "A"]), None).unwrap();
        let after = read_instance(&dir.join("a.json")).unwrap();
        // The gone package is out; a mod only not installed ("Gone") is still remembered; once each.
        assert_eq!(after.active_mod_ids, ids(&["A", "Z_PZModStudio_Real", crate::studio_link::LINK_MOD_ID, "Gone"]));
        assert!(!after.load_order.iter().any(|id| id == "Z_PZModStudio_MergedPatch"), "{:?}", after.load_order);
        assert!(!after.member_ids().iter().any(|id| id == "Z_PZModStudio_MergedPatch"));
        let list = fs::read_to_string(z.join("mods").join("default.txt")).unwrap_or_default();
        assert!(!list.contains("Z_PZModStudio_MergedPatch"), "{}", list);
        let _ = fs::remove_dir_all(&z);
    }

    fn master_active(z: &std::path::Path) -> Vec<String> {
        let t = fs::read_to_string(z.join("PZModStudio_MasterLoadOrder.json")).unwrap();
        let v: serde_json::Value = serde_json::from_str(&t).unwrap();
        v["active_mod_ids"].as_array().unwrap().iter().map(|x| x.as_str().unwrap().to_string()).collect()
    }

    #[test]
    fn every_write_of_the_list_leaves_profile_game_list_and_saved_list_saying_the_same() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-one-writer-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        fs::create_dir_all(z.join("mods")).unwrap();
        let link = crate::studio_link::LINK_MOD_ID;
        let p: AppInstance = serde_json::from_str(&format!(
            r#"{{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A","X","{0}"],"load_order":["A","X","{0}"],"members":["A","X","{0}"]}}"#,
            link
        ))
        .unwrap();
        write_instance(&dir.join("a.json"), &p).unwrap();
        let user = z.to_string_lossy().to_string();

        // Taking X out of the profile (Members): the saved list drops it too, not only default.txt.
        set_profile_members(user.clone(), "a".into(), ids(&["A"])).unwrap();
        let game = crate::load_order::ini_parser::parse_default_txt(&z.join("mods").join("default.txt"));
        assert_eq!(game, ids(&["A", link]));
        assert_eq!(master_active(&z), game);

        // A write made outside the Mod List (a package switched on): the profile and the saved
        // list take it at once.
        let ini = z.join("ModListData.ini").to_string_lossy().to_string();
        write_game_list(&ini, &ids(&["A", link, "Z_PZModStudio_Pkg"])).unwrap();
        let after = read_instance(&dir.join("a.json")).unwrap();
        assert_eq!(after.active_mod_ids, ids(&["A", link, "Z_PZModStudio_Pkg"]));
        assert_eq!(master_active(&z), after.active_mod_ids);
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn a_game_list_read_before_another_write_is_not_taken() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-stale-list-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        fs::create_dir_all(z.join("mods")).unwrap();
        let p: AppInstance = serde_json::from_str(r#"{"id":"b","name":"B","created_at":"","is_active":true,"active_mod_ids":["B"],"load_order":["B"],"members":["B"]}"#).unwrap();
        write_instance(&dir.join("b.json"), &p).unwrap();
        let default_txt = z.join("mods").join("default.txt");
        fs::write(&default_txt, crate::load_order::ini_parser::build_default_txt(&ids(&["B"]), &[])).unwrap();
        let now = || crate::load_order::ini_parser::try_parse_default_txt(&default_txt);
        assert!(take_mod_list_if_current(&z, &ids(&["OldProfileMod"]), now).unwrap().is_none());
        assert_eq!(read_instance(&dir.join("b.json")).unwrap().active_mod_ids, ids(&["B"]));
        fs::write(&default_txt, crate::load_order::ini_parser::build_default_txt(&ids(&["B", "N"]), &[])).unwrap();
        let taken = take_mod_list_if_current(&z, &ids(&["B", "N"]), now).unwrap().expect("the list on disk is taken");
        assert_eq!(taken.active_mod_ids, ids(&["B", "N"]));
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn what_the_game_switches_on_comes_back_to_the_active_profile() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-profile-game-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        let mut p: AppInstance = serde_json::from_str(
            r#"{"id":"a","name":"A","created_at":"","is_active":true,"active_mod_ids":["A"],"load_order":["A","B","C"],"members":["A","B"]}"#,
        ).unwrap();
        write_instance(&dir.join("a.json"), &p).unwrap();

        // The same list the profile has is not a change.
        assert!(take_mod_list_from_game(&z, &ids(&["A"])).unwrap().is_none());

        // The game switched C on before A, and B off was already off.
        let after = take_mod_list_from_game(&z, &ids(&["C", "A"])).unwrap().expect("changed");
        assert_eq!(after.active_mod_ids, ids(&["C", "A"]));
        assert_eq!(after.load_order, ids(&["C", "B", "A"]));
        assert_eq!(after.member_ids(), ids(&["C", "B", "A"]));
        p = read_instance(&dir.join("a.json")).unwrap();
        assert_eq!(p.active_mod_ids, ids(&["C", "A"]));
        let link = fs::read_to_string(z.join("Lua").join(crate::studio_link::LINK_FILE)).unwrap();
        assert_eq!(link, "profile=A\nprofileid=a\nmember=C\nmember=B\nmember=A\n");
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn a_servers_profile_takes_what_the_server_loaded() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-serverprofile-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(z.join("mods")).unwrap();
        let user = z.to_string_lossy().to_string();
        let made = create_instance(user.clone(), "Online: X".into(), None, ids(&["A", "Mine"]), ids(&["A", "Mine"])).unwrap();
        let p = take_server_mods(&user, &made.id, &ids(&["A", "B", "C"]), &ids(&["D"]), &ids(&["Mine", "Never"])).unwrap().expect("changed");
        assert_eq!(p.active_mod_ids, ids(&["A", "B", "C", "Mine", crate::studio_link::LINK_MOD_ID]), "the server's mods on, in its order; one of the player's side that was on stays on");
        assert!(!p.member_ids().contains(&"Never".to_string()), "kept on only when it was on");
        let p = take_server_mods(&user, &made.id, &ids(&["A", "B", "C"]), &ids(&["D"]), &[]).unwrap().unwrap_or(p);
        assert!(p.member_ids().contains(&"Mine".to_string()), "a mod of its own stays in it");
        assert!(!p.active_mod_ids.contains(&"Mine".to_string()), "off: the server does not load it");
        assert_eq!(&p.load_order[..3], &ids(&["A", "B", "C"])[..]);
        assert!(p.member_ids().contains(&"D".to_string()) && !p.active_mod_ids.contains(&"D".to_string()), "the rest of the server's items: in it, off");
        assert!(take_server_mods(&user, &made.id, &ids(&["A", "B", "C"]), &ids(&["D"]), &[]).unwrap().is_none(), "nothing new, nothing written");
        let _ = fs::remove_dir_all(&z);
    }
    fn legacy_profile(user: String, name: &str) -> AppInstance {
        let mut profile = create_instance(user.clone(), name.into(), None, vec![], vec![]).unwrap();
        profile.own_saves = false;
        profile.game_memory_mb = None;
        write_instance(&file_of(&user, &profile.id), &profile).unwrap();
        profile
    }

    /// The whole flow of a profile with saves of its own, through the same calls the app makes:
    /// give it its own saves (taking one shared world), switch profiles both ways, take them back,
    /// delete it. No world is ever lost or duplicated.
    #[test]
    fn a_profile_with_saves_of_its_own_from_start_to_deletion() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-own-saves-flow-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(z.join("mods")).unwrap();
        let user = z.to_string_lossy().to_string();
        let world = |name: &str| {
            let d = z.join("Saves").join("Sandbox").join(name);
            fs::create_dir_all(&d).unwrap();
            fs::write(d.join("map_ver.bin"), name).unwrap();
        };
        world("Shared One");
        world("Goes With Mine");
        fs::create_dir_all(z.join("Saves/Multiplayer/servertest")).unwrap();
        // The game's options and a mod's settings: each isolated profile has its own.
        fs::create_dir_all(z.join("Lua")).unwrap();
        fs::write(z.join("options.ini"), "shared").unwrap();
        fs::write(z.join("Lua/ModOptions.ini"), "shared").unwrap();
        let setting = |rel: &str| fs::read_to_string(z.join(rel)).unwrap_or_default();
        let in_place = || -> Vec<String> {
            let mut v: Vec<String> = fs::read_dir(z.join("Saves/Sandbox")).map(|r| r.flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect()).unwrap_or_default();
            v.sort();
            v
        };
        let shared = legacy_profile(user.clone(), "Shared");
        let mine = legacy_profile(user.clone(), "Mine");
        activate_instance(user.clone(), shared.id.clone()).unwrap();

        // Mine (not active) gets its own saves, taking one shared world.
        let mine = set_own_saves(user.clone(), mine.id.clone(), true, vec!["Sandbox/Goes With Mine".into()]).unwrap();
        assert!(mine.own_saves);
        assert_eq!(in_place(), vec!["Shared One".to_string()]);

        // Switching to it: only its world; the server's never moves.
        activate_instance(user.clone(), mine.id.clone()).unwrap();
        assert_eq!(in_place(), vec!["Goes With Mine".to_string()]);
        assert!(z.join("Saves/Multiplayer/servertest").is_dir());
        assert_eq!(setting("options.ini"), "shared", "it starts with a copy");
        // A new world made while it is on stays its own, and so do its options.
        world("Made In Mine");
        fs::write(z.join("options.ini"), "mine").unwrap();
        fs::write(z.join("Lua/ModOptions.ini"), "mine").unwrap();

        // Back to the shared profile, and to Mine again.
        activate_instance(user.clone(), shared.id.clone()).unwrap();
        assert_eq!(in_place(), vec!["Shared One".to_string()]);
        assert_eq!((setting("options.ini"), setting("Lua/ModOptions.ini")), ("shared".to_string(), "shared".to_string()));
        activate_instance(user.clone(), mine.id.clone()).unwrap();
        assert_eq!(in_place(), vec!["Goes With Mine".to_string(), "Made In Mine".to_string()]);
        assert_eq!((setting("options.ini"), setting("Lua/ModOptions.ini")), ("mine".to_string(), "mine".to_string()));
        assert!(z.join("Lua").join(crate::studio_link::LINK_FILE).is_file(), "the Link's files never move");

        // An edit from the screen cannot flip it without moving the worlds.
        let mut edited = mine.clone();
        edited.own_saves = false;
        edited.is_active = true;
        assert!(update_instance(user.clone(), edited).unwrap().own_saves, "kept: only set_own_saves changes it");

        // Deleting it while it is on: its worlds join the shared ones, nothing lost.
        delete_instance(user.clone(), mine.id.clone()).unwrap();
        assert_eq!(in_place(), vec!["Goes With Mine".to_string(), "Made In Mine".to_string(), "Shared One".to_string()]);
        assert_eq!(crate::profile_saves::state(&z).current, crate::profile_saves::SHARED);
        for w in ["Goes With Mine", "Made In Mine", "Shared One"] {
            assert_eq!(fs::read_to_string(z.join("Saves/Sandbox").join(w).join("map_ver.bin")).unwrap(), w, "{} intact", w);
        }
        // The shared options are back in place; its own are kept in the backups, not laid over them.
        assert_eq!(setting("options.ini"), "shared");
        let kept = fs::read_dir(z.join("PZModStudio_Backups/ProfileSettings").join(&mine.id)).unwrap().flatten().next().unwrap().path();
        assert_eq!(fs::read_to_string(kept.join("options.ini")).unwrap(), "mine");
        let _ = fs::remove_dir_all(&z);
    }

    /// default.txt that cannot be written: the switch is refused and the saves stay with the
    /// profile that is still on.
    #[test]
    fn a_mod_list_that_cannot_be_written_leaves_the_saves_where_they_were() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-switch-undo-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(z.join("mods")).unwrap();
        fs::create_dir_all(z.join("Saves/Sandbox/Shared World")).unwrap();
        let user = z.to_string_lossy().to_string();
        let shared = legacy_profile(user.clone(), "Shared");
        let mine = legacy_profile(user.clone(), "Mine");
        activate_instance(user.clone(), shared.id.clone()).unwrap();
        set_own_saves(user.clone(), mine.id.clone(), true, vec![]).unwrap();

        // A folder where the file should be: no write can replace it.
        let _ = fs::remove_file(z.join("mods/default.txt"));
        fs::create_dir_all(z.join("mods/default.txt")).unwrap();
        let err = activate_instance(user.clone(), mine.id.clone()).unwrap_err();
        assert!(err.contains("not switched") && err.contains("switch again"), "{}", err);
        assert!(z.join("Saves/Sandbox/Shared World").is_dir(), "the shared world is back in place");
        assert_eq!(crate::profile_saves::state(&z).current, crate::profile_saves::SHARED);
        assert!(find_active(&get_instances_dir(&user).unwrap()).is_some_and(|(_, i)| i.id == shared.id));
        let _ = fs::remove_dir_all(&z);
    }

    /// The mods switched on in default.txt, in order.
    fn game_list(z: &std::path::Path) -> Vec<String> {
        fs::read_to_string(z.join("mods/default.txt"))
            .unwrap_or_default()
            .lines()
            .filter_map(|l| l.trim().strip_prefix("mod = ").map(|r| r.trim_end_matches(',').to_string()))
            .collect()
    }

    fn file_of(user: &str, id: &str) -> std::path::PathBuf {
        get_instances_dir(user).unwrap().join(format!("{}.json", id))
    }

    /// A search for the guilty mod started on A: no other profile goes on, the Mod List's writes
    /// and the game's list do not reach A's profile, it is answered only with A on, and at the end
    /// A has its own list back and B never took A's mods.
    #[test]
    fn a_hunt_holds_the_profiles_until_it_ends() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-hunt-guard-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(z.join("mods")).unwrap();
        let user = z.to_string_lossy().to_string();
        let ini = z.join("ModListData.ini").to_string_lossy().to_string();
        let a = create_instance(user.clone(), "A".into(), None, ids(&["M1", "M2", "M3", "M4"]), ids(&["M1", "M2", "M3", "M4"])).unwrap();
        let b = create_instance(user.clone(), "B".into(), None, ids(&["X"]), ids(&["X"])).unwrap();
        activate_instance(user.clone(), a.id.clone()).unwrap();
        let a_before = read_instance(&file_of(&user, &a.id)).unwrap();

        let mods: Vec<crate::bisect::BisectMod> = a_before
            .active_mod_ids
            .iter()
            .map(|id| serde_json::from_value(serde_json::json!({ "mod_id": id, "enabled": true })).unwrap())
            .collect();
        let hunt = crate::bisect::start(&ini, &user, &mods).unwrap();
        assert_eq!(hunt.profile_id.as_deref(), Some(a.id.as_str()), "the hunt knows its profile");
        let trial = game_list(&z);
        assert!(trial.len() < a_before.active_mod_ids.len(), "{:?}", trial);

        // No other profile goes on; the hunt's own may.
        assert_eq!(activate_instance(user.clone(), b.id.clone()).unwrap_err(), SWITCH_HELD_BY_HUNT);
        assert_eq!(game_list(&z), trial, "the trial stays");
        assert!(find_active(&get_instances_dir(&user).unwrap()).is_some_and(|(_, i)| i.id == a.id));

        // The game's list is the trial: the profile does not take it, and the Mod List cannot write.
        assert!(take_mod_list_from_game(&z, &trial).unwrap().is_none());
        assert_eq!(save_master_load_order(user.clone(), a_before.load_order.clone(), ids(&["M1"]), None).unwrap_err(), LIST_HELD_BY_HUNT);
        assert!(set_profile_members(user.clone(), a.id.clone(), ids(&["M1"])).is_err());
        assert!(add_members_to_active_on(&z, &ids(&["New"])).is_err());
        assert_eq!(game_list(&z), trial);
        let a_now = read_instance(&file_of(&user, &a.id)).unwrap();
        assert_eq!(a_now.active_mod_ids, a_before.active_mod_ids, "A keeps its own list");
        assert_eq!(a_now.member_ids(), a_before.member_ids());

        // Answered only with A on: with B marked active instead (an older Studio, say), refused.
        let b_bytes = fs::read(file_of(&user, &b.id)).unwrap();
        let a_bytes = fs::read(file_of(&user, &a.id)).unwrap();
        let master = z.join("PZModStudio_MasterLoadOrder.json");
        let master_bytes = fs::read(&master).unwrap();
        let mut b_on = read_instance(&file_of(&user, &b.id)).unwrap();
        b_on.is_active = true;
        write_instance(&file_of(&user, &b.id), &b_on).unwrap();
        let mut a_off = a_now.clone();
        a_off.is_active = false;
        write_instance(&file_of(&user, &a.id), &a_off).unwrap();
        let _ = fs::remove_file(&master);
        let err = crate::bisect::answer(&ini, &user, true).unwrap_err();
        assert!(err.contains("started on the profile \"A\""), "{}", err);
        assert!(crate::bisect::stop(&ini, &user, None).is_err());
        assert_eq!(game_list(&z), trial, "nothing written");
        fs::write(file_of(&user, &b.id), &b_bytes).unwrap();
        fs::write(file_of(&user, &a.id), &a_bytes).unwrap();
        fs::write(&master, &master_bytes).unwrap();

        // With A on, the hunt goes on and ends; A's list is back and B never took A's mods.
        crate::bisect::answer(&ini, &user, true).unwrap();
        crate::bisect::stop(&ini, &user, None).unwrap();
        assert!(crate::bisect::running(&z).is_none());
        assert_eq!(game_list(&z), a_before.active_mod_ids);
        activate_instance(user.clone(), b.id.clone()).unwrap();
        let b_after = read_instance(&file_of(&user, &b.id)).unwrap();
        assert!(!b_after.member_ids().iter().any(|id| id.starts_with('M')), "B never took A's mods: {:?}", b_after.member_ids());
        let _ = fs::remove_dir_all(&z);
    }

    /// Two switches at once (two cards clicked in a row) run one after the other: one profile
    /// ends up active, with its saves in place and the other's put away.
    #[test]
    fn two_switches_at_once_do_not_mix_saves() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-switch-race-{}", std::process::id()));
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(z.join("mods")).unwrap();
        let user = z.to_string_lossy().to_string();
        let world = |name: &str| fs::create_dir_all(z.join("Saves/Sandbox").join(name)).unwrap();
        world("Shared");
        let shared = legacy_profile(user.clone(), "Shared");
        let p1 = legacy_profile(user.clone(), "P1");
        let p2 = legacy_profile(user.clone(), "P2");
        activate_instance(user.clone(), shared.id.clone()).unwrap();
        set_own_saves(user.clone(), p1.id.clone(), true, vec![]).unwrap();
        set_own_saves(user.clone(), p2.id.clone(), true, vec![]).unwrap();
        activate_instance(user.clone(), p1.id.clone()).unwrap();
        world("Of P1");
        activate_instance(user.clone(), p2.id.clone()).unwrap();
        world("Of P2");
        activate_instance(user.clone(), shared.id.clone()).unwrap();

        for round in 0..4 {
            let (u1, u2, i1, i2) = (user.clone(), user.clone(), p1.id.clone(), p2.id.clone());
            let (h1, h2) = (crate::zomboid_folder::home().unwrap(), crate::zomboid_folder::home().unwrap());
            let t1 = std::thread::spawn(move || {
                let _home = crate::zomboid_folder::test_home(&h1);
                let _chosen = crate::zomboid_folder::test_chosen(&u1);
                activate_instance(u1, i1)
            });
            let t2 = std::thread::spawn(move || {
                let _home = crate::zomboid_folder::test_home(&h2);
                let _chosen = crate::zomboid_folder::test_chosen(&u2);
                activate_instance(u2, i2)
            });
            t1.join().unwrap().unwrap();
            t2.join().unwrap().unwrap();
            let active: Vec<AppInstance> = list_instances(user.clone()).unwrap().into_iter().filter(|i| i.is_active).collect();
            assert_eq!(active.len(), 1, "round {}: one active", round);
            let mut in_place: Vec<String> = fs::read_dir(z.join("Saves/Sandbox")).unwrap().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
            in_place.sort();
            let want = if active[0].id == p1.id { "Of P1" } else { "Of P2" };
            assert_eq!(in_place, vec![want.to_string()], "round {}: only the active profile's world", round);
            activate_instance(user.clone(), shared.id.clone()).unwrap();
            assert_eq!(fs::read_dir(z.join("Saves/Sandbox")).unwrap().count(), 1, "round {}: the shared world back alone", round);
        }
        let _ = fs::remove_dir_all(&z);
    }

    /// Two profiles marked active (a switch cut short): the one the master list names is the
    /// active one, whatever order the folder lists them in.
    #[test]
    fn with_two_marked_active_the_master_list_decides() {
        let z = std::env::temp_dir().join(format!("pzms-two-active-{}", std::process::id()));
        let _ = fs::remove_dir_all(&z);
        let dir = z.join("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        for id in ["a", "b"] {
            let p: AppInstance = serde_json::from_str(&format!(
                r#"{{"id":"{0}","name":"{0}","created_at":"","is_active":true,"active_mod_ids":[],"load_order":[]}}"#,
                id
            ))
            .unwrap();
            write_instance(&dir.join(format!("{}.json", id)), &p).unwrap();
        }
        fs::write(z.join("PZModStudio_MasterLoadOrder.json"), r#"{"active_profile_id":"b"}"#).unwrap();
        assert_eq!(find_active(&dir).unwrap().1.id, "b");
        fs::write(z.join("PZModStudio_MasterLoadOrder.json"), r#"{"active_profile_id":"a"}"#).unwrap();
        assert_eq!(find_active(&dir).unwrap().1.id, "a");
        let _ = fs::remove_dir_all(&z);
    }
}

/// Isolated profiles driven through the app's own calls on a real Zomboid folder: a copy of this
/// PC's (`PZMS_ISO_COPY`, the long run) or the folder itself (`PZMS_ISO_REAL`, a short run). Never
/// run by `cargo test`: `cargo test --lib isolation_on_real_data -- --ignored --test-threads=1`.
/// The profile named in `PZMS_ISO_KEEP` must be active, not isolated, and is never isolated or
/// edited: it is checked byte for byte at the end, and is the active profile again.
#[cfg(test)]
mod isolation_on_real_data {
    use super::*;
    use crate::profile_saves as ps;
    use std::collections::BTreeMap;
    use std::path::{Path, PathBuf};

    fn fingerprint(p: &Path) -> (u64, u64) {
        use std::hash::{Hash, Hasher};
        let bytes = fs::read(p).unwrap_or_default();
        let mut h = std::collections::hash_map::DefaultHasher::new();
        bytes.hash(&mut h);
        (bytes.len() as u64, h.finish())
    }

    /// Every file under each of `rels` (the profile's settings in place), with its fingerprint.
    fn snapshot(z: &Path, rels: &[String]) -> BTreeMap<String, (u64, u64)> {
        fn walk(base: &Path, p: &Path, out: &mut BTreeMap<String, (u64, u64)>) {
            if crate::platform::is_link(p) {
                return;
            }
            if p.is_dir() {
                for e in fs::read_dir(p).into_iter().flatten().flatten() {
                    walk(base, &e.path(), out);
                }
            } else if p.is_file() {
                out.insert(p.strip_prefix(base).unwrap().to_string_lossy().replace('\\', "/"), fingerprint(p));
            }
        }
        let mut out = BTreeMap::new();
        for rel in rels {
            walk(z, &z.join(rel), &mut out);
        }
        out
    }

    /// The single-player worlds in place (mode/world).
    fn worlds(z: &Path) -> Vec<String> {
        let mut out = Vec::new();
        for m in fs::read_dir(z.join("Saves")).into_iter().flatten().flatten() {
            let mode = m.file_name().to_string_lossy().to_string();
            for w in fs::read_dir(m.path()).into_iter().flatten().flatten().filter(|w| w.path().is_dir()) {
                out.push(format!("{}/{}", mode, w.file_name().to_string_lossy()));
            }
        }
        out.sort();
        out
    }

    fn files_under(dir: &Path) -> Vec<PathBuf> {
        let mut out = Vec::new();
        for e in fs::read_dir(dir).into_iter().flatten().flatten() {
            if e.path().is_dir() && !crate::platform::is_link(&e.path()) {
                out.extend(files_under(&e.path()));
            } else {
                out.push(e.path());
            }
        }
        out
    }

    fn by_name(user: &str, name: &str) -> AppInstance {
        list_instances(user.to_string()).unwrap().into_iter().find(|i| i.name == name).unwrap_or_else(|| panic!("no profile named {}", name))
    }

    fn run(z: &Path, long: bool) {
        assert!(crate::sandbox::find_running_pz_pid().is_none(), "the game runs");
        assert!(crate::server_manager::mp_test::running_servers().is_empty(), "a server runs");
        let user = z.to_string_lossy().to_string();
        let _chosen = crate::zomboid_folder::test_chosen(&user);
        let keep_name =std::env::var("PZMS_ISO_KEEP").expect("PZMS_ISO_KEEP: the profile that must stay as it is");
        let keep = by_name(&user, &keep_name);
        let keep_file = get_instances_dir(&user).unwrap().join(format!("{}.json", keep.id));
        let keep_bytes = fs::read(&keep_file).unwrap();
        assert!(keep.is_active && !keep.own_saves, "{} must be active and not isolated", keep_name);
        // Activating it again writes it back: only when that writes the same bytes is it touched.
        let mut again = keep.clone();
        again.with_link();
        assert_eq!(serde_json::to_string_pretty(&again).unwrap().as_bytes(), &keep_bytes[..], "{}: re-activating it would not write the same file; stopping before anything moves", keep_name);
        let s = ps::state(z);
        assert_eq!((s.current.as_str(), s.moving.is_none()), (ps::SHARED, true));

        // What must be the same at the end: the settings in place and the worlds.
        let rels = ps::settings_in_place(z);
        let settings_before = snapshot(z, &rels);
        let mut worlds_before = worlds(z);
        eprintln!("{} settings entries in place ({} files), worlds: {:?}", rels.len(), settings_before.len(), worlds_before);
        let stamp = chrono::Local::now().format("%H%M%S").to_string();
        let dummy = [format!("Sandbox/PZMS_IsoTest_A_{}", stamp), format!("Sandbox/PZMS_IsoTest_B_{}", stamp)];
        if long {
            for d in &dummy {
                fs::create_dir_all(z.join("Saves").join(d)).unwrap();
                fs::write(z.join("Saves").join(d).join("map_ver.bin"), d.as_bytes()).unwrap();
                fs::write(z.join("Saves").join(d).join("map_t.bin"), vec![7u8; 4096]).unwrap();
            }
        }
        let bring: Vec<String> = if long { dummy.to_vec() } else { vec![] };

        let test = create_instance(user.clone(), format!("PZMS Isolation Test {}", stamp), None, keep.active_mod_ids.clone(), keep.load_order.clone()).unwrap();
        let test = set_own_saves(user.clone(), test.id.clone(), false, vec![]).unwrap();
        let test = set_own_saves(user.clone(), test.id.clone(), true, bring.clone()).unwrap();
        assert!(test.own_saves);
        let left: Vec<String> = ps::left_shared(z).into_iter().map(|l| l.rel).collect();
        eprintln!("left shared (too big to copy): {:?}", left);
        assert_eq!(worlds(z), worlds_before, "the brought worlds went with it");
        assert_eq!(snapshot(z, &rels), settings_before, "isolating copies; the settings in place stay");

        let rounds = if long { 3 } else { 1 };
        for round in 0..rounds {
            activate_instance(user.clone(), test.id.clone()).unwrap();
            let in_place = worlds(z);
            let mut want: Vec<String> = in_place.iter().filter(|w| w.starts_with("Multiplayer/")).cloned().collect();
            want.extend(bring.iter().cloned());
            want.sort();
            assert_eq!(in_place, want, "round {}: only its worlds (and the multiplayer ones)", round);
            let now = snapshot(z, &rels);
            if round == 0 {
                assert_eq!(now, settings_before, "it starts with a copy");
            }
            if long && round == 0 {
                // A setting changed inside the isolated profile, and a mod's new file.
                let mut opts = fs::read_to_string(z.join("options.ini")).unwrap();
                opts.push_str("pzmsIsoTest=1\r\n");
                fs::write(z.join("options.ini"), opts).unwrap();
                fs::write(z.join("Lua/PZMS_IsoTest_option.ini"), "isolated=1\r\n").unwrap();
            }
            if long && round > 0 {
                assert!(fs::read_to_string(z.join("options.ini")).unwrap().contains("pzmsIsoTest=1"), "round {}: its own options came back", round);
                assert!(z.join("Lua/PZMS_IsoTest_option.ini").is_file());
            }
            activate_instance(user.clone(), keep.id.clone()).unwrap();
            assert_eq!(worlds(z), worlds_before, "round {}: the shared worlds back, its own away", round);
            assert_eq!(snapshot(z, &rels), settings_before, "round {}: the shared settings back exactly", round);
            assert!(!z.join("Lua/PZMS_IsoTest_option.ini").exists());
            assert_eq!(fs::read(&keep_file).unwrap(), keep_bytes, "round {}: {} unchanged", round, keep_name);
        }

        if long {
            // Isolation turned off while it is on: its worlds become shared, its settings kept aside.
            activate_instance(user.clone(), test.id.clone()).unwrap();
            let off = set_own_saves(user.clone(), test.id.clone(), false, vec![]).unwrap();
            assert!(!off.own_saves);
            assert_eq!(snapshot(z, &rels), settings_before, "the shared settings in place, not the test's");
            worlds_before.extend(dummy.iter().cloned());
            worlds_before.sort();
            assert_eq!(worlds(z), worlds_before, "its worlds joined the shared ones");
            let kept = fs::read_dir(z.join("PZModStudio_Backups/ProfileSettings").join(&test.id)).unwrap().flatten().next().unwrap().path();
            assert!(fs::read_to_string(kept.join("options.ini")).unwrap().contains("pzmsIsoTest=1"));
            assert!(kept.join("Lua/PZMS_IsoTest_option.ini").is_file());
        }
        delete_instance(user.clone(), test.id.clone()).unwrap();
        activate_instance(user.clone(), keep.id.clone()).unwrap();
        if long {
            for d in &dummy {
                fs::remove_dir_all(z.join("Saves").join(d)).unwrap();
            }
            worlds_before.retain(|w| !dummy.contains(w));
        }

        // At the end: as at the start.
        assert_eq!(ps::state(z), ps::State { current: ps::SHARED.into(), moving: None });
        assert_eq!(worlds(z), worlds_before);
        assert_eq!(snapshot(z, &rels), settings_before);
        assert_eq!(ps::settings_in_place(z).into_iter().filter(|r| !rels.contains(r)).collect::<Vec<_>>(), Vec::<String>::new(), "nothing new in place");
        assert_eq!(fs::read(&keep_file).unwrap(), keep_bytes, "{} unchanged", keep_name);
        assert!(by_name(&user, &keep_name).is_active);
        let left_in_store = files_under(&z.join("PZModStudio_ProfileSaves"));
        assert!(left_in_store.is_empty(), "nothing left put away: {:?}", left_in_store);
        if !long {
            let kept = z.join("PZModStudio_Backups/ProfileSettings").join(&test.id);
            eprintln!("the test profile's settings kept in {} ({} files)", kept.display(), files_under(&kept).len());
        }
    }

    #[test]
    #[ignore]
    fn on_a_copy_of_this_pcs_zomboid() {
        let z = PathBuf::from(std::env::var("PZMS_ISO_COPY").expect("PZMS_ISO_COPY: a copy of the Zomboid folder"));
        run(&z, true);
    }

    #[test]
    #[ignore]
    fn on_this_pcs_zomboid() {
        let z = PathBuf::from(std::env::var("PZMS_ISO_REAL").expect("PZMS_ISO_REAL: the Zomboid folder"));
        run(&z, false);
    }

    /// A process named java.exe whose command line runs the game server (`PZMS_FAKE_JAVA`: a
    /// harmless program copied as java.exe, e.g. cmd.exe) is seen as a server.
    #[test]
    #[ignore]
    fn a_running_server_is_seen() {
        let exe = std::env::var("PZMS_FAKE_JAVA").expect("PZMS_FAKE_JAVA");
        let mut child = std::process::Command::new(&exe).args(["/c", "ping -n 15 127.0.0.1 >nul & rem zombie.network.GameServer -servername fakeiso"]).spawn().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(800));
        let seen = crate::server_manager::mp_test::running_servers();
        let _ = child.kill();
        // (Its -servername is inside cmd's quoted command: the name is read in the unit tests.)
        assert!(seen.iter().any(|(pid, _)| *pid == child.id()), "{:?}", seen);
    }
}
