use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

pub mod app;
pub mod commands;
pub mod tree;

use crate::platform::is_reparse_point;
use tree::{copy_verified, link_target, make_link, measure, remove_link, remove_tree, Copy, Link};

pub const JOURNAL: &str = "zomboid-bridge.json";
pub(super) const PARTIAL: &str = ".pzms-partial";
pub(super) const OLD: &str = ".pzms-old";
pub(super) const MARGIN: u64 = 256 * 1024 * 1024;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Journal {
    pub from: String,
    pub to: String,
    pub phase: String,
    pub copy: bool,
    pub back: bool,
    pub started_at: u64,
}

pub struct Ctx<'a> {
    pub journal: PathBuf,
    pub game_running: bool,
    pub space: &'a dyn Fn(&Path) -> Option<(u64, u64)>,
    pub tick: &'a dyn Fn(u64, u64),
    pub stop: &'a dyn Fn() -> bool,
    pub force_copy: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Plan {
    pub from: String,
    pub to: String,
    pub bytes: u64,
    pub files: u64,
    pub links: Vec<Link>,
    pub same_drive: bool,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub problem: Option<String>,
}

pub(super) fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

pub(super) fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn with_suffix(p: &Path, suffix: &str) -> PathBuf {
    let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    p.with_file_name(format!("{}{}", name, suffix))
}

pub(super) fn existing(p: &Path) -> PathBuf {
    p.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| p.to_path_buf())
}

pub(super) fn drive_of(p: &Path) -> String {
    crate::disk_usage::disk_name(&crate::snapshots::place::normalized(&existing(p)))
}

pub fn same_drive(a: &Path, b: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        fs::metadata(existing(a)).ok().zip(fs::metadata(existing(b)).ok()).is_some_and(|(x, y)| x.dev() == y.dev())
    }
    #[cfg(not(unix))]
    {
        drive_of(a).eq_ignore_ascii_case(&drive_of(b))
    }
}

pub fn target_in(base: &Path, studio_home: Option<&Path>, from: &Path) -> PathBuf {
    let name = from.file_name().map(|n| n.to_os_string()).unwrap_or_else(|| "Zomboid".into());
    if studio_home.is_some_and(|h| crate::snapshots::place::same_path(h, base)) {
        base.join("game").join(name)
    } else {
        base.join(name)
    }
}

pub fn read_journal(file: &Path) -> Option<Journal> {
    serde_json::from_str(&fs::read_to_string(file).ok()?).ok()
}

pub(super) fn write_journal(file: &Path, j: &Journal) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    let text = serde_json::to_string_pretty(j).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(file, text).map_err(|e| format!("Cannot write {}: {}", file.display(), e))
}

pub(super) fn forget(file: &Path) {
    let _ = fs::remove_file(file);
}

fn overlap(a: &Path, b: &Path) -> bool {
    use crate::snapshots::place::inside;
    inside(a, b) || inside(b, a)
}

fn problem(ctx: &Ctx, from: &Path, to: &Path, bytes: u64, copy: bool) -> Option<String> {
    if ctx.game_running {
        return Some("game_running: The game is open. Close it first.".into());
    }
    if read_journal(&ctx.journal).is_some_and(|j| j.phase != "done") {
        return Some("unfinished: A move of the game's folder is not finished. Finish it or undo it first.".into());
    }
    if is_reparse_point(from) {
        let target = link_target(from).map(|t| s(&t)).unwrap_or_default();
        return Some(format!("bridged: The game's folder is already a bridge to {}.", target));
    }
    if !from.is_dir() {
        return Some(format!("missing: The game's folder {} is not there.", from.display()));
    }
    if fs::symlink_metadata(to).is_ok() || fs::symlink_metadata(with_suffix(to, PARTIAL)).is_ok() {
        return Some(format!("exists: There is already a folder at {}. Studio never mixes two game folders: choose another place, or move that folder away first.", to.display()));
    }
    if overlap(from, to) {
        return Some("inside: The new place cannot be inside the game's folder, or the other way round.".into());
    }
    let free = (ctx.space)(&existing(to)).map(|x| x.0);
    if copy && free.is_some_and(|f| f < bytes + MARGIN) {
        return Some(format!("space: {} has {} free; the game's folder needs {}.", drive_of(to), crate::disk_usage::size_text(free.unwrap_or(0)), crate::disk_usage::size_text(bytes + MARGIN)));
    }
    None
}

