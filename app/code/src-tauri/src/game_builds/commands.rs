//! The window's calls for game builds. Every one that writes says first what it will make
//! (`*_plan`), and only the matching `*_start`/`*_create` call makes it.

use super::*;
use crate::vfs::StudioPaths;

#[tauri::command]
pub fn preview_saves_cmd(paths: StudioPaths, dir: String, save: Option<String>) -> Result<Vec<String>, String> {
    let primary = primary_dir(&paths)?;
    let target = prerelease_dir(&load_config(), &primary);
    if target != PathBuf::from(dir) || !data_dir::is_prepared(&target) {
        return Err("Prepare the pre-release folder first.".into());
    }
    if let Some(problem) = data_dir::problem(&target, &primary, &game_dir(&paths)) {
        return Err(problem);
    }
    if let Some(id) = save {
        if crate::sandbox::find_running_pz_pid().is_some() {
            return Err("game_running: Close the game first.".into());
        }
        return crate::save_backup::copy_world(&primary, &target, &id, true).map(|name| vec![name]);
    }
    Ok(crate::save_backup::list_saves(&primary).into_iter().filter(|id| crate::save_backup::preview_candidate(&primary, id)).collect())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct FreezePlanView {
    pub dest: String,
    pub default_dest: String,
    pub version: Option<String>,
    pub branch: String,
    pub build_id: Option<String>,
    pub file_count: usize,
    pub total_bytes: u64,
    pub copy_bytes: u64,
    pub same_volume: bool,
    pub free_bytes: Option<u64>,
    pub has_steam_appid: bool,
    pub skipped_links: Vec<String>,
    pub problem: Option<String>,
}

fn default_dest(game: &Path, version: &str, branch: &str) -> PathBuf {
    let root = plan::default_root(game);
    let base = if branch == "public" { version.to_string() } else { format!("{}-{}", version, branch) };
    let mut dest = root.join(&base);
    let mut n = 2;
    while dest.exists() {
        dest = root.join(format!("{} ({})", base, n));
        n += 1;
    }
    dest
}

fn plan_for(paths: &StudioPaths, dest: Option<String>) -> Result<(FreezePlanView, plan::CopyPlan), String> {
    let primary = primary_dir(paths)?;
    let game = game_dir(paths);
    let steam = steam_state::read(&game);
    let version = crate::game_archive::installed_build(&game, &primary).map(|b| b.version);
    let branch = steam.as_ref().map(|s| s.mounted_branch.clone()).unwrap_or_else(|| "public".into());
    let def = default_dest(&game, version.as_deref().unwrap_or("game"), &branch);
    let dest = dest.filter(|d| !d.trim().is_empty()).map(PathBuf::from).unwrap_or_else(|| def.clone());
    let p = plan::make_plan(&game, &dest)?;
    let problem = plan::dest_problem(&dest, &game, &primary)
        .or_else(|| steam.as_ref().filter(|s| !s.ready && !s.queued).map(|_| "steam_updating: Steam is still updating the game: wait until it finishes.".to_string()))
        .or_else(|| crate::sandbox::find_running_pz_pid().map(|_| "game_running: Close the game first.".to_string()));
    let view = FreezePlanView {
        dest: dest.to_string_lossy().to_string(),
        default_dest: def.to_string_lossy().to_string(),
        version,
        branch,
        build_id: steam.and_then(|s| s.build_id),
        file_count: p.files.len(),
        total_bytes: p.total_bytes,
        copy_bytes: p.copy_bytes,
        same_volume: p.same_volume,
        free_bytes: p.free_bytes,
        has_steam_appid: p.has_steam_appid,
        skipped_links: p.skipped_links.clone(),
        problem,
    };
    Ok((view, p))
}

#[tauri::command]
pub fn game_builds_view_cmd(paths: StudioPaths) -> Result<GameBuildsView, String> {
    view(&paths)
}

/// Where a frozen copy would go, what it takes (all, and with hardlinks) and the free space.
#[tauri::command]
pub fn game_builds_freeze_plan_cmd(paths: StudioPaths, dest: Option<String>) -> Result<FreezePlanView, String> {
    plan_for(&paths, dest).map(|(v, _)| v)
}

#[tauri::command]
pub fn game_builds_freeze_start_cmd(paths: StudioPaths, dest: String, hardlinks: bool, expected: Option<String>) -> Result<freeze::FreezeProgress, String> {
    // Taken before anything is checked or spawned; let go when the copy ends (or on refusal here).
    let slot = freeze::claim()?;
    let (v, p) = plan_for(&paths, Some(dest))?;
    if expected.is_some_and(|old|old!=v.build_id.as_deref().unwrap_or("")) {
        return Err("steam_updating: build changed".into());
    }
    if let Some(problem) = v.problem {
        return Err(problem);
    }
    let cost = p.cost(hardlinks);
    if v.free_bytes.is_some_and(|free| free < cost + (1 << 30)) {
        return Err("no_space: Not enough free space there for this copy (plus 1 GB to spare).".into());
    }
    let rec = freeze::BuildRecord { version: v.version.clone().unwrap_or_default(), build_id: v.build_id.clone(), branch: v.branch.clone(), ..Default::default() };
    let dest = v.dest.clone();
    std::thread::spawn(move || {
        let _slot = slot;
        if freeze::run(&p, hardlinks, rec).is_ok() {
            let mut cfg = load_config();
            if !cfg.frozen.iter().any(|d| d.eq_ignore_ascii_case(&dest)) {
                cfg.frozen.push(dest);
                let _ = save_config(&cfg);
            }
        }
    });
    for _ in 0..20 {
        if let Some(p) = freeze::progress().filter(|p| p.dest == v.dest) {
            return Ok(p);
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    Ok(freeze::FreezeProgress { running: true, phase: "copying".into(), dest: v.dest, ..Default::default() })
}

#[tauri::command]
pub fn game_builds_freeze_progress_cmd() -> Option<freeze::FreezeProgress> {
    freeze::progress()
}

#[tauri::command]
pub fn game_builds_freeze_cancel_cmd() -> bool {
    freeze::cancel()
}

fn frozen_dir_known(dir: &str) -> Result<PathBuf, String> {
    let cfg = load_config();
    let found = cfg.frozen.iter().find(|d| d.eq_ignore_ascii_case(dir)).ok_or("not_frozen: That folder is not one of the Studio's frozen builds.")?;
    Ok(PathBuf::from(found))
}

/// Files of a frozen build that changed since freezing (only hardlinked ones can), after hashing
/// the suspects: an empty list means it is as it was frozen.
#[tauri::command]
pub fn game_builds_check_cmd(dir: String) -> Result<Vec<String>, String> {
    let d = frozen_dir_known(&dir)?;
    let mut rec = freeze::read_record(&d).ok_or("not_frozen: The copy's record is missing.")?;
    let odd = freeze::quick_check(&d, &rec);
    Ok(if odd.is_empty() { odd } else { freeze::full_check(&d, &mut rec, &odd) })
}

/// Removes a frozen build the way the Studio's copies go (`studio_copies::remove`): refused while
/// a game runs from it or a copy is being made into it, then to the Recycle Bin, or the Studio's
/// bin when the Recycle Bin cannot take it. Never deleted for good. Returns where it went
/// (`recycle`, `studio_bin`; `gone` when the folder was not there any more).
#[tauri::command]
pub fn game_builds_remove_cmd(paths: StudioPaths, dir: String) -> Result<String, String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("game_running: Close the game first.".into());
    }
    let d = frozen_dir_known(&dir)?;
    if !d.exists() {
        if super::sessions::has_sessions(&d) { return Err("in_use:sessions".into()); }
        let mut cfg = load_config();
        cfg.frozen.retain(|x| !x.eq_ignore_ascii_case(&dir));
        save_config(&cfg)?;
        return Ok("gone".into());
    }
    if freeze::read_record(&d).is_none() {
        return Err("not_frozen: The copy's record is missing: the folder is left as it is.".into());
    }
    let ctx = crate::studio_copies::read_ctx(&paths, Some(&["frozen".to_string()]))?;
    remove_frozen(&ctx, &d)
}

/// A frozen build through the Studio copies' removal: the Recycle Bin first, the Studio's bin
/// when the Recycle Bin refuses it.
pub(crate) fn remove_frozen(ctx: &crate::studio_copies::Ctx, d: &Path) -> Result<String, String> {
    let key = format!("frozen:{}", d.to_string_lossy());
    match crate::studio_copies::remove::remove_with(ctx, &key, "recycle") {
        Ok(_) => Ok("recycle".into()),
        Err(e) if e.starts_with("bin_refused") => crate::studio_copies::remove::remove_with(ctx, &key, "studio_bin").map(|_| "studio_bin".into()),
        Err(e) => Err(e),
    }
}

fn data_plan(paths: &StudioPaths, dir: Option<String>) -> Result<(data_dir::DataDirPlan, crate::catalog::ModCatalog, String), String> {
    let primary = primary_dir(paths)?;
    let cfg = load_config();
    let dir = dir.filter(|d| !d.trim().is_empty()).map(PathBuf::from).unwrap_or_else(|| prerelease_dir(&cfg, &primary));
    let v = view(paths)?;
    let (profile, active) = active_list(&primary);
    let (list, left_out) = match readiness_pair(&v) {
        Some((from, to)) => {
            let r = readiness::report(&paths.workshop_dir, &paths.user_zomboid_dir, &active, from, to);
            let out: Vec<String> = r.mods.iter().filter(|m| m.status == "blocked" || m.status == "taken_down").map(|m| m.mod_id.clone()).collect();
            let keep = active.iter().filter(|e| !out.iter().any(|o| o == e.trim_start_matches('\\') || e.ends_with(&format!("/{}", o)))).cloned().collect();
            (keep, out)
        }
        None => (active.clone(), Vec::new()),
    };
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    Ok((data_dir::plan(&catalog, &primary, &dir, &game_dir(paths), &list, &left_out), catalog, profile))
}

/// Where the pre-release's data folder goes, its list and the local mods it carries.
#[tauri::command]
pub fn game_builds_data_plan_cmd(paths: StudioPaths, dir: Option<String>) -> Result<data_dir::DataDirPlan, String> {
    data_plan(&paths, dir).map(|(p, _, _)| p)
}

/// Makes the folder the plan showed (or brings it up to date) and keeps it as the pre-release's.
#[tauri::command]
pub fn game_builds_data_create_cmd(paths: StudioPaths, dir: String) -> Result<data_dir::DataDirPlan, String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("game_running: Close the game first.".into());
    }
    let primary = primary_dir(&paths)?;
    if dir.trim().is_empty() || !Path::new(dir.trim()).is_absolute() {
        return Err("bad_folder: Pick a full folder path, not a drive's root.".into());
    }
    let (plan, catalog, profile) = data_plan(&paths, Some(dir.clone()))?;
    // Each mod goes in whole or not at all: a stop keeps those copied, the rest come next time.
    let steps = plan.carry.iter().filter(|c| c.action == "copy" || c.action == "link").count() as u64;
    let spec = crate::jobs::Spec::new("prerelease_data", &profile).from_to(primary.join("mods"), &plan.dir).totals(plan.copy_bytes, 0).steps(steps).cancellable("keeps_done");
    crate::jobs::run(spec, |_| data_dir::create(&catalog, &primary, &plan, &profile))?;
    let mut cfg = load_config();
    // Kept as chosen unless it is where the Studio would look anyway.
    cfg.prerelease_dir = if PathBuf::from(&dir) == data_dir::unchosen_dir(&primary) { String::new() } else { dir.clone() };
    save_config(&cfg)?;
    data_plan(&paths, Some(dir)).map(|(p, _, _)| p)
}

