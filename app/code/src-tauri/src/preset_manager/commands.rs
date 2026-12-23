use crate::preset_manager::sandbox_presets;

#[tauri::command]
pub fn sandbox_presets_cmd(
    user_zomboid_dir: String,
) -> Vec<sandbox_presets::SandboxPresetInfo> {
    sandbox_presets::list(&user_zomboid_dir)
}

#[tauri::command]
pub fn write_sandbox_preset_cmd(
    user_zomboid_dir: String,
    sandbox: sandbox_presets::PresetSandbox,
) -> Result<String, String> {
    sandbox_presets::write_from_pack(&user_zomboid_dir, &sandbox)
}
