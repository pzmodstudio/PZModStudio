use crate::{child_process, platform};

pub const STEAM_ANSWER_PREFIX: &str = "PZMS-STEAM:";
pub const STEAM_PART_PREFIX: &str = "PZMS-STEAM-PART:";

pub fn steam_answer(output: &str) -> Option<String> {
    output
        .lines()
        .rev()
        .find_map(|line| line.trim().strip_prefix(STEAM_ANSWER_PREFIX).map(|a| a.trim().to_string()))
}

pub const STEAM_LIST_LIMIT: std::time::Duration = std::time::Duration::from_secs(25);
const STEAM_SUBSCRIBE_BASE: std::time::Duration = std::time::Duration::from_secs(60);
const STEAM_SUBSCRIBE_PER_ITEM: std::time::Duration = std::time::Duration::from_secs(25);

pub fn steam_subscribe_limit(items: usize) -> std::time::Duration {
    STEAM_SUBSCRIBE_BASE + STEAM_SUBSCRIBE_PER_ITEM * items.min(10_000) as u32
}

pub fn steam_helper(flag: &str, pz_install_dir: &str, ids: &[String], limit: std::time::Duration) -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("Could not find the Studio's own program: {}", e))?;
    let mut command = std::process::Command::new(exe);
    command.arg(flag).arg(pz_install_dir).args(ids);
    platform::no_window(&mut command);
    let done = child_process::run_with_deadline(&mut command, limit).map_err(|e| format!("The Steam helper did not answer: {}", e))?;
    let reason = || {
        steam_answer(&String::from_utf8_lossy(&done.stderr)).unwrap_or_else(|| "Steam refused the request.".to_string())
    };
    if !done.status.success() {
        return Err(reason());
    }
    steam_answer(&String::from_utf8_lossy(&done.stdout)).ok_or_else(reason)
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_helpers_answer_is_found_among_steams_chatter() {
        let output = "Setting breakpad minidump AppID = 108600\nSteamInternal_SetMinidumpSteamID: ...\nPZMS-STEAM:{\"done\":[\"7\"]}\n";
        assert_eq!(super::steam_answer(output).as_deref(), Some("{\"done\":[\"7\"]}"));
        assert_eq!(super::steam_answer("only steam noise\n"), None);
    }
}
