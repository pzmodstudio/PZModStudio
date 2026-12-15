use super::layout::{folder_layout, standard_layout, STANDARD_JOURNAL};
use super::moving::{self, Sources};
use super::relocate::plan;
use super::relocate_run::{self, journal_for, Run};
use super::renaming::copy_only;
use super::tests::{legacy_pc, no_space, put, tmp, Tmp};
use super::*;
use std::cell::Cell;
use std::collections::BTreeMap;
use std::fs;

const BOOK: &[&str] = &[moving::JOURNAL, STANDARD_JOURNAL, FALLBACK_FILE, POINTER_FILE, FOLDER_RECORD, adopt::LEGACY_RECORD];

fn snapshot(root: &Path) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    for e in walkdir::WalkDir::new(root).follow_links(false).into_iter().flatten().filter(|e| e.file_type().is_file()) {
        let name = e.file_name().to_string_lossy().to_string();
        if BOOK.contains(&name.as_str()) {
            continue;
        }
        let text = fs::read_to_string(e.path()).unwrap_or_default();
        let text = serde_json::from_str::<serde_json::Value>(&text).map(|v| v.to_string().replace("\\\\", "/")).unwrap_or(text);
        out.insert(e.path().strip_prefix(root).unwrap().to_string_lossy().replace('\\', "/"), text);
    }
    out
}

struct Pc {
    env: Env,
    src: Sources,
    z: PathBuf,
    z2: PathBuf,
    config: PathBuf,
}

