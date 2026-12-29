//! Writing a package to disk as a mod the game reads, one file at a time or all at once, and taking it back out.

use super::*;

/// `media/...` as the package stores it, so the same file written two ways compares equal.
pub(crate) fn normalise_media_path(path: &str) -> String {
    let p = path.replace('\\', "/");
    let p = p.trim_start_matches("./").to_string();
    if p.starts_with("media/") { p } else { format!("media/{}", p.trim_start_matches('/')) }
}

/// The files the package's last publish wrote, from the metadata it left behind. Without that
/// metadata nothing is assumed, and nothing is deleted.
pub(crate) fn previously_written(patch_mod_dir: &Path) -> Vec<String> {
    let Ok(text) = fs::read_to_string(patch_mod_dir.join("patch_metadata.json")) else {
        return Vec::new();
    };
    serde_json::from_str::<MasterPatchMetadata>(&text)
        .map(|meta| meta.merged_file_paths)
        .unwrap_or_default()
}

/// The package's metadata after a publish: what this publish knows replaces its keys, the rest of
/// the file stays (the description and visibility the package was given), and it records the
/// profile it was built under.
pub(crate) fn metadata_after_publish(previous: Option<&str>, meta: &MasterPatchMetadata, profile: Option<(&str, &str)>) -> String {
    let mut value = previous
        .and_then(|t| serde_json::from_str::<serde_json::Value>(t.trim_start_matches('\u{feff}')).ok())
        .filter(|v| v.is_object())
        .unwrap_or_else(|| serde_json::json!({}));
    if let (Some(obj), Ok(serde_json::Value::Object(new))) = (value.as_object_mut(), serde_json::to_value(meta)) {
        obj.extend(new);
        match profile {
            Some((id, name)) => {
                obj.insert("built_for_profile_id".into(), id.into());
                obj.insert("built_for_profile_name".into(), name.into());
            }
            None => {
                obj.remove("built_for_profile_id");
                obj.remove("built_for_profile_name");
            }
        }
    }
    serde_json::to_string_pretty(&value).unwrap_or_default()
}

/// Generates a synthetic master patch mod under Zomboid/mods/<package_folder_name> and updates ModListData.ini.
/// Whether `text` is a single `{...}` with nothing but blanks around it. Lenient like the game's
/// own reader (unquoted keys and a trailing comma pass): only the outer shape is checked.
pub fn is_one_json_object(text: &str) -> bool {
    let body = text.trim_start_matches('\u{feff}').trim();
    if !body.starts_with('{') {
        return false;
    }
    let (mut depth, mut in_string, mut escaped) = (0i32, false, false);
    for (i, c) in body.char_indices() {
        if in_string {
            match c {
                _ if escaped => escaped = false,
                '\\' => escaped = true,
                '"' => in_string = false,
                _ => {}
            }
            continue;
        }
        match c {
            '"' => in_string = true,
            '{' | '[' => depth += 1,
            '}' | ']' => {
                depth -= 1;
                if depth == 0 {
                    return body[i + 1..].trim().is_empty();
                }
            }
            _ => {}
        }
    }
    false
}

/// The objects of a file the old Merger glued together (`{...}` blocks with `-- ===` lines
/// between) as one object, later keys winning as the game would read them file after file.
/// None when a block is not readable JSON.
pub fn join_glued_json(text: &str) -> Option<String> {
    let body: String = text
        .trim_start_matches('\u{feff}')
        .lines()
        .filter(|l| !l.trim_start().starts_with("--") && !l.trim_start().starts_with("/*"))
        .collect::<Vec<_>>()
        .join("\n");
    let mut merged = serde_json::Map::new();
    let mut found = false;
    for value in serde_json::Deserializer::from_str(&body).into_iter::<serde_json::Value>() {
        match value.ok()? {
            serde_json::Value::Object(map) => {
                found = true;
                merged.extend(map);
            }
            _ => return None,
        }
    }
    found.then(|| serde_json::to_string_pretty(&serde_json::Value::Object(merged)).ok()).flatten().map(|s| s + "\n")
}

/// The package written is the active profile's (see `choose_package_for_profile`): one built for
/// another profile is never written or switched on; the active profile's own package is published
/// instead, and the result says so (`instead_of`).
pub fn generate_master_patch(req: MasterPatchRequest) -> Result<MasterPatchResult, String> {
    publish_package(req, true, None)
}

/// Refuses a change to a package while the game runs: it holds the package's files open, so the
/// package cannot be replaced, and a change half made is worse than none.
pub fn refuse_package_change_while_game_runs() -> Result<(), String> {
    match crate::sandbox::find_running_pz_pid() {
        Some(pid) => Err(format!(
            "The game is running (PID {}) and holds the package's files, so it cannot be changed now. Close the game, then try again. Nothing was changed.",
            pid
        )),
        None => Ok(()),
    }
}

/// The drafts a publish writes into the package, when the caller decided them: (package folder,
/// drafts). They go into the staged copy and reach the disk only with the package itself, so a
/// publish that fails leaves the drafts as they were.
type DraftsForPublish = Option<(String, std::collections::HashMap<String, DraftResolutionItem>)>;

