use super::*;

pub fn write_game_ipc_command(user_zomboid_dir: &str, command: serde_json::Value) -> Result<String, String> {
    let zomboid = crate::zomboid_folder::resolve(user_zomboid_dir)?;
    let lua_dir = zomboid.join("Lua");
    let _ = std::fs::create_dir_all(&lua_dir);

    let json_text = serde_json::to_string_pretty(&command)
        .map_err(|e| format!("Failed to serialize IPC command: {}", e))?;

    let ipc_path_lua = lua_dir.join("pz_ipc_queue.json");
    crate::load_order::ini_parser::atomic_write(&ipc_path_lua, &json_text)
        .map_err(|e| format!("Failed to write IPC command queue at {}: {}", ipc_path_lua.display(), e))?;

    let ipc_path_root = zomboid.join("pz_ipc_queue.json");
    let _ = crate::load_order::ini_parser::atomic_write(&ipc_path_root, &json_text);

    Ok(format!("IPC command successfully enqueued at {}", ipc_path_lua.display()))
}

pub fn read_game_ipc_response(user_zomboid_dir: &str) -> Result<Option<serde_json::Value>, String> {
    let zomboid = crate::zomboid_folder::resolve(user_zomboid_dir)?;
    let resp_path_lua = zomboid.join("Lua").join("pz_ipc_resp.json");
    let resp_path_root = zomboid.join("pz_ipc_resp.json");

    let target_path = if resp_path_lua.exists() {
        resp_path_lua
    } else if resp_path_root.exists() {
        resp_path_root
    } else {
        return Ok(None);
    };

    let content = std::fs::read_to_string(&target_path)
        .map_err(|e| format!("Failed to read IPC response: {}", e))?;

    if content.trim().is_empty() || content.trim() == "{}" {
        return Ok(None);
    }

    let parsed: serde_json::Value = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse IPC response JSON: {}", e))?;

    Ok(Some(parsed))
}

pub(super) const BRIDGE_CLIENT_LUA: &str =
    include_str!("../../../../mods/Z_PZModStudio_Bridge/media/lua/client/PZModStudio_Bridge.lua");

pub(super) const BRIDGE_MOD_INFO: &str = r#"name=PZ Mod Studio - Live Bridge
id=Z_PZModStudio_Bridge
description=Companion IPC Bridge for PZ Mod Studio and AI Agents to execute real-time game commands, equip items, and debug live sessions.
poster=poster.png
icon=icon.png
modversion=1.0.0
versionMin=41.00
"#;
pub(super) const BRIDGE_MOD_INFO_42: &str = r#"name=PZ Mod Studio - Live Bridge
id=Z_PZModStudio_Bridge
description=Companion IPC Bridge for PZ Mod Studio and AI Agents to execute real-time game commands, equip items, and debug live sessions.
poster=poster.png
icon=icon.png
modversion=1.0.0
versionMin=42.0.0
"#;

pub fn bridge_companion_mod_needs_update(user_zomboid_dir: &str) -> bool {
    let Ok(zomboid) = crate::zomboid_folder::resolve(user_zomboid_dir) else { return false };
    let root = zomboid.join("mods").join("Z_PZModStudio_Bridge");
    let b42 = root.join("42").join("media").join("lua");
    let same = |path: std::path::PathBuf, expected: &str| {
        std::fs::read_to_string(path).is_ok_and(|current| current.replace("\r\n", "\n") == expected.replace("\r\n", "\n"))
    };
    !(same(b42.join("client").join("PZModStudio_Bridge.lua"), BRIDGE_CLIENT_LUA)
        && same(b42.join("shared").join("Z_PZModStudio_Polyfills.lua"), crate::patch_generator::MASTER_POLYFILL_LUA)
        && same(root.join("mod.info"), BRIDGE_MOD_INFO)
        && same(root.join("42").join("mod.info"), BRIDGE_MOD_INFO_42)
        && !b42.join("server").join("PZModStudio_Bridge_Server.lua").exists())
}

