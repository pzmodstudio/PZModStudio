//! The packages themselves: listing, creating, renaming, switching in the mod list, deleting.

use crate::studio_home::StudioJoin;
use super::*;

/// The mods on now, as the game loads them: its own list (`mods/default.txt`, or the newest of
/// the lists `read_mod_list_ini` reads), else the old lists, and the Studio's master file only
/// when none of those has a mod. The master is a copy the Studio keeps, and some writers (a
/// profile's members, a bisect trial, the profiler) change only the game's list: preferring it
/// asked about mods the game no longer loads.
pub fn get_active_mod_ids_from_disk(user_zomboid_dir: &str, mod_list_ini_path: &str) -> std::collections::HashSet<String> {
    let chosen: Vec<PathBuf> = crate::zomboid_folder::resolve(user_zomboid_dir).into_iter().collect();
    active_ids_in(&chosen, mod_list_ini_path)
}

fn active_ids_in(user_dirs: &[PathBuf], mod_list_ini_path: &str) -> std::collections::HashSet<String> {
    let clean = |ids: Vec<String>| -> std::collections::HashSet<String> {
        ids.into_iter().map(|s| s.trim().trim_start_matches('\\').to_string()).filter(|s| !s.is_empty()).collect()
    };

    // 1. The game's own list.
    if !mod_list_ini_path.is_empty() {
        if let Ok(data) = read_mod_list_ini(mod_list_ini_path) {
            let set = clean(data.active_mods);
            if !set.is_empty() {
                return set;
            }
        }
    }

    for u_dir in user_dirs {
        if let Some(ids) = crate::load_order::ini_parser::try_parse_default_txt(&u_dir.join("mods").join("default.txt")) {
            let set = clean(ids);
            if !set.is_empty() {
                return set;
            }
        }
        for candidate_ini in &[u_dir.join("ModListData.ini"), u_dir.join("mods").join("ModListData.ini")] {
            if candidate_ini.exists() {
                if let Ok(data) = read_mod_list_ini(&candidate_ini.to_string_lossy()) {
                    let set = clean(data.active_mods);
                    if !set.is_empty() {
                        return set;
                    }
                }
            }
        }

        // 2. mods.txt
        if let Ok(content) = fs::read_to_string(u_dir.join("mods.txt")) {
            let set = clean(content.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')).map(str::to_string).collect());
            if !set.is_empty() {
                return set;
            }
        }
    }

    // 3. The Studio's master file, when the game has no list yet.
    for u_dir in user_dirs {
        let Ok(content) = fs::read_to_string(u_dir.studio("PZModStudio_MasterLoadOrder.json")) else { continue };
        let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&content) else { continue };
        let ids = parsed.get("active_mod_ids").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect()).unwrap_or_default();
        let set = clean(ids);
        if !set.is_empty() {
            return set;
        }
    }

    std::collections::HashSet::new()
}