/// `for_profile`: the package is chosen for the active profile (every publish but taking a file
/// out). Without it the named package is written in place, and one built for another profile
/// keeps its profile, its list and its place (on or off) in the game's list.
pub(super) fn publish_package(req: MasterPatchRequest, for_profile: bool, drafts: DraftsForPublish) -> Result<MasterPatchResult, String> {
    let requested = match req.package_folder_name.as_deref().map(str::trim).filter(|n| !n.is_empty()) {
        Some(name) => Some(to_package_folder(name)?),
        None => None,
    };
    let choice = if for_profile {
        package_for_publish(&req.user_zomboid_dir, &req.mod_list_ini_path, requested.as_deref())
    } else {
        PackageChoice { folder: requested.clone().unwrap_or_else(|| DEFAULT_PACKAGE.to_string()), instead_of: None }
    };
    let clean_pkg_name = to_package_folder(&choice.folder)?;
    // The caller's drafts count only for the package they were read from.
    let given_drafts = drafts.filter(|(pkg, _)| *pkg == clean_pkg_name).map(|(_, d)| d);
    let zomboid_dir = req.user_zomboid_dir.clone();
    let drafts_now = || given_drafts.clone().unwrap_or_else(|| get_draft_resolutions(&zomboid_dir, &clean_pkg_name));

    let display_name = if clean_pkg_name.starts_with("Z_PZModStudio_") {
        clean_pkg_name["Z_PZModStudio_".len()..].to_string().replace('_', " ")
    } else {
        clean_pkg_name.clone()
    };

    let zomboid = crate::zomboid_folder::resolve(&req.user_zomboid_dir)?;
    let primary_dir = zomboid.join("mods").join(&clean_pkg_name);
    // Built for another profile than the active one (only when written in place): what it was
    // built for stays, and the game's list is left alone.
    let active_profile = crate::instance_manager::active_profile(&req.user_zomboid_dir);
    let foreign_owner = package_owner(&primary_dir)
        .filter(|owner| active_profile.as_ref().is_some_and(|(id, _)| id != owner));

    // Refuse the whole request up front if any path would escape the package folder, or a text
    // file the game reads as one JSON object (Translate/*.json) is not one: the game throws on
    // the load of a broken one, and a merge once glued two objects together with Lua comments.
    // A draft saved before the Merger knew better is mended on the way: its objects joined.
    let mut req = req;
    // A file put in on its own goes out with every publish (the request's copy wins).
    let kept_drafts = drafts_now();
    for draft in kept_drafts.into_values().filter(|d| d.kept && d.status == "RESOLVED") {
        if !req.merged_files.iter().any(|f| f.relative_path == draft.relative_path) {
            req.merged_files.push(MergedFilePayload { relative_path: draft.relative_path, content: draft.resolved_content });
        }
    }
    for file in &mut req.merged_files {
        if file.relative_path.to_lowercase().ends_with(".json") && !is_one_json_object(&file.content) {
            if let Some(mended) = join_glued_json(&file.content) {
                file.content = mended;
            }
        }
    }
    for file in &req.merged_files {
        safe_join(&primary_dir, &file.relative_path)?;
        if file.relative_path.to_lowercase().ends_with(".json") && !is_one_json_object(&file.content) {
            return Err(format!(
                "{} is not one JSON object (two pasted together, or text after it), so the game could not read it. Nothing was published.",
                file.relative_path
            ));
        }
    }

    let polyfill_lua_content = generate_master_polyfill_lua();

    let png_256 = get_preview_png_bytes();

    // What this publish will contain, so what the last one left behind can be told apart from
    // what somebody else put in the package.
    let now_writing: std::collections::HashSet<String> =
        req.merged_files.iter().map(|f| normalise_media_path(&f.relative_path)).collect();

    // The package is built next to the game's mods folder and swapped in at the end, so the game
    // (or a crash halfway) never sees half a publish. The copy starts from what the package holds
    // now, so files placed in it by hand, its drafts and its pictures come along.
    crate::jobs::note_for("merger_package", "staging");
    let staging_root = zomboid.join("PZModStudio_Staging");
    let stage = staging_root.join(format!("{}.new", clean_pkg_name));
    let _ = force_remove_dir_all(&stage); // left by a publish that was interrupted
    fs::create_dir_all(&staging_root).map_err(|e| e.to_string())?;
    if primary_dir.is_dir() {
        copy_dir_all(&primary_dir, &stage).map_err(|e| {
            let _ = force_remove_dir_all(&stage);
            format!("Could not copy the package to stage the publish: {}", e)
        })?;
    } else {
        fs::create_dir_all(&stage).map_err(|e| e.to_string())?;
    }

    // The package keeps the name and description it was given (create, rename); only a package
    // without them gets the default ones.
    let (kept_name, kept_description) = read_name_and_description(&primary_dir.join("mod.info"));
    let mut mod_info_content = String::new();
    // The old default form ("PZ Mod Studio Patch: X") takes the family's ("PZ Mod Studio - Merged Package - X").
    let name = kept_name.map(|n| crate::studio_mods::current_package_name(&n)).unwrap_or_else(|| crate::studio_mods::package_title(&display_name));
    mod_info_content.push_str(&format!("name={}\r\n", name));
    mod_info_content.push_str(&format!("id={}\r\n", clean_pkg_name));
    mod_info_content.push_str(&format!(
        "description={}\r\n",
        kept_description.unwrap_or_else(|| "Auto-generated compatibility patch package generated by Project Zomboid Mod Studio.".to_string())
    ));
    mod_info_content.push_str("poster=poster.png\r\n");
    mod_info_content.push_str("icon=icon.png\r\n");
    mod_info_content.push_str("modversion=1.0.0\r\n");
    mod_info_content.push_str("pzversion=41,42\r\n");
    mod_info_content.push_str("versionMin=41.00\r\n");
    mod_info_content.push_str("author=PZ Mod Studio\r\n");

    crate::jobs::note_for("merger_package", "writing");
    let built = (|| -> Result<usize, String> {
        let patch_mod_dir = &stage;
        let mut files_written = 0;

        // Only what a previous publish wrote and this one does not is removed.
        //
        // This used to delete `media/` and `42/` whole, which also deleted files the package held
        // for other reasons -- a mod's own file patched by hand, for instance -- without a word.
        // A merge of two unrelated files, run from Mod Health, silently took such a patch with it.
        for old in previously_written(patch_mod_dir) {
            if now_writing.contains(&normalise_media_path(&old)) {
                continue;
            }
            remove_published_file(patch_mod_dir, &old);
        }
        // The shim is rewritten below; an older copy must not survive under another name.
        for root in [patch_mod_dir.join("media"), patch_mod_dir.join("42").join("media")] {
            let _ = fs::remove_file(root.join("lua").join("shared").join("Z_PZModStudio_Polyfills.lua"));
        }

        // A picture placed in the package by hand stays.
        let write_png = |path: PathBuf| {
            if !path.exists() {
                let _ = fs::write(path, &png_256);
            }
        };

        // 1. Top level mod.info and media/
        fs::write(patch_mod_dir.join("mod.info"), &mod_info_content).map_err(|e| e.to_string())?;
        write_png(patch_mod_dir.join("poster.png"));
        write_png(patch_mod_dir.join("icon.png"));

        let media_dir = patch_mod_dir.join("media");
        let _ = fs::create_dir_all(&media_dir);
        let _ = fs::write(media_dir.join("mod.info"), &mod_info_content);
        write_png(media_dir.join("poster.png"));
        write_png(media_dir.join("icon.png"));

        // 2. Build 42 native subfolder structure (42/mod.info and 42/media/)
        let dir_42 = patch_mod_dir.join("42");
        let _ = fs::create_dir_all(&dir_42);
        fs::write(dir_42.join("mod.info"), &mod_info_content).map_err(|e| e.to_string())?;
        write_png(dir_42.join("poster.png"));
        write_png(dir_42.join("icon.png"));

        let media_42_dir = dir_42.join("media");
        let _ = fs::create_dir_all(&media_42_dir);
        let _ = fs::write(media_42_dir.join("mod.info"), &mod_info_content);

        // Write merged files to both top level and 42/ subfolder
        let mut failed: Vec<String> = Vec::new();
        for file in &req.merged_files {
            if file.relative_path.contains("sandbox-options.txt") || file.content.starts_with("-- vanilla file not present") {
                continue;
            }
            for root in [patch_mod_dir, &dir_42] {
                let dest_path = safe_join(root, &file.relative_path)?;
                if let Some(parent) = dest_path.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                if let Err(e) = fs::write(&dest_path, &file.content) {
                    failed.push(format!("{} ({})", file.relative_path, e));
                }
            }
            files_written += 1;
        }
        // A package half written is not published: the game would load part of the merges.
        if !failed.is_empty() {
            failed.dedup();
            return Err(format!("These files could not be written into the package: {}", failed.join(", ")));
        }

        // Polyfills in both media/lua/shared and 42/media/lua/shared
        for shared in [media_dir.join("lua").join("shared"), media_42_dir.join("lua").join("shared")] {
            let _ = fs::create_dir_all(&shared);
            fs::write(shared.join("Z_PZModStudio_Polyfills.lua"), &polyfill_lua_content).map_err(|e| e.to_string())?;
        }

        // The shim's per-mod switches, as Settings left them, so a fresh package honours them.
        write_patch_switches_into(patch_mod_dir, &patch_switches_lua(&read_patch_switches(&req.user_zomboid_dir)));

        // Nothing else is written: a package carries merged files and the shim, and leaves the
        // game's own screens alone. It used to replace the in-game mod-order screen's "Auto"
        // button with a message saying sorting was locked by the Studio, which is not the
        // Studio's to take away — the next save of the mod list puts its order back anyway.
        Ok(files_written)
    })();
    let files_written = match built {
        Ok(n) => n,
        Err(e) => {
            let _ = force_remove_dir_all(&stage);
            return Err(e);
        }
    };

    // 2. The package goes last in the list the game reads, where a patch has to be to win. Its
    //    metadata and drafts are written into the staged copy, so they arrive with the files.
    crate::jobs::note_for("merger_package", "activating");
    let mod_list = if req.mod_list_ini_path.is_empty() { None } else { read_mod_list_ini(&req.mod_list_ini_path).ok() };
    let previous = fs::read_to_string(stage.join("patch_metadata.json")).ok();
    let previous_meta = previous
        .as_deref()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(t.trim_start_matches('\u{feff}')).ok());
    let mod_list = mod_list.map(|mut mod_list| {
        if foreign_owner.is_none() {
            // Other packages are the user's and stay. Only this one moves, and the package this
            // one was published instead of (another profile's) makes way for it.
            mod_list.active_mods.retain(|id| id != &clean_pkg_name && Some(id) != choice.instead_of.as_ref());
            mod_list.active_mods.push(clean_pkg_name.clone());
        }
        mod_list
    });
    if let Some(mod_list) = &mod_list {
        let merged_file_paths: Vec<String> = req.merged_files.iter().map(|f| f.relative_path.clone()).collect();
        let timestamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs().to_string())
            .unwrap_or_default();

        let previous_str = |key: &str| previous_meta.as_ref().and_then(|v| v.get(key)).and_then(|v| v.as_str()).unwrap_or_default().to_string();
        let (packaged_mod_ids, profile) = match &foreign_owner {
            // Another profile's package keeps the list and the profile it was built for.
            Some(owner) => (
                previous_meta
                    .as_ref()
                    .and_then(|v| v.get("packaged_mod_ids"))
                    .and_then(|v| serde_json::from_value::<Vec<String>>(v.clone()).ok())
                    .unwrap_or_default(),
                Some((owner.clone(), previous_str("built_for_profile_name"))),
            ),
            None => (mod_list.active_mods.clone(), active_profile.clone()),
        };
        let meta = MasterPatchMetadata {
            is_packaged: true,
            created_at: format!("Epoch-{}", timestamp),
            packaged_mod_ids,
            merged_file_paths,
        };
        let meta_json = metadata_after_publish(previous.as_deref(), &meta, profile.as_ref().map(|(id, name)| (id.as_str(), name.as_str())));
        let _ = fs::write(stage.join("patch_metadata.json"), &meta_json);
    }
    if mod_list.is_some() || given_drafts.is_some() {
        // Every merged file is kept as a resolved draft, so it stays resolved when the package is
        // unpacked or reopened. Written into the staged copy: the drafts change only if the
        // package itself is replaced.
        let mut draft_resolutions = drafts_now();
        for file in &req.merged_files {
            let kept = draft_resolutions.get(&file.relative_path).is_some_and(|d| d.kept);
            draft_resolutions.insert(
                file.relative_path.clone(),
                DraftResolutionItem {
                    relative_path: file.relative_path.clone(),
                    resolved_content: file.content.clone(),
                    status: "RESOLVED".to_string(),
                    kept,
                },
            );
        }
        if let Ok(draft_json) = serde_json::to_string_pretty(&draft_resolutions) {
            let _ = fs::write(stage.join("draft_resolutions.json"), &draft_json);
        }
    }

    swap_into_place(&stage, &primary_dir, &staging_root.join(format!("{}.old", clean_pkg_name)))?;

    let mut list_error = None;
    if let Some(mod_list) = mod_list.filter(|_| foreign_owner.is_none()) {
        // The Mod List reads the saved order, not default.txt, so put the package there too:
        // without this it comes back as disabled and the next toggle drops it again.
        remember_package_in_saved_order(&req.user_zomboid_dir, &clean_pkg_name, &mod_list.active_mods);
        list_error = crate::instance_manager::write_game_list(&req.mod_list_ini_path, &mod_list.active_mods).err();
    }

    Ok(MasterPatchResult {
        success: true,
        patch_mod_dir: primary_dir.to_string_lossy().to_string(),
        files_written,
        polyfill_shim_written: true,
        package_folder: clean_pkg_name,
        instead_of: choice.instead_of,
        list_error,
    })
}

