pub mod api_lint;
pub mod app_docs;
pub mod app_docs_pages;
pub mod appearance;
pub mod media;
mod intro_media;
pub mod app_update;
pub mod bisect;
pub mod brain_kit;
pub mod catalog;
pub mod child_process;
pub mod claude_agent;
pub mod compat;
pub mod devtools;
pub mod diagnostics;
pub mod diff_engine;
pub mod doctor_memory;
mod gpt;
mod guardian;
mod launcher_scan;
mod external_launcher;
pub mod discord;
pub mod server_texts;
pub mod discord_commands;
pub mod disk_usage;
pub mod downloads;
pub mod error_report;
pub mod file_holders;
pub mod file_lock;
pub mod ui_recording;
pub mod game_archive;
pub mod game_builds;
pub mod game_news;
pub mod game_memory;
mod launcher_watch;
pub mod commit_guard;
pub mod webview_recovery;
pub mod images;
pub mod instance_manager;
pub mod invoke_pool;
pub mod java_patches;
pub mod java_links;
pub mod java_seen;
pub mod jobs;
mod jobs_open;
pub mod integrity;
pub mod server_settings;
pub mod profile_saves;
pub mod zb_watermark;
pub mod zb_exclusions;
pub mod lists;
pub mod lua_gates;
pub mod live;
pub mod display_metrics;
pub mod jvm_metrics;
pub mod load_order;
pub mod map_cells;
pub mod mod_cache;
pub mod mod_changelog;
pub mod mod_meta;
pub mod mcp;
pub mod mod_install;
pub mod mplint;
pub mod nexus;
pub mod origins;
pub mod overrides;
pub mod patch_generator;
pub mod performance;
pub mod platform;
pub mod preset_manager;
pub mod profile_snapshots;
pub mod resources;
pub mod rules;
pub mod sandbox;
pub mod save_backup;
pub mod security;
pub mod scripts;
pub mod self_update;
pub mod secrets;
pub mod translate;
pub mod translation_drafts;
pub mod steam_client;
pub mod steam_downloads;
pub mod studio_copies;
pub mod studio_link;
pub mod studio_home;
pub mod studio_mods;
pub mod server_browser;
pub mod server_manager;
pub mod shared_fixes;
pub mod snapshots;
pub mod translations;
pub mod update_cycle;
pub mod vdf;
pub mod vfs;
pub mod watcher;
pub mod whats_new;
pub mod window_prefs;
pub mod workshop;
pub mod workshop_publish;
pub mod zomboid_bridge;
pub mod zomboid_folder;

use instance_manager::{activate_instance, create_instance, delete_instance, list_instances, save_master_load_order, set_own_saves, update_instance};
use preset_manager::{check_missing_preset_mods, export_preset_file, import_preset_file};
use rules::commands::start_learning_in_background;
use server_manager::{check_server_mods, copy_workshop_mods_for_server, copy_zombiebuddy_to_dedicated_cmd};
use server_manager::{
    create_new_server_config, delete_server_config, get_connected_players,
    get_dedicated_server_logs, get_dedicated_server_status, get_server_quick_settings,
    launch_dedicated_server, list_server_configs, save_server_log_snapshot,
    save_server_quick_settings, stop_dedicated_server,
    sync_client_to_server,
};

fn finish_work_cut_short() -> Option<std::path::PathBuf> {
    let z = zomboid_folder::chosen().ok()?;
    if let Err(e) = profile_saves::recover(&z) {
        diagnostics::log("WARN", &format!("Could not finish moving profiles' saves: {}", e));
    }
    let z2 = z.clone();
    std::thread::spawn(move || server_manager::mp_test::forget_logins_left(&z2));
    Some(z)
}