pub fn refresh_bridge_if_installed(z_dir: &Path) -> bool {
    if !z_dir.join("mods").join("Z_PZModStudio_Bridge").is_dir() {
        return false;
    }
    let z = z_dir.to_string_lossy();
    if !bridge_companion_mod_needs_update(&z) {
        return false;
    }
    match install_bridge_companion_mod(&z) {
        Ok(_) => true,
        Err(e) => {
            crate::diagnostics::error(format!("[Bridge] {}", e));
            false
        }
    }
}

pub fn install_bridge_companion_mod(user_zomboid_dir: &str) -> Result<String, String> {
    let target_mod_dir = crate::zomboid_folder::resolve(user_zomboid_dir)?.join("mods").join("Z_PZModStudio_Bridge");

    let client_lua_dir = target_mod_dir.join("media").join("lua").join("client");
    let b42_dir = target_mod_dir.join("42");
    std::fs::create_dir_all(&client_lua_dir)
        .map_err(|e| format!("Failed to create directories for bridge mod: {}", e))?;
    std::fs::create_dir_all(&b42_dir)
        .map_err(|e| format!("Failed to create 42 directory for bridge mod: {}", e))?;

    let mod_info_content = BRIDGE_MOD_INFO;
    let b42_mod_info_content = BRIDGE_MOD_INFO_42;

    let lua_script_content = BRIDGE_CLIENT_LUA;

    let shared_lua_dir = target_mod_dir.join("media").join("lua").join("shared");
    let _ = std::fs::create_dir_all(&shared_lua_dir);

    let b42_media_dir = b42_dir.join("media");
    let b42_client_dir = b42_media_dir.join("lua").join("client");
    let b42_shared_dir = b42_media_dir.join("lua").join("shared");
    let _ = std::fs::create_dir_all(&b42_client_dir);
    let _ = std::fs::create_dir_all(&b42_shared_dir);

    for server_dir in [target_mod_dir.join("media").join("lua").join("server"), b42_media_dir.join("lua").join("server")] {
        let _ = std::fs::remove_file(server_dir.join("PZModStudio_Bridge_Server.lua"));
        let _ = std::fs::remove_dir(&server_dir);
    }

    let polyfills_content = crate::patch_generator::generate_master_polyfill_lua();
    let needed: [(std::path::PathBuf, &str); 6] = [
        (shared_lua_dir.join("Z_PZModStudio_Polyfills.lua"), &polyfills_content),
        (b42_shared_dir.join("Z_PZModStudio_Polyfills.lua"), &polyfills_content),
        (target_mod_dir.join("mod.info"), mod_info_content),
        (b42_dir.join("mod.info"), b42_mod_info_content),
        (client_lua_dir.join("PZModStudio_Bridge.lua"), lua_script_content),
        (b42_client_dir.join("PZModStudio_Bridge.lua"), lua_script_content),
    ];
    for (path, text) in &needed {
        crate::load_order::ini_parser::atomic_write(path, text)
            .map_err(|e| format!("Could not write the bridge mod's {} ({}).", path.display(), e))?;
    }

    let png_bytes = crate::patch_generator::get_preview_png_bytes();
    let _ = std::fs::write(target_mod_dir.join("poster.png"), &png_bytes);
    let _ = std::fs::write(target_mod_dir.join("icon.png"), &png_bytes);
    let _ = std::fs::write(b42_dir.join("poster.png"), &png_bytes);
    let _ = std::fs::write(b42_dir.join("icon.png"), &png_bytes);

    let meta = serde_json::json!({
        "is_packaged": true,
        "is_visible_in_modlist": true,
        "created_at": std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs().to_string()).unwrap_or_default(),
        "packaged_mod_ids": [],
        "merged_file_paths": []
    });
    let _ = std::fs::write(target_mod_dir.join("patch_metadata.json"), serde_json::to_string_pretty(&meta).unwrap_or_default());

    Ok(format!("Bridge mod successfully installed at {}", target_mod_dir.display()))
}
