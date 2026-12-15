use super::adopt::{check_dirs, pick_in, resolved_text, Ctx, LEGACY_RECORD};
use super::tests::{put, tmp};
use super::*;
use std::fs;

fn origin(source: &Path) -> String {
    serde_json::json!({ "X": { "origin": { "Compat": { "source_dir": source.join("mods").join("X").to_string_lossy() } } } }).to_string()
}

fn source_of(file: &Path) -> String {
    let v: serde_json::Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
    v["X"]["origin"]["Compat"]["source_dir"].as_str().unwrap().to_string()
}

fn studio_pc(home: &Path, z: &Path) {
    fs::create_dir_all(z.join("mods")).unwrap();
    write_folder_record(home, z).unwrap();
    let real = PathBuf::from(resolved_text(z));
    put(&zfile_in(Some(home), z, "PZModStudio_Origins.json"), &origin(&real));
    put(&zfile_in(Some(home), z, "PZModStudio_Instances").join("inst_1.json"), r#"{"id":"inst_1"}"#);
    let builds = serde_json::json!({ "frozen": [real.join("builds").join("42").to_string_lossy()], "other": "C:\\Games\\Elsewhere" });
    put(&home.join("settings/game_builds.json"), &builds.to_string());
}

fn seen(home: &Path, z: &Path) {
    let new = PathBuf::from(resolved_text(z));
    assert_eq!(source_of(&zfile_in(Some(home), z, "PZModStudio_Origins.json")), new.join("mods").join("X").to_string_lossy());
    let inst = zfile_in(Some(home), z, "PZModStudio_Instances").join("inst_1.json");
    assert_eq!(fs::read_to_string(inst).unwrap(), r#"{"id":"inst_1"}"#);
    let b: serde_json::Value = serde_json::from_str(&fs::read_to_string(home.join("settings/game_builds.json")).unwrap()).unwrap();
    assert_eq!(b["frozen"][0].as_str().unwrap(), new.join("builds").join("42").to_string_lossy());
    assert_eq!(b["other"].as_str().unwrap(), "C:\\Games\\Elsewhere");
}

#[test]
fn rebase_only_matches_the_folder_itself() {
    assert_eq!(super::repoint::rebase("D:\\Zomboid\\mods\\a", "D:\\Zomboid", "E:\\Datos").as_deref(), Some("E:\\Datos\\mods\\a"));
    assert_eq!(super::repoint::rebase("D:\\Zomboid", "D:\\Zomboid", "E:\\Datos").as_deref(), Some("E:\\Datos"));
    assert_eq!(super::repoint::rebase("D:\\Zomboid2\\mods", "D:\\Zomboid", "E:\\Datos"), None);
    assert_eq!(super::repoint::rebase("D:\\Zomboid\\x", "D:\\Zomboid", "D:\\Zomboid\\x"), None);
    if cfg!(windows) {
        assert_eq!(super::repoint::rebase("d:/zomboid/mods", "D:\\Zomboid", "E:\\Datos").as_deref(), Some("E:\\Datos/mods"));
    }
}

#[test]
fn a_moved_folder_keeps_its_part_and_records() {
    let t = tmp("adopt-moved");
    let home = t.0.join("home");
    let old = t.0.join("old").join("Zomboid");
    studio_pc(&home, &old);
    let old_part = zomboid_part(&home, &old);
    let new = t.0.join("new").join("Datos");
    fs::create_dir_all(new.parent().unwrap()).unwrap();
    fs::rename(&old, &new).unwrap();
    let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
    let r = check_dirs(&ctx, std::slice::from_ref(&new));
    assert_eq!(r.adopted.len(), 1);
    assert!(r.adopted[0].records >= 2);
    assert!(r.ambiguous.is_empty());
    assert!(!old_part.exists());
    seen(&home, &new);
    assert!(check_dirs(&ctx, std::slice::from_ref(&new)).adopted.is_empty(), "nothing left to do");
}

#[test]
fn an_empty_new_part_does_not_block_the_adoption() {
    let t = tmp("adopt-emptypart");
    let home = t.0.join("home");
    let old = t.0.join("old").join("Zomboid");
    studio_pc(&home, &old);
    let new = t.0.join("Zomboid");
    fs::rename(&old, &new).unwrap();
    write_folder_record(&home, &new).unwrap();
    fs::create_dir_all(zomboid_part(&home, &new).join("profiles")).unwrap();
    let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&new));
    assert_eq!(r.adopted.len(), 1);
    seen(&home, &new);
}

