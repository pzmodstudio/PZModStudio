use super::back::{bring_back, plan as back_plan};
use super::tests::{back_home, bridged, ctx, game_folder, never, put, tmp, Pc, Tmp};
use super::tree::{is_link, make_link};
use super::*;

fn bridge_and_bring_back(tag: &str, copy: bool) {
    let t = tmp(tag);
    let pc = game_folder(&t);
    let c = ctx(&t, copy, &never);
    move_now(&c, &pc.from, &pc.to).unwrap();
    bridged(&pc);
    let p = back_plan(&c, &pc.from);
    assert!(p.problem.is_none(), "{:?}", p.problem);
    assert_eq!((p.same_drive, p.links.len()), (!copy, 2));
    assert_eq!(bring_back(&c, &pc.from).unwrap().phase, "undone");
    back_home(&pc, &t);
}

#[test]
fn a_finished_bridge_comes_back_on_the_same_drive() {
    bridge_and_bring_back("back-rename", false);
}

#[test]
fn a_finished_bridge_comes_back_from_a_second_drive_with_links_and_read_only_files() {
    bridge_and_bring_back("back-copy", true);
}

fn foreign(t: &Tmp) -> Pc {
    let pc = game_folder(t);
    fs::create_dir_all(pc.to.parent().unwrap()).unwrap();
    fs::rename(&pc.from, &pc.to).unwrap();
    make_link(&pc.from, &pc.to).unwrap();
    pc
}

#[test]
fn a_bridge_made_outside_studio_comes_back_too() {
    let t = tmp("back-foreign");
    let pc = foreign(&t);
    let c = ctx(&t, true, &never);
    assert!(read_journal(&c.journal).is_none());
    bring_back(&c, &pc.from).unwrap();
    assert!(pc.from.is_dir() && !is_link(&pc.from) && !pc.to.exists());
    assert!(is_link(&pc.from.join("mods/MyMod")), "a linked mod stays a link");
    assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
    assert_eq!(fs::read_to_string(pc.from.join("mods/Tool/.git/objects/ab/cdef")).unwrap(), "blob");
}

#[test]
fn it_refuses_a_running_game_no_bridge_and_no_room() {
    let t = tmp("back-refuse");
    let pc = game_folder(&t);
    let mut c = ctx(&t, true, &never);
    assert!(back_plan(&c, &pc.from).problem.unwrap().starts_with("no_bridge:"));
    move_now(&c, &pc.from, &pc.to).unwrap();
    c.game_running = true;
    assert!(bring_back(&c, &pc.from).unwrap_err().starts_with("game_running:"));
    c.game_running = false;
    let full = |_: &Path| Some((1024, 1 << 40));
    c.space = &full;
    assert!(back_plan(&c, &pc.from).problem.unwrap().starts_with("space:"));
    assert!(is_link(&pc.from), "nothing changed");
}

#[test]
fn after_coming_back_the_studio_part_follows_its_folder_not_a_sibling() {
    use crate::studio_home::adopt::{check_dirs, Ctx as AdoptCtx};
    use crate::studio_home::{write_folder_record, zfile_in, zomboid_part};
    let t = tmp("back-adopt");
    let pc = game_folder(&t);
    let home = t.0.join("home");
    let second = t.0.join("users").join("Zomboid2");
    fs::create_dir_all(second.join("mods")).unwrap();
    let actx = AdoptCtx { home: Some(home.clone()), ..Default::default() };
    write_folder_record(&home, &pc.from).unwrap();
    put(&zfile_in(Some(&home), &pc.from, "PZModStudio_ModMeta.json"), "{\"a\":1}");
    let c = ctx(&t, true, &never);
    move_now(&c, &pc.from, &pc.to).unwrap();
    check_dirs(&actx, &[pc.from.clone()]);
    assert_eq!(fs::read_to_string(zfile_in(Some(&home), &pc.from, "PZModStudio_ModMeta.json")).unwrap(), "{\"a\":1}");
    bring_back(&c, &pc.from).unwrap();
    let r = check_dirs(&actx, &[second.clone(), pc.from.clone()]);
    assert!(r.ambiguous.is_empty(), "{:?}", r);
    assert_eq!(fs::read_to_string(zfile_in(Some(&home), &pc.from, "PZModStudio_ModMeta.json")).unwrap(), "{\"a\":1}");
    assert!(!zomboid_part(&home, &second).join("notes").exists());
}
