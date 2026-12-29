use serde_json::json;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

type Row = (&'static str, fn(&str, &Path) -> bool);

fn paths(zomboid: &str, t: &Path) -> crate::vfs::StudioPaths {
    crate::vfs::StudioPaths {
        pz_install_dir: t.join("install").to_string_lossy().to_string(),
        workshop_dir: String::new(),
        user_zomboid_dir: zomboid.to_string(),
        mod_list_ini_path: String::new(),
        carrier_workshop_id: None,
        is_valid: false,
    }
}

fn list_path(zomboid: &str) -> String {
    if zomboid.is_empty() {
        String::new()
    } else {
        Path::new(zomboid).join("ModListData.ini").to_string_lossy().to_string()
    }
}

fn outside(found: Option<PathBuf>, t: &Path) -> bool {
    found.map_or(true, |p| !p.starts_with(t))
}

fn mcp_args(zomboid: &str, mut args: serde_json::Value) -> serde_json::Value {
    if !zomboid.is_empty() {
        args["user_zomboid_dir"] = json!(zomboid);
    }
    args
}

fn mcp_refused(r: crate::mcp::protocol::ToolCallResult, zomboid: &str, t: &Path) -> bool {
    let text: String = r.content.iter().map(|c| c.text.as_str()).collect();
    let said = if zomboid.is_empty() {
        text.starts_with("zomboid_not_chosen: ") && text.ends_with(&format!("Found on this PC: {}", t.join("home").join("Zomboid").display()))
    } else {
        text.starts_with("zomboid_missing: ")
    };
    r.is_error && said
}

const SEEDED_PACKAGE: &str = "Z_PZModStudio_Seeded";

fn seeded_server(t: &Path) -> String {
    t.join("home").join("Zomboid").join("Server").join("Seeded.ini").to_string_lossy().to_string()
}

fn package_request(zomboid: &str, package: &str) -> crate::patch_generator::MasterPatchRequest {
    crate::patch_generator::MasterPatchRequest {
        workshop_dir: None,
        pz_install_dir: None,
        user_zomboid_dir: zomboid.to_string(),
        mod_list_ini_path: String::new(),
        merged_files: vec![crate::patch_generator::MergedFilePayload { relative_path: "media/scripts/t2.txt".to_string(), content: "module T2 {}".to_string() }],
        package_folder_name: Some(package.to_string()),
    }
}

const ROWS: &[Row] = &[
    ("configure_options_ini", |z, _| {
        crate::sandbox::configure_options_ini(z, true);
        true
    }),
    ("forget_mp_test_automation", |z, _| {
        crate::sandbox::forget_mp_test_automation(z);
        true
    }),
    ("sync_java_agents_for_launch", |z, t| {
        crate::sandbox::sync_java_agents_for_launch(&t.join("install"), z);
        true
    }),
    ("write_mod_list_ini", |z, _| crate::load_order::ini_parser::write_mod_list_ini(&list_path(z), &["T2Mod".to_string()]).is_err()),
    ("read_mod_list_ini", |z, _| crate::load_order::ini_parser::read_mod_list_ini(&list_path(z)).map_or(true, |d| d.active_mods.is_empty())),
    ("create_new_server_config", |z, _| crate::server_manager::create_new_server_config(z.to_string(), "T2Server".to_string()).is_err()),
    ("save_server_log_snapshot", |z, _| crate::server_manager::save_server_log_snapshot(z.to_string(), "T2Server".to_string(), Some(vec!["line".to_string()])).is_err()),
    ("stop_dedicated_server", |z, _| crate::server_manager::stop_dedicated_server(z.to_string(), None).is_err()),
    ("get_dedicated_server_status", |z, _| crate::server_manager::get_dedicated_server_status(z.to_string()).is_err()),
    ("get_dedicated_server_logs", |z, _| crate::server_manager::get_dedicated_server_logs(z.to_string(), None).is_err()),
    ("get_connected_players", |z, _| crate::server_manager::get_connected_players(z.to_string()).is_err()),
    ("list_server_configs", |z, _| crate::server_manager::list_server_configs(z.to_string()).map_or(true, |c| c.is_empty())),
    ("server_restarts_view", |z, t| crate::server_manager::restarts::server_restarts_view(paths(z, t), "T2Server".to_string()).is_err()),
    ("server_schedule_save", |z, t| {
        crate::server_manager::restarts::server_schedule_save(paths(z, t), "T2Server".to_string(), Default::default()).is_err()
    }),
    ("server_restart_request", |z, t| crate::server_manager::restarts::server_restart_request(paths(z, t), 5, None).is_err()),
    ("game_archive::status", |z, t| crate::game_archive::status(&paths(z, t), true).is_err()),
    ("zomboid_bridge source", |z, t| crate::zomboid_bridge::app::source(&paths(z, t)).is_none()),
    ("chosen, the background loops' folder", |_, _| super::chosen().is_err()),
    ("restarts watcher folder", |_, _| crate::server_manager::restarts::zomboid_dir().is_none()),
    ("discord commands folder", |_, _| crate::discord_commands::zomboid_dir().is_none()),
    ("startup work cut short", |_, _| crate::finish_work_cut_short().is_none()),
    ("diagnostics log", |_, t| {
        crate::diagnostics::log("INFO", "T2");
        outside(crate::diagnostics::log_path(), t)
    }),
    ("steam page cache", |_, t| outside(crate::workshop::polite::cache_dir(), t)),
    ("save_draft_resolution", |z, _| crate::patch_generator::save_draft_resolution(z, SEEDED_PACKAGE, "media/scripts/t2.txt", "x", "RESOLVED").is_err()),
    ("get_draft_resolutions", |z, _| crate::patch_generator::get_draft_resolutions(z, SEEDED_PACKAGE).is_empty()),
    ("clear_draft_resolutions", |z, _| crate::patch_generator::clear_draft_resolutions(z, SEEDED_PACKAGE).is_err()),
    ("create_merged_package", |z, _| crate::patch_generator::create_merged_package(z, "", "T2 Package", None).is_err()),
    ("rename_merged_package", |z, _| crate::patch_generator::rename_merged_package(z, "", SEEDED_PACKAGE, "Renamed", None).is_err()),
    ("toggle_package_in_modlist", |z, _| crate::patch_generator::toggle_package_in_modlist(z, "", SEEDED_PACKAGE, false).is_err()),
    ("delete_merged_package", |z, _| crate::patch_generator::delete_merged_package(z, "", SEEDED_PACKAGE).is_err()),
    ("remember_package_in_saved_order", |z, _| {
        crate::patch_generator::remember_package_in_saved_order(z, SEEDED_PACKAGE, &["SeededMod".to_string()]);
        true
    }),
    ("get_active_mod_ids_from_disk", |z, _| crate::patch_generator::get_active_mod_ids_from_disk(z, "").is_empty()),
    ("list_merged_packages", |z, _| crate::patch_generator::list_merged_packages(z, "").iter().all(|p| p.folder_name != SEEDED_PACKAGE)),
    ("generate_master_patch", |z, _| crate::patch_generator::generate_master_patch(package_request(z, "Z_PZModStudio_T2")).is_err()),
    ("clean_master_patch", |z, _| crate::patch_generator::clean_master_patch(package_request(z, SEEDED_PACKAGE)).is_err()),
    ("set_patch_switch", |z, _| {
        let name = crate::patch_generator::shim_patch_names().into_iter().next().map(|(n, _)| n).unwrap_or_default();
        crate::patch_generator::set_patch_switch(z, &name, false).is_err()
    }),
    ("export_merged_package", |z, t| crate::patch_generator::export_merged_package(z, SEEDED_PACKAGE, &t.join("out.pzmerge").to_string_lossy()).is_err()),
    ("install_claude_agent_mod", |z, _| crate::claude_agent::install_claude_agent_mod(z).is_err()),
    ("claude agent eval_lua", |z, _| crate::claude_agent::eval_lua(z, "return 1", 50).is_err()),
    ("bisect load", |z, _| crate::bisect::load(z).is_none()),
    ("list_mod_list_history", |z, _| crate::load_order::ini_parser::list_mod_list_history("", z).is_empty()),
    ("restore_mod_list_version", |z, t| {
        let home_z = t.join("home").join("Zomboid");
        let list = home_z.join("mods").join("default.txt").to_string_lossy().to_string();
        let backup = home_z.join("PZModStudio_Backups").join(SEEDED_BACKUP).to_string_lossy().to_string();
        crate::load_order::ini_parser::restore_mod_list_version(&list, z, &backup).is_err()
    }),
    ("write_game_ipc_command", |z, _| crate::sandbox::write_game_ipc_command(z, serde_json::json!({"action": "t2"})).is_err()),
    ("read_game_ipc_response", |z, _| crate::sandbox::read_game_ipc_response(z).is_err()),
    ("install_bridge_companion_mod", |z, _| crate::sandbox::install_bridge_companion_mod(z).is_err()),
    ("bridge_companion_mod_needs_update", |z, _| !crate::sandbox::bridge_companion_mod_needs_update(z)),
    ("build_catalog's Workshop memory", |z, _| crate::catalog::build_catalog("", z, None).known_workshop.is_empty()),
    ("stop_dev_watch", |z, _| {
        crate::devtools::stop_dev_watch(z);
        true
    }),
    ("create_instance", |z, _| {
        crate::instance_manager::create_instance(z.to_string(), "T2".to_string(), None, vec!["SeededMod".to_string()], vec!["SeededMod".to_string()]).is_err()
    }),
    ("save_master_load_order", |z, _| {
        crate::instance_manager::save_master_load_order(z.to_string(), vec!["SeededMod".to_string()], vec!["SeededMod".to_string()], None).is_err()
    }),
    ("sync_client_to_server", |z, t| crate::server_manager::sync_client_to_server(paths(z, t), seeded_server(t), vec!["SeededMod".to_string()]).is_err()),
    ("delete_server_config", |z, t| crate::server_manager::delete_server_config(z.to_string(), seeded_server(t), None).is_err()),
    ("copy_workshop_mods_for_server", |z, t| crate::server_manager::copy_workshop_mods_for_server(paths(z, t), seeded_server(t), Some(true)).is_err()),
    ("set_launch_save_cmd", |z, t| crate::sandbox::commands::set_launch_save_cmd(paths(z, t), None).is_err()),
    ("set_mod_note_cmd", |z, t| crate::load_order::commands::set_mod_note_cmd(paths(z, t), "SeededMod".to_string(), "t2".to_string()).is_err()),
    ("set_studio_note_cmd", |z, t| crate::load_order::commands::set_studio_note_cmd(paths(z, t), "SeededMod".to_string(), "t2".to_string()).is_err()),
    ("set_in_mod_group_cmd", |z, t| crate::load_order::commands::set_in_mod_group_cmd(paths(z, t), "T2".to_string(), vec!["SeededMod".to_string()], true).is_err()),
    ("set_link_screen_choice_cmd", |z, t| crate::studio_link::commands::set_link_screen_choice_cmd(paths(z, t), "studio".to_string()).is_err()),
    ("cleanup_clear_cache_cmd", |z, t| crate::studio_copies::commands::cleanup_clear_cache_cmd(paths(z, t)).is_err()),
    ("profile_snapshot_save_cmd", |z, t| crate::instance_manager::commands::profile_snapshot_save_cmd(paths(z, t), "T2".to_string(), r#"{"taken_at":1}"#.to_string()).is_err()),
    ("zb_watermark_cmd", |z, t| crate::sandbox::commands::zb_watermark_cmd(paths(z, t), false, true).is_err()),
    ("write_link_health_cmd", |z, t| {
        let _ = crate::studio_link::commands::write_link_health_cmd(paths(z, t), vec![("warn".to_string(), "SeededMod".to_string(), "t2".to_string(), "t2".to_string())]);
        true
    }),
    ("write_link_mods_cmd", |z, t| {
        let _ = crate::studio_link::commands::write_link_mods_cmd(paths(z, t), "t2".to_string());
        true
    }),
    ("write_link_doctor_cmd", |z, t| {
        let _ = crate::studio_link::commands::write_link_doctor_cmd(paths(z, t), vec![("t2".to_string(), "t2".to_string())]);
        true
    }),
    ("link_mark_resolved_cmd", |z, t| {
        let _ = crate::studio_link::commands::link_mark_resolved_cmd(paths(z, t), "SeededMod".to_string(), "t2.lua".to_string(), "t2".to_string());
        true
    }),
    ("lists create_list", |z, _| crate::lists::create_list(z, "T2").is_err()),
    ("rules add_rule", |z, _| crate::rules::add_rule(z, "SeededMod", "OtherMod", None).is_err()),
    ("snapshots set_settings", |z, _| crate::snapshots::set_settings(z, true, 1).is_err()),
    ("devtools create_mod", |z, _| {
        let m = crate::devtools::NewMod { project_files: Vec::new(), client_lua: String::new(), id: "T2New".to_string(), name: "T2".to_string(), author: String::new(), description: String::new(), builds: vec!["42".to_string()] };
        crate::devtools::create_mod(z, &m).is_err()
    }),
    ("sandbox preset write_from_pack", |z, _| {
        let preset = crate::preset_manager::sandbox_presets::PresetSandbox { name: "T2".to_string(), contents: "x".to_string(), settings: 0, mod_settings: 0 };
        crate::preset_manager::sandbox_presets::write_from_pack(z, &preset).is_err()
    }),
    ("mod_install install_mods", |z, t| {
        let source = t.join("src").join("T2Mod");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("mod.info"), "name=T2\r\nid=T2Mod\r\n").unwrap();
        crate::mod_install::install_mods(&source.to_string_lossy(), z, "", false, None).is_err()
    }),
    ("game_memory set", |z, t| {
        let install = t.join("install");
        std::fs::write(install.join("ProjectZomboid64.json"), r#"{"mainClass":"x","vmArgs":["-Xmx3072m"]}"#).unwrap();
        crate::game_memory::set(&install.to_string_lossy(), z, crate::game_memory::MIN_MB).is_err()
    }),
    ("mcp save_mod_maps",|z, t| mcp_refused(crate::mcp::tools::handle_save_mod_maps(mcp_args(z, json!({"fix": true, "save_id": "Survivor/T2"}))), z, t)),
    ("mcp save_profile_mods", |z, t| mcp_refused(crate::mcp::tools::handle_save_profile_mods(mcp_args(z, json!({"add": true, "save_id": "Survivor/T2"}))), z, t)),
    ("mcp save_inside", |z, t| mcp_refused(crate::mcp::tools::handle_save_inside(mcp_args(z, json!({"save_id": "Survivor/T2"}))), z, t)),
    ("mcp list_installed_mods", |z, t| mcp_refused(crate::mcp::tools::execute_tool("list_installed_mods", mcp_args(z, json!({}))), z, t)),
    ("mcp sort_mod_load_order", |z, t| mcp_refused(crate::mcp::tools::execute_tool("sort_mod_load_order", mcp_args(z, json!({}))), z, t)),
    ("mcp get_mod_health", |z, t| mcp_refused(crate::mcp::tools::execute_tool("get_mod_health", mcp_args(z, json!({}))), z, t)),
    ("mcp scan_mod_conflicts", |z, t| mcp_refused(crate::mcp::tools::execute_tool("scan_mod_conflicts", mcp_args(z, json!({}))), z, t)),
    ("mcp check_mod_api", |z, t| mcp_refused(crate::mcp::tools::execute_tool("check_mod_api", mcp_args(z, json!({}))), z, t)),
    ("mcp mp_check_mods", |z, t| mcp_refused(crate::mcp::tools::execute_tool("mp_check_mods", mcp_args(z, json!({}))), z, t)),
    ("mcp workshop_item", |z, t| mcp_refused(crate::mcp::tools::execute_tool("workshop_item", mcp_args(z, json!({}))), z, t)),
    ("mcp community_index_lookup", |z, t| mcp_refused(crate::mcp::tools::execute_tool("community_index_lookup", mcp_args(z, json!({}))), z, t)),
    ("mcp launch_game", |z, t| mcp_refused(crate::mcp::tools::execute_tool("launch_game", mcp_args(z, json!({}))), z, t)),
    ("mcp workshop_downloads", |z, t| mcp_refused(crate::mcp::tools::execute_tool("workshop_downloads", mcp_args(z, json!({}))), z, t)),
    ("mcp game_memory", |z, t| mcp_refused(crate::mcp::tools::execute_tool("game_memory", mcp_args(z, json!({}))), z, t)),
];

const SEEDED_BACKUP: &str = "default.txt.20261201-090000.000.bak";

fn seed(t: &Path) -> PathBuf {
    let _ = std::fs::remove_dir_all(t);
    let z = t.join("home").join("Zomboid");
    for dir in [z.join("Lua"), z.join("Server"), z.join("mods").join(crate::claude_agent::MOD_ID), t.join("install")] {
        std::fs::create_dir_all(dir).unwrap();
    }
    std::fs::write(z.join("options.ini"), "fullScreen=true\r\nborderless=false").unwrap();
    std::fs::write(z.join("mods").join("default.txt"), crate::load_order::ini_parser::build_default_txt(&["SeededMod".to_string()], &[])).unwrap();
    std::fs::write(z.join("Lua").join("PZModStudio_MpAuto.txt"), "x").unwrap();
    std::fs::write(z.join("Server").join("Seeded.ini"), "Mods=\r\nWorkshopItems=\r\n").unwrap();
    for dir in [z.join("PZModStudio_Backups"), z.join("PZModStudio_Cache")] {
        std::fs::create_dir_all(dir).unwrap();
    }
    std::fs::write(z.join("PZModStudio_Backups").join(SEEDED_BACKUP), crate::load_order::ini_parser::build_default_txt(&["BackedUpMod".to_string()], &[])).unwrap();
    std::fs::write(z.join("PZModStudio_Cache").join("mod_workshop_ids.json"), r#"{"SeededMod":"123"}"#).unwrap();
    std::fs::write(
        z.join("PZModStudio_Bisect.json"),
        r#"{"started_at":"t2","phase":"Done","original_active":["SeededMod"],"always_on":[],"candidates":["SeededMod"],"trial":[],"round":1,"launches_left":1,"history":[],"culprit":null,"note":null}"#,
    )
    .unwrap();
    let package = z.join("mods").join(SEEDED_PACKAGE);
    std::fs::create_dir_all(&package).unwrap();
    std::fs::write(package.join("mod.info"), format!("name=Seeded\r\nid={}\r\n", SEEDED_PACKAGE)).unwrap();
    std::fs::write(package.join("patch_metadata.json"), r#"{"is_packaged":true,"is_visible_in_modlist":true}"#).unwrap();
    std::fs::write(package.join("draft_resolutions.json"), r#"{"media/x.txt":{"relative_path":"media/x.txt","resolved_content":"c","status":"RESOLVED"}}"#).unwrap();
    std::fs::write(z.join("pz_server_state.json"), r#"{"is_running":false,"pid":null,"server_name":"Seeded","memory_gb":null,"start_timestamp":null,"nosteam":null,"program_dir":null}"#).unwrap();
    t.join("home")
}

fn tree(dir: &Path, root: &Path, out: &mut BTreeMap<String, (bool, u64, Option<SystemTime>)>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for e in entries.flatten() {
        let path = e.path();
        let meta = std::fs::symlink_metadata(&path).unwrap();
        let rel = path.strip_prefix(root).unwrap().to_string_lossy().to_string();
        out.insert(rel, (meta.is_dir(), if meta.is_dir() { 0 } else { meta.len() }, meta.modified().ok()));
        if meta.is_dir() {
            tree(&path, root, out);
        }
    }
}

fn snapshot(home: &Path) -> BTreeMap<String, (bool, u64, Option<SystemTime>)> {
    let mut out = BTreeMap::new();
    tree(home, home, &mut out);
    out
}

#[test]
fn no_writer_reaches_another_zomboid_folder_when_the_chosen_one_is_not_there() {
    let mut failed = Vec::new();
    for (i, (name, row)) in ROWS.iter().enumerate() {
        for missing in [false, true] {
            let t = std::env::temp_dir().join(format!("pzms-t2-{}-{}-{}", std::process::id(), i, missing));
            let home = seed(&t);
            let gone = t.join("Gone");
            let given = if missing { gone.to_string_lossy().to_string() } else { String::new() };
            let before = snapshot(&home);
            let refused = {
                let _home = super::test_home(&home);
                let _chosen = super::test_chosen(&given);
                row(&given, &t)
            };
            let after = snapshot(&home);
            let label = if missing { "chosen T/Gone" } else { "nothing chosen" };
            if !refused {
                failed.push(format!("{} ({}): did not refuse", name, label));
            }
            if before != after {
                let changed: Vec<&String> = before.keys().chain(after.keys()).filter(|k| before.get(*k) != after.get(*k)).collect();
                failed.push(format!("{} ({}): changed the home Zomboid folder: {:?}", name, label, changed));
            }
            if gone.exists() {
                failed.push(format!("{} ({}): created the missing folder", name, label));
            }
            let _ = std::fs::remove_dir_all(&t);
        }
    }
    assert!(failed.is_empty(), "{}", failed.join("\n"));
}

#[test]
fn a_screenshot_never_creates_the_missing_chosen_folder() {
    let t = std::env::temp_dir().join(format!("pzms-t2-png-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&t);
    let shots = t.join("tmp");
    std::fs::create_dir_all(&shots).unwrap();
    let roots = [shots.clone(), t.join("Gone")];
    let gone = crate::mcp::tools::png_place(&t.join("Gone").join("shots").join("a.png"), &roots);
    let beside = crate::mcp::tools::png_place(&t.join("Beside").join("a.png"), &roots);
    let inside = crate::mcp::tools::png_place(&shots.join("new").join("a.png"), &roots);
    let made = (t.join("Gone").exists(), t.join("Beside").exists(), shots.join("new").is_dir());
    let _ = std::fs::remove_dir_all(&t);
    assert!(gone.is_err() && beside.is_err(), "{:?} {:?}", gone, beside);
    assert_eq!(inside, Ok(()));
    assert_eq!(made, (false, false, true), "only the folder inside the temp root is made");
}

type OtherRow =(&'static str, fn(&Path, &str) -> bool);

fn saved_with_list(chosen: &Path, list: &str, t: &Path) -> crate::vfs::StudioPaths {
    crate::vfs::StudioPaths { mod_list_ini_path: list.to_string(), ..paths(&chosen.to_string_lossy(), t) }
}

const OTHER_FOLDER_ROWS: &[OtherRow] = &[
    ("write_mod_list_ini", |_, list| crate::load_order::ini_parser::write_mod_list_ini(list, &["T2Mod".to_string()]).is_err()),
    ("write_game_list", |_, list| crate::instance_manager::write_game_list(list, &["T2Mod".to_string()]).is_err()),
    ("validate_paths", |t, list| {
        let chosen = t.join("home").join("Zomboid");
        let checked = crate::vfs::validate_paths(saved_with_list(&chosen, list, t));
        !checked.mod_list_ini_path.contains("Other") && crate::load_order::ini_parser::write_mod_list_ini(&checked.mod_list_ini_path, &["T2Mod".to_string()]).is_ok()
    }),
    ("mcp resolve_paths", |t, list| {
        let chosen = t.join("home").join("Zomboid");
        let resolved = crate::mcp::tools::resolve_paths_from(saved_with_list(&chosen, list, t), &json!({}));
        let _ = crate::instance_manager::write_game_list(&resolved.mod_list_ini_path, &["T2Mod".to_string()]);
        !resolved.mod_list_ini_path.contains("Other")
    }),
    ("mcp resolve_paths naming the chosen folder", |t, list| {
        let chosen = t.join("home").join("Zomboid");
        let resolved = crate::mcp::tools::resolve_paths_from(saved_with_list(&chosen, list, t), &json!({"user_zomboid_dir": chosen.to_string_lossy()}));
        let _ = crate::instance_manager::write_game_list(&resolved.mod_list_ini_path, &["T2Mod".to_string()]);
        !resolved.mod_list_ini_path.contains("Other")
    }),
];

#[test]
fn no_list_writer_reaches_another_zomboid_folder_that_is_there() {
    let mut failed = Vec::new();
    for (i, (name, row)) in OTHER_FOLDER_ROWS.iter().enumerate() {
        let t = std::env::temp_dir().join(format!("pzms-t2-other-{}-{}", std::process::id(), i));
        let home = seed(&t);
        let chosen = home.join("Zomboid");
        let other = t.join("Other").join("Zomboid");
        std::fs::create_dir_all(other.join("mods")).unwrap();
        std::fs::write(other.join("mods").join("default.txt"), crate::load_order::ini_parser::build_default_txt(&["OtherMod".to_string()], &[])).unwrap();
        let list = other.join("mods").join("default.txt").to_string_lossy().to_string();
        let before = snapshot(&t.join("Other"));
        let refused = {
            let _home = super::test_home(&home);
            let _chosen = super::test_chosen(&chosen.to_string_lossy());
            row(&t, &list)
        };
        if !refused {
            failed.push(format!("{}: took the list in the other folder", name));
        }
        if before != snapshot(&t.join("Other")) {
            failed.push(format!("{}: changed the other Zomboid folder", name));
        }
        let _ = std::fs::remove_dir_all(&t);
    }
    assert!(failed.is_empty(), "{}", failed.join("\n"));
}
