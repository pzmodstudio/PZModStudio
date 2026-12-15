use super::moving::{self, Journal, Sources};
use super::renaming::{self, copy_only};
use super::tests::{legacy_pc, no_space, put, tmp, Tmp};
use super::*;
use std::cell::Cell;
use std::fs;

fn renaming_pc(t: &Tmp) -> (Env, Sources, PathBuf) {
    let (env, src, z) = legacy_pc(t);
    copy_only(false);
    fs::create_dir_all(env.exe_dir.as_ref().unwrap()).unwrap();
    for i in 0..50 {
        put(&z.join(format!("PZModStudio_Versions/blobs/ab/{}.bin", i)), &format!("blob {}", i));
    }
    (env, src, z)
}

fn move_into(env: &Env, src: &Sources, chosen: &Path, stop: &dyn Fn() -> bool) -> Result<moving::Outcome, String> {
    moving::copy_and_switch(env, src, chosen, &[], false, false, no_space, &|_, _| {}, stop)
}

fn originals_in_place(t: &Tmp, z: &Path) {
    for f in ["PZModStudio_Instances/inst_1.json", "PZModStudio_Learned.json", "PZModStudio_Cache/api/x.json", "PZModStudio_Versions/blobs/ab/7.bin", "PZModStudio_Backups/default.txt.1.bak"] {
        assert!(z.join(f).is_file(), "{} is back", f);
    }
    assert!(t.0.join("appdata/PZModStudio/paths.json").is_file());
    assert!(t.0.join("appdata/PZModStudio/media/pictures/groups/abc.png").is_file());
}