fn pc(t: &Tmp, copy: bool) -> Pc {
    let (env, mut src, z) = legacy_pc(t);
    copy_only(copy);
    fs::create_dir_all(env.exe_dir.as_ref().unwrap()).unwrap();
    let ro = z.join("PZModStudio_ModMeta.json");
    put(&ro, r#"{"notes":"mine"}"#);
    let mut perm = fs::metadata(&ro).unwrap().permissions();
    perm.set_readonly(true);
    fs::set_permissions(&ro, perm).unwrap();
    let z2 = t.0.join("Zomboid2");
    put(&z2.join("PZModStudio_ModMeta.json"), r#"{"notes":"two"}"#);
    put(&z2.join("PZModStudio_Instances/q/list.json"), "[2]");
    src.zomboid_dirs.push(z2.clone());
    Pc { env, src, z, z2, config: t.0.join("appdata/PZModStudio") }
}

fn all(p: &Pc) -> [BTreeMap<String, String>; 3] {
    [snapshot(&p.config), snapshot(&p.z), snapshot(&p.z2)]
}

fn never() -> bool {
    false
}

fn run<'a>(p: &'a Pc, stop: &'a dyn Fn() -> bool) -> Run<'a> {
    Run { env: &p.env, space: &no_space, tick: &|_, _| {}, stop }
}

fn into_folder(p: &Pc, a: &Path) {
    moving::copy_and_switch(&p.env, &p.src, a, &[], false, false, no_space, &|_, _| {}, &|| false).unwrap();
    moving::tidy(a).unwrap();
}

fn rehome(p: &Pc, a: &Path, b: &Path) {
    let l = folder_layout(a, b);
    relocate_run::run(&run(p, &never), &l, None).unwrap();
    assert_eq!(resolve(&p.env).home.as_deref(), Some(b));
    assert!(relocate_run::tidy(&journal_for(&l)).unwrap().left.is_empty());
    assert!(!a.exists(), "the old Studio folder is gone");
}

fn back(p: &Pc, home: &Path) {
    let l = standard_layout(home, &p.config, p.env.local_dir.as_deref());
    assert!(l.left.is_empty(), "{:?}", l.left);
    relocate_run::run(&run(p, &never), &l, None).unwrap();
    assert_eq!(resolve(&p.env).home, None);
    assert!(answer(&p.env).declined);
    assert!(relocate_run::tidy(&journal_for(&l)).unwrap().left.is_empty());
}

fn round_trip(copy: bool) {
    let t = tmp(if copy { "trip-copy" } else { "trip-rename" });
    let p = pc(&t, copy);
    let before = all(&p);
    let (a, b) = (t.0.join("A"), t.0.join("B"));
    into_folder(&p, &a);
    assert!(!p.z.join("PZModStudio_Instances").exists());
    rehome(&p, &a, &b);
    assert_eq!(fs::read_to_string(zfile_in(Some(&b), &p.z2, "PZModStudio_ModMeta.json")).unwrap(), r#"{"notes":"two"}"#);
    back(&p, &b);
    assert_eq!(all(&p), before);
    assert!(!b.join("zomboid").exists() && !b.join("settings").exists());
}

#[test]
fn standard_to_one_folder_to_another_and_back_keeps_every_file_by_renaming() {
    round_trip(false);
}

#[test]
fn standard_to_one_folder_to_another_and_back_keeps_every_file_by_copying() {
    round_trip(true);
}

#[test]
fn a_move_to_another_folder_cut_short_is_undone() {
    let t = tmp("undo-folder");
    let p = pc(&t, true);
    let (a, b) = (t.0.join("A"), t.0.join("B"));
    into_folder(&p, &a);
    let inside = snapshot(&a);
    let n = Cell::new(0);
    let stop = || {
        n.set(n.get() + 1);
        n.get() > 4
    };
    let l = folder_layout(&a, &b);
    assert!(relocate_run::run(&run(&p, &stop), &l, None).unwrap_err().starts_with("stopped:"));
    assert_eq!(resolve(&p.env).home.as_deref(), Some(a.as_path()));
    relocate_run::cancel(&journal_for(&l)).unwrap();
    assert!(!b.exists(), "the copies are gone");
    assert_eq!(snapshot(&a), inside);
}

#[test]
fn a_finished_move_to_another_folder_is_undone_by_moving_back() {
    let t = tmp("undo-folder-done");
    let p = pc(&t, false);
    let (a, b) = (t.0.join("A"), t.0.join("B"));
    into_folder(&p, &a);
    let inside = snapshot(&a);
    rehome(&p, &a, &b);
    rehome(&p, &b, &a);
    assert_eq!(snapshot(&a), inside);
}

#[test]
fn back_to_standard_cut_short_is_undone_and_finished_is_undone_by_moving_in_again() {
    let t = tmp("undo-standard");
    let p = pc(&t, true);
    let before = all(&p);
    let a = t.0.join("A");
    into_folder(&p, &a);
    let inside = snapshot(&a);
    let n = Cell::new(0);
    let stop = || {
        n.set(n.get() + 1);
        n.get() > 3
    };
    let l = standard_layout(&a, &p.config, None);
    assert!(relocate_run::run(&run(&p, &stop), &l, None).is_err());
    assert_eq!(resolve(&p.env).home.as_deref(), Some(a.as_path()), "the pointer stays until all is verified");
    relocate_run::cancel(&journal_for(&l)).unwrap();
    assert_eq!(snapshot(&a), inside);
    assert!(!p.z.join("PZModStudio_Instances").exists());
    back(&p, &a);
    assert_eq!(all(&p), before);
    into_folder(&p, &a);
    assert_eq!(snapshot(&a), inside);
}

#[test]
fn a_part_whose_zomboid_folder_is_gone_is_left_behind_and_parts_never_cross() {
    let t = tmp("left");
    let p = pc(&t, false);
    let a = t.0.join("A");
    into_folder(&p, &a);
    let gone = t.0.join("Zomboid_old");
    write_folder_record(&a, &gone).unwrap();
    let lost = zfile_in(Some(&a), &gone, "PZModStudio_ModMeta.json");
    put(&lost, r#"{"notes":"lost"}"#);
    let l = standard_layout(&a, &p.config, None);
    let pl = plan(&l, None, &no_space).0;
    assert_eq!(pl.left_behind.len(), 1);
    assert_eq!(pl.left_behind[0].why, "missing");
    relocate_run::run(&run(&p, &never), &l, None).unwrap();
    relocate_run::tidy(&journal_for(&l)).unwrap();
    assert_eq!(fs::read_to_string(&lost).unwrap(), r#"{"notes":"lost"}"#, "never deleted");
    assert_eq!(fs::read_to_string(p.z.join("PZModStudio_ModMeta.json")).unwrap(), r#"{"notes":"mine"}"#);
    assert_eq!(fs::read_to_string(p.z2.join("PZModStudio_ModMeta.json")).unwrap(), r#"{"notes":"two"}"#);
    assert!(!p.z.join("PZModStudio_Instances/q").exists() && p.z2.join("PZModStudio_Instances/q/list.json").is_file());
}

#[test]
fn a_file_with_other_content_in_the_usual_place_stops_the_plan() {
    let t = tmp("occupied");
    let p = pc(&t, true);
    let a = t.0.join("A");
    into_folder(&p, &a);
    put(&p.config.join("paths.json"), r#"{"someone":"else"}"#);
    let pl = plan(&standard_layout(&a, &p.config, None), None, &no_space).0;
    assert!(pl.problem.unwrap().starts_with("occupied:"));
    let full = |_: &Path| Some((1u64, 1u64 << 40));
    fs::remove_file(p.config.join("paths.json")).unwrap();
    let pl = plan(&standard_layout(&a, &p.config, None), None, &full).0;
    assert!(pl.problem.unwrap().starts_with("no_room:"));
}