#[test]
fn the_legacy_layout_repoints_its_records() {
    let t = tmp("adopt-legacy");
    let config = t.0.join("appdata");
    let old = t.0.join("old").join("Zomboid");
    fs::create_dir_all(old.join("mods")).unwrap();
    let real = PathBuf::from(resolved_text(&old));
    put(&old.join("PZModStudio_Origins.json"), &origin(&real));
    put(&old.join("PZModStudio_Instances/inst_1.json"), r#"{"id":"inst_1"}"#);
    put(&config.join("paths.json"), &serde_json::json!({ "user_zomboid_dir": real.to_string_lossy() }).to_string());
    let ctx = Ctx { home: None, config_dir: Some(config.clone()), media: None };
    assert!(check_dirs(&ctx, std::slice::from_ref(&old)).adopted.is_empty());
    assert!(old.join(LEGACY_RECORD).is_file());
    let new = t.0.join("Datos");
    fs::rename(&old, &new).unwrap();
    let r = check_dirs(&ctx, std::slice::from_ref(&new));
    assert_eq!(r.adopted.len(), 1);
    let now = PathBuf::from(resolved_text(&new));
    assert_eq!(source_of(&new.join("PZModStudio_Origins.json")), now.join("mods").join("X").to_string_lossy());
    let p: serde_json::Value = serde_json::from_str(&fs::read_to_string(config.join("paths.json")).unwrap()).unwrap();
    assert_eq!(p["user_zomboid_dir"].as_str().unwrap(), now.to_string_lossy());
    assert!(check_dirs(&ctx, std::slice::from_ref(&new)).adopted.is_empty());
}

#[cfg(windows)]
#[test]
fn a_retargeted_junction_is_followed() {
    let t = tmp("adopt-junction");
    let home = t.0.join("home");
    let real_a = t.0.join("realA").join("Zomboid");
    fs::create_dir_all(&real_a).unwrap();
    let link = t.0.join("link");
    let mk = |target: &Path| std::process::Command::new("cmd").args(["/c", "mklink", "/J"]).arg(&link).arg(target).output().unwrap();
    assert!(mk(&real_a).status.success());
    studio_pc(&home, &link);
    let real_b = t.0.join("realB").join("Project Zomboid - Datos");
    fs::create_dir_all(real_b.parent().unwrap()).unwrap();
    fs::rename(&real_a, &real_b).unwrap();
    std::process::Command::new("cmd").args(["/c", "rmdir"]).arg(&link).output().unwrap();
    assert!(mk(&real_b).status.success());
    let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&link));
    std::process::Command::new("cmd").args(["/c", "rmdir"]).arg(&link).output().unwrap();
    assert_eq!(r.adopted.len(), 1, "{:?}", r);
    assert!(zfile_in(Some(&home), &real_b, "PZModStudio_Instances").join("inst_1.json").is_file());
    seen(&home, &real_b);
}

#[test]
fn two_candidates_wait_for_the_player() {
    let t = tmp("adopt-two");
    let home = t.0.join("home");
    let a = t.0.join("a").join("Zomboid");
    let b = t.0.join("b").join("Zomboid");
    studio_pc(&home, &a);
    fs::create_dir_all(&b).unwrap();
    write_folder_record(&home, &b).unwrap();
    put(&zfile_in(Some(&home), &b, "PZModStudio_ModMeta.json"), "{}");
    let (pa, pb) = (zomboid_part(&home, &a), zomboid_part(&home, &b));
    let new = t.0.join("new").join("Zomboid");
    fs::create_dir_all(new.parent().unwrap()).unwrap();
    fs::rename(&a, &new).unwrap();
    fs::remove_dir_all(t.0.join("b")).unwrap();
    let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
    let r = check_dirs(&ctx, std::slice::from_ref(&new));
    assert!(r.adopted.is_empty());
    assert_eq!(r.ambiguous.len(), 1);
    assert_eq!(r.ambiguous[0].candidates.len(), 2);
    assert!(pa.is_dir() && pb.is_dir() && !zomboid_part(&home, &new).exists());
    let key = pa.file_name().unwrap().to_string_lossy().to_string();
    let picked = pick_in(&ctx, std::slice::from_ref(&new), &new, &key).unwrap();
    assert!(picked.records >= 2);
    assert!(pb.is_dir() && !pa.exists());
    seen(&home, &new);
}

