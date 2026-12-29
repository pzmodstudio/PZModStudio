use super::*;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModHealth {
    pub catalog: ModCatalog,
    pub report: HealthReport,
    #[serde(default)]
    pub partial: bool,
}

struct SlowFindings {
    key: String,
    conflicts: Vec<HealthIssue>,
    security: Vec<HealthIssue>,
    api: Vec<HealthIssue>,
}

static SLOW_FINDINGS: std::sync::Mutex<Option<SlowFindings>> = std::sync::Mutex::new(None);

fn added_since(before: &[HealthIssue], now: &[HealthIssue]) -> Vec<HealthIssue> {
    let key = |i: &HealthIssue| format!("{}|{:?}|{}", i.code, i.mod_id, i.message);
    let mut seen: HashMap<String, usize> = HashMap::new();
    for i in before {
        *seen.entry(key(i)).or_default() += 1;
    }
    now.iter()
        .filter(|i| match seen.get_mut(&key(i)) {
            Some(n) if *n > 0 => {
                *n -= 1;
                false
            }
            _ => true,
        })
        .cloned()
        .collect()
}

fn slow_key(paths: &crate::vfs::StudioPaths, active: &[String]) -> String {
    let ids: Vec<&str> = active.iter().map(|s| s.trim()).collect();
    format!("{:?}\n{}", (&paths.user_zomboid_dir, &paths.workshop_dir, &paths.pz_install_dir, &paths.mod_list_ini_path, &paths.carrier_workshop_id), ids.join("\n"))
}

fn order_dependent(code: &str) -> bool {
    code == "function_overridden" || code.starts_with("file_conflict") || code.starts_with("script_definition") || code.starts_with("translation_")
}

#[test]
fn quick_cache_scope_changes_with_library_and_installation() {
    let mut paths = crate::vfs::StudioPaths::default();
    let scope = |p: &crate::vfs::StudioPaths, ids: &[String]| slow_key(p, ids).split('\n').next().unwrap().to_string();
    let initial = scope(&paths, &[]);
    assert_eq!(scope(&paths, &["new".to_string()]), initial);
    paths.workshop_dir = "workshop-other".into();
    let changed = scope(&paths, &[]);
    assert_ne!(changed, initial);
    paths.pz_install_dir = "other-build".into();
    assert_ne!(scope(&paths, &[]), changed);
}

pub fn mod_health(workshop_dir: &str, user_zomboid_dir: &str, active: &[String]) -> ModHealth {
    let catalog = build_catalog(workshop_dir, user_zomboid_dir, None);
    let report = health_report(&catalog, active);
    ModHealth { catalog, report, partial: false }
}

pub fn mod_health_full(paths: &crate::vfs::StudioPaths, active: &[String]) -> ModHealth {
    mod_health_checked(paths, active, false)
}

#[derive(Debug, Clone, Serialize)]
pub struct HealthInputs {
    pub build: Option<String>,
    pub log_written: Option<u64>,
    pub mods: std::collections::BTreeMap<String, String>,
}

pub(super) fn local_mod_stamp(root: &Path, mod_info: Option<&str>, game: Option<u32>) -> u64 {
    let secs = |m: std::fs::Metadata| m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    let files = crate::load_order::mod_info::media_layers_for_build(root, game)
        .into_iter()
        .flat_map(|l| walkdir::WalkDir::new(l).into_iter().flatten())
        .filter_map(|e| e.metadata().ok())
        .map(secs)
        .max()
        .unwrap_or(0);
    let info = mod_info.and_then(|p| std::fs::metadata(p).ok()).map(secs).unwrap_or(0);
    files.max(info)
}

pub fn health_inputs(paths: &crate::vfs::StudioPaths, active: &[String]) -> HealthInputs {
    let catalog = build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let mtime = |p: &std::path::Path| -> Option<u64> {
        std::fs::metadata(p).ok()?.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok().map(|d| d.as_secs())
    };
    let mut mods = std::collections::BTreeMap::new();
    for id in active {
        if mods.contains_key(id.trim()) {
            continue;
        }
        let stamp = match catalog.resolve(id.trim()) {
            None => "missing".to_string(),
            Some(m) => match m.workshop_state.as_ref().and_then(|s| s.installed_time) {
                Some(t) => format!("w{}|{}", t, m.root_dir),
                None => format!("l{}|{}", local_mod_stamp(std::path::Path::new(&m.root_dir), m.mod_info_path.as_deref(), catalog.game_version_int()), m.root_dir),
            },
        };
        mods.insert(id.trim().to_string(), stamp);
    }
    let log_written = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)
        .ok()
        .and_then(|z| mtime(&z.join("console.txt")));
    let judged = crate::game_builds::judged::for_folder(&paths.user_zomboid_dir).map(|j| j.build.key).unwrap_or_default();
    let build = read_game_install(&paths.pz_install_dir).and_then(|g| g.build_id).map(|b| if judged.is_empty() { b } else { format!("{}|{}", b, judged) });
    HealthInputs { build, log_written, mods }
}

