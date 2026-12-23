use crate::jobs::{self, steps_of_run};
use std::fs;
use std::path::{Path, PathBuf};

fn temp(tag: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("pzms-job-steps-{}-{}", tag, std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn empty_catalog(root: &Path) -> crate::catalog::ModCatalog {
    let workshop = root.join("workshop");
    fs::create_dir_all(&workshop).unwrap();
    crate::catalog::build_catalog(&workshop.to_string_lossy(), &root.to_string_lossy(), None)
}

fn paths_in(root: &Path) -> crate::vfs::StudioPaths {
    crate::vfs::StudioPaths {
        pz_install_dir: root.join("game").to_string_lossy().to_string(),
        workshop_dir: root.join("workshop").to_string_lossy().to_string(),
        user_zomboid_dir: root.to_string_lossy().to_string(),
        mod_list_ini_path: root.join("mods").join("default.txt").to_string_lossy().to_string(),
        carrier_workshop_id: None,
        is_valid: true,
    }
}

#[test]
fn the_security_scan_says_it_is_scanning_and_counts_its_mods() {
    let _home = crate::zomboid_folder::empty_test_home();
    let root = temp("security");
    let catalog = empty_catalog(&root);
    let (scans, steps, last) = steps_of_run("security_scan", || crate::security::scan_mods(&root, &catalog, &[]));
    assert!(scans.is_empty());
    assert_eq!(steps, vec!["scanning"]);
    assert_eq!((last.state.as_str(), last.files_total), ("done", 0));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_map_images_say_they_are_drawing_and_count_the_maps() {
    let root = temp("maps");
    let game = root.join("game");
    fs::create_dir_all(&game).unwrap();
    let (images, steps, last) = steps_of_run("map_images", || crate::map_cells::images::map_images(&game.to_string_lossy(), &[(root.join("nomap"), "NoMap".into())], &root, 16));
    assert!(images.is_empty());
    assert_eq!(steps, vec!["drawing"]);
    assert_eq!((last.files_total, last.files_done), (2, 2));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_api_check_reads_the_game_then_checks_the_mod() {
    let _home = crate::zomboid_folder::empty_test_home();
    let root = temp("api");
    let game = root.join("game");
    fs::create_dir_all(&game).unwrap();
    zip::ZipWriter::new(fs::File::create(game.join("projectzomboid.jar")).unwrap()).finish().unwrap();
    let mod_root = root.join("mod");
    fs::create_dir_all(&mod_root).unwrap();
    let catalog = empty_catalog(&root);
    let paths = paths_in(&root);
    let (report, steps, _) = steps_of_run("api_check", || crate::api_lint::check_mod(&paths, &catalog, "SomeMod", &mod_root, &[]));
    assert!(report.is_ok(), "{:?}", report.err());
    assert_eq!(steps, vec!["reading_game", "checking"]);
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_api_check_without_a_game_still_says_what_it_was_reading() {
    let _home = crate::zomboid_folder::empty_test_home();
    let root = temp("api-nogame");
    let catalog = empty_catalog(&root);
    let paths = paths_in(&root);
    let (report, steps, last) = steps_of_run("api_check", || crate::api_lint::check_mod(&paths, &catalog, "SomeMod", &root, &[]));
    assert!(report.is_err());
    assert_eq!(steps, vec!["reading_game"]);
    assert_eq!(last.state, "done");
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_auto_merge_starts_by_checking_the_conflicts() {
    let _home = crate::zomboid_folder::empty_test_home();
    let root = temp("auto-merge");
    fs::create_dir_all(root.join("mods")).unwrap();
    let paths = paths_in(&root);
    let (_, steps, _) = steps_of_run("merger_package", || crate::vfs::auto_merge_conflicts(&paths, &[]));
    assert_eq!(steps.first().map(String::as_str), Some("checking"));
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_first_trial_of_a_bisect_is_a_step() {
    let _home = crate::zomboid_folder::empty_test_home();
    let root = temp("bisect");
    fs::create_dir_all(root.join("mods")).unwrap();
    let _chosen = crate::zomboid_folder::test_chosen(&root.to_string_lossy());
    let ini = root.join("mods").join("default.txt").to_string_lossy().to_string();
    let list: Vec<crate::bisect::BisectMod> = ["A", "B", "C", "D"].iter().map(|id| crate::bisect::BisectMod { mod_id: id.to_string(), dependencies: Vec::new(), enabled: true }).collect();
    let (session, steps, _) = steps_of_run("bisect_start", || crate::bisect::start(&ini, &root.to_string_lossy(), &list));
    assert!(session.is_ok(), "{:?}", session.err());
    assert_eq!(steps, vec!["first_trial"]);
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_performance_measure_gets_the_folder_ready() {
    let root = temp("performance");
    let primary = root.join("Zomboid");
    fs::create_dir_all(&primary).unwrap();
    let dir = root.join("Zomboid_vanilla");
    let (made, steps, _) = steps_of_run("performance_measure", || crate::performance::vanilla::prepare(&primary, &dir));
    assert!(made.is_ok(), "{:?}", made.err());
    assert_eq!(steps, vec!["getting_ready"]);
    let _ = fs::remove_dir_all(&root);
}

#[test]
fn the_workshop_upload_follows_steams_stages_and_bytes() {
    let stage = |stage: &str, processed: u64, total: u64| crate::workshop_publish::PublishProgress { folder: "Item".into(), stage: stage.into(), processed, total };
    let ((), steps, last) = steps_of_run(crate::workshop_publish::UPLOAD_KIND, || {
        for p in [stage("copying", 0, 0), stage("creating", 0, 0), stage("preparing", 0, 0), stage("uploading", 10, 100), stage("uploading", 60, 100), stage("preview", 5, 5), stage("committing", 0, 0), stage("done", 100, 100)] {
            crate::workshop_publish::follow_in_job(&p);
        }
    });
    assert_eq!(steps, vec!["copying_files", "creating_item", "preparing_upload", "uploading", "uploading_preview", "committing"]);
    assert_eq!((last.bytes_done, last.bytes_total), (5, 5));
}

#[test]
fn a_step_for_another_kind_never_touches_a_job_it_does_not_belong_to() {
    let ((), steps, last) = steps_of_run("doctor_update", || {
        jobs::note("mod_calls");
        jobs::note_for("security_scan", "scanning");
        jobs::totals_for("security_scan", 0, 9);
        jobs::tick_for("security_scan", 0, 9);
    });
    assert_eq!(steps, vec!["mod_calls"]);
    assert_eq!(last.files_total, 0);
}