/// The `name=` and `description=` a package's `mod.info` carries, if any.
fn read_name_and_description(mod_info: &Path) -> (Option<String>, Option<String>) {
    let Ok(text) = fs::read_to_string(mod_info) else {
        return (None, None);
    };
    let field = |key: &str| {
        text.lines()
            .find_map(|l| l.trim().strip_prefix(key).map(|v| v.trim().to_string()))
            .filter(|v| !v.is_empty())
    };
    (field("name="), field("description="))
}

/// Removes one file a publish wrote, from the package's top level and its `42/` folder.
fn remove_published_file(package_dir: &Path, relative: &str) {
    // The list is read from the package's own metadata, which an installed archive can carry
    // too: only paths that stay inside the package are touched.
    let inner = relative.trim_start_matches("media/").trim_start_matches("media\\");
    for root in [package_dir.to_path_buf(), package_dir.join("42")] {
        if let Ok(p) = safe_join(&root, relative) {
            let _ = fs::remove_file(p);
        }
        if let Ok(p) = safe_join(&root, inner) {
            let _ = fs::remove_file(p);
        }
    }
}

/// Copies a folder tree. Links are not followed: a package holds plain files.
fn copy_dir_all(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        let target = to.join(entry.file_name());
        if kind.is_dir() {
            copy_dir_all(&entry.path(), &target)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

/// Puts the staged package where the game reads it. The current one is moved aside first and
/// comes back if the staged one cannot take its place, so a failed swap changes nothing.
fn swap_into_place(stage: &Path, live: &Path, aside: &Path) -> Result<(), String> {
    let _ = force_remove_dir_all(aside);
    let had_live = live.exists();
    if had_live {
        #[cfg(test)]
        let moved = if tests_hook::SWAP_FAILS.with(|f| f.get()) {
            Err(std::io::Error::new(std::io::ErrorKind::PermissionDenied, "Access is denied. (test)"))
        } else {
            fs::rename(live, aside)
        };
        #[cfg(not(test))]
        let moved = fs::rename(live, aside);
        if let Err(e) = moved {
            let _ = force_remove_dir_all(stage);
            return Err(format!(
                "The package is in use and could not be replaced ({}). Close the game or any window showing its folder, then publish again.",
                e
            ));
        }
    }
    if let Err(e) = fs::rename(stage, live) {
        if had_live {
            let _ = fs::rename(aside, live);
        }
        let _ = force_remove_dir_all(stage);
        return Err(format!("The published package could not be put in place: {}", e));
    }
    let _ = force_remove_dir_all(aside);
    Ok(())
}

/// A file's path as a package keeps it: `media/...`, with forward slashes. The publish writes every
/// file into both layouts itself, so a path given as a mod's own (`42/media/...`, `common/media/...`)
/// loses that first folder; kept, it became a second copy in `42/42/media/...` that the game never reads.
fn package_relative_path(raw: &str) -> String {
    let mut path = raw.trim().replace('\\', "/");
    while let Some(rest) = path.strip_prefix("./").or_else(|| path.strip_prefix('/')) {
        path = rest.to_string();
    }
    if let Some((first, rest)) = path.split_once('/') {
        let layout = first == "common" || crate::load_order::mod_info::version_dir_int(first).is_some();
        if layout && rest.starts_with("media/") {
            return rest.to_string();
        }
    }
    path
}

/// Puts one more file into a package the user already has, by the same publish the Merger runs:
/// every resolved draft the package holds is published again, plus this one. Nothing the package
/// held is dropped, and a packaged package stays packaged.
///
/// This is how one file gets into a published package without unpacking it: unpacking deletes
/// every published file from the game until the next publish, which is a lot to pay for one
/// corrected `require`.
pub fn publish_file_into_package(
    user_zomboid_dir: &str,
    mod_list_ini_path: &str,
    package_folder_name: &str,
    relative_path: &str,
    content: &str,
) -> Result<MasterPatchResult, String> {
    // No package named (an agent's call): the active profile's. One built for another profile
    // is not written: the active profile's own package takes the file, with what it holds.
    let requested = match package_folder_name.trim() {
        "" => None,
        name => Some(to_package_folder(name)?),
    };
    let choice = package_for_publish(user_zomboid_dir, mod_list_ini_path, requested.as_deref());
    let package = to_package_folder(&choice.folder)?;
    let relative_path = package_relative_path(relative_path);
    let relative_path = relative_path.as_str();
    let mut drafts = get_draft_resolutions(user_zomboid_dir, &package);
    let mut merged_files: Vec<MergedFilePayload> = drafts
        .values()
        .filter(|d| d.status == "RESOLVED" && d.relative_path != relative_path)
        .map(|d| MergedFilePayload { relative_path: d.relative_path.clone(), content: d.resolved_content.clone() })
        .collect();
    merged_files.push(MergedFilePayload { relative_path: relative_path.to_string(), content: content.to_string() });
    // Put in on its own: kept for every later publish. Marked in the drafts the publish writes
    // with the package, so a publish that fails changes no draft.
    drafts.insert(
        relative_path.to_string(),
        DraftResolutionItem {
            relative_path: relative_path.to_string(),
            resolved_content: content.to_string(),
            status: "RESOLVED".to_string(),
            kept: true,
        },
    );
    let result = publish_package(
        MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: user_zomboid_dir.to_string(),
            mod_list_ini_path: mod_list_ini_path.to_string(),
            merged_files,
            package_folder_name: Some(package.clone()),
        },
        true,
        Some((package.clone(), drafts)),
    )?;
    Ok(MasterPatchResult { instead_of: choice.instead_of, ..result })
}

/// Takes one file out of a package, published in place: its draft goes, everything else the
/// package holds is published again without it, and the game reads the mod's own copy of that
/// file on its next launch. `file` is the path in the package, or just the file's name.
pub fn remove_file_from_package(
    user_zomboid_dir: &str,
    mod_list_ini_path: &str,
    package_folder_name: &str,
    file: &str,
) -> Result<MasterPatchResult, String> {
    let package = to_package_folder(package_folder_name)?;
    let wanted = file.replace('\\', "/");
    let mut drafts = get_draft_resolutions(user_zomboid_dir, &package);
    let Some(path) = drafts
        .keys()
        .find(|k| **k == wanted || k.ends_with(&format!("/{}", wanted)))
        .cloned()
    else {
        return Err(format!("{} holds no copy of {}.", package, file));
    };
    // The draft goes with the package: it is left out of the drafts the publish writes into the
    // staged copy, so if the package cannot be replaced (the game holds it) the draft, the file
    // and the metadata all stay as they were, and taking it out again works.
    drafts.remove(&path);

    let merged_files = drafts
        .values()
        .filter(|d| d.status == "RESOLVED")
        .map(|d| MergedFilePayload { relative_path: d.relative_path.clone(), content: d.resolved_content.clone() })
        .collect();
    publish_package(
        MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: user_zomboid_dir.to_string(),
            mod_list_ini_path: mod_list_ini_path.to_string(),
            merged_files,
            package_folder_name: Some(package.clone()),
        },
        false,
        Some((package, drafts)),
    )
}

