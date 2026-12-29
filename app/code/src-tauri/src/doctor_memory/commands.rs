use super::away::{self, AwayLine};
use super::checks::{self, Check};
use super::diary::{self, View};
use super::feedback::{self, Feedback, Target};
use super::followup::{self, FollowUp};
use super::{now_secs, zomboid_of};
use crate::rules::brain::FixRecord;
use crate::vfs::StudioPaths;

#[derive(serde::Serialize)]
pub struct Played {
    session: String,
    build: String,
    versions: std::collections::BTreeMap<String, String>,
}

fn played(l: &crate::rules::learned::Learned, end: u64) -> Option<Played> {
    let s = l.sessions.iter().filter(|s| s.kind == "client").max_by_key(|s| s.started)?;
    if s.reached != "game" || s.build.is_empty() || s.last_line == 0 || s.last_line.abs_diff(end) > 5 {
        return None;
    }
    Some(Played { session: s.id.clone(), build: s.build.clone(), versions: crate::rules::learned::known_versions(l, &s.id) })
}

fn played_here(z: &std::path::Path, l: &crate::rules::learned::Learned) -> Option<Played> {
    let end = z.join("console.txt").metadata().ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
    played(l, end)
}

#[tauri::command]
pub fn doctor_played_cmd(paths: StudioPaths) -> Option<Played> {
    let z = zomboid_of(&paths).ok()?;
    if crate::sandbox::find_running_pz_pid().is_some() {
        return None;
    }
    played_here(&z, &crate::rules::learned::load(&z))
}

#[test]
fn observations_only_match_the_latest_played_client_log() {
    let mut l = crate::rules::learned::Learned::default();
    let mut s = crate::rules::learned::LearnedSession::default();
    s.kind = "client".into();
    s.build = "42".into();
    s.last_line = 90;
    s.reached = "game".into();
    l.sessions.push(s);
    assert!(played(&l, 91).is_some());
    assert!(played(&l, 120).is_none());
    l.sessions[0].reached = "menu".into();
    assert!(played(&l, 90).is_none());
}

#[tauri::command]
pub fn doctor_feedback_list_cmd(paths: StudioPaths) -> Vec<Feedback> {
    zomboid_of(&paths).map(|z| feedback::load(&z)).unwrap_or_default()
}

#[tauri::command]
pub fn doctor_followup_cmd(paths: StudioPaths) -> Option<FollowUp> {
    followup::next(&paths)
}

#[tauri::command]
pub fn doctor_followup_shown_cmd(paths: StudioPaths, fix: FixRecord) -> Result<(), String> {
    followup::shown(&zomboid_of(&paths)?, &fix)
}

#[tauri::command]
pub fn doctor_diary_cmd(paths: StudioPaths, rebuild: bool) -> Result<View, String> {
    diary::refresh(&paths, rebuild)
}

#[tauri::command]
pub fn doctor_diary_edit_cmd(paths: StudioPaths, id: String, text: Option<String>, deleted: bool) -> Result<bool, String> {
    diary::edit(&zomboid_of(&paths)?, &id, text, deleted).map(|_| true)
}

#[tauri::command]
pub fn doctor_away_cmd(paths: StudioPaths) -> Option<AwayLine> {
    away::on_open(&paths)
}

fn shown_checks(paths: &StudioPaths, z: &std::path::Path, list: &[Check]) -> Vec<Check> {
    let l = crate::rules::learned::load(z);
    let now = now_secs();
    checks::shown(list, followup::next(paths).as_ref(), &|at| followup::played_after(&l, at, now), now)
}

#[tauri::command]
pub fn doctor_checks_cmd(paths: StudioPaths) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let list = checks::load(&z);
    Ok(shown_checks(&paths, &z, &list))
}

#[tauri::command]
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

#[tauri::command]
pub fn doctor_check_recheck_cmd(paths: StudioPaths, id: String, result: String) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let now = now_secs();
    let list = checks::change(&z, now, |l| checks::set_recheck(l, &id, &result, now))?;
    Ok(shown_checks(&paths, &z, &list))
}

#[tauri::command]
pub fn doctor_check_game_open_cmd(paths: StudioPaths, target: Target) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let list = checks::change(&z, now_secs(), |l| checks::mark_game_open(l, &target))?;
    Ok(shown_checks(&paths, &z, &list))
}

#[tauri::command]
pub fn doctor_check_answer_cmd(paths: StudioPaths, target: Target, answer: String) -> Result<Vec<Check>, String> {
    let z = zomboid_of(&paths)?;
    let learned = crate::rules::learned::load(&z);
    if target.kind == "observation" && target.extra.contains_key("session") {
        let played = played_here(&z, &learned).ok_or("Session changed")?;
        if target.extra.get("session") != Some(&played.session) || target.extra.get("build") != Some(&played.build)
            || target.extra.get("version").map(String::as_str) != Some(played.versions.get(&target.mod_id).map(String::as_str).unwrap_or(""))
            || crate::sandbox::find_running_pz_pid().is_some() {
            return Err("Session changed".into());
        }
    }
    feedback::record(&z, &learned, target.clone(), &answer)?;
    if target.kind == "observation" {
        return Ok(shown_checks(&paths, &z, &checks::load(&z)));
    }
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