pub fn mod_health_checked(paths: &crate::vfs::StudioPaths, active: &[String], quick: bool) -> ModHealth {
    mod_health_for_build(paths, active, quick, None)
}

pub fn mod_health_for_build(paths: &crate::vfs::StudioPaths, active: &[String], quick: bool, build: Option<u32>) -> ModHealth {
    let judged = crate::game_builds::judged::for_folder(&paths.user_zomboid_dir);
    let steam_install = read_game_install(&paths.pz_install_dir);
    let judged_paths = crate::game_builds::judged::paths_for(paths, judged.as_ref());
    let paths = &judged_paths;
    let key = format!("{}|{}|{}", judged.as_ref().map(|j| j.build.key.as_str()).unwrap_or(""), build.map(|b| b.to_string()).unwrap_or_default(), slow_key(paths, active));
    let cached = if quick {
        SLOW_FINDINGS.lock().ok().and_then(|g| {
            g.as_ref().filter(|s| s.key.split('\n').next() == key.split('\n').next()).map(|s| {
                if s.key == key {
                    return (s.conflicts.clone(), s.security.clone(), s.api.clone());
                }
                let on: HashSet<&str> = active.iter().map(|a| a.trim()).collect();
                let still = |list: &[HealthIssue]| -> Vec<HealthIssue> {
                    list.iter()
                        .filter(|i| !order_dependent(&i.code))
                        .filter(|i| i.mod_id.as_deref().is_none_or(|m| on.contains(m)) && i.related.iter().all(|r| on.contains(r.as_str())))
                        .cloned()
                        .collect()
                };
                (still(&s.conflicts), still(&s.security), still(&s.api))
            })
        })
    } else {
        None
    };
    let mut found: (Vec<HealthIssue>, Vec<HealthIssue>, Vec<HealthIssue>) = Default::default();
    let timing = std::env::var_os("PZMS_HEALTH_TIMING").is_some();
    let mut clock = std::time::Instant::now();
    let mut lap = |what: &str| {
        if timing {
            eprintln!("health {:>6} ms  {}", clock.elapsed().as_millis(), what);
        }
        clock = std::time::Instant::now();
    };
    let catalog = build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, build);
    lap("catalog");
    let mut report = health_report(&catalog, active);
    lap("health rules");
    report.install = steam_install.filter(|_| judged.as_ref().is_none_or(|j| j.build.kind == "steam"));
    lap("rules + install");
    add_user_rule_issues(&mut report, &catalog, active, &crate::rules::load_rules(&paths.user_zomboid_dir));
    add_community_rule_issues(&mut report, &catalog, active, crate::rules::community::current());
    let session = std::cell::LazyCell::new(|| {
        let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).ok()?;
        let bytes = std::fs::read(z.join("console.txt")).ok()?;
        Some(String::from_utf8(bytes).unwrap_or_else(|e| String::from_utf8_lossy(e.as_bytes()).into_owned()))
    });
    {
        let index = crate::rules::index::current(&paths.user_zomboid_dir);
        let switches = crate::patch_generator::read_patch_switches(&paths.user_zomboid_dir);
        let shim_on = |name: &str| switches.get(name).copied().unwrap_or(true);
        let package_root = crate::vfs::active_package_dir(&catalog, active).map(|(_, root)| root).unwrap_or_default();
        add_index_issues_with_log(&mut report, &catalog, active, &index, &shim_on, &package_root, || session.as_deref());
        if let Ok(zomboid) = crate::zomboid_folder::resolve(&paths.user_zomboid_dir) {
            let facts = crate::rules::learned::load(&zomboid);
            let learned = crate::rules::learned::issues_from_snapshot(&facts, &catalog);
            let now = crate::rules::brain::ModsNow::of(&catalog);
            let onset = |i: &crate::rules::learned::LearnedIssue| crate::rules::brain::error_onset(&facts, &i.mod_id, &i.key, &now);
            add_learned_issues(&mut report, &catalog, active, &index, &learned, &crate::rules::index::dismissed(&paths.user_zomboid_dir), &onset);
        }
        report.community = Some(crate::rules::community::summary(&paths.user_zomboid_dir));
    }
        lap("index + console read");
    if quick {
        report.issues.extend(cached.as_ref().map(|c| c.0.clone()).unwrap_or_default());
    } else {
        let before = report.issues.clone();
        let conflicts = crate::vfs::file_conflict_states(paths, &catalog, active);
        let seen = if conflicts.is_empty() { None } else { session.as_deref().and_then(|text| logged_file_winners(text, &catalog, active)) };
        add_file_conflict_issues(&mut report, &conflicts, seen.as_ref());
        add_tiledef_issues(&mut report, &catalog, active);
        let mut shared = crate::overrides::shared_functions(std::path::Path::new(&paths.pz_install_dir), &catalog, active);
        if let Ok(z) = crate::zomboid_folder::resolve(&paths.user_zomboid_dir) {
            let plain = |list: &[String]| list.iter().map(|e| e.trim().trim_start_matches('\\').to_string()).collect::<HashSet<String>>();
            let game_list = crate::load_order::ini_parser::read_mod_list_ini(&z.join("mods").join("default.txt").to_string_lossy()).map(|d| d.active_mods);
            if game_list.as_ref().is_ok_and(|g| plain(g) == plain(active)) {
                crate::overrides::write_probe(&z, &shared);
            }
            crate::overrides::attach_checks(&z, &catalog, &mut shared);
        }
        add_override_issues(&mut report, &catalog, &shared);
        found.0 = added_since(&before, &report.issues);
    }
    drop(session);
    lap("file conflicts (vfs)");
    add_package_file_issues(&mut report, &catalog, active);
    lap("package files");
    if let Ok(z) = crate::zomboid_folder::resolve(&paths.user_zomboid_dir) {
        if quick {
            report.issues.extend(cached.as_ref().map(|c| c.1.clone()).unwrap_or_default());
        } else {
            let before = report.issues.clone();
            add_security_issues(&mut report, &catalog, active, &z);
            found.1 = added_since(&before, &report.issues);
        }
        lap("security");
        let radar = crate::java_patches::radar(&z, &catalog, active);
        report.issues.extend(crate::java_patches::overlap_issues(&radar));
        lap("java patches");
        let links = crate::java_links::read_mods(&z, std::path::Path::new(&paths.pz_install_dir), &catalog, active);
        let seen = crate::java_seen::seen_for(&z, &catalog, &links);
        report.issues.extend(crate::java_links::issues(&links, radar.zombiebuddy_in_list, &seen));
        lap("java links");
        report.issues.extend(crate::integrity::issues(&z, std::path::Path::new(&paths.pz_install_dir)));
        let servers = crate::server_manager::mod_sync::server_mod_lists(&z);
        let copies = crate::server_manager::java_mods::mod_copies(&catalog, active);
        report.issues.extend(crate::server_manager::java_mods::mod_copy_issues(&copies, &servers));
        let copied: HashSet<&str> = copies.iter().map(|c| c.id.as_str()).collect();
        report.issues.retain(|i| !(i.code == "shadowed_copy" && i.mod_id.as_deref().is_some_and(|id| copied.contains(id))));
        guard_server_copies(&mut report, &servers);
        lap("server copies");
        report.errors = report.issues.iter().filter(|i| i.severity == Severity::Error).count();
        report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
    }
    let stats = crate::sandbox::error_stats_from_console(&paths.user_zomboid_dir);
    add_console_flood_issues(&mut report, &catalog, active, &stats);
    add_zb_exclusion_issues(&mut report, &catalog, active, &paths.user_zomboid_dir);
    lap("console stats");
    if quick {
        report.issues.extend(cached.as_ref().map(|c| c.2.clone()).unwrap_or_default());
    } else if let Some(reports) = crate::api_lint::reports_for_health(paths, &catalog, active, crate::api_lint::HEALTH_BUDGET) {
        let before = report.issues.clone();
        add_api_issues(&mut report, &catalog, &reports, &stats);
        found.2 = added_since(&before, &report.issues);
    } else if std::path::Path::new(&paths.pz_install_dir).join("projectzomboid.jar").is_file() {
        report.incomplete.push("api_lint".to_string());
    }
    report.errors = report.issues.iter().filter(|i| i.severity == Severity::Error).count();
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
        lap("api lint");
    if let Some((package_id, root)) = crate::vfs::active_package_dir(&catalog, active) {
        if let Some(meta) = std::fs::read_to_string(root.join("patch_metadata.json")).ok().and_then(|t| serde_json::from_str::<crate::patch_generator::MasterPatchMetadata>(&t).ok()) {
            let active_ids: Vec<String> = active
                .iter()
                .map(|e| resolve_entry(&catalog, e.trim()).map(|m| m.id.clone()).unwrap_or_else(|| e.trim().to_string()))
                .collect();
            if let Some(issue) = package_list_issue(&package_id, &meta.packaged_mod_ids, &active_ids) {
                report.issues.push(issue);
            }
        }
    }
    mark_own_mods(&mut report, &catalog);
    if let Some(j) = &judged {
        preview_only(&mut report, j);
    }
    report.judged = judged;
    lap("rest");
    if !quick {
        if let Ok(mut g) = SLOW_FINDINGS.lock() {
            *g = Some(SlowFindings { key, conflicts: found.0, security: found.1, api: found.2 });
        }
    }
    ModHealth { catalog, report, partial: quick }
}