const ON_THE_MAIN_THREAD: &[&str] = &["pick_folder_cmd", "pick_save_file_cmd", "pick_open_file_cmd", "pick_map_export_cmd"];

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    use tauri::Manager;
    if std::env::args_os().any(|arg| arg == "--measure-startup") {
        let _ = platform::commands::STARTED.set(std::time::Instant::now());
    }
    // The Studio folder, before the window: its window data, a first start, a move to tidy.
    let recovery = studio_home::commands::boot_recovery();
    if recovery.0.is_none() {
        studio_home::app::at_start();
        zomboid_bridge::app::at_start();
    }
    tauri::Builder::default()
        .manage(recovery)
        .register_asynchronous_uri_scheme_protocol("studiointro", |_,request,responder| {
            tauri::async_runtime::spawn_blocking(move || responder.respond(intro_media::serve(request)));
        })
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if app.state::<studio_home::commands::Recovery>().0.is_some() {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                }
                return Ok(());
            }
            // Every long copy tells the window how far it is.
            let jobs_handle = app.handle().clone();
            jobs::set_emitter(move |job| {
                let _ = tauri::Emitter::emit(&jobs_handle, jobs::JOB_EVENT, job);
            });
            // What a previous "Update now" renamed aside.
            self_update::remove_old_copies();
            // A panic anywhere is logged with where it happened, and the window is told.
            let handle = app.handle().clone();
            diagnostics::install_panic_hook(move |text| {
                let _ = tauri::Emitter::emit(&handle, diagnostics::PANIC_EVENT, text);
            });
            diagnostics::log("INFO", &format!("PZ Mod Studio {} started", env!("CARGO_PKG_VERSION")));
            // The installed build's Lua and scripts, kept once per build (for what a game update changes),
            // and what this PC learns from its own sessions; on a first start, once the player chose
            // where the Studio keeps things.
            if !studio_home::app::waiting_for_choice() {
                start_learning_in_background();
            }
            // The game's news and its branches' builds: a new pre-release, a new stable, the game updated.
            game_news::watch_in_background();
            finish_work_cut_short();
            // What changes on disk while the game runs (its own folder, Zomboid, ZombieBuddy's).
            integrity::watch_in_background();
            // The installed version of every used Workshop mod, kept before Steam replaces it.
            snapshots::watch_in_background();
            // Follow console.txt from the start: the game is often launched from Steam.
            sandbox::watch_console_log(app.handle().clone());
            // The Studio server's and player 2's logs make cards too, marked with their log.
            sandbox::watch_other_logs(app.handle().clone());
            // What the game's Mods screen changes comes back to the active profile.
            studio_link::watch_mod_list(app.handle().clone());
            // The hosted server's news to its Discord channel, when the player set one.
            discord::watch();
            discord_commands::watch();
            // Scheduled, mod-update and asked restarts of the Studio's server, and its crash restarts.
            server_manager::restarts::watch();
            // The window opens where and how it was left (it starts hidden so it does not jump).
            if let Some(window) = app.get_webview_window("main").filter(|w| !ui_recording::show_in_background(w)) {
                window_prefs::restore(&window);
                let _ = window.show();
                window_prefs::restore_state(&window);
            }
            if let Some(window) = app.get_webview_window("main") {
                webview_recovery::install(&window);
            }
            if window_prefs::prefs().close_to_tray {
                window_prefs::ensure_tray(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.state::<studio_home::commands::Recovery>().0.is_some() { return; }
            let Some(webview) = window.app_handle().get_webview_window(window.label()) else { return };
            match event {
                tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => window_prefs::remember(&webview),
                tauri::WindowEvent::CloseRequested { api, .. } if game_builds::sessions::frozen_transfer_cmd(false).0 => {
                    api.prevent_close();
                    let _ = tauri::Emitter::emit(&webview, "pz:copy-active", ());
                }
                tauri::WindowEvent::CloseRequested { api, .. } => window_prefs::on_close_requested(&webview, api),
                _ => {}
            }
        })
        .invoke_handler(invoke_pool::on_blocking_pool::<tauri::ipc::Invoke<tauri::Wry>>(tauri::generate_handler![
            ui_recording::save_ui_recording_cmd,
            studio_copies::commands::jobs_list_cmd,
            studio_copies::commands::jobs_cancel_cmd,
            studio_copies::commands::jobs_hide_cmd,
            studio_copies::commands::jobs_open_cmd,
            studio_copies::commands::studio_copies_cmd,
            studio_copies::commands::studio_copies_remove_cmd,
            studio_copies::commands::studio_copies_put_back_cmd,
            studio_copies::commands::studio_copies_open_cmd,
            snapshots::commands::keep_mod_versions_cmd,
            instance_manager::commands::profile_snapshot_save_cmd,
            instance_manager::commands::profile_snapshot_list_cmd,
            instance_manager::commands::profile_snapshot_read_cmd,
            instance_manager::commands::profile_snapshot_delete_cmd,
            instance_manager::commands::profile_snapshot_info_cmd,
            instance_manager::commands::profile_snapshot_clear_cmd,
            sandbox::commands::resources_cmd,
            server_manager::commands::mp_test_open_second_dir_cmd,
            game_builds::commands::game_news_cmd,
            vfs::commands::get_auto_paths,
            vfs::commands::zomboid_candidates_cmd,
            vfs::commands::set_and_validate_paths,
            vfs::commands::saved_paths_cmd,
            vfs::commands::zomboid_folder_state_cmd,
            patch_generator::commands::scan_conflicts_cmd,
            load_order::commands::write_mod_list_ini_cmd,
            load_order::commands::scan_all_installed_mods_cmd,
            load_order::commands::take_forgotten_mods_cmd,
            catalog::commands::get_mod_health_cmd,
            catalog::commands::health_inputs_cmd,
            catalog::commands::zb_exclusions_cmd,
            server_manager::java_mods::java_review_cmd,
            guardian::guardian_review_cmd,
            guardian::guardian_inspect_cmd,
            guardian::guardian_downloads_cmd,
            guardian::guardian_changes_cmd,
            guardian::live::guardian_live_cmd,
            guardian::live::guardian_reset_tracking_cmd,
            external_launcher::launcher_pick,
            external_launcher::launcher_status,
            external_launcher::launcher_inspect,
            external_launcher::launcher_start,
            external_launcher::launcher_forget,
            guardian::observations::guardian_observations_cmd,
            server_manager::java_mods::repair_zb_launcher_cmd,
            launcher_watch::launcher_review_cmd,
            patch_generator::commands::auto_merge_conflicts_cmd,
            load_order::commands::sort_load_order_cmd,
            rules::commands::list_load_rules_cmd,
            rules::commands::community_index_cmd,
            rules::commands::dismiss_index_issue_cmd,
            rules::commands::learned_summary_cmd,
            rules::commands::brain_overview_cmd,
            rules::commands::brain_mod_history_cmd,
            rules::commands::brain_prelaunch_cmd,
            rules::commands::brain_note_fix_cmd,
            rules::commands::brain_changes_since_cmd,
            rules::commands::brain_suspects_cmd,
            rules::commands::brain_doubts_cmd,
            rules::commands::brain_marks_cmd,
            studio_link::commands::write_link_doctor_cmd,
            studio_link::commands::link_mark_resolved_cmd,
            rules::commands::brain_period_cmd,
            load_order::commands::set_studio_note_cmd,
            mcp::commands::doctor_tool_cmd,
            mcp::commands::mcp_tool_list_cmd,
            rules::commands::restore_index_issues_cmd,
            platform::commands::app_update_status_cmd,
            platform::commands::self_update_cmd,
            server_manager::commands::server_player_action_cmd,
            platform::commands::set_app_update_check_cmd,
            platform::commands::dismiss_app_update_cmd,
            rules::commands::add_load_rule_cmd,
            rules::commands::remove_load_rule_cmd,
            compat::commands::make_compatible_copy_cmd,
            compat::commands::compat_require_preview_cmd,
            compat::commands::apply_shared_fixes_cmd,
            compat::commands::remove_compatible_copy_cmd,
            compat::commands::remove_local_mod_cmd,
            compat::commands::compat_author_suggestion_cmd,
            sandbox::commands::zb_watermark_cmd,
            compat::commands::adopt_workshop_copy_cmd,
            server_manager::commands::mp_test_status_cmd,
            server_manager::commands::mp_test_prepare_cmd,
            diagnostics::commands::who_holds_cmd,
            server_manager::commands::mp_test_start_cmd,
            server_manager::commands::mp_test_stop_cmd,
            server_manager::commands::mp_test_open_cmd,
            server_manager::commands::mp_test_player2_log_cmd,
            server_manager::commands::mp_test_second_check_cmd,
            server_manager::commands::mp_test_second_plan_cmd,
            server_manager::commands::mp_test_open_place_cmd,
            server_manager::commands::mp_test_restart_cmd,
            compat::commands::recopy_workshop_cmd,
            snapshots::commands::keep_mod_version_cmd,
            snapshots::commands::list_kept_versions_cmd,
            instance_manager::commands::mark_profile_played_cmd,
            sandbox::commands::mod_error_stats_cmd,
            studio_link::commands::write_link_health_cmd,
            studio_link::commands::write_link_mods_cmd,
            studio_link::commands::link_status_cmd,
            save_backup::commands::saves_overview_cmd,
            save_backup::commands::map_cells_cmd,
            save_backup::commands::check_maps_cmd,
            platform::commands::pick_map_export_cmd,
            load_order::commands::mod_meta_cmd,
            load_order::commands::set_mods_hidden_cmd,
            load_order::commands::set_mod_group_hidden_cmd,
            load_order::commands::set_mod_note_cmd,
            load_order::commands::set_in_mod_group_cmd,
            mod_meta::other_groups_cmd,
            mod_meta::copy_group_cmd,
            mod_meta::set_group_shared_cmd,
            load_order::commands::rename_mod_group_cmd,
            load_order::commands::delete_mod_group_cmd,
            load_order::commands::set_mod_group_image_cmd,
            load_order::commands::clear_mod_group_image_cmd,
            load_order::commands::mod_group_image_cmd,
            load_order::commands::set_mod_group_color_cmd,
            load_order::commands::set_mod_group_note_cmd,
            studio_link::commands::link_screen_choice_cmd,
            studio_link::commands::set_link_screen_choice_cmd,
            platform::commands::window_prefs_cmd,
            platform::commands::measure_startup_cmd,
            platform::commands::set_window_prefs_cmd,
            server_browser::commands::public_servers_cmd,
            server_browser::commands::stop_server_search_cmd,
            server_browser::commands::server_rules_cmd,
            server_browser::commands::saved_servers_cmd,
            server_browser::commands::save_server_cmd,
            server_browser::commands::forget_server_cmd,
            server_browser::commands::set_server_made_profile_cmd,
            server_browser::commands::join_server_cmd,
            save_backup::commands::map_images_cmd,
            save_backup::commands::map_image_bytes_cmd,
            diagnostics::commands::diagnostics_report_cmd,
            diagnostics::commands::log_from_window_cmd,
            diagnostics::commands::open_studio_log_folder_cmd,
            load_order::commands::whats_new_cmd,
            save_backup::commands::save_session_diffs_cmd,
            save_backup::commands::save_missing_mods_cmd,
            save_backup::commands::save_missing_maps_cmd,
            save_backup::commands::save_add_maps_cmd,
            save_backup::commands::save_profile_mods_cmd,
            save_backup::commands::save_add_profile_mods_cmd,
            save_backup::commands::save_inside_cmd,
            catalog::commands::java_patches_mod_cmd,
            sandbox::commands::error_history_cmd,
            sandbox::commands::sandbox_cards_so_far,
            sandbox::commands::sandbox_read_line_so_far,
            patch_generator::commands::package_file_states_cmd,
            sandbox::commands::set_launch_save_cmd,
            studio_copies::commands::disk_report_cmd,
            studio_copies::commands::disk_recycle_cmd,
            studio_copies::commands::cleanup_info_cmd,
            studio_copies::commands::cleanup_clear_cache_cmd,
            studio_copies::commands::cleanup_remove_second_cmd,
            sandbox::commands::java_agents_plan_cmd,
            save_backup::commands::backup_save_cmd,
            save_backup::commands::save_names_cmd,
            save_backup::commands::remove_save_cmd,
            save_backup::commands::rename_save_cmd,
            save_backup::commands::delete_lost_backups_cmd,
            save_backup::commands::restore_removed_save_cmd,
            save_backup::commands::delete_removed_saves_cmd,
            save_backup::commands::restore_save_backup_cmd,
            save_backup::commands::delete_save_backup_cmd,
            save_backup::commands::set_save_backup_kept_cmd,
            save_backup::commands::open_backups_folder_cmd,
            sandbox::commands::mod_load_times_cmd,
            sandbox::commands::profiler_status_cmd,
            sandbox::commands::game_live_cmd,
            performance::vanilla::performance_view_cmd,
            performance::vanilla::performance_vanilla_plan_cmd,
            performance::vanilla::performance_vanilla_start_cmd,
            sandbox::commands::smooth_frames_cmd,
            sandbox::commands::boot_history_cmd,
            sandbox::commands::game_memory_cmd,
            sandbox::commands::commit_guard_cmd,
            sandbox::commands::set_game_memory_cmd,
            sandbox::commands::profiler_set_cmd,
            load_order::commands::mod_lists_cmd,
            devtools::commands::validate_mod_cmd,
            catalog::commands::api_lint_mod_cmd,
            devtools::commands::workshop_uploads_cmd,
            devtools::commands::workshop_upload_save_meta_cmd,
            devtools::commands::workshop_upload_prepare_cmd,
            devtools::commands::workshop_upload_preview_cmd,
            devtools::commands::workshop_upload_remove_cmd,
            devtools::commands::workshop_publish_cmd,
            devtools::commands::workshop_game_folder_cmd,
            devtools::commands::translation_drafts_status_cmd,
            devtools::commands::write_translation_drafts_cmd,
            devtools::commands::open_in_editor_cmd,
            sandbox::commands::game_status_cmd,
            server_manager::commands::server_settings_schema_cmd,
            server_manager::commands::server_settings_values_cmd,
            server_manager::commands::server_settings_write_cmd,
            devtools::lab::doctor_lab_cmd,
            devtools::commands::check_mod_project_cmd,
            devtools::commands::check_client_draft_cmd,
            devtools::commands::create_mod_cmd,
            devtools::commands::map_tools_cmd,
            catalog::commands::mp_check_mod_cmd,
            catalog::commands::mp_check_mods_cmd,
            catalog::commands::mp_declared_cmd,
            devtools::commands::launch_map_tool_cmd,
            devtools::commands::dev_watch_start_cmd,
            server_manager::commands::discord_view_cmd,
            server_manager::commands::game_bot_cmd,
            server_manager::commands::save_game_bot_cmd,
            load_order::commands::mod_changelog_cmd,
            load_order::commands::changelog_mark_read_cmd,
            server_manager::commands::discord_save_cmd,
            server_manager::commands::discord_test_cmd,
            server_manager::commands::discord_commands_status_cmd,
            devtools::commands::dev_watch_stop_cmd,
            devtools::commands::dev_reload_all_cmd,
            load_order::commands::create_mod_list_cmd,
            load_order::commands::rename_mod_list_cmd,
            load_order::commands::delete_mod_list_cmd,
            load_order::commands::add_to_mod_list_cmd,
            load_order::commands::remove_from_mod_list_cmd,
            load_order::commands::sync_game_favourites_cmd,
            snapshots::commands::restore_kept_version_cmd,
            snapshots::commands::delete_kept_version_cmd,
            snapshots::commands::back_to_workshop_version_cmd,
            snapshots::commands::kept_versions_summary_cmd,
            snapshots::commands::kept_versions_estimate_cmd,
            snapshots::commands::set_kept_versions_settings_cmd,
            snapshots::commands::set_kept_versions_folder_cmd,
            snapshots::commands::kept_versions_round_cmd,
            workshop::commands::nexus_search_cmd,
            workshop::commands::nexus_categories_cmd,
            workshop::commands::nexus_mod_details_cmd,
            workshop::commands::workshop_item_details_cmd,
            workshop::commands::workshop_comments_cmd,
            workshop::commands::workshop_requirements_cmd,
            workshop::commands::install_mods_cmd,
            workshop::commands::workshop_details_cmd,
            workshop::commands::workshop_lookup_cmd,
            steam_client::steam_web_only_cmd,
            workshop::commands::steam_key_status_cmd,
            instance_manager::unsubscribed::background_subscriptions_cmd,
            workshop::commands::set_steam_key_cmd,
            workshop::commands::delete_steam_key_cmd,
            workshop::commands::translate_texts_cmd,
            workshop::commands::deepl_key_status_cmd,
            workshop::commands::set_deepl_key_cmd,
            workshop::commands::delete_deepl_key_cmd,
            workshop::commands::translation_cache_info_cmd,
            workshop::commands::clear_translation_cache_cmd,
            workshop::commands::workshop_search_cmd,
            vfs::commands::read_mod_image_cmd,
            workshop::commands::workshop_subscribe_cmd,
            workshop::commands::steam_client_ready_cmd,
            workshop::commands::steam_downloads_cmd,
            workshop::commands::downloads_view_cmd,
            workshop::commands::downloads_next_cmd,
            workshop::commands::downloads_hide_cmd,
            sandbox::commands::launch_sandbox_cmd,
            catalog::commands::script_conflicts_cmd,
            catalog::commands::resolve_failed_requires_cmd,
            patch_generator::commands::mod_files_cmd,
            patch_generator::commands::active_mods_files_requiring_cmd,
            patch_generator::commands::remove_file_from_package_cmd,
            patch_generator::commands::mod_file_to_patch_cmd,
            preset_manager::commands::sandbox_presets_cmd,
            preset_manager::commands::write_sandbox_preset_cmd,
            workshop::commands::resolve_url_install_cmd,
            workshop::commands::install_from_url_cmd,
            patch_generator::commands::polyfill_sections_cmd,
            patch_generator::commands::shim_patches_cmd,
            patch_generator::commands::set_shim_patch_cmd,
            load_order::commands::mod_list_history_cmd,
            load_order::commands::restore_mod_list_version_cmd,
            bisect::commands::bisect_estimate_cmd,
            bisect::commands::bisect_ended_cmd,
            bisect::commands::bisect_state_cmd,
            bisect::commands::bisect_start_cmd,
            bisect::commands::bisect_answer_cmd,
            bisect::commands::bisect_stop_cmd,
            patch_generator::commands::generate_master_patch_cmd,
            patch_generator::commands::clean_master_patch_cmd,
            patch_generator::commands::publish_file_into_package_cmd,
            patch_generator::vio::vio_check_cmd,
            patch_generator::companion::companion_dogs_cmd,
            patch_generator::storage_family::storage_family_cmd,
            patch_generator::paper::paper_guard_cmd,
            patch_generator::vio::lua_limits_cmd,
            patch_generator::vio::living_switch_cmd,
            patch_generator::commands::get_master_patch_status_cmd,
            patch_generator::commands::list_merged_packages_cmd,
            patch_generator::commands::create_merged_package_cmd,
            patch_generator::commands::rename_merged_package_cmd,
            patch_generator::commands::delete_merged_package_cmd,
            patch_generator::commands::toggle_package_in_modlist_cmd,
            patch_generator::commands::save_draft_resolution_cmd,
            patch_generator::commands::clear_draft_resolutions_cmd,
            patch_generator::commands::export_merged_package_cmd,
            patch_generator::commands::import_merged_package_cmd,
            patch_generator::commands::open_package_folder_cmd,
            vfs::commands::open_mod_folder_cmd,
            mcp::commands::mcp_server_path_cmd,
            diagnostics::commands::error_report_cmd,
            diagnostics::commands::save_text_file_cmd,
            sandbox::commands::open_logs_folder_cmd,
            sandbox::commands::list_available_log_files_cmd,
            sandbox::commands::read_log_file_cmd,
            platform::commands::pick_folder_cmd,
            platform::commands::pick_save_file_cmd,
            platform::commands::pick_open_file_cmd,
            appearance::commands::appearance_background_set_cmd,
            appearance::commands::appearance_background_get_cmd,
            appearance::commands::appearance_background_clear_cmd,
            appearance::commands::module_tile_set_cmd,
            appearance::commands::module_tile_get_cmd,
            appearance::commands::module_tile_clear_cmd,
            appearance::commands::module_tiles_folder_cmd,
            appearance::commands::look_image_set_cmd,
            appearance::commands::look_image_get_cmd,
            appearance::commands::look_image_clear_cmd,
            appearance::commands::look_images_folder_cmd,
            appearance::commands::media_info_cmd,
            appearance::commands::media_list_cmd,
            appearance::commands::media_data_url_cmd,
            appearance::commands::media_remove_cmd,
            appearance::commands::media_tidy_cmd,
            appearance::commands::media_bin_cmd,
            appearance::commands::media_restore_cmd,
            appearance::commands::media_empty_bin_cmd,
            appearance::commands::media_open_folder_cmd,
            studio_home::commands::studio_home_status_cmd,
            studio_home::commands::storage_recovery_cmd,
            studio_home::commands::studio_home_adopt_cmd,
            studio_home::commands::studio_home_adopt_pick_cmd,
            studio_home::commands::studio_home_suggestions_cmd,
            studio_home::commands::studio_home_plan_cmd,
            studio_home::commands::studio_home_move_cmd,
            studio_home::commands::studio_home_cancel_cmd,
            studio_home::commands::studio_home_decline_cmd,
            studio_home::commands::studio_home_places_cmd,
            studio_home::commands::studio_home_open_cmd,
            studio_home::commands::studio_home_restart_cmd,
            studio_home::commands::studio_home_back_status_cmd,
            studio_home::commands::studio_home_folder_plan_cmd,
            studio_home::commands::studio_home_folder_move_cmd,
            studio_home::commands::studio_home_standard_plan_cmd,
            studio_home::commands::studio_home_standard_move_cmd,
            studio_home::commands::studio_home_back_undo_cmd,
            zomboid_bridge::commands::zomboid_bridge_back_plan_cmd,
            zomboid_bridge::commands::zomboid_bridge_back_cmd,
            zomboid_bridge::commands::zomboid_bridge_status_cmd,
            zomboid_bridge::commands::zomboid_bridge_plan_cmd,
            zomboid_bridge::commands::zomboid_bridge_move_cmd,
            zomboid_bridge::commands::zomboid_bridge_finish_cmd,
            zomboid_bridge::commands::zomboid_bridge_undo_cmd,
            appearance::commands::media_move_plan_cmd,
            appearance::commands::media_move_cmd,
            appearance::commands::ui_sound_set_cmd,
            appearance::commands::ui_sound_clear_cmd,
            appearance::commands::ui_sounds_cmd,
            appearance::commands::ui_font_add_cmd,
            appearance::commands::ui_font_remove_cmd,
            appearance::commands::ui_fonts_cmd,
            platform::commands::open_external_url_cmd,
            preset_manager::bundle::share_profile,
            preset_manager::bundle::receive_profile,
            export_preset_file,
            import_preset_file,
            check_missing_preset_mods,
            list_server_configs,
            sync_client_to_server,
            check_server_mods,
            copy_workshop_mods_for_server,
            copy_zombiebuddy_to_dedicated_cmd,
            create_new_server_config,
            delete_server_config,
            launch_dedicated_server,
            stop_dedicated_server,
            get_dedicated_server_status,
            get_dedicated_server_logs,
            save_server_log_snapshot,
            get_connected_players,
            get_server_quick_settings,
            save_server_quick_settings,
            game_builds::commands::game_builds_view_cmd,
            game_builds::impact::doctor_build_impact_cmd,
            gpt::studio_gpt_cmd,
            gpt::local::doctor_local_cmd,
            doctor_memory::commands::doctor_played_cmd,
            doctor_memory::commands::doctor_feedback_list_cmd,
            doctor_memory::commands::doctor_followup_cmd,
            doctor_memory::commands::doctor_followup_shown_cmd,
            doctor_memory::commands::doctor_diary_cmd,
            doctor_memory::commands::doctor_diary_edit_cmd,
            doctor_memory::commands::doctor_away_cmd,
            doctor_memory::commands::doctor_checks_cmd,
            doctor_memory::commands::doctor_check_add_cmd,
            doctor_memory::commands::doctor_check_recheck_cmd,
            doctor_memory::commands::doctor_check_game_open_cmd,
            doctor_memory::commands::doctor_check_answer_cmd,
            update_cycle::commands::update_cycle_view_cmd,
            update_cycle::commands::update_cycle_readiness_cmd,
            update_cycle::commands::update_cycle_keep_plan_cmd,
            update_cycle::commands::update_cycle_doctor_cmd,
            update_cycle::commands::update_cycle_cleanup_cmd,
            update_cycle::commands::update_cycle_remove_data_folder_cmd,
            update_cycle::commands::update_cycle_mark_cmd,
            game_builds::commands::game_builds_freeze_plan_cmd,
            game_builds::commands::game_builds_freeze_start_cmd,
            game_builds::commands::game_builds_freeze_progress_cmd,
            game_builds::commands::game_builds_freeze_cancel_cmd,
            game_builds::commands::game_builds_check_cmd,
            game_builds::commands::game_builds_remove_cmd,
            game_builds::commands::game_builds_data_plan_cmd,
            game_builds::commands::preview_saves_cmd,
            studio_link::commands::backup_preferences_cmd,
            game_builds::commands::game_builds_data_create_cmd,
            game_builds::commands::game_builds_readiness_cmd,
            game_builds::commands::game_builds_launch_cmd,
            game_builds::sessions::frozen_sessions_cmd,
            intro_media::intro_library_cmd,
            game_builds::sessions::frozen_transfer_cmd,
            game_builds::commands::game_builds_launch_check_cmd,
            game_builds::commands::game_builds_open_steam_cmd,
            game_builds::commands::game_builds_steamcmd_open_cmd,
            game_builds::commands::game_builds_steamcmd_download_cmd,
            game_builds::commands::steam_branches_cmd,
            game_builds::commands::game_builds_judged_cmd,
            game_builds::commands::game_builds_set_judged_cmd,
            game_builds::commands::game_builds_prerelease_log_cmd,
            server_manager::dedicated::dedicated_server_view,
            server_manager::dedicated::dedicated_server_set,
            server_manager::dedicated::dedicated_server_install,
            server_manager::dedicated::dedicated_server_cancel,
            server_manager::restarts::server_restarts_view,
            server_manager::restarts::server_schedule_save,
            server_manager::restarts::server_restart_request,
            list_instances,
            create_instance,
            activate_instance,
            delete_instance,
            update_instance,
            set_own_saves,
            instance_manager::independent::copy_profile_data,
            instance_manager::commands::profile_saves_cmd,
            instance_manager::commands::profile_left_shared_cmd,
            save_master_load_order,
            instance_manager::doctor_plan::apply_doctor_plan_cmd,
            instance_manager::doctor_plan::doctor_toggle_cmd,
            instance_manager::doctor_plan::doctor_annotation_cmd,
            instance_manager::doctor_plan::undo_doctor_change_cmd,
            instance_manager::doctor_plan::doctor_history_cmd,
            instance_manager::set_profile_members
        ], ON_THE_MAIN_THREAD))
        // A dedicated server outlives this window on purpose: people close the Studio and keep
        // playing. Stopping it is the Servers tab's button, where the user means it.

        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod brain_judge;
