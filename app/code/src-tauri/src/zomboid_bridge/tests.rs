use super::tree::{is_link, link_target, remove_tree};
use super::*;
use std::cell::Cell;

pub(super) struct Tmp(pub(super) PathBuf);
impl Drop for Tmp {
    fn drop(&mut self) {
        let _ = remove_tree(&self.0);
    }
}

pub(super) fn tmp(tag: &str) -> Tmp {
    let t = Tmp(std::env::temp_dir().join(format!("pzms-bridge-{}-{}", tag, std::process::id())));
    let _ = remove_tree(&t.0);
    fs::create_dir_all(&t.0).unwrap();
    t
}

pub(super) fn put(p: &Path, text: &str) {
    fs::create_dir_all(p.parent().unwrap()).unwrap();
    fs::write(p, text).unwrap();
}

pub(super) fn read_only(p: &Path) {
    let mut perm = fs::metadata(p).unwrap().permissions();
    perm.set_readonly(true);
    fs::set_permissions(p, perm).unwrap();
}

pub(super) fn roomy(_: &Path) -> Option<(u64, u64)> {
    Some((u64::MAX / 4, u64::MAX / 2))
}

pub(super) fn never() -> bool {
    false
}

pub(super) fn ctx<'a>(t: &Tmp, copy: bool, stop: &'a dyn Fn() -> bool) -> Ctx<'a> {
    Ctx { journal: t.0.join("settings").join(JOURNAL), game_running: false, space: &roomy, tick: &|_, _| {}, stop, force_copy: copy }
}

pub(super) struct Pc {
    pub(super) from: PathBuf,
    pub(super) to: PathBuf,
    pub(super) repo: PathBuf,
}

pub(super) fn game_folder(t: &Tmp) -> Pc {
    let from = t.0.join("users").join("Zomboid");
    let repo = t.0.join("repos").join("MyMod");
    put(&repo.join("mod.info"), "name=MyMod");
    put(&from.join("Saves/Sandbox/world/map_1.bin"), "save");
    put(&from.join("Workshop/Inner/mod.info"), "inner");
    let obj = from.join("mods/Tool/.git/objects/ab/cdef");
    put(&obj, "blob");
    read_only(&obj);
    make_link(&from.join("mods/MyMod"), &repo).unwrap();
    make_link(&from.join("mods/Inner"), &from.join("Workshop/Inner")).unwrap();
    Pc { from, to: t.0.join("D").join("Zomboid"), repo }
}

pub(super) fn same(a: &Path, b: &Path) -> bool {
    crate::snapshots::place::same_path(a, b)
}

pub(super) fn bridged(pc: &Pc) {
    assert!(is_link(&pc.from), "the old place is a bridge");
    assert!(same(&link_target(&pc.from).unwrap(), &pc.to));
    assert_eq!(fs::read_to_string(pc.from.join("Saves/Sandbox/world/map_1.bin")).unwrap(), "save");
    assert_eq!(fs::read_to_string(pc.to.join("mods/Tool/.git/objects/ab/cdef")).unwrap(), "blob");
    assert!(is_link(&pc.to.join("mods/MyMod")), "a linked mod stays a link");
    assert!(same(&link_target(&pc.to.join("mods/MyMod")).unwrap(), &pc.repo));
    assert!(same(&link_target(&pc.to.join("mods/Inner")).unwrap(), &pc.to.join("Workshop/Inner")));
    assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
}

pub(super) fn back_home(pc: &Pc, t: &Tmp) {
    assert!(pc.from.is_dir() && !is_link(&pc.from));
    assert!(!pc.to.exists());
    assert_eq!(fs::read_to_string(pc.from.join("mods/Tool/.git/objects/ab/cdef")).unwrap(), "blob");
    assert!(same(&link_target(&pc.from.join("mods/MyMod")).unwrap(), &pc.repo));
    assert!(same(&link_target(&pc.from.join("mods/Inner")).unwrap(), &pc.from.join("Workshop/Inner")));
    assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
    assert!(read_journal(&t.0.join("settings").join(JOURNAL)).is_none());
    assert!(!with_suffix(&pc.from, OLD).exists() && !with_suffix(&pc.to, PARTIAL).exists());
}

#[test]
fn a_copy_to_another_drive_keeps_links_and_read_only_files_and_undoes() {
    let t = tmp("copy");
    let pc = game_folder(&t);
    let c = ctx(&t, true, &never);
    let p = plan(&c, &pc.from, &pc.to);
    assert!(p.problem.is_none(), "{:?}", p.problem);
    assert_eq!(p.links.len(), 2);
    let j = move_now(&c, &pc.from, &pc.to).unwrap();
    assert_eq!((j.phase.as_str(), j.copy), ("done", true));
    bridged(&pc);
    assert!(!with_suffix(&pc.from, OLD).exists(), "the old copy is gone");
    undo(&c).unwrap();
    back_home(&pc, &t);
}

#[test]
fn on_the_same_drive_it_renames_and_undoes() {
    let t = tmp("rename");
    let pc = game_folder(&t);
    let c = ctx(&t, false, &never);
    let j = move_now(&c, &pc.from, &pc.to).unwrap();
    assert!(!j.copy);
    assert!(is_link(&pc.from) && same(&link_target(&pc.from).unwrap(), &pc.to));
    assert!(same(&link_target(&pc.to.join("mods/MyMod")).unwrap(), &pc.repo));
    undo(&c).unwrap();
    assert!(pc.from.is_dir() && !is_link(&pc.from) && !pc.to.exists());
    assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
}