pub fn list_merged_packages(user_zomboid_dir: &str, _mod_list_ini_path: &str) -> Vec<MergedPackageInfo> {
    let mut packages = Vec::new();
    let mut seen_folders = std::collections::HashSet::new();

    let mut candidate_dirs = Vec::new();
    if let Ok(user_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) {
        candidate_dirs.push(user_dir.clone());
        candidate_dirs.push(user_dir.join("mods"));
    }

    let workshop_dir = crate::vfs::studio_paths().workshop_dir;
    if !workshop_dir.is_empty() {
        let ws_mods = Path::new(&workshop_dir).join("mods");
        if ws_mods.exists() {
            candidate_dirs.push(ws_mods);
        }
    }

    for mods_dir in &candidate_dirs {
        if let Ok(entries) = fs::read_dir(mods_dir) {
            for entry in entries.filter_map(|e| e.ok()) {
                let path = entry.path();
                if path.is_dir() {
                    let folder_name = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                    if folder_name.starts_with("Z_PZModStudio_") && !folder_name.contains("Carrier") {
                        if !seen_folders.insert(folder_name.clone()) {
                            continue;
                        }

                        let is_companion_bridge = folder_name == "Z_PZModStudio_Bridge";

                        let mut parsed_desc = None;
                        let display_name = if is_companion_bridge {
                            parsed_desc = Some("Official companion mod for live game control, command execution, and AI agent communication.".to_string());
                            "PZ Mod Studio - Live Bridge".to_string()
                        } else if let Ok(info_str) = fs::read_to_string(path.join("mod.info")) {
                            let mut parsed_name = None;
                            for line in info_str.lines() {
                                let trimmed = line.trim();
                                if trimmed.starts_with("name=") {
                                    let val = trimmed[5..].trim().to_string();
                                    if !val.is_empty() {
                                        let clean = crate::studio_mods::package_display(&val)
                                            .unwrap_or(&val)
                                            .replace("PZ Mod Studio Patch:", "")
                                            .replace("Z_PZModStudio_", "");
                                        parsed_name = Some(clean.trim().replace('_', " "));
                                    }
                                } else if trimmed.starts_with("description=") {
                                    let val = trimmed[12..].trim().to_string();
                                    if !val.is_empty() {
                                        parsed_desc = Some(val);
                                    }
                                }
                            }
                            parsed_name.unwrap_or_else(|| {
                                let clean = folder_name["Z_PZModStudio_".len()..].to_string().replace('_', " ");
                                clean
                            })
                        } else {
                            let clean = folder_name["Z_PZModStudio_".len()..].to_string().replace('_', " ");
                            clean
                        };

                        let meta_path = path.join("patch_metadata.json");
                        
                        let built_for_profile_id = package_owner(&path);
                        let built_for_profile = fs::read_to_string(&meta_path)
                            .ok()
                            .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
                            .and_then(|v| v.get("built_for_profile_name").and_then(|n| n.as_str()).map(str::to_string));
                        let (is_packaged, created_at, packaged_mods, merged_files, meta_visible, meta_desc) = if meta_path.exists() {
                            if let Ok(content) = fs::read_to_string(&meta_path) {
                                if let Ok(meta_json) = serde_json::from_str::<serde_json::Value>(&content) {
                                    let is_pkg = meta_json["is_packaged"].as_bool().unwrap_or(false);
                                    let created = meta_json["created_at"].as_str().map(|s| s.to_string());
                                    let mods = meta_json["packaged_mod_ids"]
                                        .as_array()
                                        .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
                                        .unwrap_or_default();
                                    let files = meta_json["merged_file_paths"]
                                        .as_array()
                                        .map(|arr| arr.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
                                        .unwrap_or_default();
                                    let vis = meta_json.get("is_visible_in_modlist").and_then(|v| v.as_bool());
                                    let desc = meta_json.get("description").and_then(|v| v.as_str()).map(|s| s.to_string());
                                    (is_pkg, created, mods, files, vis, desc)
                                } else {
                                    (false, None, Vec::new(), Vec::new(), None, None)
                                }
                            } else {
                                (false, None, Vec::new(), Vec::new(), None, None)
                            }
                        } else {
                            (false, None, Vec::new(), Vec::new(), None, None)
                        };

                        let description = parsed_desc.or(meta_desc);
                        let is_active_in_modlist = meta_visible.unwrap_or(true);

                        packages.push(MergedPackageInfo {
                            folder_name: folder_name.clone(),
                            display_name,
                            mod_id: folder_name,
                            description,
                            is_packaged,
                            is_active_in_modlist,
                            is_companion_bridge,
                            is_studio_link: false,
                            created_at,
                            packaged_mods,
                            merged_files,
                            version_check: None,
                            built_for_profile,
                            built_for_profile_id,
                            list_error: None,
                        });
                    }
                }
            }
        }
    }

    // The Studio Link mod, shown like the companion: the Studio installs and updates it.
    if let Some(dir) = candidate_dirs.iter().map(|d| d.join(crate::studio_link::LINK_MOD_ID)).find(|d| d.is_dir()) {
        if seen_folders.insert(crate::studio_link::LINK_MOD_ID.to_string()) {
            let info = fs::read_to_string(dir.join("42").join("mod.info")).or_else(|_| fs::read_to_string(dir.join("mod.info"))).unwrap_or_default();
            let version = info.lines().find_map(|l| l.trim().strip_prefix("modversion=").map(|v| v.trim().to_string())).unwrap_or_default();
            packages.push(MergedPackageInfo {
                folder_name: crate::studio_link::LINK_MOD_ID.to_string(),
                display_name: if version.is_empty() { "PZ Mod Studio - Link".to_string() } else { format!("PZ Mod Studio - Link {}", version) },
                mod_id: crate::studio_link::LINK_MOD_ID.to_string(),
                description: Some("Official companion mod that shows the active profile in the game's Mods screen, sends what you change there back to the Studio, and guards saves from loading with the wrong mods.".to_string()),
                is_packaged: true,
                is_active_in_modlist: true,
                is_companion_bridge: true,
                is_studio_link: true,
                created_at: None,
                packaged_mods: Vec::new(),
                merged_files: Vec::new(),
                version_check: None,
                built_for_profile: None,
                built_for_profile_id: None,
                list_error: None,
            });
        }
    }

    packages.sort_by(|a, b| {
        if a.is_companion_bridge != b.is_companion_bridge {
            a.is_companion_bridge.cmp(&b.is_companion_bridge)
        } else {
            a.display_name.to_lowercase().cmp(&b.display_name.to_lowercase())
        }
    });

    packages
}

pub fn create_merged_package(user_zomboid_dir: &str, mod_list_ini_path: &str, name: &str, description: Option<&str>) -> Result<MergedPackageInfo, String> {
    if name.trim().is_empty() {
        return Err("Package name cannot be empty.".to_string());
    }
    let folder_name = to_package_folder(name)?;
    if super::is_system_folder(&folder_name) {
        return Err(format!("'{}' is reserved for the companion mod.", BRIDGE_FOLDER));
    }
    let clean_sub = folder_name[PACKAGE_PREFIX.len()..].to_string();
    let display_name = clean_sub.replace('_', " ");
    let in_game_title = crate::studio_mods::package_title(&display_name);
    let final_desc = description.unwrap_or("Compatibility merge package synthesized by PZ Mod Studio.").trim();

    let pkg_dir = crate::zomboid_folder::resolve(user_zomboid_dir)?.join("mods").join(&folder_name);
    // Making it again would reset its record and leave its published files untracked.
    if pkg_dir.exists() {
        return Err(format!("A package named '{}' already exists.", folder_name));
    }
    fs::create_dir_all(&pkg_dir).map_err(|e| e.to_string())?;

    let mod_info_content = format!(
        "name={}\r\nid={}\r\ndescription={}\r\nposter=poster.png\r\nicon=icon.png\r\nmodversion=1.0.0\r\npzversion=41,42\r\nversionMin=41.00\r\nauthor=PZ Mod Studio\r\n",
        in_game_title, folder_name, final_desc
    );
    if let Err(e) = fs::write(pkg_dir.join("mod.info"), &mod_info_content) {
        let _ = fs::remove_dir_all(&pkg_dir);
        return Err(format!("Could not write the package's mod.info ({}).", e));
    }
    let png_256 = get_preview_png_bytes();
    let _ = fs::write(pkg_dir.join("poster.png"), &png_256);
    let _ = fs::write(pkg_dir.join("icon.png"), &png_256);

    let meta = serde_json::json!({
        "is_packaged": false,
        "is_visible_in_modlist": true,
        "description": final_desc,
        "created_at": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs().to_string()).unwrap_or_default(),
        "packaged_mod_ids": [],
        "merged_file_paths": []
    });
    if let Ok(meta_json) = serde_json::to_string_pretty(&meta) {
        let _ = fs::write(pkg_dir.join("patch_metadata.json"), &meta_json);
    }

    let mut list_error = None;
    if !mod_list_ini_path.is_empty() {
        if let Ok(mut mod_list) = read_mod_list_ini(mod_list_ini_path) {
            mod_list.active_mods.retain(|id| id != &folder_name);
            list_error = crate::instance_manager::write_game_list(mod_list_ini_path, &mod_list.active_mods).err();
        }
    }

    Ok(MergedPackageInfo {
        folder_name: folder_name.clone(),
        display_name,
        mod_id: folder_name,
        description: Some(final_desc.to_string()),
        is_packaged: false,
        is_active_in_modlist: true,
        is_companion_bridge: false,
        is_studio_link: false,
        created_at: None,
        packaged_mods: Vec::new(),
        merged_files: Vec::new(),
        version_check: None,
        built_for_profile: None,
        built_for_profile_id: None,
        list_error,
    })
}

