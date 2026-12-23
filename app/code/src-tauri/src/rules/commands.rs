use crate::vfs::StudioPaths;
use crate::zomboid_folder::zomboid_dir_of;
use crate::{catalog, game_archive, rules};

static LEARNING_STARTED: std::sync::Once = std::sync::Once::new();

pub fn start_learning_in_background() {
    LEARNING_STARTED.call_once(|| {
        game_archive::archive_in_background();
        rules::learned::learn_in_background();
    });
}

#[tauri::command]
pub fn list_load_rules_cmd(paths: StudioPaths) -> Vec<rules::UserRule> {
    rules::load_rules(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn add_load_rule_cmd(paths: StudioPaths, mod_id: String, after: String, note: Option<String>) -> Result<Vec<rules::UserRule>, String> {
    rules::add_rule(&paths.user_zomboid_dir, &mod_id, &after, note)
}

#[tauri::command]
pub fn remove_load_rule_cmd(paths: StudioPaths, mod_id: String, after: String) -> Result<Vec<rules::UserRule>, String> {
    rules::remove_rule(&paths.user_zomboid_dir, &mod_id, &after)
}

#[tauri::command]
pub fn community_index_cmd(paths: StudioPaths) -> rules::index::CommunityIndex {
    rules::index::current(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn restore_index_issues_cmd(paths: StudioPaths) -> Result<usize, String> {
    rules::index::clear_dismissed(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn dismiss_index_issue_cmd(paths: StudioPaths, mod_id: String, title: String, dismissed: bool) -> Result<(), String> {
    rules::index::set_dismissed(&paths.user_zomboid_dir, &mod_id, &title, dismissed)
}

#[tauri::command]
pub fn learned_summary_cmd(paths: StudioPaths) -> rules::learned::LearnedSummary {
    match zomboid_dir_of(&paths) {
        Ok(z) => rules::learned::summary(&z, &catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None)),
        Err(_) => rules::learned::LearnedSummary::default(),
    }
}

#[tauri::command]
pub fn brain_overview_cmd(paths: StudioPaths, active: Option<Vec<String>>) -> rules::brain::BrainOverview {
    rules::brain::overview_for(&paths, active)
}

#[tauri::command]
pub fn brain_mod_history_cmd(paths: StudioPaths, mod_id: String) -> rules::brain::ModHistory {
    rules::brain::mod_history_for(&paths, &mod_id)
}

#[tauri::command]
pub fn brain_prelaunch_cmd(paths: StudioPaths, active: Option<Vec<String>>) -> Option<rules::brain::Prelaunch> {
    rules::brain::prelaunch_for(&paths, active)
}

#[tauri::command]
pub fn brain_suspects_cmd(paths: StudioPaths, what: String, since: Option<u64>) -> Vec<rules::brain::Suspect> {
    rules::brain::suspects_for(&paths, &what, since)
}

#[tauri::command]
pub fn brain_doubts_cmd(paths: StudioPaths) -> Vec<rules::doubts::Doubt> {
    rules::doubts::doubts_for(&paths)
}

#[tauri::command]
pub fn brain_marks_cmd(paths: StudioPaths) -> Vec<rules::brain::MarkReport> {
    rules::brain::marks_for(&paths, 10)
}

#[tauri::command]
pub fn brain_period_cmd(paths: StudioPaths, since: u64) -> rules::brain::PeriodReport {
    rules::brain::period_report_for(&paths, since)
}

#[tauri::command]
pub fn brain_changes_since_cmd(paths: StudioPaths, since: u64) -> Option<rules::brain::Onset> {
    rules::brain::changes_since_for(&paths, since)
}

#[tauri::command]
pub fn brain_note_fix_cmd(paths: StudioPaths, mod_id: String, action: String, code: String, key: Option<String>) -> Result<(), String> {
    rules::brain::note_fix(&zomboid_dir_of(&paths)?, &mod_id, &action, &code, key.as_deref())
}
