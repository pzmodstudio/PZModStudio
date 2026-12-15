use super::moving::{self, Sources};
use super::*;
use std::fs;

/// A test's own folder under the temp folder (never the player's Zomboid or %APPDATA%).
pub(super) struct Tmp(pub(super) PathBuf);
impl Drop for Tmp {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
pub(super) fn tmp(tag: &str) -> Tmp {
    let t = Tmp(std::env::temp_dir().join(format!("pzms-home-{}-{}", tag, std::process::id())));
    let _ = fs::remove_dir_all(&t.0);
    fs::create_dir_all(&t.0).unwrap();
    t
}

pub(super) fn test_env(t: &Tmp) -> Env {
    Env { exe_dir: Some(t.0.join("exe")), config_dir: Some(t.0.join("appdata/PZModStudio")), local_dir: Some(t.0.join("local/com.pzmodstudio.app")) }
}

pub(super) fn put(path: &Path, text: &str) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn pointer_text(home: &Path) -> String {
    serde_json::to_string(&Pointer { home: home.to_string_lossy().to_string(), ..Default::default() }).unwrap()
}

#[test]
fn no_pointer_means_not_chosen() {
    let t = tmp("none");
    let env = test_env(&t);
    assert_eq!(resolve(&env), Resolved { home: None, source: Source::None });
    // The default for tests: no pointer is ever read.
    assert_eq!(resolve(&super::env()).home, None);
}

#[test]
fn the_pointer_beside_the_exe_wins_over_the_one_in_appdata() {
    let t = tmp("prec");
    let env = test_env(&t);
    put(&t.0.join("appdata/PZModStudio").join(FALLBACK_FILE), &pointer_text(&t.0.join("B")));
    assert_eq!(resolve(&env), Resolved { home: Some(t.0.join("B")), source: Source::AppData });
    put(&t.0.join("exe").join(POINTER_FILE), &pointer_text(&t.0.join("A")));
    assert_eq!(resolve(&env), Resolved { home: Some(t.0.join("A")), source: Source::BesideExe });
    // An empty one beside the exe is not a choice: the next is read.
    put(&t.0.join("exe").join(POINTER_FILE), "{}");
    assert_eq!(resolve(&env).home, Some(t.0.join("B")));
    // A declined answer is not a folder.
    put(&t.0.join("appdata/PZModStudio").join(FALLBACK_FILE), r#"{"declined":true}"#);
    assert_eq!(resolve(&env).home, None);
    assert!(answer(&env).declined);
}

#[test]
fn a_relative_pointer_beside_the_exe_is_read_from_the_exe_folder() {
    let t = tmp("rel");
    let env = test_env(&t);
    put(&t.0.join("exe").join(POINTER_FILE), r#"{"home":"Studio data"}"#);
    assert_eq!(resolve(&env).home, Some(t.0.join("exe").join("Studio data")));
}

#[test]
fn not_chosen_keeps_every_path_where_it_always_was() {
    let z = Path::new(r"C:\Users\p\Zomboid");
    for (legacy, _) in ZOMBOID_ITEMS {
        let joined = legacy.split('/').fold(z.to_path_buf(), |p, c| p.join(c));
        assert_eq!(zfile_in(None, z, legacy), joined, "{}", legacy);
    }
    assert_eq!(zfile_in(None, z, "PZModStudio_Backups/mods"), z.join("PZModStudio_Backups").join("mods"));
    assert_eq!(zfile_in(None, z, "PZModStudio_Cache/game_news.json"), z.join("PZModStudio_Cache").join("game_news.json"));
    assert_eq!(settings_path_in(None, Some(Path::new("C:/a/PZModStudio")), "paths.json"), Some(Path::new("C:/a/PZModStudio").join("paths.json")));
    // And through zfile itself in a test (no pointer): the same.
    assert_eq!(zfile(z, "PZModStudio_Instances"), z.join("PZModStudio_Instances"));
}

#[test]
fn chosen_puts_each_name_in_its_group_and_keeps_what_the_game_needs() {
    let home = Path::new(r"D:\PZModStudio");
    let z = Path::new(r"C:\Users\p\Zomboid");
    let part = zomboid_part(home, z);
    assert!(part.starts_with(home.join("zomboid")));
    assert_eq!(zfile_in(Some(home), z, "PZModStudio_Instances"), part.join("profiles").join("instances"));
    assert_eq!(zfile_in(Some(home), z, "PZModStudio_Learned.json"), part.join("brain").join("learned.json"));
    assert_eq!(zfile_in(Some(home), z, "PZModStudio_Cache/api/jars"), part.join("cache").join("api").join("jars"));
    assert_eq!(zfile_in(Some(home), z, "PZModStudio_Backups"), part.join("backups").join("files"));
    assert_eq!(zfile_in(Some(home), z, "PZModStudio_Backups/profiles"), part.join("backups").join("files").join("profiles"));
    // Renamed out of Zomboid and back: stays on its drive.
    for stays in ["PZModStudio_Backups/mods", "PZModStudio_Backups/saves/Sandbox", "PZModStudio_ProfileSaves", "PZModStudio_Bin", "PZModStudio_Staging", "PZModStudio_Snapshots"] {
        assert!(zfile_in(Some(home), z, stays).starts_with(z), "{}", stays);
    }
    // The game's own and the Link's files are never Studio names.
    for game in ["mods", "Lua/PZModStudio_LinkLive.txt", "Saves", "console.txt", "PZModStudio_DataFolder.json"] {
        assert_eq!(zfile_in(Some(home), z, game), game.split('/').fold(z.to_path_buf(), |p, c| p.join(c)));
    }
    assert_eq!(settings_path_in(Some(home), None, "window.json"), Some(home.join("settings").join("window.json")));
}

#[test]
fn two_zomboid_folders_never_share_a_part() {
    let t = tmp("keys");
    let a = t.0.join("Zomboid");
    let b = t.0.join("Zomboid2");
    let c = t.0.join("other").join("Zomboid");
    for d in [&a, &b, &c] {
        fs::create_dir_all(d).unwrap();
    }
    let home = t.0.join("home");
    let parts: Vec<PathBuf> = [&a, &b, &c].iter().map(|d| zfile_in(Some(&home), d, "PZModStudio_Instances")).collect();
    assert_ne!(parts[0], parts[1]);
    assert_ne!(parts[0], parts[2], "same name, other place: other part");
    assert!(zomboid_key(&a).starts_with("Zomboid-") && zomboid_key(&b).starts_with("Zomboid2-"));
    // The same folder written another way is the same part.
    let again = PathBuf::from(format!("{}/", a.to_string_lossy()));
    assert_eq!(zomboid_key(&a), zomboid_key(&again));
}

/// A PC that used the Studio: settings in appdata, profiles and the brain in Zomboid, the game's own files.
pub(super) fn legacy_pc(t: &Tmp) -> (Env, Sources, PathBuf) {
    super::renaming::copy_only(true);
    let env = test_env(t);
    let z = t.0.join("Zomboid");
    let config = t.0.join("appdata/PZModStudio");
    put(&config.join("paths.json"), r#"{"user_zomboid_dir":"x"}"#);
    put(&config.join("appearance/look.json"), "{}");
    put(&config.join("media/pictures/groups/abc.png"), "png");
    put(&z.join("PZModStudio_Instances/inst_1.json"), r#"{"id":"inst_1"}"#);
    put(&z.join("PZModStudio_Learned.json"), "{}");
    put(&z.join("PZModStudio_Cache/api/x.json"), "cached");
    put(&z.join("PZModStudio_Backups/default.txt.1.bak"), "old list");
    put(&z.join("PZModStudio_Backups/mods/Foo-1/mod.info"), "id=Foo");
    put(&z.join("PZModStudio_Versions/heads/1.json"), "{}");
    put(&z.join("PZModStudio_Origins.json"), &serde_json::json!({ "Foo": { "origin": { "kind": "compat", "workshop_id": null, "source_dir": z.join("PZModStudio_Versions/heads/1.json").to_string_lossy(), "changes": [] }, "installed_at": "" } }).to_string());
    put(&z.join("mods/default.txt"), "VERSION = 1,");
    put(&z.join("mods/Z_StudioLink/mod.info"), "id=Z_StudioLink");
    put(&z.join("Lua/PZModStudio_LinkLive.txt"), "live");
    put(&z.join("Saves/Sandbox/w/map.bin"), "save");
    put(&z.join("console.txt"), "log");
    put(&t.0.join("local/com.pzmodstudio.app/EBWebView/Default/Local Storage/leveldb/1.ldb"), "ls");
    put(&t.0.join("local/com.pzmodstudio.app/EBWebView/Default/Cache/big"), "cache");
    let src = Sources { config_dir: Some(config), zomboid_dirs: vec![z.clone()], local_dir: env.local_dir.clone() };
    (env, src, z)
}

pub(super) fn no_space(_: &Path) -> Option<(u64, u64)> {
    None
}

#[test]
fn moving_copies_checks_switches_then_tidies_and_leaves_the_games_files() {
    let t = tmp("move");
    let (env, src, z) = legacy_pc(&t);
    fs::create_dir_all(env.exe_dir.as_ref().unwrap()).unwrap();
    assert!(moving::legacy_data(&src));
    let chosen = t.0.join("Studio");
    let plan = moving::plan(&src, &chosen, &[], false, false, no_space);
    assert!(plan.problem.is_none(), "{:?}", plan.problem);
    assert!(plan.items.iter().any(|i| i.group == "profiles") && plan.items.iter().any(|i| i.group == "settings") && plan.items.iter().any(|i| i.group == "webview" && i.later));
    assert!(plan.stays.iter().any(|s| s.what == "PZModStudio_Backups/mods"));

    let out = moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
    assert!(out.files >= 9, "{:?}", out);
    // Switched: the pointer beside the exe and in home.json name it.
    assert_eq!(resolve(&env), Resolved { home: Some(chosen.clone()), source: Source::BesideExe });
    assert_eq!(answer(&env).home, chosen.to_string_lossy());
    assert!(answer(&env).moving_to.is_empty());
    // Copies where the resolver looks.
    let inst = zfile_in(Some(&chosen), &z, "PZModStudio_Instances").join("inst_1.json");
    assert_eq!(fs::read_to_string(&inst).unwrap(), r#"{"id":"inst_1"}"#);
    assert_eq!(fs::read_to_string(chosen.join("settings/paths.json")).unwrap(), r#"{"user_zomboid_dir":"x"}"#);
    assert!(chosen.join("media/pictures/groups/abc.png").is_file());
    // The record of the copy put back from a kept version names the moved store.
    let origins = fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Origins.json")).unwrap();
    assert!(origins.contains(&*zfile_in(Some(&chosen), &z, "PZModStudio_Versions").to_string_lossy().replace('\\', "\\\\")), "{}", origins);
    // Nothing removed before the next start.
    assert!(z.join("PZModStudio_Instances/inst_1.json").is_file());

    let tidied = moving::tidy(&chosen).unwrap();
    assert!(tidied.left.is_empty(), "{:?}", tidied.left);
    assert!(!z.join("PZModStudio_Instances").exists());
    assert!(!z.join("PZModStudio_Learned.json").exists());
    assert!(!t.0.join("appdata/PZModStudio/paths.json").exists());
    assert!(t.0.join("appdata/PZModStudio").join(FALLBACK_FILE).is_file(), "the fallback pointer stays");
    // The game's files and what is renamed out of Zomboid stay.
    for keep in ["mods/default.txt", "mods/Z_StudioLink/mod.info", "Lua/PZModStudio_LinkLive.txt", "Saves/Sandbox/w/map.bin", "console.txt", "PZModStudio_Backups/mods/Foo-1/mod.info"] {
        assert!(z.join(keep).is_file(), "{}", keep);
    }
    assert!(!z.join("PZModStudio_Backups/default.txt.1.bak").exists());

    // The window's data, on the next start: copied without its caches, old one removed.
    let web = moving::prepare_webview(&env, &chosen).unwrap();
    assert!(web.join("EBWebView/Default/Local Storage/leveldb/1.ldb").is_file());
    assert!(!web.join("EBWebView/Default/Cache").exists());
    assert!(!t.0.join("local/com.pzmodstudio.app/EBWebView").exists());
}

#[test]
fn moving_is_refused_while_the_game_or_the_server_runs_and_nothing_is_written() {
    let t = tmp("refuse");
    let (env, src, z) = legacy_pc(&t);
    let chosen = t.0.join("Studio");
    let e = moving::copy_and_switch(&env, &src, &chosen, &[], true, false, no_space, &|_, _| {}, &|| false).unwrap_err();
    assert!(e.starts_with("game_running"), "{}", e);
    let e = moving::copy_and_switch(&env, &src, &chosen, &[], false, true, no_space, &|_, _| {}, &|| false).unwrap_err();
    assert!(e.starts_with("server_running"), "{}", e);
    assert!(!chosen.exists());
    assert_eq!(resolve(&env).home, None);
    // Inside a Zomboid folder: refused.
    let e = moving::copy_and_switch(&env, &src, &z.join("Studio"), &[(z.clone(), "a Zomboid folder".into())], false, false, no_space, &|_, _| {}, &|| false).unwrap_err();
    assert!(e.starts_with("bad_folder"), "{}", e);
    // No room.
    let p = moving::plan(&src, &chosen, &[], false, false, |_| Some((10, 1000)));
    assert!(p.problem.unwrap().starts_with("no_room"));
}

#[test]
fn a_move_cut_short_resumes_or_is_undone_without_touching_the_originals() {
    let t = tmp("resume");
    let (env, src, z) = legacy_pc(&t);
    let chosen = t.0.join("Studio");
    // Stopped at once: the journal and moving_to are left, nothing switched.
    let e = moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| true).unwrap_err();
    assert!(e.starts_with("stopped"), "{}", e);
    assert_eq!(answer(&env).moving_to, chosen.to_string_lossy());
    assert_eq!(moving::read_journal(&chosen).unwrap().phase, "copying");
    assert_eq!(resolve(&env).home, None);
    // Undone: copies gone, originals there.
    moving::cancel(&env).unwrap();
    assert!(answer(&env).moving_to.is_empty());
    assert!(!moving::journal_path(&chosen).exists());
    assert!(z.join("PZModStudio_Instances/inst_1.json").is_file());

    // Cut short halfway (a half-made journal and one copy already there), then finished.
    let _ = moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| true);
    let first = zfile_in(Some(&chosen), &z, "PZModStudio_Learned.json");
    put(&first, "{}");
    // The original changes meanwhile: the copy follows it.
    put(&z.join("PZModStudio_Instances/inst_1.json"), r#"{"id":"inst_1","name":"changed"}"#);
    moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
    assert_eq!(fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Instances").join("inst_1.json")).unwrap(), r#"{"id":"inst_1","name":"changed"}"#);
    assert_eq!(resolve(&env).home, Some(chosen.clone()));
}

#[test]
fn the_tidy_keeps_an_original_that_changed_after_the_copy() {
    let t = tmp("changed");
    let (env, src, z) = legacy_pc(&t);
    let chosen = t.0.join("Studio");
    moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
    put(&z.join("PZModStudio_Learned.json"), r#"{"written":"after the switch"}"#);
    let tidied = moving::tidy(&chosen).unwrap();
    assert_eq!(tidied.left.len(), 1, "{:?}", tidied.left);
    assert!(z.join("PZModStudio_Learned.json").is_file());
    assert_eq!(moving::read_journal(&chosen).unwrap().phase, "done");
}

#[test]
fn a_chosen_folder_with_other_things_gets_a_studio_folder_inside() {
    let t = tmp("target");
    let busy = t.0.join("Games");
    put(&busy.join("other.txt"), "x");
    assert_eq!(moving::target_for(&busy), busy.join(moving::DIR_NAME));
    assert_eq!(moving::target_for(&t.0.join("New")), t.0.join("New"));
}

#[test]
fn the_mcp_server_reads_the_same_folder_as_the_app() {
    // The MCP exe sits beside the app's: the same pointer, and through the same resolver.
    let t = tmp("mcp");
    let env = test_env(&t);
    put(&t.0.join("exe").join(POINTER_FILE), &pointer_text(&t.0.join("Studio")));
    let z = t.0.join("Zomboid");
    fs::create_dir_all(&z).unwrap();
    let app = with_test_env(env.clone(), || zfile(&z, "PZModStudio_Learned.json"));
    let mcp = with_test_env(env, || crate::mcp::studio_home_report());
    assert_eq!(app, zfile_in(Some(&t.0.join("Studio")), &z, "PZModStudio_Learned.json"));
    assert_eq!(mcp["home"], serde_json::json!(t.0.join("Studio").to_string_lossy()));
    assert_eq!(mcp["legacy"], serde_json::json!(false));
}

#[test]
fn once_a_studio_folder_is_in_use_a_second_move_is_refused() {
    let t = tmp("again");
    let (env, src, _) = legacy_pc(&t);
    let chosen = t.0.join("Studio");
    moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
    let e = moving::copy_and_switch(&env, &src, &t.0.join("Other"), &[], false, false, no_space, &|_, _| {}, &|| false).unwrap_err();
    assert!(e.starts_with("already"), "{}", e);
    assert!(!t.0.join("Other").exists());
    assert_eq!(resolve(&env).home, Some(chosen));
}

#[test]
fn a_profiles_folder_finds_its_zomboid_folder_in_both_layouts() {
    let t = tmp("inverse");
    let (env, src, z) = legacy_pc(&t);
    let legacy = zfile_in(None, &z, "PZModStudio_Instances");
    assert_eq!(zomboid_of_in(None, &legacy, "PZModStudio_Instances"), Some(z.clone()));
    assert_eq!(zomboid_of_in(None, &z.join("PZModStudio_Cache").join("api"), "PZModStudio_Cache/api"), Some(z.clone()));
    let chosen = t.0.join("Studio");
    moving::copy_and_switch(&env, &src, &chosen, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
    let moved = zfile_in(Some(&chosen), &z, "PZModStudio_Instances");
    assert_eq!(zomboid_of_in(Some(&chosen), &moved, "PZModStudio_Instances"), Some(z.clone()));
}