pub fn plan(ctx: &Ctx, from: &Path, to: &Path) -> Plan {
    let size = if is_reparse_point(from) { tree::Size::default() } else { tree::measure(from) };
    let same = !ctx.force_copy && same_drive(from, to);
    Plan {
        from: s(from),
        to: s(to),
        bytes: size.bytes,
        files: size.files,
        links: size.links,
        same_drive: same,
        drive: drive_of(to),
        free_bytes: (ctx.space)(&existing(to)).map(|x| x.0),
        problem: problem(ctx, from, to, size.bytes, !same),
    }
}

fn mkparent(p: &Path) -> Result<(), String> {
    match p.parent() {
        Some(d) => fs::create_dir_all(d).map_err(|e| format!("Cannot create {}: {}", d.display(), e)),
        None => Ok(()),
    }
}

pub(super) fn rename(a: &Path, b: &Path) -> Result<(), String> {
    fs::rename(a, b).map_err(|e| format!("in_use: Cannot move {} to {} ({}). Close what uses it (the game, a file window, an editor) and try again.", a.display(), b.display(), e))
}

pub fn move_now(ctx: &Ctx, from: &Path, to: &Path) -> Result<Journal, String> {
    let p = plan(ctx, from, to);
    if let Some(problem) = p.problem {
        return Err(problem);
    }
    let mut j = Journal { from: s(from), to: s(to), phase: "copying".into(), copy: !p.same_drive, back: false, started_at: now() };
    write_journal(&ctx.journal, &j)?;
    mkparent(to)?;
    if !j.copy {
        if let Err(e) = rename(from, to) {
            forget(&ctx.journal);
            return Err(e);
        }
        if let Err(e) = make_link(from, to) {
            let _ = fs::rename(to, from);
            forget(&ctx.journal);
            return Err(e);
        }
        j.phase = "done".into();
        write_journal(&ctx.journal, &j)?;
        return Ok(j);
    }
    copy_into(ctx, &mut j, from, to)?;
    finish(ctx)
}

fn copy_into(ctx: &Ctx, j: &mut Journal, from: &Path, to: &Path) -> Result<(), String> {
    let partial = with_suffix(to, PARTIAL);
    let c = Copy { from_root: from, to_root: &partial, link_root: to, tick: ctx.tick, stop: ctx.stop };
    if let Err(e) = copy_verified(&c) {
        let _ = remove_tree(&partial);
        if j.back {
            j.phase = "done".into();
            j.back = false;
            std::mem::swap(&mut j.from, &mut j.to);
            write_journal(&ctx.journal, j)?;
        } else {
            forget(&ctx.journal);
        }
        return Err(e);
    }
    if !j.back {
        rename(&partial, to)?;
    }
    j.phase = "copied".into();
    write_journal(&ctx.journal, j)
}

pub fn finish(ctx: &Ctx) -> Result<Journal, String> {
    let mut j = read_journal(&ctx.journal).ok_or("nothing: There is no move to finish.")?;
    let (from, to) = (PathBuf::from(&j.from), PathBuf::from(&j.to));
    if j.phase == "copying" {
        return Err("unfinished: The copy was cut short. Choose Undo; the game's folder was not touched.".into());
    }
    if j.phase == "copied" {
        if j.back {
            let partial = with_suffix(&to, PARTIAL);
            remove_link(&to)?;
            if let Err(e) = rename(&partial, &to) {
                let _ = make_link(&to, &from);
                return Err(e);
            }
        } else {
            let old = with_suffix(&from, OLD);
            let aside = fs::symlink_metadata(&from).is_err() && old.is_dir();
            if !aside {
                rename(&from, &old).map_err(|e| format!("{} The copy is ready at {}; choose Finish again, or Undo.", e, to.display()))?;
            }
            if let Err(e) = make_link(&from, &to) {
                let _ = fs::rename(&old, &from);
                return Err(e);
            }
        }
        j.phase = "linked".into();
        write_journal(&ctx.journal, &j)?;
    }
    if j.phase == "linked" {
        let leftover = if j.back { from.clone() } else { with_suffix(&from, OLD) };
        remove_tree(&leftover).map_err(|e| format!("leftover: The game already uses its folder; the old copy at {} could not be removed yet ({}). Choose Finish later.", leftover.display(), e))?;
        if j.back {
            forget(&ctx.journal);
            j.phase = "undone".into();
            return Ok(j);
        }
        j.phase = "done".into();
        write_journal(&ctx.journal, &j)?;
    }
    Ok(j)
}