/// Takes out of a package what its publish wrote -- the merged files, the shim, the switches and
/// the `media/` and `42/` copies of `mod.info` -- and leaves anything else that is in there, such
/// as a file placed by hand. Folders left empty go too. The top `mod.info`, the pictures, the
/// metadata and the drafts stay: the package is still there to reopen and publish again.
fn unpublish_in_place(dir: &Path) {
    for old in previously_written(dir) {
        remove_published_file(dir, &old);
    }
    for media in [dir.join("media"), dir.join("42").join("media")] {
        let shared = media.join("lua").join("shared");
        let _ = fs::remove_file(shared.join("Z_PZModStudio_Polyfills.lua"));
        let _ = fs::remove_file(shared.join("Z_PZModStudio_Patches.lua"));
        let _ = fs::remove_file(media.join("mod.info"));
    }
    for generated in ["mod.info", "poster.png", "icon.png"] {
        let _ = fs::remove_file(dir.join("42").join(generated));
    }
    for name in ["poster.png", "icon.png"] {
        let _ = fs::remove_file(dir.join("media").join(name));
    }
    for root in [dir.join("media"), dir.join("42")] {
        remove_empty_dirs(&root);
    }
}

/// Removes `dir` and the folders under it that hold no file.
fn remove_empty_dirs(dir: &Path) {
    let Ok(meta) = fs::symlink_metadata(dir) else { return };
    if !meta.is_dir() {
        return;
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            if entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
                remove_empty_dirs(&entry.path());
            }
        }
    }
    let _ = fs::remove_dir(dir); // fails, as it should, while something is left inside
}

/// Safely removes synthetic patch files for a specific package from disk and removes it from active load order.
pub fn clean_master_patch(req: MasterPatchRequest) -> Result<bool, String> {
    let target_folder_name = to_package_folder(
        req.package_folder_name
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or("Z_PZModStudio_MergedPatch"),
    )?;
    if super::is_system_folder(&target_folder_name) {
        return Err(format!("The companion mod '{}' cannot be cleaned.", BRIDGE_FOLDER));
    }

    let mut target_dirs = Vec::new();

    let user_dir = crate::zomboid_folder::resolve(&req.user_zomboid_dir)?;
    target_dirs.push(user_dir.join("mods").join(&target_folder_name));
    target_dirs.push(user_dir.join("Lua").join("mods").join(&target_folder_name));
    if let Some(ref install_dir) = req.pz_install_dir {
        if !install_dir.is_empty() {
            target_dirs.push(Path::new(install_dir).join("mods").join(&target_folder_name));
        }
    }

    for dir in target_dirs {
        if dir.exists() {
            unpublish_in_place(&dir);

            // Mark package_metadata.json as is_packaged = false (DRAFT mode)
            let meta_path = dir.join("patch_metadata.json");
            if meta_path.exists() {
                if let Ok(content) = fs::read_to_string(&meta_path) {
                    if let Ok(mut meta) = serde_json::from_str::<MasterPatchMetadata>(&content) {
                        meta.is_packaged = false;
                        if let Ok(new_json) = serde_json::to_string_pretty(&meta) {
                            let _ = fs::write(&meta_path, &new_json);
                        }
                    }
                }
            }
        }
    }

    if !req.mod_list_ini_path.is_empty() {
        if let Ok(mut mod_list) = read_mod_list_ini(&req.mod_list_ini_path) {
            mod_list.active_mods.retain(|id| id != &target_folder_name);
            crate::instance_manager::write_game_list(&req.mod_list_ini_path, &mod_list.active_mods)
                .map_err(|e| format!("The package was cleaned, but the mod list was not updated: {}", e))?;
        }
    }

    Ok(true)
}

