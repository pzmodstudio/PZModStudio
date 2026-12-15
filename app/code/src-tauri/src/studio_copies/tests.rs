use super::remove::{put_back, refusal, remove_with};
use super::*;
use crate::origins::ModOrigin;
use std::fs;

fn temp(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("pzms-copies-{}-{}", name, std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn file(path: &Path, bytes: usize) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, vec![1u8; bytes]).unwrap();
}

/// A Zomboid folder with one of each copy, a frozen build and the pre-release's folder beside it.
fn fixture(base: &Path) -> Ctx {
    let z = base.join("Zomboid");
    file(&z.join("PZModStudio_SaveBackups/Sandbox/W/a.zip"), 300);
    file(&z.join("PZModStudio_Backups/default.txt.1.bak"), 20);
    file(&z.join("PZModStudio_Backups/mods/Old-1/mod.info"), 30);
    file(&z.join("PZModStudio_Backups/saves/Sandbox/Removed/map.bin"), 5000);
    file(&z.join("PZModStudio_GameArchive/42.22/game.zip"), 400);
    file(&z.join("mods/FixedMod/mod.info"), 50);
    file(&z.join("mods/OldVersion/mod.info"), 60);
    file(&z.join("PZModStudio_Versions/items/111/v.json"), 10);
    file(&z.join("PZModStudio_Versions/blobs/ab/cd"), 900);
    crate::origins::record(&z, &["FixedMod".to_string()], &ModOrigin::Compat { workshop_id: Some("9".into()), source_dir: "W:/9/mods/FixedMod".into(), changes: vec![] }).unwrap();
    crate::origins::record(&z, &["OldVersion".to_string()], &ModOrigin::Compat { workshop_id: Some("8".into()), source_dir: "S:/items/8/v1.json".into(), changes: vec![] }).unwrap();
    let second = base.join("Zomboid2");
    file(&second.join("mods/ServerMod/mod.info"), 70);
    file(&second.join("Saves/Multiplayer/127.0.0.1_16261_x/map.bin"), 80);
    let pre = base.join("Zomboid_prerelease");
    file(&pre.join(crate::game_builds::data_dir::MARKER), 2);
    file(&pre.join("Saves/Sandbox/A/map.bin"), 90);
    file(&pre.join("Saves/Sandbox/B/map.bin"), 90);
    let frozen = base.join("GameBuilds").join("42.22.2");
    file(&frozen.join("ProjectZomboid64.exe"), 10);
    let rec = crate::game_builds::freeze::BuildRecord { version: "42.22.2".into(), total_bytes: 5000, linked_bytes: 4000, ..Default::default() };
    fs::write(frozen.join(crate::game_builds::freeze::RECORD), serde_json::to_string(&rec).unwrap()).unwrap();
    Ctx {
        zomboid: z,
        frozen: vec![frozen, base.join("GameBuilds").join("gone")],
        prerelease: Some(pre),
        local_mods: vec![("FixedMod".into(), "FixedMod".into(), "Fixed Mod".into())],
        keeping_on: true,
        ..Default::default()
    }
}

fn find<'a>(list: &'a [CopyPlace], key: &str) -> &'a CopyPlace {
    list.iter().find(|p| p.key == key).unwrap_or_else(|| panic!("{} not listed", key))
}

#[test]
fn a_command_line_uses_its_own_folder_only() {
    let cmd = r#""D:\Builds\42.22.2\ProjectZomboid64.exe" -nosteam "-cachedir=C:/Users/x/Zomboid2" -debug"#;
    assert!(cmd_uses(cmd, Path::new(r"D:\Builds\42.22.2")));
    assert!(cmd_uses(cmd, Path::new(r"C:\Users\x\Zomboid2")));
    assert!(!cmd_uses(cmd, Path::new(r"C:\Users\x\Zomboid")), "Zomboid is not Zomboid2");
    assert!(!cmd_uses(cmd, Path::new(r"D:\Builds\42.22")));
    assert!(!cmd_uses(cmd, Path::new("")));
}