#[test]
fn a_move_cut_short_is_finished_on_the_next_start() {
    let t = tmp("adopt-crash");
    let home = t.0.join("home");
    let old = t.0.join("old").join("Zomboid");
    studio_pc(&home, &old);
    let new = t.0.join("Datos");
    let old_part = zomboid_part(&home, &old);
    fs::rename(&old, &new).unwrap();
    fs::rename(&old_part, zomboid_part(&home, &new)).unwrap();
    let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&new));
    assert_eq!(r.adopted.len(), 1);
    assert!(r.adopted[0].records >= 2);
    seen(&home, &new);
}

#[test]
fn an_old_part_without_its_resolved_path_is_found_by_name() {
    let t = tmp("adopt-oldrecord");
    let home = t.0.join("home");
    let old = t.0.join("old").join("Zomboid");
    studio_pc(&home, &old);
    let part = zomboid_part(&home, &old);
    fs::write(part.join(FOLDER_RECORD), serde_json::json!({ "zomboid": old.to_string_lossy() }).to_string()).unwrap();
    let new = t.0.join("Zomboid");
    fs::rename(&old, &new).unwrap();
    let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&new));
    assert_eq!(r.adopted.len(), 1);
    seen(&home, &new);
    let rec = fs::read_to_string(zomboid_part(&home, &new).join(FOLDER_RECORD)).unwrap();
    assert!(rec.contains("resolved"));
}

#[test]
fn a_sibling_folder_never_takes_the_main_folders_part() {
    let t = tmp("adopt-sibling");
    let home = t.0.join("home");
    let main = t.0.join("Zomboid");
    let sibling = t.0.join("Zomboid2");
    fs::create_dir_all(main.join("mods")).unwrap();
    fs::create_dir_all(sibling.join("mods")).unwrap();
    let held = zomboid_part(&home, &sibling);
    put(&held.join("profiles").join("p.json"), "{}");
    let gone = t.0.join("gone").join("Zomboid");
    let rec = serde_json::json!({ "zomboid": main.to_string_lossy(), "resolved": gone.to_string_lossy() });
    put(&held.join(FOLDER_RECORD), &rec.to_string());
    let ctx = Ctx { home: Some(home.clone()), ..Default::default() };
    let r = check_dirs(&ctx, &[main.clone(), sibling.clone()]);
    assert_eq!(r.adopted.len(), 1);
    assert_eq!(r.adopted[0].zomboid, main.to_string_lossy());
    assert!(zomboid_part(&home, &main).join("profiles").join("p.json").exists());
    assert!(!held.exists());
    assert!(check_dirs(&ctx, &[main, sibling]).adopted.is_empty());
}

#[test]
fn a_part_owned_by_a_live_folder_is_left_alone() {
    let t = tmp("adopt-owned");
    let home = t.0.join("home");
    let main = t.0.join("Zomboid");
    let other = t.0.join("Zomboid2");
    fs::create_dir_all(main.join("mods")).unwrap();
    fs::create_dir_all(other.join("mods")).unwrap();
    let held = zomboid_part(&home, &other);
    put(&held.join("profiles").join("p.json"), "{}");
    let rec = serde_json::json!({ "zomboid": main.to_string_lossy(), "resolved": t.0.join("gone").to_string_lossy() });
    put(&held.join(FOLDER_RECORD), &rec.to_string());
    let r = check_dirs(&Ctx { home: Some(home.clone()), ..Default::default() }, std::slice::from_ref(&other));
    assert!(r.adopted.is_empty());
    assert_eq!(fs::read_to_string(held.join(FOLDER_RECORD)).unwrap(), rec.to_string());
}