#[cfg(test)]
mod job_steps_tests;

#[cfg(test)]
mod fixture_dump {
    /// Writes what the app's main commands answer on this machine to PZMS_DUMP (JSON), for
    /// screenshots with the real data. Read-only. PZMS_ZOMBOID_DIR, PZMS_DUMP.
    #[test]
    #[ignore]
    fn dump_the_main_commands() {
        let (Ok(_), Ok(out)) = (std::env::var("PZMS_ZOMBOID_DIR"), std::env::var("PZMS_DUMP")) else { return };
        let paths = crate::vfs::auto_detect_paths();
        let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
        let dump = serde_json::json!({
            "paths": paths,
            "scan_all_installed_mods_cmd": crate::load_order::commands::scan_installed_watched(paths.clone(), |_| {}),
            "get_mod_health_cmd": crate::catalog::commands::get_mod_health_cmd(paths.clone(), active.clone(), None, None),
            "scan_conflicts_cmd": crate::patch_generator::commands::scan_conflicts_cmd(paths.clone(), None),
            "scan_conflicts_for_package": crate::patch_generator::commands::scan_conflicts_cmd(paths.clone(), Some("Z_PZModStudio_MergedPatch".to_string())),
            "list_merged_packages_cmd": crate::patch_generator::commands::list_merged_packages_cmd(paths.user_zomboid_dir.clone(), paths.mod_list_ini_path.clone()),
            "mod_error_stats_cmd": crate::sandbox::commands::mod_error_stats_cmd(paths.clone()),
            "mod_load_times_cmd": crate::sandbox::commands::mod_load_times_cmd(paths.clone()),
            "polyfill_sections_cmd": crate::patch_generator::commands::polyfill_sections_cmd(),
            "shim_patches_cmd": crate::patch_generator::commands::shim_patches_cmd(paths.user_zomboid_dir.clone()),
            "community_index_cmd": crate::rules::commands::community_index_cmd(paths.clone()),
            "list_instances": crate::instance_manager::list_instances(paths.user_zomboid_dir.clone()).unwrap_or_default(),
            "mod_lists_cmd": crate::load_order::commands::mod_lists_cmd(paths.user_zomboid_dir.clone()),
        });
        std::fs::write(out, serde_json::to_string(&dump).unwrap()).unwrap();
    }

    /// One page of the public Workshop browse, mods and collections, for the Browse screenshots.
    #[test]
    #[ignore]
    fn dump_a_workshop_page() {
        let Ok(out) = std::env::var("PZMS_DUMP_WS") else { return };
        let mods: crate::workshop::BrowseQuery = serde_json::from_value(serde_json::json!({"perPage": 12, "sort": "trending", "build": "42", "days": 7, "collections": false, "page": 1})).unwrap();
        let colls: crate::workshop::BrowseQuery = serde_json::from_value(serde_json::json!({"perPage": 8, "sort": "trending", "days": 7, "collections": true, "page": 1})).unwrap();
        let dump = serde_json::json!({
            "mods": crate::workshop::commands::workshop_search_cmd(mods, None).ok(),
            "collections": crate::workshop::commands::workshop_search_cmd(colls, None).ok(),
        });
        std::fs::write(out, serde_json::to_string(&dump).unwrap()).unwrap();
    }}