pub fn get_master_patch_status(user_zomboid_dir: &str, mod_list_ini_path: &str, package_folder_name: Option<String>) -> MasterPatchStatusInfo {
    let target_folder = package_folder_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "Z_PZModStudio_MergedPatch".to_string());

    let clean_sub = target_folder
        .replace("PZ Mod Studio Patch: ", "")
        .replace("Z_PZModStudio_", "");
    let clean_sub = clean_sub.trim().to_string();

    let candidates = vec![
        target_folder.clone(),
        format!("Z_PZModStudio_{}", clean_sub),
        format!("Z_PZModStudio_{}", clean_sub.replace(' ', "_")),
    ];

    let Ok(user_dir) = crate::zomboid_folder::resolve(user_zomboid_dir) else {
        return MasterPatchStatusInfo {
            is_packaged: false,
            created_at: None,
            packaged_mods: Vec::new(),
            missing_active_mods: Vec::new(),
            merged_files: Vec::new(),
        };
    };

    let meta_path = candidates.iter().map(|cand| user_dir.join("mods").join(cand).join("patch_metadata.json")).find(|p| p.exists());

    let active_mods: Vec<String> = if !mod_list_ini_path.is_empty() {
        read_mod_list_ini(mod_list_ini_path)
            .map(|data| data.active_mods.into_iter().filter(|s| !candidates.contains(s)).collect())
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    if let Some(ref m_path) = meta_path {
        if let Ok(content) = fs::read_to_string(m_path) {
            if let Ok(meta) = serde_json::from_str::<MasterPatchMetadata>(&content) {
                let missing: Vec<String> = active_mods
                    .iter()
                    .cloned()
                    .filter(|id| !meta.packaged_mod_ids.contains(id))
                    .collect();

                return MasterPatchStatusInfo {
                    is_packaged: meta.is_packaged,
                    created_at: Some(meta.created_at),
                    packaged_mods: meta.packaged_mod_ids,
                    merged_files: meta.merged_file_paths,
                    missing_active_mods: missing,
                };
            }
        }
    }

    MasterPatchStatusInfo {
        is_packaged: false,
        created_at: None,
        packaged_mods: Vec::new(),
        merged_files: Vec::new(),
        missing_active_mods: active_mods,
    }
}

#[cfg(test)]
pub(crate) mod tests_hook {
    thread_local! {
        /// Makes the next package swaps on this thread fail as if the game held the package.
        pub static SWAP_FAILS: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    }
}

#[cfg(test)]
mod live_mod_fix {
    /// Writes one corrected mod file into a package of its own, the way the Merger would.
    /// PZMS_ZOMBOID_DIR=... PZMS_FIX_FILE=<the corrected file> PZMS_FIX_PATH=media/...
    /// cargo test --release puts_a_fixed_mod_file_in_a_package -- --ignored --nocapture
    #[test]
    #[ignore]
    fn puts_a_fixed_mod_file_in_a_package() {
        let (Ok(zomboid), Ok(file), Ok(rel)) = (
            std::env::var("PZMS_ZOMBOID_DIR"),
            std::env::var("PZMS_FIX_FILE"),
            std::env::var("PZMS_FIX_PATH"),
        ) else {
            return;
        };
        let content = std::fs::read_to_string(&file).expect("the corrected file");
        let _chosen = crate::zomboid_folder::test_chosen(&zomboid);
        let result = super::generate_master_patch(super::MasterPatchRequest {
            workshop_dir: std::env::var("PZMS_WORKSHOP_DIR").ok(),
            pz_install_dir: std::env::var("PZMS_PZ_DIR").ok(),
            user_zomboid_dir: zomboid.clone(),
            mod_list_ini_path: format!("{}/mods/default.txt", zomboid),
            merged_files: vec![super::MergedFilePayload { relative_path: rel.clone(), content }],
            package_folder_name: Some("Z_PZModStudio_ModFixes".to_string()),
        })
        .expect("the package is written");
        println!("package: {}", result.patch_mod_dir);
        println!("files written: {}", result.files_written);
        println!("shim: {}", result.polyfill_shim_written);
    }

    /// Puts one corrected mod file into a package the user already has, beside their merges:
    /// every resolved draft the package holds is published again, plus the fix, exactly what
    /// the Merger's publish sends. Nothing the package held is dropped.
    /// PZMS_ZOMBOID_DIR=... PZMS_PACKAGE=Z_PZModStudio_MergedPatch PZMS_FIX_FILE=<the corrected file> PZMS_FIX_PATH=media/...
    /// cargo test --release adds_a_fixed_mod_file_to_an_existing_package -- --ignored --nocapture
    #[test]
    #[ignore]
    fn adds_a_fixed_mod_file_to_an_existing_package() {
        let (Ok(zomboid), Ok(package), Ok(file), Ok(rel)) = (
            std::env::var("PZMS_ZOMBOID_DIR"),
            std::env::var("PZMS_PACKAGE"),
            std::env::var("PZMS_FIX_FILE"),
            std::env::var("PZMS_FIX_PATH"),
        ) else {
            return;
        };
        let content = std::fs::read_to_string(&file).expect("the corrected file");
        let _chosen = crate::zomboid_folder::test_chosen(&zomboid);
        let result = super::publish_file_into_package(
            &zomboid,
            &format!("{}/mods/default.txt", zomboid),
            &package,
            &rel,
            &content,
        )
        .expect("the package is written");
        println!("package: {}", result.patch_mod_dir);
        println!("files written: {}", result.files_written);
    }
}

#[cfg(test)]
mod publish_keeps_files {
    use super::*;