#[test]
fn removing_a_link_never_touches_what_it_points_to() {
    let t = tmp("unlink");
    let pc = game_folder(&t);
    remove_tree(&pc.from.join("mods")).unwrap();
    assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
    assert_eq!(fs::read_to_string(pc.from.join("Workshop/Inner/mod.info")).unwrap(), "inner");
    assert!(super::tree::remove_link(&pc.repo).is_err(), "a real folder is not removed as a link");
}

#[test]
fn it_refuses_a_running_game_a_full_drive_an_existing_folder_and_a_bridge() {
    let t = tmp("refuse");
    let pc = game_folder(&t);
    let mut c = ctx(&t, true, &never);
    c.game_running = true;
    assert!(plan(&c, &pc.from, &pc.to).problem.unwrap().starts_with("game_running:"));
    c.game_running = false;
    let full = |_: &Path| Some((1024, 1 << 40));
    c.space = &full;
    assert!(plan(&c, &pc.from, &pc.to).problem.unwrap().starts_with("space:"));
    c.space = &roomy;
    put(&pc.to.join("Saves/other.bin"), "theirs");
    assert!(move_now(&c, &pc.from, &pc.to).unwrap_err().starts_with("exists:"));
    assert_eq!(fs::read_to_string(pc.to.join("Saves/other.bin")).unwrap(), "theirs");
    assert!(!is_link(&pc.from));
    let inside = pc.from.join("deeper").join("Zomboid");
    assert!(plan(&c, &pc.from, &inside).problem.unwrap().starts_with("inside:"));
    let elsewhere = t.0.join("E").join("Zomboid");
    move_now(&c, &pc.from, &elsewhere).unwrap();
    assert!(plan(&c, &pc.from, &t.0.join("F").join("Zomboid")).problem.unwrap().starts_with("bridged:"));
}

#[test]
fn a_stopped_copy_leaves_the_folder_as_it_was() {
    let t = tmp("stop");
    let pc = game_folder(&t);
    let n = Cell::new(0);
    let stop = || {
        n.set(n.get() + 1);
        n.get() > 3
    };
    let c = ctx(&t, true, &stop);
    assert!(move_now(&c, &pc.from, &pc.to).unwrap_err().starts_with("stopped:"));
    assert!(pc.from.is_dir() && !is_link(&pc.from));
    assert!(!pc.to.exists() && !with_suffix(&pc.to, PARTIAL).exists());
    assert!(read_journal(&c.journal).is_none());
}

#[test]
fn a_left_old_copy_is_removed_by_finish() {
    let t = tmp("finish");
    let pc = game_folder(&t);
    let c = ctx(&t, true, &never);
    let old = with_suffix(&pc.from, OLD);
    fs::create_dir_all(&pc.to).unwrap();
    fs::rename(&pc.from, &old).unwrap();
    make_link(&pc.from, &pc.to).unwrap();
    let j = Journal { from: s(&pc.from), to: s(&pc.to), phase: "linked".into(), copy: true, back: false, started_at: 0 };
    write_journal(&c.journal, &j).unwrap();
    assert_eq!(finish(&c).unwrap().phase, "done");
    assert!(!old.exists());
    assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
}

#[test]
fn the_studio_part_stays_with_its_folder_not_a_sibling() {
    use crate::studio_home::adopt::{check_dirs, Ctx as AdoptCtx};
    use crate::studio_home::{write_folder_record, zfile_in, zomboid_part};
    let t = tmp("adopt");
    let pc = game_folder(&t);
    let home = t.0.join("home");
    let second = t.0.join("users").join("Zomboid2");
    fs::create_dir_all(second.join("mods")).unwrap();
    write_folder_record(&home, &pc.from).unwrap();
    put(&zfile_in(Some(&home), &pc.from, "PZModStudio_ModMeta.json"), "{\"a\":1}");
    move_now(&ctx(&t, true, &never), &pc.from, &pc.to).unwrap();
    let dirs = vec![second.clone(), pc.from.clone()];
    let r = check_dirs(&AdoptCtx { home: Some(home.clone()), ..Default::default() }, &dirs);
    assert!(r.ambiguous.is_empty(), "{:?}", r);
    assert_eq!(fs::read_to_string(zfile_in(Some(&home), &pc.from, "PZModStudio_ModMeta.json")).unwrap(), "{\"a\":1}");
    assert!(!zomboid_part(&home, &second).join("PZModStudio_ModMeta.json").exists());
}

#[test]
fn a_copy_cut_short_is_undone_not_finished() {
    let t = tmp("cut");
    let pc = game_folder(&t);
    let c = ctx(&t, true, &never);
    let partial = with_suffix(&pc.to, PARTIAL);
    put(&partial.join("Saves/half.bin"), "half");
    let j = Journal { from: s(&pc.from), to: s(&pc.to), phase: "copying".into(), copy: true, back: false, started_at: 0 };
    write_journal(&c.journal, &j).unwrap();
    assert!(finish(&c).unwrap_err().starts_with("unfinished:"));
    undo(&c).unwrap();
    assert!(!partial.exists() && pc.from.is_dir() && !is_link(&pc.from));
    assert!(read_journal(&c.journal).is_none());
}