/// Two paths naming the same folder (Windows file names ignore case, so a rename that only
/// changes case is not a clash).
fn same_folder(a: &std::path::Path, b: &std::path::Path) -> bool {
    match (fs::canonicalize(a), fs::canonicalize(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

pub fn rename_merged_package(
    user_zomboid_dir: &str,
    mod_list_ini_path: &str,
    old_folder: &str,
    new_name: &str,
    new_description: Option<&str>,
) -> Result<MergedPackageInfo, String> {
    let old_candidates = package_folder_candidates(old_folder)?;

    if new_name.trim().is_empty() {
        return Err("The new name cannot be empty.".to_string());
    }
    let new_folder = to_package_folder(new_name)?;
    if super::is_system_folder(&new_folder) {
        return Err(format!("'{}' is reserved for the companion mod.", BRIDGE_FOLDER));
    }
    let clean_new_sub = new_folder[PACKAGE_PREFIX.len()..].to_string();
    let display_name = clean_new_sub.replace('_', " ");
    let in_game_title = crate::studio_mods::package_title(&display_name);
    let final_desc = new_description.unwrap_or("Compatibility merge package synthesized by PZ Mod Studio.").trim();

    let user_dirs = [crate::zomboid_folder::resolve(user_zomboid_dir)?];

    let mod_info_content = format!(
        "name={}\r\nid={}\r\ndescription={}\r\nposter=poster.png\r\nicon=icon.png\r\nmodversion=1.0.0\r\npzversion=41,42\r\nversionMin=41.00\r\nauthor=PZ Mod Studio\r\n",
        in_game_title, new_folder, final_desc
    );

    for dir in &user_dirs {
        for old_target in &old_candidates {
            let old_p = dir.join("mods").join(old_target);
            let new_p = dir.join("mods").join(&new_folder);
            if old_p.exists() {
                if new_p.exists() && !same_folder(&old_p, &new_p) {
                    return Err(format!("A package named '{}' already exists.", new_folder));
                }
                fs::rename(&old_p, &new_p).map_err(|e| format!("Cannot rename the package: {}", e))?;
                let _ = fs::write(new_p.join("mod.info"), &mod_info_content);
                // B42 reads 42/mod.info: every copy has to carry the new id, or the game no
                // longer finds the package under the name now in default.txt.
                for copy in ["42/mod.info", "media/mod.info", "42/media/mod.info", "common/mod.info"] {
                    let path = new_p.join(copy);
                    if let Ok(text) = fs::read_to_string(&path) {
                        let renamed: Vec<String> = text
                            .lines()
                            .map(|l| if l.trim_start().starts_with("id=") { format!("id={}", new_folder) } else { l.to_string() })
                            .collect();
                        let _ = fs::write(&path, renamed.join("\r\n") + "\r\n");
                    }
                }
                let meta_path = new_p.join("patch_metadata.json");
                if meta_path.exists() {
                    if let Ok(meta_str) = fs::read_to_string(&meta_path) {
                        if let Ok(mut meta_json) = serde_json::from_str::<serde_json::Value>(&meta_str) {
                            meta_json["description"] = serde_json::json!(final_desc);
                            let _ = fs::write(&meta_path, serde_json::to_string_pretty(&meta_json).unwrap_or_default());
                        }
                    }
                }
            }
        }
    }

    let mut is_active = false;
    let mut list_error = None;
    if !mod_list_ini_path.is_empty() {
        if let Ok(mut mod_list) = read_mod_list_ini(mod_list_ini_path) {
            for id in &mut mod_list.active_mods {
                if old_candidates.contains(id) {
                    *id = new_folder.clone();
                    is_active = true;
                }
            }
            list_error = crate::instance_manager::write_game_list(mod_list_ini_path, &mod_list.active_mods).err();
        }
    }

    Ok(MergedPackageInfo {
        folder_name: new_folder.clone(),
        display_name,
        mod_id: new_folder,
        description: Some(final_desc.to_string()),
        is_packaged: false,
        is_active_in_modlist: is_active,
        is_companion_bridge: false,
        is_studio_link: false,
        created_at: None,
        packaged_mods: Vec::new(),
        merged_files: Vec::new(),
        version_check: None,
        built_for_profile: None,
        built_for_profile_id: None,
        list_error,
    })
}

pub fn toggle_package_in_modlist(
    user_zomboid_dir: &str,
    mod_list_ini_path: &str,
    folder_name: &str,
    enabled: bool,
) -> Result<bool, String> {
    let clean_sub = folder_name
        .replace("PZ Mod Studio Patch: ", "")
        .replace("Z_PZModStudio_", "");
    let clean_sub = clean_sub.trim();

    let target_id = if folder_name.starts_with("Z_PZModStudio_") {
        folder_name.to_string()
    } else {
        format!("Z_PZModStudio_{}", clean_sub.replace(' ', "_"))
    };

    let user_dirs = [crate::zomboid_folder::resolve(user_zomboid_dir)?];

    for u_dir in &user_dirs {
        for cand in &[target_id.clone(), folder_name.to_string()] {
            let pkg_dir = u_dir.join("mods").join(cand);
            if pkg_dir.exists() {
                let meta_path = pkg_dir.join("patch_metadata.json");
                let mut meta_json = if meta_path.exists() {
                    fs::read_to_string(&meta_path)
                        .ok()
                        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                        .unwrap_or_else(|| serde_json::json!({}))
                } else {
                    serde_json::json!({})
                };
                meta_json["is_visible_in_modlist"] = serde_json::json!(enabled);
                let _ = fs::write(meta_path, serde_json::to_string_pretty(&meta_json).unwrap_or_default());
            }
        }
    }

    // 2. If disabled (hidden from ModList), remove from active_mods so it's not active while hidden
    if !enabled {
        // Read the list in order: a HashSet here used to shuffle the player's whole load order.
        let mut active_mods: Vec<String> = crate::load_order::ini_parser::read_mod_list_ini(mod_list_ini_path)
            .map(|d| d.active_mods)
            .unwrap_or_else(|_| {
                get_active_mod_ids_from_disk(user_zomboid_dir, mod_list_ini_path).into_iter().collect()
            });
        let initial_len = active_mods.len();
        active_mods.retain(|id| id != &target_id && id != folder_name);

        if active_mods.len() != initial_len {
            let mut load_order: Vec<String> = Vec::new();
            for u_dir in &user_dirs {
                let master_json_path = u_dir.studio("PZModStudio_MasterLoadOrder.json");
                if master_json_path.exists() {
                    if let Ok(content) = fs::read_to_string(&master_json_path) {
                        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&content) {
                            if let Some(arr) = parsed.get("load_order").and_then(|v| v.as_array()) {
                                for item in arr {
                                    if let Some(s) = item.as_str() {
                                        load_order.push(s.to_string());
                                    }
                                }
                            }
                        }
                    }
                }
            }
            let _ = crate::instance_manager::save_master_load_order(user_zomboid_dir.to_string(), load_order, active_mods, None);
        }
    }

    Ok(true)
}

/// Deletes a folder tree, clearing read-only flags on the way. Symlinks and junctions are
/// removed as links: their targets (which may be a real mod or a whole drive) are never walked.
pub(crate) fn force_remove_dir_all(path: &Path) -> std::io::Result<()> {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return Ok(());
    };
    if crate::platform::is_reparse_meta(&meta) {
        // A directory link (junction or dir symlink) is removed with remove_dir on Windows.
        return fs::remove_dir(path).or_else(|_| fs::remove_file(path));
    }
    if meta.is_dir() {
        if let Ok(entries) = fs::read_dir(path) {
            for entry in entries.filter_map(|e| e.ok()) {
                let _ = force_remove_dir_all(&entry.path());
            }
        }
        let _ = fs::remove_dir(path);
    } else {
        let mut permissions = meta.permissions();
        if permissions.readonly() {
            #[allow(clippy::permissions_set_readonly_false)]
            permissions.set_readonly(false);
            let _ = fs::set_permissions(path, permissions);
        }
        let _ = fs::remove_file(path);
    }
    Ok(())
}

/// The folder names a package may be stored under (older versions kept spaces in the name).
/// Only names that pass `to_package_folder` are returned, so callers can delete them safely.
pub(crate) fn package_folder_candidates(folder_name: &str) -> Result<Vec<String>, String> {
    let primary = to_package_folder(folder_name)?;
    let mut candidates = vec![primary.clone()];
    let sub = primary[PACKAGE_PREFIX.len()..].to_string();
    for alt in [format!("{}{}", PACKAGE_PREFIX, sub.replace('_', " "))] {
        if !candidates.contains(&alt) && to_package_folder(&alt).as_deref() == Ok(alt.as_str()) {
            candidates.push(alt);
        }
    }
    if candidates.iter().any(|c| super::is_system_folder(c)) {
        return Err(format!("The companion mod '{}' is an internal system component.", BRIDGE_FOLDER));
    }
    Ok(candidates)
}

/// Where a deleted package went: `to` is `studio_bin` (the Studio's bin, "Put back" in
/// Diagnostics > Disk > The Studio's copies), `recycle` (the Recycle Bin, when the Studio's bin
/// could not take it without copying) or `gone` (no copy of it was on disk). `folder` is where the
/// main copy (the one in `Zomboid/mods`, with the saved decisions and hand-made files) is now.
#[derive(Debug, Clone, serde::Serialize, PartialEq)]
pub struct PackageDeleted {
    pub to: String,
    pub folder: String,
    /// Copies of it that were put away (Zomboid/mods, old Lua/mods, the Workshop carrier...).
    pub copies: usize,
    pub list_error: Option<String>,
}

/// Every place a copy of the package may be, the player's own first (`Zomboid/mods`).
pub(crate) fn package_copy_places(user_dirs: &[PathBuf], extra_mods_dirs: &[PathBuf], candidates: &[String]) -> Vec<PathBuf> {
    let mut places: Vec<PathBuf> = Vec::new();
    let mut add = |p: PathBuf| {
        if !places.contains(&p) {
            places.push(p);
        }
    };
    for dir in user_dirs {
        for target in candidates {
            add(dir.join("mods").join(target));
        }
    }
    for dir in user_dirs {
        for target in candidates {
            add(dir.join("Lua").join("mods").join(target));
            add(dir.join("Workshop").join("PZModStudioCarrier").join("Contents").join("mods").join(target));
        }
    }
    for dir in extra_mods_dirs {
        for target in candidates {
            add(dir.join(target));
        }
    }
    places
}

/// Puts every copy of a package away instead of deleting it: each folder into the Studio's bin
/// (a move on the same drive, "Put back" returns it), else the Recycle Bin. A link (a package
/// in development elsewhere) is only unlinked: its target is never touched. All or nothing: when
/// a copy can go neither way, the copies already moved are put back and nothing has changed.
pub(crate) fn put_package_copies_away(zomboid: &Path, label: &str, places: &[PathBuf]) -> Result<PackageDeleted, String> {
    let mut binned: Vec<String> = Vec::new();
    let mut links: Vec<&PathBuf> = Vec::new();
    let mut first: Option<(String, String)> = None;
    let mut copies = 0;
    for place in places {
        let Ok(meta) = fs::symlink_metadata(place) else { continue };
        if crate::platform::is_reparse_meta(&meta) {
            links.push(place);
            continue;
        }
        if !meta.is_dir() {
            continue;
        }
        let went = match crate::studio_copies::bin::move_in(zomboid, "package", label, std::slice::from_ref(place)) {
            Ok(entry) => {
                binned.push(entry.id.clone());
                ("studio_bin".to_string(), entry.folder)
            }
            Err(bin_err) => match crate::disk_usage::to_recycle_bin(place) {
                Ok(()) => ("recycle".to_string(), place.to_string_lossy().to_string()),
                Err(recycle_err) => {
                    for id in binned.iter().rev() {
                        let _ = crate::studio_copies::bin::put_back(zomboid, id);
                    }
                    return Err(format!(
                        "The package was not deleted: {} could go neither to the Studio's bin ({}) nor to the Recycle Bin ({}). Close what uses it and try again.",
                        place.display(),
                        bin_err,
                        recycle_err
                    ));
                }
            },
        };
        copies += 1;
        first.get_or_insert(went);
    }
    for link in links {
        let _ = fs::remove_dir(link).or_else(|_| fs::remove_file(link));
    }
    let (to, folder) = first.unwrap_or_else(|| ("gone".into(), String::new()));
    Ok(PackageDeleted { to, folder, copies, list_error: None })
}

/// Deletes a package from the mod list and from disk the safe way: every copy goes to the Studio's
/// bin (or the Recycle Bin), never deleted for good, since it may hold the player's saved Merger
/// decisions (`draft_resolutions.json`) and files they put in by hand.
pub fn delete_merged_package(user_zomboid_dir: &str, mod_list_ini_path: &str, folder_name: &str) -> Result<PackageDeleted, String> {
    let candidates = package_folder_candidates(folder_name)?;

    let zomboid = crate::zomboid_folder::resolve(user_zomboid_dir)?;
    let user_dirs = [zomboid.clone()];
    let saved = crate::vfs::studio_paths();
    let mut extra_dirs = Vec::new();
    if !saved.pz_install_dir.is_empty() {
        extra_dirs.push(Path::new(&saved.pz_install_dir).join("mods"));
    }
    if !saved.workshop_dir.is_empty() {
        extra_dirs.push(Path::new(&saved.workshop_dir).join("mods"));
    }
    let places = package_copy_places(&user_dirs, &extra_dirs, &candidates);
    let mut outcome = put_package_copies_away(&zomboid, &candidates[0], &places)?;

    if !mod_list_ini_path.is_empty() {
        if let Ok(mut mod_list) = read_mod_list_ini(mod_list_ini_path) {
            mod_list.active_mods.retain(|id| !candidates.contains(id));
            outcome.list_error = crate::instance_manager::write_game_list(mod_list_ini_path, &mod_list.active_mods).err();
        }
    }

    Ok(outcome)
}

/// Adds a freshly published package to the saved load order and to the active profile, last,
/// so the Mod List agrees with `default.txt` instead of showing it as disabled. Not a package
/// built for another profile than the active one.
pub(crate) fn remember_package_in_saved_order(user_zomboid_dir: &str, package: &str, active_mods: &[String]) {
    let Ok(z_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) else {
        return;
    };
    if let (Some(owner), Some((active_id, _))) = (
        package_owner(&z_dir.join("mods").join(package)),
        crate::instance_manager::active_profile(user_zomboid_dir),
    ) {
        if owner != active_id {
            return;
        }
    }
    let master = z_dir.studio("PZModStudio_MasterLoadOrder.json");
    let mut load_order: Vec<String> = fs::read_to_string(&master)
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| {
            v.get("load_order").and_then(|a| a.as_array()).map(|a| {
                a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()
            })
        })
        .unwrap_or_default();
    if load_order.is_empty() {
        // Nothing saved yet: the list the game reads is the best order we have.
        load_order = active_mods.to_vec();
    } else {
        load_order.retain(|id| id != package);
        load_order.push(package.to_string());
    }
    let _ = crate::instance_manager::save_master_load_order(
        user_zomboid_dir.to_string(),
        load_order,
        active_mods.to_vec(),
        None,
    );
}