    fn package_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-publish-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("mods")).unwrap();
        dir
    }

    fn publish(zomboid: &Path, files: Vec<(&str, &str)>) -> MasterPatchResult {
        generate_master_patch(MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: zomboid.to_string_lossy().to_string(),
            mod_list_ini_path: zomboid.join("mods").join("default.txt").to_string_lossy().to_string(),
            merged_files: files
                .into_iter()
                .map(|(path, content)| MergedFilePayload {
                    relative_path: path.to_string(),
                    content: content.to_string(),
                })
                .collect(),
            package_folder_name: Some("Z_PZModStudio_Test".to_string()),
        })
        .expect("published")
    }

    #[test]
    fn a_publish_says_a_list_the_studio_refused_to_write() {
        let _home = crate::zomboid_folder::empty_test_home();
        let mine = package_dir("refused-mine");
        let other = package_dir("refused-other");
        let list = |d: &Path| d.join("mods").join("default.txt").to_string_lossy().to_string();
        fs::write(list(&other), "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        fs::write(list(&mine), "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        let _chosen = crate::zomboid_folder::test_chosen(&mine.to_string_lossy());
        let request = |ini: String| MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: mine.to_string_lossy().to_string(),
            mod_list_ini_path: ini,
            merged_files: vec![MergedFilePayload { relative_path: "media/lua/shared/a.lua".to_string(), content: "a".to_string() }],
            package_folder_name: Some("Z_PZModStudio_Test".to_string()),
        };
        let refused = generate_master_patch(request(list(&other))).unwrap();
        assert!(refused.list_error.as_deref().unwrap_or("").contains("not in the chosen Zomboid folder"), "{:?}", refused.list_error);
        let written = generate_master_patch(request(list(&mine))).unwrap();
        assert_eq!(written.list_error, None);
        let _ = fs::remove_dir_all(&mine);
        let _ = fs::remove_dir_all(&other);
    }

    #[test]
    fn a_publish_in_the_merger_job_names_its_three_steps() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("job-steps");
        let (result, steps, last) = crate::jobs::steps_of_run("merger_package", || publish(&zomboid, vec![("media/lua/shared/a.lua", "a")]));
        assert_eq!(result.files_written, 1);
        assert_eq!(steps, vec!["staging", "writing", "activating"]);
        assert_eq!(last.state, "done");
        let _ = fs::remove_dir_all(&zomboid);
    }

    #[test]
    fn one_more_file_joins_what_the_package_already_holds() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("joins");
        let ini = zomboid.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a"), ("media/lua/shared/b.lua", "b")]);

        let result = publish_file_into_package(
            &zomboid.to_string_lossy(),
            &ini.to_string_lossy(),
            "Z_PZModStudio_Test",
            "media/lua/shared/c.lua",
            "c",
        )
        .expect("published");
        assert_eq!(result.files_written, 3);

        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        for name in ["a", "b", "c"] {
            let path = pkg.join("42").join("media").join("lua").join("shared").join(format!("{}.lua", name));
            assert_eq!(fs::read_to_string(&path).unwrap(), name, "{} is there", name);
        }
        let drafts = get_draft_resolutions(&zomboid.to_string_lossy(), "Z_PZModStudio_Test");
        assert_eq!(drafts.len(), 3);
        let _ = fs::remove_dir_all(&zomboid);
    }

    /// A Merger publish sends only today's conflicts; a file put in on its own is not one of them
    /// and must not be dropped by it (a translation fix once vanished that way, draft and all).
    #[test]
    fn a_merger_publish_keeps_a_file_put_in_on_its_own() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("kept");
        let ini = zomboid.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a")]);
        publish_file_into_package(
            &zomboid.to_string_lossy(),
            &ini.to_string_lossy(),
            "Z_PZModStudio_Test",
            "media/lua/shared/Translate/EN/Sandbox.json",
            "{ \"Sandbox_X\": \"10%%\" }",
        )
        .expect("published");

        // The Merger publishes again with only its conflict.
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a2")]);

        let shared = zomboid.join("mods").join("Z_PZModStudio_Test").join("42").join("media").join("lua").join("shared");
        assert_eq!(fs::read_to_string(shared.join("a.lua")).unwrap(), "a2");
        assert!(shared.join("Translate").join("EN").join("Sandbox.json").is_file(), "the fix stays published");
        let drafts = get_draft_resolutions(&zomboid.to_string_lossy(), "Z_PZModStudio_Test");
        assert!(drafts["media/lua/shared/Translate/EN/Sandbox.json"].kept);
        assert!(!drafts["media/lua/shared/a.lua"].kept);

        // Taken out on purpose, it goes, and the next publish does not bring it back.
        remove_file_from_package(&zomboid.to_string_lossy(), &ini.to_string_lossy(), "Z_PZModStudio_Test", "Sandbox.json")
            .expect("taken out");
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a3")]);
        assert!(!shared.join("Translate").join("EN").join("Sandbox.json").exists());
        let _ = fs::remove_dir_all(&zomboid);
    }

    /// A path written as a mod's own (`42/media/...`) lands where `media/...` does, once, and
    /// replaces it: the package writes both layouts itself.
    #[test]
    fn a_mod_layout_path_lands_once() {
        let _home = crate::zomboid_folder::empty_test_home();
        assert_eq!(package_relative_path("42/media/lua/client/a.lua"), "media/lua/client/a.lua");
        assert_eq!(package_relative_path("42.13/media/lua/client/a.lua"), "media/lua/client/a.lua");
        assert_eq!(package_relative_path("common\\media\\lua\\a.lua"), "media/lua/a.lua");
        assert_eq!(package_relative_path("./media/lua/a.lua"), "media/lua/a.lua");
        assert_eq!(package_relative_path("media/lua/42/a.lua"), "media/lua/42/a.lua");

        let zomboid = package_dir("layout");
        let ini = zomboid.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        let (z, i) = (zomboid.to_string_lossy().to_string(), ini.to_string_lossy().to_string());
        publish_file_into_package(&z, &i, "Z_PZModStudio_Test", "media/lua/client/a.lua", "a1").expect("published");
        let result = publish_file_into_package(&z, &i, "Z_PZModStudio_Test", "42/media/lua/client/a.lua", "a2").expect("published");
        assert_eq!(result.files_written, 1);

        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        assert!(!pkg.join("42").join("42").exists(), "no copy under 42/42");
        let file = pkg.join("42").join("media").join("lua").join("client").join("a.lua");
        assert_eq!(fs::read_to_string(&file).unwrap(), "a2");
        assert_eq!(get_draft_resolutions(&z, "Z_PZModStudio_Test").len(), 1);
        let _ = fs::remove_dir_all(&zomboid);
    }

    /// Taking one file out by its bare name leaves the others published and the draft gone.
    #[test]
    fn one_file_leaves_and_the_others_stay() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("leaves");
        let ini = zomboid.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a"), ("media/lua/client/x/b.lua", "b")]);

        let result = remove_file_from_package(
            &zomboid.to_string_lossy(),
            &ini.to_string_lossy(),
            "Z_PZModStudio_Test",
            "b.lua",
        )
        .expect("published without it");
        assert_eq!(result.files_written, 1);

        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        assert!(pkg.join("42").join("media").join("lua").join("shared").join("a.lua").is_file());
        assert!(!pkg.join("42").join("media").join("lua").join("client").join("x").join("b.lua").exists());
        assert!(!pkg.join("media").join("lua").join("client").join("x").join("b.lua").exists());
        let drafts = get_draft_resolutions(&zomboid.to_string_lossy(), "Z_PZModStudio_Test");
        assert_eq!(drafts.len(), 1);
        assert!(drafts.contains_key("media/lua/shared/a.lua"));

        assert!(remove_file_from_package(&zomboid.to_string_lossy(), &ini.to_string_lossy(), "Z_PZModStudio_Test", "nope.lua").is_err());
        let _ = fs::remove_dir_all(&zomboid);
    }

    /// The package cannot be replaced (the game holds it): taking a file out changes nothing,
    /// the draft included, and a second try once it is free works (seen 2026-12-09: the draft had
    /// gone while the file stayed, and the next try said the package held no copy).
    #[test]
    fn a_removal_that_cannot_replace_the_package_changes_no_draft() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("held");
        let ini = zomboid.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,

