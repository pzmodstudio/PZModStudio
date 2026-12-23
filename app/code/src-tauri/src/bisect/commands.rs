use crate::vfs::StudioPaths;
use crate::{bisect, jobs, rules};

#[tauri::command]
pub fn bisect_ended_cmd(paths: StudioPaths) -> Option<String> {
    bisect::last_ended(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn bisect_estimate_cmd(mods: Vec<bisect::BisectMod>) -> Option<bisect::HuntEstimate> {
    bisect::estimate(&mods)
}

#[tauri::command]
pub fn bisect_state_cmd(paths: StudioPaths) -> Option<bisect::BisectSession> {
    bisect::load(&paths.user_zomboid_dir)
}

#[tauri::command]
pub fn bisect_start_cmd(
    paths: StudioPaths,
    mods: Vec<bisect::BisectMod>,
    flaky: Option<bool>,
    target: Option<String>,
) -> Result<bisect::BisectSession, String> {
    jobs::run(jobs::Spec::new("bisect_start", "").quiet(), |_| {
        jobs::note("weighing");
        let mut priors: std::collections::BTreeMap<String, f64> = std::collections::BTreeMap::new();
        for s in rules::brain::suspects_for(&paths, "any", None) {
            let w = match s.confidence.as_str() {
                "sure" => 8.0,
                "likely" => 4.0,
                _ => 1.0,
            };
            *priors.entry(s.mod_id).or_insert(1.0) += w;
        }
        if let Some((z, catalog, _)) = rules::brain::context(&paths, Some(vec![])) {
            for issue in rules::learned::current_issues(&z, &catalog) {
                *priors.entry(issue.mod_id).or_insert(1.0) += 3.0;
            }
        }
        let options = bisect::BisectOptions { priors, flaky: flaky.unwrap_or(false), target };
        bisect::start_with(&paths.mod_list_ini_path, &paths.user_zomboid_dir, &mods, &options)
    })
}

#[tauri::command]
pub fn bisect_answer_cmd(
    paths: StudioPaths,
    still_happens: bool,
) -> Result<bisect::BisectSession, String> {
    bisect::answer(&paths.mod_list_ini_path, &paths.user_zomboid_dir, still_happens)
}

#[tauri::command]
pub fn bisect_stop_cmd(paths: StudioPaths, switch_off: Option<String>) -> Result<Vec<String>, String> {
    bisect::stop(
        &paths.mod_list_ini_path,
        &paths.user_zomboid_dir,
        switch_off.as_deref(),
    )
}