/// The package a publish goes to when nobody names one and no profile is active.
pub const DEFAULT_PACKAGE: &str = "Z_PZModStudio_MergedPatch";

/// The profile a package was last published for (`built_for_profile_id` in its metadata); None
/// for a package from before profiles were recorded, or published with no profile active.
pub(crate) fn package_owner(package_dir: &Path) -> Option<String> {
    let text = fs::read_to_string(package_dir.join("patch_metadata.json")).ok()?;
    let value: serde_json::Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    value
        .get("built_for_profile_id")?
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

/// Where a publish goes, and the package that was asked for when it belonged to another profile.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackageChoice {
    pub folder: String,
    pub instead_of: Option<String>,
}

/// The folder of the package made for a profile: `Z_PZModStudio_<name>_MergePatch`, the name in
/// plain letters and digits (anything else becomes `_`).
pub(crate) fn profile_package_folder(profile_name: &str) -> String {
    let mut out = String::new();
    for c in profile_name.chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.is_empty() && !out.ends_with('_') {
            out.push('_');
        }
    }
    let short: String = out.chars().take(40).collect();
    let short = short.trim_matches('_');
    format!("{}{}_MergePatch", PACKAGE_PREFIX, if short.is_empty() { "Profile" } else { short })
}

/// Which package a publish writes, so a package only ever holds the merges of the profile it was
/// built for.
///
/// `requested` is the package the caller named (the Merger's open one, a Diagnostics fix's);
/// `list_package` the Studio package the game's list loads last (used when none is named);
/// `profile` the active profile (id, name); `packages` every package folder with the profile it
/// was built for.
///
/// With no profile active, everything is as it always was: the named package, else the list's,
/// else `Z_PZModStudio_MergedPatch`. With profile P active a package is used when it was built
/// for P, or for no profile yet (from before profiles were recorded: P adopts it). One built for
/// another profile is never written: P's own package is used instead (one built for P, the one
/// named after P first), or a new one named after P.
pub fn choose_package_for_profile(
    requested: Option<&str>,
    list_package: Option<&str>,
    profile: Option<(&str, &str)>,
    packages: &[(String, Option<String>)],
) -> PackageChoice {
    let owner = |folder: &str| {
        packages
            .iter()
            .find(|(f, _)| f.eq_ignore_ascii_case(folder))
            .and_then(|(_, o)| o.as_deref())
    };
    let Some((profile_id, profile_name)) = profile else {
        let folder = requested.or(list_package).unwrap_or(DEFAULT_PACKAGE).to_string();
        return PackageChoice { folder, instead_of: None };
    };
    let ours = |folder: &str| owner(folder).map_or(true, |o| o == profile_id);
    match requested {
        Some(r) if ours(r) => return PackageChoice { folder: r.to_string(), instead_of: None },
        None => {
            if let Some(l) = list_package.filter(|l| ours(l)) {
                return PackageChoice { folder: l.to_string(), instead_of: None };
            }
        }
        _ => {}
    }
    let instead_of = requested.map(str::to_string);
    let named = profile_package_folder(profile_name);
    let mut own: Vec<&String> = packages
        .iter()
        .filter(|(_, o)| o.as_deref() == Some(profile_id))
        .map(|(f, _)| f)
        .collect();
    own.sort();
    if let Some(folder) = own.iter().find(|f| f.eq_ignore_ascii_case(&named)).or(own.first()) {
        return PackageChoice { folder: folder.to_string(), instead_of };
    }
    let taken = |name: &str| packages.iter().any(|(f, _)| f.eq_ignore_ascii_case(name));
    let mut folder = named.clone();
    let mut n = 2;
    while taken(&folder) {
        folder = format!("{}_{}", named, n);
        n += 1;
    }
    PackageChoice { folder, instead_of }
}

