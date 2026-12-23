use crate::mcp;

#[tauri::command]
pub fn mcp_tool_list_cmd() -> Vec<serde_json::Value> {
    mcp::tools::get_available_tools().into_iter().map(|t| serde_json::json!({ "name": t.name, "description": t.description })).collect()
}

#[tauri::command]
pub fn doctor_tool_cmd(tool: String, args: serde_json::Value, confirmed: bool) -> Result<serde_json::Value, String> {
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

#[tauri::command]
pub fn mcp_server_path_cmd() -> Result<String, String> {
    if let Some(appimage) = std::env::var_os("APPIMAGE").filter(|_| !cfg!(windows)) {
        return Ok(appimage.to_string_lossy().to_string());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let beside = exe.with_file_name(if cfg!(windows) { "pz-mcp-server.exe" } else { "pz-mcp-server" });
    Ok(if beside.is_file() { beside } else { exe }.to_string_lossy().to_string())
}