mods
{
    mod = A,
}
").unwrap();
        let (z, i) = (zomboid.to_string_lossy().to_string(), ini.to_string_lossy().to_string());
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a"), ("media/lua/client/b.lua", "b")]);
        publish_file_into_package(&z, &i, "Z_PZModStudio_Test", "media/lua/shared/c.lua", "c").expect("published");
        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        let drafts_file = pkg.join("draft_resolutions.json");
        let meta_file = pkg.join("patch_metadata.json");
        let (drafts_before, meta_before) = (fs::read_to_string(&drafts_file).unwrap(), fs::read_to_string(&meta_file).unwrap());

        super::tests_hook::SWAP_FAILS.with(|f| f.set(true));
        let err = remove_file_from_package(&z, &i, "Z_PZModStudio_Test", "b.lua").expect_err("the package is held");
        assert!(err.contains("in use"), "{}", err);
        let err = remove_file_from_package(&z, &i, "Z_PZModStudio_Test", "c.lua").expect_err("the package is held");
        assert!(err.contains("in use"), "{}", err);
        // Putting a file in fails the same way and marks nothing kept.
        publish_file_into_package(&z, &i, "Z_PZModStudio_Test", "media/lua/shared/d.lua", "d").expect_err("the package is held");
        super::tests_hook::SWAP_FAILS.with(|f| f.set(false));

        assert_eq!(fs::read_to_string(&drafts_file).unwrap(), drafts_before, "the drafts are as they were");
        assert_eq!(fs::read_to_string(&meta_file).unwrap(), meta_before, "the metadata is as it was");
        assert!(pkg.join("42").join("media").join("lua").join("client").join("b.lua").is_file(), "the file stays");
        assert!(!pkg.join("42").join("media").join("lua").join("shared").join("d.lua").exists());
        assert!(!zomboid.join("PZModStudio_Staging").join("Z_PZModStudio_Test.new").exists(), "no stage left behind");

        // Once the package is free, the same removal works.
        remove_file_from_package(&z, &i, "Z_PZModStudio_Test", "b.lua").expect("taken out");
        remove_file_from_package(&z, &i, "Z_PZModStudio_Test", "c.lua").expect("taken out");
        let drafts = get_draft_resolutions(&z, "Z_PZModStudio_Test");
        assert_eq!(drafts.len(), 1);
        assert!(drafts.contains_key("media/lua/shared/a.lua"));
        assert!(!pkg.join("42").join("media").join("lua").join("client").join("b.lua").exists());
        assert!(!pkg.join("42").join("media").join("lua").join("shared").join("c.lua").exists());
        let _ = fs::remove_dir_all(&zomboid);
    }

    #[test]
    fn a_second_publish_keeps_what_it_did_not_write_and_drops_what_it_did() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("keeps");
        publish(&zomboid, vec![("media/lua/shared/a.lua", "-- first")]);
        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");

        // Something else put a file in the package: a mod's own file, patched by hand.
        let byhand = pkg.join("media").join("lua").join("shared").join("byhand.lua");
        fs::create_dir_all(byhand.parent().unwrap()).unwrap();
        fs::write(&byhand, "-- patched by hand").unwrap();

        // A later publish of a different file.
        publish(&zomboid, vec![("media/lua/shared/b.lua", "-- second")]);

        // What it wrote now is there, what it wrote before is gone, and the hand-made file stays.
        assert!(pkg.join("media/lua/shared/b.lua").is_file());
        assert!(!pkg.join("media/lua/shared/a.lua").exists(), "the old merge should go");
        assert!(byhand.is_file(), "a file this publish did not write must survive");
        assert_eq!(fs::read_to_string(&byhand).unwrap(), "-- patched by hand");

        let _ = fs::remove_dir_all(&zomboid);
    }

    #[test]
    fn re_publishing_the_same_file_replaces_it() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("replaces");
        publish(&zomboid, vec![("media/lua/shared/a.lua", "-- first")]);
        publish(&zomboid, vec![("media/lua/shared/a.lua", "-- second")]);
        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        assert_eq!(fs::read_to_string(pkg.join("media/lua/shared/a.lua")).unwrap(), "-- second");
        let _ = fs::remove_dir_all(&zomboid);
    }
    /// The package keeps the name and description it was given, and the staging folder is gone
    /// once the publish is in place.
    #[test]
    fn a_translation_file_must_be_one_json_object() {
        assert!(is_one_json_object("{\n  \"UI_A\": \"All\"\n}\n"));
        assert!(is_one_json_object("\u{feff}{ UI_A: \"a } b\", }"), "unquoted keys, a brace inside a string, a trailing comma");
        let glued = "{\n  \"UI_A\": \"All\"\n}\n\n-- === MOD: [Neat Crafting] ===\n{\n  \"UI_A\": \"All\"\n}\n-- === END MOD: [Neat Crafting] ===";
        assert!(!is_one_json_object(glued), "what the Merger once wrote");
        assert!(!is_one_json_object("-- comment\n{}"));

        // A saved draft like that is mended: its objects joined, the later key winning.
        let two = "{\n  \"UI_A\": \"one\"\n}\n-- === MOD: [X] ===\n{\n  \"UI_A\": \"two\",\n  \"UI_B\": \"b\"\n}\n-- === END MOD: [X] ===";
        let mended = join_glued_json(two).expect("mended");
        assert!(is_one_json_object(&mended));
        let v: serde_json::Value = serde_json::from_str(&mended).unwrap();
        assert_eq!(v["UI_A"], "two");
        assert_eq!(v["UI_B"], "b");
        assert!(join_glued_json("{ \"a\": 1 }\n-- x\nnot json").is_none());
    }

    #[test]
    fn publishing_keeps_the_description_and_leaves_no_staging_behind() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("describe");
        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        fs::create_dir_all(&pkg).unwrap();
        fs::write(pkg.join("mod.info"), "name=My fixes\r\nid=Z_PZModStudio_Test\r\ndescription=Fixes for my server\r\n").unwrap();
        fs::write(pkg.join("poster.png"), "mine").unwrap();
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a")]);

        let info = fs::read_to_string(pkg.join("mod.info")).unwrap();
        assert!(info.contains("name=My fixes") && info.contains("description=Fixes for my server"), "{}", info);
        assert_eq!(fs::read_to_string(pkg.join("42").join("mod.info")).unwrap(), info);
        assert_eq!(fs::read_to_string(pkg.join("poster.png")).unwrap(), "mine");
        let staging = zomboid.join("PZModStudio_Staging");
        assert!(fs::read_dir(&staging).map(|d| d.count() == 0).unwrap_or(true), "staging left behind");
        let _ = fs::remove_dir_all(&zomboid);
    }

    /// Unpack takes out what the publish wrote and nothing else.
    #[test]
    fn unpacking_keeps_files_placed_by_hand() {
        let _home = crate::zomboid_folder::empty_test_home();
        let zomboid = package_dir("unpack");
        let _chosen = crate::zomboid_folder::test_chosen(&zomboid.to_string_lossy());
        let ini = zomboid.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,\n\nmods\n{\n    mod = A,\n}\n").unwrap();
        publish(&zomboid, vec![("media/lua/shared/a.lua", "a")]);
        let pkg = zomboid.join("mods").join("Z_PZModStudio_Test");
        let byhand = pkg.join("42").join("media").join("lua").join("client").join("byhand.lua");
        fs::create_dir_all(byhand.parent().unwrap()).unwrap();
        fs::write(&byhand, "-- by hand").unwrap();

        clean_master_patch(MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: zomboid.to_string_lossy().to_string(),
            mod_list_ini_path: ini.to_string_lossy().to_string(),
            merged_files: Vec::new(),
            package_folder_name: Some("Z_PZModStudio_Test".to_string()),
        })
        .unwrap();

        assert!(byhand.is_file(), "a hand-placed file must survive Unpack");
        assert!(!pkg.join("42").join("media").join("lua").join("shared").join("a.lua").exists());
        assert!(!pkg.join("media").join("lua").join("shared").exists(), "empty folders go");
        assert!(!pkg.join("42").join("mod.info").exists());
        assert!(pkg.join("mod.info").is_file() && pkg.join("draft_resolutions.json").is_file());
        assert!(!fs::read_to_string(&ini).unwrap().contains("Z_PZModStudio_Test"));
        let _ = fs::remove_dir_all(&zomboid);
    }
}