/// Every Studio package in the Zomboid folder's `mods`, with the profile it was built for.
fn packages_with_owners(mods_dir: &Path) -> Vec<(String, Option<String>)> {
    let Ok(entries) = fs::read_dir(mods_dir) else { return Vec::new() };
    entries
        .flatten()
        .filter(|e| e.path().is_dir())
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            let is_package = name.starts_with(PACKAGE_PREFIX) && !is_system_folder(&name) && !name.contains("Carrier");
            is_package.then(|| (name, package_owner(&e.path())))
        })
        .collect()
}

/// The packaged Studio package the game's list loads last, as `vfs::active_package_dir` finds it.
fn list_package_on_disk(mods_dir: &Path, mod_list_ini_path: &str) -> Option<String> {
    if mod_list_ini_path.is_empty() {
        return None;
    }
    let active = read_mod_list_ini(mod_list_ini_path).ok()?.active_mods;
    active.iter().rev().find_map(|entry| {
        let id = entry.trim().trim_start_matches('\\');
        if !id.starts_with(PACKAGE_PREFIX) || is_system_folder(id) || id.contains("Carrier") {
            return None;
        }
        let packaged = fs::read_to_string(mods_dir.join(id).join("patch_metadata.json"))
            .ok()
            .and_then(|t| serde_json::from_str::<serde_json::Value>(t.trim_start_matches('\u{feff}')).ok())
            .and_then(|v| v["is_packaged"].as_bool())
            .unwrap_or(false);
        packaged.then(|| id.to_string())
    })
}