/// "Ready for the pre-release?" for the active mods; `target` ("42.23") when the Studio does not know it.
pub fn readiness_for(paths: &StudioPaths, target: Option<String>) -> Result<readiness::Readiness, String> {
    let primary = primary_dir(paths)?;
    let v = view(paths)?;
    let pair = readiness_pair(&v);
    let to = target.as_deref().and_then(major_minor).or(pair.map(|p| p.1)).ok_or("no_target: The pre-release's version is not known yet: give it (for example 42.23).")?;
    let from = pair.map(|p| p.0).or_else(|| v.installed_version.as_deref().and_then(major_minor)).ok_or("no_build: The installed build is not known.")?;
    let (_, active) = active_list(&primary);
    Ok(readiness::report(&paths.workshop_dir, &paths.user_zomboid_dir, &active, from, to))
}

#[tauri::command]
pub fn game_builds_readiness_cmd(paths: StudioPaths, target: Option<String>) -> Result<readiness::Readiness, String> {
    readiness_for(&paths, target)
}

/// Starts one build with its own data folder, after checking it can.
#[tauri::command]
pub fn game_builds_launch_cmd<R: tauri::Runtime>(app_handle: tauri::AppHandle<R>, paths: StudioPaths, key: String, mode: String) -> Result<u32, String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("game_running: The game is already running: one build at a time.".into());
    }
    let v = view(&paths)?;
    let c = v.choices.iter().find(|c| c.key == key).cloned().ok_or("unknown_build: That build is not on the list any more.")?;
    if let Some(p) = c.problem {
        return Err(p);
    }
    let dir = PathBuf::from(&c.dir);
    if c.kind != "steam" && !dir.join("steam_appid.txt").is_file() {
        std::fs::write(dir.join("steam_appid.txt"), "108600").map_err(|e| e.to_string())?;
    }
    if c.kind == "frozen" {
        let rec = freeze::read_record(&dir).ok_or("missing: The copy's record is missing.")?;
        let odd = freeze::quick_check(&dir, &rec);
        if !odd.is_empty() {
            return Err(format!("frozen_changed: {} file(s) of the copy changed since it was frozen (first: {}). Check the copy: when only the dates moved it is fine again.", odd.len(), odd[0]));
        }
    }
    let config = crate::sandbox::SandboxLaunchConfig {
        pz_install_dir: c.dir.clone(),
        user_zomboid_dir: c.data_dir.clone(),
        test_mode: mode,
        extra_args: launch::launch_args(&c.data, Path::new(&c.data_dir)),
    };
    let pid = crate::sandbox::launch_sandbox_and_watch(app_handle, config)?;
    launch::watch(c.key, dir, PathBuf::from(c.data_dir));
    Ok(pid)
}