pub fn undo(ctx: &Ctx) -> Result<Journal, String> {
    let mut j = read_journal(&ctx.journal).ok_or("nothing: There is no move to undo.")?;
    if ctx.game_running {
        return Err("game_running: The game is open. Close it first.".into());
    }
    let (from, to) = (PathBuf::from(&j.from), PathBuf::from(&j.to));
    if j.back && j.phase == "copying" {
        remove_tree(&with_suffix(&to, PARTIAL))?;
        let forward = Journal { from: j.to.clone(), to: j.from.clone(), phase: "done".into(), back: false, ..j };
        write_journal(&ctx.journal, &forward)?;
        return Ok(forward);
    }
    if j.back {
        return finish(ctx);
    }
    match j.phase.as_str() {
        "copying" | "copied" => {
            remove_tree(&with_suffix(&to, PARTIAL))?;
            if j.phase == "copied" && from.is_dir() && !is_reparse_point(&from) {
                remove_tree(&to)?;
            }
        }
        "linked" => {
            remove_link(&from)?;
            rename(&with_suffix(&from, OLD), &from)?;
            remove_tree(&to)?;
        }
        _ => return undo_done(ctx, &mut j, &from, &to),
    }
    forget(&ctx.journal);
    j.phase = "undone".into();
    Ok(j)
}