/// `choose_package_for_profile` with what is on disk: the packages in `Zomboid/mods`, the game's
/// list and the active profile.
pub fn package_for_publish(user_zomboid_dir: &str, mod_list_ini_path: &str, requested: Option<&str>) -> PackageChoice {
    let Ok(z_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) else {
        let folder = requested.unwrap_or(DEFAULT_PACKAGE).to_string();
        return PackageChoice { folder, instead_of: None };
    };
    let mods_dir = z_dir.join("mods");
    let packages = packages_with_owners(&mods_dir);
    let list_package = if requested.is_none() { list_package_on_disk(&mods_dir, mod_list_ini_path) } else { None };
    let profile = crate::instance_manager::active_profile(user_zomboid_dir);
    choose_package_for_profile(
        requested,
        list_package.as_deref(),
        profile.as_ref().map(|(id, name)| (id.as_str(), name.as_str())),
        &packages,
    )
}

#[cfg(test)]
mod active_list_tests {
    use super::*;

    #[test]
    fn the_mods_on_are_the_game_s_list_not_the_studio_s_older_copy() {
        let z = std::env::temp_dir().join(format!("pzms-active-disk-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(z.join("mods")).unwrap();
        std::fs::write(z.join("PZModStudio_MasterLoadOrder.json"), r#"{"active_mod_ids":["X","Y"]}"#).unwrap();
        let dirs = [z.clone()];
        let only_master = active_ids_in(&dirs, "");
        assert_eq!(only_master, ["X", "Y"].iter().map(|s| s.to_string()).collect(), "no game list yet: the master");
        // A profile's members took X out: default.txt has only Y, the master still X.
        std::fs::write(z.join("mods").join("default.txt"), crate::load_order::ini_parser::build_default_txt(&["Y".to_string()], &[])).unwrap();
        let ini = z.join("mods").join("ModListData.ini").to_string_lossy().to_string();
        for path in [ini.as_str(), ""] {
            assert_eq!(active_ids_in(&dirs, path), ["Y"].iter().map(|s| s.to_string()).collect(), "{}", path);
        }
        let _ = std::fs::remove_dir_all(&z);
    }
}

#[cfg(test)]
mod package_choice_tests {
    use super::*;

    fn pkgs(list: &[(&str, Option<&str>)]) -> Vec<(String, Option<String>)> {
        list.iter().map(|(f, o)| (f.to_string(), o.map(str::to_string))).collect()
    }

    const OTHER: &str = "Z_PZModStudio_Test_Profile_MergePatch";
    const VIEW: Option<(&str, &str)> = Some(("vp", "My profile"));

    #[test]
    fn no_profile_keeps_the_old_choice() {
        let p = pkgs(&[(OTHER, Some("test"))]);
        assert_eq!(choose_package_for_profile(Some(OTHER), None, None, &p).folder, OTHER);
        assert_eq!(choose_package_for_profile(None, Some(OTHER), None, &p).folder, OTHER);
        assert_eq!(choose_package_for_profile(None, None, None, &p).folder, DEFAULT_PACKAGE);
    }

    #[test]
    fn a_package_built_for_another_profile_is_never_written() {
        let p = pkgs(&[(OTHER, Some("test"))]);
        let choice = choose_package_for_profile(Some(OTHER), None, VIEW, &p);
        assert_eq!(choice.folder, "Z_PZModStudio_My_profile_MergePatch");
        assert_eq!(choice.instead_of.as_deref(), Some(OTHER));
        // Not named, but on in the list: not used either, and nothing to say it replaced.
        let auto = choose_package_for_profile(None, Some(OTHER), VIEW, &p);
        assert_eq!(auto.folder, "Z_PZModStudio_My_profile_MergePatch");
        assert_eq!(auto.instead_of, None);
    }

    #[test]
    fn the_profiles_own_package_is_used() {
        let p = pkgs(&[(OTHER, Some("test")), ("Z_PZModStudio_Mine", Some("vp"))]);
        assert_eq!(choose_package_for_profile(Some("Z_PZModStudio_Mine"), None, VIEW, &p).folder, "Z_PZModStudio_Mine");
        assert_eq!(choose_package_for_profile(None, Some("Z_PZModStudio_Mine"), VIEW, &p).folder, "Z_PZModStudio_Mine");
        let redirected = choose_package_for_profile(Some(OTHER), None, VIEW, &p);
        assert_eq!(redirected, PackageChoice { folder: "Z_PZModStudio_Mine".into(), instead_of: Some(OTHER.into()) });
        // Nothing on in the list: still the profile's own, not a new one.
        assert_eq!(choose_package_for_profile(None, None, VIEW, &p).folder, "Z_PZModStudio_Mine");
    }

    #[test]
    fn the_one_named_after_the_profile_comes_first() {
        let p = pkgs(&[("Z_PZModStudio_Aaa", Some("vp")), ("Z_PZModStudio_My_profile_MergePatch", Some("vp"))]);
        assert_eq!(choose_package_for_profile(None, None, VIEW, &p).folder, "Z_PZModStudio_My_profile_MergePatch");
    }

    #[test]
    fn a_package_from_before_profiles_is_adopted() {
        let p = pkgs(&[(DEFAULT_PACKAGE, None)]);
        assert_eq!(choose_package_for_profile(Some(DEFAULT_PACKAGE), None, VIEW, &p).folder, DEFAULT_PACKAGE);
        assert_eq!(choose_package_for_profile(None, Some(DEFAULT_PACKAGE), VIEW, &p).folder, DEFAULT_PACKAGE);
        // A brand-new name the caller made is the caller's.
        assert_eq!(choose_package_for_profile(Some("Z_PZModStudio_New"), None, VIEW, &p).folder, "Z_PZModStudio_New");
    }

    #[test]
    fn a_new_package_takes_a_free_name() {
        let p = pkgs(&[
            (OTHER, Some("test")),
            ("Z_PZModStudio_My_profile_MergePatch", Some("other")),
            ("Z_PZModStudio_My_profile_MergePatch_2", None),
        ]);
        let choice = choose_package_for_profile(Some(OTHER), None, VIEW, &p);
        assert_eq!(choice.folder, "Z_PZModStudio_My_profile_MergePatch_3");
    }

    #[test]
    fn profile_names_make_plain_folders() {
        assert_eq!(profile_package_folder("Test profile"), "Z_PZModStudio_Test_profile_MergePatch");
        assert_eq!(profile_package_folder("  Más/Mods: 2!  "), "Z_PZModStudio_M_s_Mods_2_MergePatch");
        assert_eq!(profile_package_folder("日本"), "Z_PZModStudio_Profile_MergePatch");
        assert!(to_package_folder(&profile_package_folder("a<b>c")).is_ok());
    }
}

#[cfg(test)]
mod package_delete_tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("pzms_pkgdel_{}_{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_deleted_package_goes_to_the_studio_bin_with_the_players_files() {
        let z = temp("bin");
        let pkg = z.join("mods").join("Z_PZModStudio_Test");
        fs::create_dir_all(pkg.join("media/lua/client")).unwrap();
        fs::write(pkg.join("draft_resolutions.json"), "{\"a\":1}").unwrap();
        fs::write(pkg.join("media/lua/client/Hand.lua"), "-- mine").unwrap();
        let carrier = z.join("Workshop/PZModStudioCarrier/Contents/mods/Z_PZModStudio_Test");
        fs::create_dir_all(&carrier).unwrap();
        fs::write(carrier.join("mod.info"), "id=Z_PZModStudio_Test").unwrap();

        let candidates = package_folder_candidates("Z_PZModStudio_Test").unwrap();
        let places = package_copy_places(std::slice::from_ref(&z), &[], &candidates);
        assert_eq!(places[0], pkg, "the player's own copy comes first");
        let out = put_package_copies_away(&z, &candidates[0], &places).unwrap();

        assert_eq!(out.to, "studio_bin");
        assert_eq!(out.copies, 2);
        assert!(!pkg.exists() && !carrier.exists());
        let kept = Path::new(&out.folder).join("Z_PZModStudio_Test");
        assert!(kept.starts_with(z.join("PZModStudio_Bin")));
        assert_eq!(fs::read_to_string(kept.join("draft_resolutions.json")).unwrap(), "{\"a\":1}");
        assert_eq!(fs::read_to_string(kept.join("media/lua/client/Hand.lua")).unwrap(), "-- mine");
        // Listed in the Studio's bin, and "Put back" returns it.
        let entries = crate::studio_copies::bin::entries(&z);
        assert_eq!(entries.len(), 2);
        assert!(entries.iter().all(|e| e.kind == "package"));
        let main = entries.iter().find(|e| e.folder == out.folder).unwrap();
        crate::studio_copies::bin::put_back(&z, &main.id).unwrap();
        assert!(pkg.join("draft_resolutions.json").is_file());
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn nothing_on_disk_is_gone_and_nothing_is_made() {
        let z = temp("none");
        let candidates = package_folder_candidates("Z_PZModStudio_Nothing").unwrap();
        let places = package_copy_places(std::slice::from_ref(&z), &[], &candidates);
        let out = put_package_copies_away(&z, &candidates[0], &places).unwrap();
        assert_eq!(out.to, "gone");
        assert_eq!(out.copies, 0);
        assert!(!z.join("PZModStudio_Bin").exists());
        let _ = fs::remove_dir_all(&z);
    }
}

#[cfg(test)]
mod refused_list_tests {
    use super::*;

    fn folder(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-refused-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("mods")).unwrap();
        fs::write(dir.join("mods").join("default.txt"), "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        dir
    }

    fn list_of(dir: &Path) -> String {
        dir.join("mods").join("default.txt").to_string_lossy().to_string()
    }

    #[test]
    fn making_renaming_and_deleting_a_package_say_a_list_the_studio_refused_to_write() {
        let _home = crate::zomboid_folder::empty_test_home();
        let mine = folder("mine");
        let other = folder("other");
        let z = mine.to_string_lossy().to_string();
        let _chosen = crate::zomboid_folder::test_chosen(&z);

        let made = create_merged_package(&z, &list_of(&other), "Mix", None).unwrap();
        assert!(made.list_error.as_deref().unwrap_or("").contains("not in the chosen Zomboid folder"), "{:?}", made.list_error);
        let renamed = rename_merged_package(&z, &list_of(&other), &made.folder_name, "Mix Two", None).unwrap();
        assert!(renamed.list_error.is_some());
        let deleted = delete_merged_package(&z, &list_of(&other), &renamed.folder_name).unwrap();
        assert!(deleted.list_error.is_some());

        let made = create_merged_package(&z, &list_of(&mine), "Mix", None).unwrap();
        assert_eq!(made.list_error, None);
        let renamed = rename_merged_package(&z, &list_of(&mine), &made.folder_name, "Mix Two", None).unwrap();
        assert_eq!(renamed.list_error, None);
        let deleted = delete_merged_package(&z, &list_of(&mine), &renamed.folder_name).unwrap();
        assert_eq!(deleted.list_error, None);

        let _ = fs::remove_dir_all(&mine);
        let _ = fs::remove_dir_all(&other);
    }
}