#[test]
fn every_place_is_listed_with_what_uses_it() {
    let base = temp("list");
    let mut ctx = fixture(&base);
    let list = list_with(&ctx, None);
    let frozen = find(&list, &format!("frozen:{}", ctx.frozen[0].to_string_lossy()));
    assert_eq!((frozen.label.as_str(), frozen.bytes, frozen.shared_bytes, frozen.in_use.as_deref()), ("42.22.2", 5000, 4000, None));
    // The Recycle Bin is weighed with the full size, as the move itself measures it.
    assert_eq!(recycle_bytes(frozen), 5000);
    let compat = find(&list, "compat:FixedMod");
    assert_eq!(recycle_bytes(compat), crate::disk_usage::size_of(Path::new(&compat.path)).0);
    assert!(!list.iter().any(|p| p.key.ends_with("gone")), "a frozen build no longer on disk is not listed");
    let versions = find(&list, "versions");
    assert_eq!(versions.in_use.as_deref(), Some("version_in_use"));
    assert_eq!(versions.in_use_detail.as_deref(), Some("OldVersion"));
    assert!(versions.keeps_again && versions.bytes >= 910);
    let compat = find(&list, "compat:FixedMod");
    assert_eq!((compat.label.as_str(), compat.in_use.as_deref()), ("Fixed Mod", None));
    assert!(!list.iter().any(|p| p.key == "compat:OldVersion"), "a kept version in use is not a compatible copy");
    assert_eq!(find(&list, "prerelease").saves, 2);
    assert_eq!(find(&list, "second").saves, 1);
    assert_eq!(find(&list, "list_backups").bytes, 50, "the removed saves' bin is not a list backup");
    assert_eq!(find(&list, "save_backups").bytes, 300);
    assert_eq!(find(&list, "game_archive").bytes, 400);
    assert!(list.iter().all(|p| !p.disk.is_empty()));

    ctx.cmdlines = vec![format!("\"{}\\ProjectZomboid64.exe\" \"-cachedir={}\"", ctx.frozen[0].to_string_lossy(), base.join("Zomboid2").to_string_lossy().replace('\\', "/"))];
    ctx.game_running = true;
    ctx.server_mods.insert("FixedMod".into(), vec!["myserver".into()]);
    ctx.running_jobs = vec![("prerelease_data".into(), ctx.prerelease.clone().unwrap().to_string_lossy().to_string()), ("save_backup".into(), String::new())];
    let list = list_with(&ctx, None);
    assert_eq!(list.iter().find(|p| p.kind == "frozen").unwrap().in_use.as_deref(), Some("runs_from_it"));
    assert_eq!(find(&list, "second").in_use.as_deref(), Some("runs_from_it"));
    assert_eq!(find(&list, "prerelease").in_use.as_deref(), Some("copy_running"));
    assert_eq!(find(&list, "save_backups").in_use.as_deref(), Some("copy_running"));
    assert_eq!(find(&list, "compat:FixedMod").in_use.as_deref(), Some("game_running"));
    ctx.game_running = false;
    let compat = list_with(&ctx, Some(&["compat".to_string()]));
    assert_eq!((compat.len(), compat[0].in_use.as_deref(), compat[0].in_use_detail.as_deref()), (1, Some("server_lists_it"), Some("myserver")));
    let _ = fs::remove_dir_all(&base);
}

#[test]
fn removing_is_refused_in_use_and_goes_to_a_bin_never_for_good() {
    let base = temp("remove");
    let mut ctx = fixture(&base);
    ctx.cmdlines = vec![format!("game.exe -cachedir={}", base.join("Zomboid2").to_string_lossy())];
    assert!(remove_with(&ctx, "second", "studio_bin").unwrap_err().starts_with("in_use:runs_from_it"));
    assert!(base.join("Zomboid2").is_dir());
    assert!(remove_with(&ctx, "versions", "studio_bin").unwrap_err().starts_with("in_use:version_in_use"));
    assert!(remove_with(&ctx, "save_backups", "elsewhere").unwrap_err().starts_with("bad_target"));
    let big = CopyPlace { kind: "frozen".into(), recycle_refused: Some("too_big".into()), ..Default::default() };
    assert!(refusal(&big, "recycle").unwrap().starts_with("bin_refused:too_big"));
    assert!(refusal(&big, "studio_bin").is_none(), "the Studio's bin is the next best");

    let gone = remove_with(&ctx, "list_backups", "studio_bin").unwrap();
    assert_eq!(gone.bytes, 50);
    let z = &ctx.zomboid;
    assert!(z.join("PZModStudio_Backups/saves/Sandbox/Removed/map.bin").is_file(), "the saves' bin stays");
    assert!(!z.join("PZModStudio_Backups/default.txt.1.bak").exists());
    let inbin = list_with(&ctx, Some(&["studio_bin".to_string()]));
    assert_eq!(inbin.len(), 1);
    assert_eq!(inbin[0].bytes, 50);
    assert!(refusal(&inbin[0], "recycle").unwrap().starts_with("in_bin"));
    put_back(z, &inbin[0].key).unwrap();
    assert!(z.join("PZModStudio_Backups/default.txt.1.bak").is_file() && z.join("PZModStudio_Backups/mods/Old-1/mod.info").is_file());
    assert!(list_with(&ctx, Some(&["studio_bin".to_string()])).is_empty());

    remove_with(&ctx, "prerelease", "studio_bin").unwrap();
    assert!(!base.join("Zomboid_prerelease").exists());
    let back = list_with(&ctx, Some(&["studio_bin".to_string()]));
    file(&base.join("Zomboid_prerelease/new.txt"), 1);
    assert!(put_back(z, &back[0].key).unwrap_err().starts_with("taken"), "never over a folder made since");
    let _ = fs::remove_dir_all(&base);
}

#[test]
fn a_hardlinked_file_weighs_its_full_size_for_the_recycle_bin() {
    // What `to_recycle_bin` measures: a file shared with Steam's install counts whole, as in the list.
    let base = temp("hardlink");
    let steam = base.join("steam").join("a.bin");
    file(&steam, 1000);
    let frozen = base.join("frozen");
    fs::create_dir_all(&frozen).unwrap();
    fs::hard_link(&steam, frozen.join("a.bin")).unwrap();
    assert_eq!(crate::disk_usage::size_of(&frozen).0, 1000);
    let _ = fs::remove_dir_all(&base);
}