#[cfg(test)]
mod metadata_tests {
    use super::*;

    #[test]
    fn a_publish_keeps_what_the_package_was_given_and_records_the_profile() {
        let before = r#"{"is_packaged": false, "is_visible_in_modlist": false, "description": "mine", "created_at": "1", "packaged_mod_ids": [], "merged_file_paths": []}"#;
        let meta = MasterPatchMetadata { is_packaged: true, created_at: "Epoch-2".into(), packaged_mod_ids: vec!["A".into()], merged_file_paths: vec!["media/x.lua".into()] };
        let after: serde_json::Value = serde_json::from_str(&metadata_after_publish(Some(before), &meta, Some(("coop", "Coop")))).unwrap();
        assert_eq!(after["is_visible_in_modlist"], false, "visibility kept");
        assert_eq!(after["description"], "mine", "description kept");
        assert_eq!(after["is_packaged"], true);
        assert_eq!(after["packaged_mod_ids"][0], "A");
        assert_eq!(after["built_for_profile_name"], "Coop");
        let again: serde_json::Value = serde_json::from_str(&metadata_after_publish(Some(&after.to_string()), &meta, None)).unwrap();
        assert!(again.get("built_for_profile_id").is_none(), "no profile active: none recorded");
        assert!(serde_json::from_value::<MasterPatchMetadata>(again).is_ok(), "the typed reader still reads it");
    }
}

#[cfg(test)]
mod package_belongs_to_its_profile {
    use super::*;

    const OTHER: &str = "Z_PZModStudio_Other_Test";

    /// A Zomboid folder with profile "vp" active and a package built for profile "test", off.
    fn setup(tag: &str) -> (PathBuf, String) {
        let z = std::env::temp_dir().join(format!("pzms-owner-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&z);
        fs::create_dir_all(z.join("mods").join(OTHER)).unwrap();
        fs::create_dir_all(z.join("PZModStudio_Instances")).unwrap();
        fs::write(
            z.join("PZModStudio_Instances").join("vp.json"),
            r#"{"id":"vp","name":"My profile","description":null,"created_at":"1","is_active":true,"active_mod_ids":["ModA"],"load_order":["ModA"]}"#,
        )
        .unwrap();
        fs::write(
            z.join("mods").join(OTHER).join("patch_metadata.json"),
            r#"{"is_packaged":true,"created_at":"1","packaged_mod_ids":["AuthenticZ"],"merged_file_paths":["media/lua/client/other.lua"],"built_for_profile_id":"test","built_for_profile_name":"Test profile"}"#,
        )
        .unwrap();
        fs::write(
            z.join("mods").join(OTHER).join("draft_resolutions.json"),
            r#"{"media/lua/client/other.lua":{"relative_path":"media/lua/client/other.lua","resolved_content":"-- other","status":"RESOLVED","kept":true}}"#,
        )
        .unwrap();
        let ini = z.join("mods").join("default.txt");
        fs::write(&ini, "VERSION = 1,\nmods\n{\n    mod = ModA,\n}\nmaps\n{\n}\n").unwrap();
        let ini = ini.to_string_lossy().to_string();
        (z, ini)
    }

    #[test]
    fn a_publish_into_another_profiles_package_goes_to_this_profiles_own() {
        let _home = crate::zomboid_folder::empty_test_home();
        let (z, ini) = setup("merger");
        let _chosen = crate::zomboid_folder::test_chosen(&z.to_string_lossy());
        let result = generate_master_patch(MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: z.to_string_lossy().to_string(),
            mod_list_ini_path: ini.clone(),
            merged_files: vec![MergedFilePayload { relative_path: "media/lua/client/a.lua".into(), content: "-- a".into() }],
            package_folder_name: Some(OTHER.to_string()),
        })
        .expect("published");
        assert_eq!(result.package_folder, "Z_PZModStudio_My_profile_MergePatch");
        assert_eq!(result.instead_of.as_deref(), Some(OTHER));

        let own = z.join("mods").join(&result.package_folder);
        assert!(own.join("media/lua/client/a.lua").is_file());
        assert!(!own.join("media/lua/client/other.lua").exists(), "the other profile's files stay out");
        let meta: serde_json::Value = serde_json::from_str(&fs::read_to_string(own.join("patch_metadata.json")).unwrap()).unwrap();
        assert_eq!(meta["built_for_profile_id"], "vp");

        let other_meta: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(z.join("mods").join(OTHER).join("patch_metadata.json")).unwrap()).unwrap();
        assert_eq!(other_meta["built_for_profile_id"], "test", "the other profile's package is untouched");
        let list = fs::read_to_string(&ini).unwrap();
        assert!(!list.contains(OTHER), "never switched on here");
        assert!(list.contains("Z_PZModStudio_My_profile_MergePatch"));

        // An agent's file with no package named lands in the same package.
        let next = publish_file_into_package(&z.to_string_lossy(), &ini, "", "media/lua/client/b.lua", "-- b").expect("published");
        assert_eq!(next.package_folder, "Z_PZModStudio_My_profile_MergePatch");
        assert!(own.join("media/lua/client/a.lua").is_file() && own.join("media/lua/client/b.lua").is_file());
        // Naming the other profile's package: still this profile's, with nothing of the other's.
        let named = publish_file_into_package(&z.to_string_lossy(), &ini, OTHER, "media/lua/client/c.lua", "-- c").expect("published");
        assert_eq!(named.package_folder, "Z_PZModStudio_My_profile_MergePatch");
        assert_eq!(named.instead_of.as_deref(), Some(OTHER));
        assert!(!own.join("media/lua/client/other.lua").exists());
        assert!(!fs::read_to_string(&ini).unwrap().contains(OTHER));
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn taking_a_file_out_of_another_profiles_package_leaves_it_theirs_and_off() {
        let _home = crate::zomboid_folder::empty_test_home();
        let (z, ini) = setup("remove");
        remove_file_from_package(&z.to_string_lossy(), &ini, OTHER, "other.lua").expect("removed");
        let meta: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(z.join("mods").join(OTHER).join("patch_metadata.json")).unwrap()).unwrap();
        assert_eq!(meta["built_for_profile_id"], "test");
        assert_eq!(meta["packaged_mod_ids"][0], "AuthenticZ");
        assert!(!fs::read_to_string(&ini).unwrap().contains(OTHER));
        let _ = fs::remove_dir_all(&z);
    }

    #[test]
    fn the_saved_order_does_not_take_another_profiles_package() {
        let _home = crate::zomboid_folder::empty_test_home();
        let (z, _ini) = setup("order");
        remember_package_in_saved_order(&z.to_string_lossy(), OTHER, &["ModA".to_string(), OTHER.to_string()]);
        let profile = fs::read_to_string(z.join("PZModStudio_Instances").join("vp.json")).unwrap();
        assert!(!profile.contains(OTHER));
        let _ = fs::remove_dir_all(&z);
    }
}