fn moved_into(chosen: &Path, z: &Path) {
    let inst = zfile_in(Some(chosen), z, "PZModStudio_Instances").join("inst_1.json");
    assert_eq!(fs::read_to_string(inst).unwrap(), r#"{"id":"inst_1"}"#);
    assert!(zfile_in(Some(chosen), z, "PZModStudio_Versions").join("blobs/ab/7.bin").is_file());
    assert!(zfile_in(Some(chosen), z, "PZModStudio_Backups").join("default.txt.1.bak").is_file());
    assert!(chosen.join("settings/paths.json").is_file());
    assert!(chosen.join("media/pictures/groups/abc.png").is_file());
}

#[test]
fn on_one_volume_whole_items_are_renamed_and_nothing_is_left_to_tidy() {
    let t = tmp("ren-move");
    let (env, src, z) = renaming_pc(&t);
    let chosen = t.0.join("Studio");
    let out = move_into(&env, &src, &chosen, &|| false).unwrap();
    assert!(out.renamed >= 8, "{:?}", out);
    assert!(out.files <= 2, "only what is rewritten all the time is copied: {:?}", out);
    assert_eq!(resolve(&env).home, Some(chosen.clone()));
    moved_into(&chosen, &z);
    for gone in ["PZModStudio_Instances", "PZModStudio_Versions", "PZModStudio_Cache", "PZModStudio_Learned.json", "PZModStudio_Backups/default.txt.1.bak", "PZModStudio_VersionsMoving.lock"] {
        assert!(!z.join(gone).exists(), "{}", gone);
    }
    assert!(!t.0.join("appdata/PZModStudio/paths.json").exists());
    for keep in ["PZModStudio_Backups/mods/Foo-1/mod.info", "mods/default.txt", "Saves/Sandbox/w/map.bin"] {
        assert!(z.join(keep).is_file(), "{}", keep);
    }
    let origins = fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Origins.json")).unwrap();
    assert!(origins.contains(&*zfile_in(Some(&chosen), &z, "PZModStudio_Versions").to_string_lossy().replace('\\', "\\\\")), "{}", origins);
    assert!(moving::read_journal(&chosen).unwrap().renames.iter().all(|r| r.done));
    let tidied = moving::tidy(&chosen).unwrap();
    assert!(tidied.left.is_empty(), "{:?}", tidied.left);
    moved_into(&chosen, &z);
}

#[test]
fn a_stop_midway_puts_back_what_was_renamed_and_the_move_resumes() {
    let t = tmp("ren-stop");
    let (env, src, z) = renaming_pc(&t);
    let chosen = t.0.join("Studio");
    let calls = Cell::new(0);
    let stop = || {
        calls.set(calls.get() + 1);
        calls.get() > 3
    };
    let e = move_into(&env, &src, &chosen, &stop).unwrap_err();
    assert!(e.starts_with("stopped"), "{}", e);
    assert_eq!(resolve(&env).home, None);
    assert_eq!(answer(&env).moving_to, chosen.to_string_lossy());
    originals_in_place(&t, &z);
    let j = moving::read_journal(&chosen).unwrap();
    assert!(j.renames.is_empty() && j.phase == "copying", "{:?}", j.renames);
    let out = move_into(&env, &src, &chosen, &|| false).unwrap();
    assert!(out.renamed >= 8, "{:?}", out);
    moved_into(&chosen, &z);
    assert!(!z.join("PZModStudio_Instances").exists());
}

#[test]
fn a_crash_after_renaming_is_undone_by_renaming_back() {
    let t = tmp("ren-undo");
    let (env, src, z) = renaming_pc(&t);
    let chosen = t.0.join("Studio");
    write_answer(&env, &Pointer { moving_to: chosen.to_string_lossy().to_string(), ..Default::default() }).unwrap();
    let mut j = Journal { version: 1, home: chosen.to_string_lossy().to_string(), phase: "copying".into(), ..Default::default() };
    renaming::rename_all(&src, &chosen, &mut j, &|| false).unwrap();
    assert!(!z.join("PZModStudio_Instances").exists());
    j.renames.last_mut().unwrap().done = false;
    moving::write_journal(&chosen, &j).unwrap();
    moving::cancel(&env).unwrap();
    originals_in_place(&t, &z);
    assert!(answer(&env).moving_to.is_empty());
    assert!(!chosen.exists(), "nothing is left in the folder that was not used");

    write_answer(&env, &Pointer { moving_to: chosen.to_string_lossy().to_string(), ..Default::default() }).unwrap();
    let mut j = Journal { version: 1, home: chosen.to_string_lossy().to_string(), phase: "copying".into(), ..Default::default() };
    renaming::rename_all(&src, &chosen, &mut j, &|| false).unwrap();
    assert!(renaming::put_back(&chosen).unwrap() >= 8);
    originals_in_place(&t, &z);
    move_into(&env, &src, &chosen, &|| false).unwrap();
    moved_into(&chosen, &z);
}

#[cfg(windows)]
#[test]
fn an_item_that_cannot_be_renamed_is_copied_and_checked() {
    use std::os::windows::fs::OpenOptionsExt;
    let t = tmp("ren-held");
    let (env, src, z) = renaming_pc(&t);
    let chosen = t.0.join("Studio");
    let held = z.join("PZModStudio_Cache/api/x.json");
    let handle = fs::OpenOptions::new().read(true).share_mode(1).open(&held).unwrap();
    let out = move_into(&env, &src, &chosen, &|| false).unwrap();
    let j = moving::read_journal(&chosen).unwrap();
    assert!(!j.renames.iter().any(|r| r.from.contains("PZModStudio_Cache")), "{:?}", j.renames);
    assert!(out.renamed >= 7 && out.files >= 1, "{:?}", out);
    assert_eq!(fs::read_to_string(zfile_in(Some(&chosen), &z, "PZModStudio_Cache/api/x.json")).unwrap(), "cached");
    assert!(held.is_file(), "the original stays until the next start");
    moved_into(&chosen, &z);
    drop(handle);
    assert!(moving::tidy(&chosen).unwrap().left.is_empty());
    assert!(!held.exists());
}

#[test]
fn across_volumes_everything_is_still_copied() {
    let t = tmp("ren-cross");
    let (env, src, z) = renaming_pc(&t);
    copy_only(true);
    let chosen = t.0.join("Studio");
    let out = move_into(&env, &src, &chosen, &|| false).unwrap();
    assert_eq!(out.renamed, 0);
    assert!(out.files >= 55, "{:?}", out);
    moved_into(&chosen, &z);
    originals_in_place(&t, &z);
    assert!(moving::tidy(&chosen).unwrap().left.is_empty());
    assert!(!z.join("PZModStudio_Instances").exists());
    copy_only(false);
    if cfg!(windows) {
        assert!(renaming::same_volume(Path::new("C:\\a"), Path::new("C:\\b")));
        assert!(!renaming::same_volume(Path::new("C:\\a"), Path::new("Q:\\b")));
    }
}

#[cfg(windows)]
#[test]
fn a_zomboid_folder_behind_a_junction_is_renamed_on_its_real_volume() {
    let t = tmp("ren-junction");
    let (env, mut src, z) = renaming_pc(&t);
    let real = t.0.join("RealZomboid");
    fs::rename(&z, &real).unwrap();
    let made = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(&z).arg(&real).output().unwrap();
    assert!(made.status.success(), "{:?}", made);
    src.zomboid_dirs = vec![z.clone()];
    let chosen = t.0.join("Studio");
    let out = move_into(&env, &src, &chosen, &|| false).unwrap();
    assert!(out.renamed >= 8, "{:?}", out);
    moved_into(&chosen, &z);
    assert!(!real.join("PZModStudio_Instances").exists());
    assert!(!real.join("PZModStudio_Versions").exists());
    assert!(real.join("mods/default.txt").is_file() && z.join("mods/default.txt").is_file());
    assert!(moving::tidy(&chosen).unwrap().left.is_empty());
    fs::remove_dir(&z).unwrap();
    assert!(real.join("Saves/Sandbox/w/map.bin").is_file(), "removing the junction leaves the real folder");
}