#[tauri::command]
pub fn game_builds_launch_check_cmd() -> Option<launch::LaunchCheck> {
    launch::last_check()
}

/// Opens Steam's own window (steam.exe, no link), for the player to change the branch there.
#[tauri::command]
pub fn game_builds_open_steam_cmd() -> Result<(), String> {
    let exe = steam_exe().ok_or("no_steam: Steam's program was not found: open Steam yourself.")?;
    std::process::Command::new(exe).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Opens SteamCMD in its own window, set to install the game into `dir` (advanced).
#[tauri::command]
pub fn game_builds_steamcmd_open_cmd(paths: StudioPaths, dir: String) -> Result<Vec<String>, String> {
    if crate::sandbox::find_running_pz_pid().is_some() {
        return Err("game_running: Close the game first: SteamCMD signed in with your account can stop it.".into());
    }
    let primary = primary_dir(&paths)?;
    let steamcmd = crate::server_manager::dedicated::find_steamcmd(&crate::server_manager::dedicated::load_config()).ok_or("steamcmd_missing: SteamCMD is not on this PC.")?;
    let d = PathBuf::from(dir.trim());
    if let Some(p) = steamcmd_client::problem(&d, &game_dir(&paths), &primary) {
        return Err(p);
    }
    steamcmd_client::open(&steamcmd, &d)?;
    let mut cfg = load_config();
    if !cfg.steamcmd.iter().any(|x| x.eq_ignore_ascii_case(&dir)) {
        cfg.steamcmd.push(d.to_string_lossy().to_string());
        save_config(&cfg)?;
    }
    let branch = known_branches(&primary).0.iter().find(|b| crate::game_news::branches::pre_release(std::slice::from_ref(b)).is_some()).map(|b| b.name.clone()).unwrap_or_else(|| "pre-release".into());
    Ok(steamcmd_client::typed_lines(&branch))
}

/// SteamCMD from Valve (~3 MB, signature checked) into the Studio's folder: only after the player said yes.
#[tauri::command]
pub fn game_builds_steamcmd_download_cmd() -> Result<String, String> {
    let into = crate::server_manager::dedicated::studio_steamcmd_dir();
    crate::server_manager::dedicated::download_steamcmd(&into, &mut |_, _| {}).map(|p| p.to_string_lossy().to_string())
}

/// Steam's branch names for the game (its own cache, else SteamCMD's last record).
#[tauri::command]
pub fn steam_branches_cmd(paths: StudioPaths) -> Vec<Branch> {
    primary_dir(&paths).map(|z| known_branches(&z).0).unwrap_or_default()
}

/// The build Diagnostics judges the Zomboid folder for, with what it can be switched to.
#[tauri::command]
pub fn game_builds_judged_cmd(paths: StudioPaths) -> Option<judged::JudgedBuild> {
    judged::for_folder(&paths.user_zomboid_dir)
}

/// The player's switch for the Zomboid folder ("" = the build it played last, automatically).
#[tauri::command]
pub fn game_builds_set_judged_cmd(key: String) -> Result<(), String> {
    judged::set_normal(&key)
}

/// The pre-release's data folder and its console.txt, when the folder was made.
#[tauri::command]
pub fn game_builds_prerelease_log_cmd(paths: StudioPaths) -> Option<String> {
    let primary = primary_dir(&paths).ok()?;
    let dir = prerelease_dir(&load_config(), &primary);
    data_dir::is_prepared(&dir).then(|| dir.join("console.txt").to_string_lossy().to_string())
}

#[tauri::command]
pub fn game_news_cmd(paths: StudioPaths, refresh: bool) -> Result<crate::game_news::GameNews, String> {
    crate::game_news::status(&paths, refresh)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn frozen_fixture(name: &str) -> (PathBuf, crate::studio_copies::Ctx) {
        let base = std::env::temp_dir().join(format!("pzms-remove-frozen-{}-{}", name, std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let frozen = base.join("GameBuilds").join("42.22.2");
        std::fs::create_dir_all(&frozen).unwrap();
        std::fs::write(frozen.join("ProjectZomboid64.exe"), [1u8; 10]).unwrap();
        let rec = freeze::BuildRecord { version: "42.22.2".into(), total_bytes: 10, ..Default::default() };
        std::fs::write(frozen.join(freeze::RECORD), serde_json::to_string(&rec).unwrap()).unwrap();
        let z = base.join("Zomboid");
        std::fs::create_dir_all(&z).unwrap();
        (base, crate::studio_copies::Ctx { zomboid: z, frozen: vec![frozen], ..Default::default() })
    }

    #[test]
    fn removing_a_frozen_build_keeps_the_studio_copies_refusals() {
        let (base, mut ctx) = frozen_fixture("inuse");
        let d = ctx.frozen[0].clone();
        ctx.cmdlines = vec![format!("\"{}\" -nosteam", d.join("ProjectZomboid64.exe").display())];
        assert!(remove_frozen(&ctx, &d).unwrap_err().starts_with("in_use:runs_from_it"));
        assert!(d.join("ProjectZomboid64.exe").is_file(), "a build a game runs from stays");
        ctx.cmdlines.clear();
        ctx.running_jobs = vec![("freeze".into(), d.to_string_lossy().to_string())];
        assert!(remove_frozen(&ctx, &d).unwrap_err().starts_with("in_use:copy_running"));
        assert!(d.join("ProjectZomboid64.exe").is_file(), "a build being copied into stays");
        let _ = std::fs::remove_dir_all(&base);
    }
}