fn undo_done(ctx: &Ctx, j: &mut Journal, from: &Path, to: &Path) -> Result<Journal, String> {
    if !link_target(from).is_some_and(|t| crate::snapshots::place::same_path(&t, to)) {
        return Err(format!("changed: {} is no longer a bridge to {}. Nothing was changed.", from.display(), to.display()));
    }
    if fs::symlink_metadata(with_suffix(from, PARTIAL)).is_ok() || fs::symlink_metadata(with_suffix(from, OLD)).is_ok() {
        return Err(format!("exists: Something is left beside {}. Move it away first.", from.display()));
    }
    let size = tree::measure(to);
    if j.copy && (ctx.space)(&existing(from)).is_some_and(|x| x.0 < size.bytes + MARGIN) {
        return Err(format!("space: {} has no room to bring the game's folder back.", drive_of(from)));
    }
    let mut back = Journal { from: s(to), to: s(from), phase: "copying".into(), copy: j.copy, back: true, started_at: now() };
    write_journal(&ctx.journal, &back)?;
    if !back.copy {
        remove_link(from)?;
        if let Err(e) = rename(to, from) {
            let _ = make_link(from, to);
            write_journal(&ctx.journal, j)?;
            return Err(e);
        }
        forget(&ctx.journal);
        back.phase = "undone".into();
        return Ok(back);
    }
    copy_into(ctx, &mut back, to, from)?;
    finish(ctx)
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct BackPlan {
    pub place: String,
    pub data: String,
    pub bytes: u64,
    pub files: u64,
    pub links: Vec<Link>,
    pub same_drive: bool,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub problem: Option<String>,
}

pub fn bridge_of(ctx: &Ctx, zomboid: &Path) -> Option<(PathBuf, PathBuf)> {
    match read_journal(&ctx.journal) {
        Some(j) if j.phase == "done" && !j.back => Some((PathBuf::from(j.from), PathBuf::from(j.to))),
        _ => link_target(zomboid).map(|t| (zomboid.to_path_buf(), t)),
    }
}

fn back_problem(ctx: &Ctx, place: &Path, data: &Path, bytes: u64, copy: bool) -> Option<String> {
    if ctx.game_running {
        return Some("game_running: The game is open. Close it first.".into());
    }
    if read_journal(&ctx.journal).is_some_and(|j| j.phase != "done") {
        return Some("unfinished: A move of the game's folder is not finished. Finish it or undo it first.".into());
    }
    if !is_reparse_point(place) {
        return Some(format!("changed: {} is not a bridge any more. Nothing to do.", place.display()));
    }
    if !link_target(place).is_some_and(|t| crate::snapshots::place::same_path(&t, data)) {
        return Some(format!("changed: {} no longer leads to {}. Nothing was changed.", place.display(), data.display()));
    }
    if !data.is_dir() {
        return Some(format!("missing: The folder the bridge leads to ({}) is not there.", data.display()));
    }
    if fs::symlink_metadata(with_suffix(place, PARTIAL)).is_ok() || fs::symlink_metadata(with_suffix(place, OLD)).is_ok() {
        return Some(format!("exists: Something is left beside {}. Move it away first.", place.display()));
    }
    let free = (ctx.space)(&existing(place)).map(|x| x.0);
    if copy && free.is_some_and(|f| f < bytes + MARGIN) {
        return Some(format!("space: {} has {} free; the game's folder needs {}.", drive_of(place), crate::disk_usage::size_text(free.unwrap_or(0)), crate::disk_usage::size_text(bytes + MARGIN)));
    }
    None
}

pub fn back_plan(ctx: &Ctx, zomboid: &Path) -> BackPlan {
    let Some((place, data)) = bridge_of(ctx, zomboid) else {
        return BackPlan { place: s(zomboid), problem: Some("no_bridge: The game's folder is where the game made it. Nothing to do.".into()), ..Default::default() };
    };
    let size = if data.is_dir() { measure(&data) } else { Default::default() };
    let same = !ctx.force_copy && same_drive(&place, &data);
    BackPlan {
        place: s(&place),
        data: s(&data),
        bytes: size.bytes,
        files: size.files,
        links: size.links,
        same_drive: same,
        drive: drive_of(&place),
        free_bytes: (ctx.space)(&existing(&place)).map(|x| x.0),
        problem: back_problem(ctx, &place, &data, size.bytes, !same),
    }
}

pub fn bring_back(ctx: &Ctx, zomboid: &Path) -> Result<Journal, String> {
    let p = back_plan(ctx, zomboid);
    if let Some(problem) = p.problem {
        return Err(problem);
    }
    let j = Journal { from: p.place, to: p.data, phase: "done".into(), copy: !p.same_drive, back: false, started_at: read_journal(&ctx.journal).map(|j| j.started_at).unwrap_or_else(now) };
    write_journal(&ctx.journal, &j)?;
    undo(ctx)
}

#[cfg(test)]
mod tests {
    use super::tree::{link_target, remove_tree};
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
        assert!(is_reparse_point(&pc.from), "the old place is a bridge");
        assert!(same(&link_target(&pc.from).unwrap(), &pc.to));
        assert_eq!(fs::read_to_string(pc.from.join("Saves/Sandbox/world/map_1.bin")).unwrap(), "save");
        assert_eq!(fs::read_to_string(pc.to.join("mods/Tool/.git/objects/ab/cdef")).unwrap(), "blob");
        assert!(is_reparse_point(&pc.to.join("mods/MyMod")), "a linked mod stays a link");
        assert!(same(&link_target(&pc.to.join("mods/MyMod")).unwrap(), &pc.repo));
        assert!(same(&link_target(&pc.to.join("mods/Inner")).unwrap(), &pc.to.join("Workshop/Inner")));
        assert_eq!(fs::read_to_string(pc.repo.join("mod.info")).unwrap(), "name=MyMod");
    }

    pub(super) fn back_home(pc: &Pc, t: &Tmp) {
        assert!(pc.from.is_dir() && !is_reparse_point(&pc.from));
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
        assert!(is_reparse_point(&pc.from) && same(&link_target(&pc.from).unwrap(), &pc.to));
        assert!(same(&link_target(&pc.to.join("mods/MyMod")).unwrap(), &pc.repo));
        undo(&c).unwrap();
        assert!(pc.from.is_dir() && !is_reparse_point(&pc.from) && !pc.to.exists());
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
        assert!(!is_reparse_point(&pc.from));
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
        assert!(pc.from.is_dir() && !is_reparse_point(&pc.from));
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
        let _home = crate::zomboid_folder::empty_test_home();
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
        assert!(!partial.exists() && pc.from.is_dir() && !is_reparse_point(&pc.from));
        assert!(read_journal(&c.journal).is_none());
    }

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
        assert!(pc.from.is_dir() && !is_reparse_point(&pc.from) && !pc.to.exists());
        assert!(is_reparse_point(&pc.from.join("mods/MyMod")), "a linked mod stays a link");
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
        assert!(is_reparse_point(&pc.from), "nothing changed");
    }

    #[test]
    fn after_coming_back_the_studio_part_follows_its_folder_not_a_sibling() {
        let _home = crate::zomboid_folder::empty_test_home();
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
}
