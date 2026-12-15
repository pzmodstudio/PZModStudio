use super::away::{self, AwayLine};
use super::checks::{self, Check};
use super::diary::{self, View};
use super::feedback::{self, Feedback, Target};
use super::followup::{self, FollowUp};
use super::{now_secs, zomboid_of};
use crate::rules::brain::FixRecord;
use crate::vfs::StudioPaths;

#[tauri::command(async)]
pub fn doctor_feedback_list_cmd(paths: StudioPaths) -> Vec<Feedback> {
    zomboid_of(&paths).map(|z| feedback::load(&z)).unwrap_or_default()
}

#[tauri::command(async)]
pub fn doctor_feedback_answer_cmd(paths: StudioPaths, target: Target, answer: String) -> Result<Feedback, String> {
    let z = zomboid_of(&paths)?;
    feedback::record(&z, &crate::rules::learned::load(&z), target, &answer)
}

#[tauri::command(async)]
pub fn doctor_followup_cmd(paths: StudioPaths) -> Option<FollowUp> {
    followup::next(&paths)
}

#[tauri::command(async)]
pub fn doctor_followup_shown_cmd(paths: StudioPaths, fix: FixRecord) -> Result<(), String> {
    followup::shown(&zomboid_of(&paths)?, &fix)
}

#[tauri::command(async)]
pub fn doctor_diary_cmd(paths: StudioPaths, rebuild: bool) -> Result<View, String> {
    diary::refresh(&paths, rebuild)
}

#[tauri::command(async)]
pub fn doctor_diary_edit_cmd(paths: StudioPaths, id: String, text: Option<String>, deleted: bool) -> Result<bool, String> {
    diary::edit(&zomboid_of(&paths)?, &id, text, deleted).map(|_| true)
}

#[tauri::command(async)]
pub fn doctor_away_cmd(paths: StudioPaths) -> Option<AwayLine> {
    away::on_open(&paths)
}

fn shown_checks(paths: &StudioPaths, z: &std::path::Path, list: &[Check]) -> Vec<Check> {
    let l = crate::rules::learned::load(z);
    let now = now_secs();
    checks::shown(list, followup::next(paths).as_ref(), &|at| followup::played_after(&l, at, now), now)
}

#[tauri::command(async)]
pub fn doctor_checks_cmd(paths: StudioPaths) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let list = checks::load(&z);
    Ok(shown_checks(&paths, &z, &list))
}

#[tauri::command(async)]
pub fn doctor_check_add_cmd(paths: StudioPaths, target: Target, ask: bool) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let now = now_secs();
    let mut c = checks::new_check(target, now, ask);
    c.recheck = "checking".to_string();
    let list = checks::change(&z, now, |l| {
        checks::upsert(l, c);
        Ok(())
    })?;
    Ok(shown_checks(&paths, &z, &list))
}

#[tauri::command(async)]
pub fn doctor_check_recheck_cmd(paths: StudioPaths, id: String, result: String) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let now = now_secs();
    let list = checks::change(&z, now, |l| checks::set_recheck(l, &id, &result, now))?;
    Ok(shown_checks(&paths, &z, &list))
}

#[tauri::command(async)]
pub fn doctor_check_answer_cmd(paths: StudioPaths, target: Target, answer: String) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    feedback::record(&z, &crate::rules::learned::load(&z), target.clone(), &answer)?;
    if let (true, Some(at)) = (target.kind == "fix", target.extra.get("fix_at").and_then(|a| a.parse::<u64>().ok())) {
        let fix = FixRecord { at, mod_id: target.mod_id.clone(), action: target.extra.get("action").cloned().unwrap_or_default(), code: target.code.clone(), key: target.key.clone() };
        let _ = followup::shown(&z, &fix);
    }
    let now = now_secs();
    let list = checks::change(&z, now, |l| {
        checks::set_answer(l, &target, &answer, now);
        Ok(())
    })?;
    Ok(shown_checks(&paths, &z, &list))
}
