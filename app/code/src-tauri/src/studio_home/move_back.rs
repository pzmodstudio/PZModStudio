use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use super::layout::{self, Layout, LeftPart, STANDARD_JOURNAL};
use super::moving::{self, now, read_journal_file, same_volume, transient, write_journal_file, JFile, JRename, Journal, Pairs, PlanItem, StayItem, STOPPED};
use super::{adopt, env, resolve, s, Env, POINTER_FILE};
use crate::jobs;
use crate::snapshots::place::{hash_file, inside, normalized, same_path};
use crate::vfs::StudioPaths;

pub const MARGIN: u64 = 512 * 1024 * 1024;

#[derive(Debug, Clone, Default)]
pub struct Walk {
    pub renames: Vec<(PathBuf, PathBuf, u64, u64)>,
    pub copies: Pairs,
    pub already: Vec<JFile>,
    pub conflicts: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct BackPlan {
    pub kind: String,
    pub from_home: String,
    pub to: String,
    pub items: Vec<PlanItem>,
    pub bytes: u64,
    pub files: u64,
    pub copy_bytes: u64,
    pub same_drive: bool,
    pub drive: String,
    pub free_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub problem: Option<String>,
    pub stays: Vec<StayItem>,
    pub left_behind: Vec<LeftPart>,
    pub conflicts: Vec<String>,
}

fn hot(p: &Path) -> bool {
    transient(p) || p.file_name().is_some_and(|n| n == "logs")
}

fn skip(p: &Path) -> bool {
    let n = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    n.ends_with(".tmp") || n.ends_with(".part") || n == "versions_moving.lock" || n == "PZModStudio_VersionsMoving.lock" || (n == "lock" && p.parent().is_some_and(|d| d.ends_with("versions")))
}

fn files(root: &Path) -> Vec<(PathBuf, u64)> {
    walkdir::WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file() && !skip(e.path()))
        .map(|e| (e.path().to_path_buf(), e.metadata().map(|m| m.len()).unwrap_or(0)))
        .collect()
}

fn has_hot(dir: &Path) -> bool {
    walkdir::WalkDir::new(dir).follow_links(false).into_iter().flatten().any(|e| hot(e.path()) || skip(e.path()))
}

pub fn walk(from: &Path, to: &Path, w: &mut Walk) {
    let Ok(m) = fs::symlink_metadata(from) else { return };
    if crate::platform::is_reparse_point(from) || skip(from) {
        return;
    }
    if m.is_file() {
        if to.exists() {
            let hash = hash_file(from).unwrap_or_default();
            if to.is_file() && !hash.is_empty() && hash_file(to).is_ok_and(|h| h == hash) {
                w.already.push(JFile { from: s(from), to: s(to), hash: hash.clone(), dest_hash: hash, size: m.len() });
            } else {
                w.conflicts.push(s(to));
            }
        } else if !hot(from) && same_volume(from, to) {
            w.renames.push((from.to_path_buf(), to.to_path_buf(), m.len(), 1));
        } else {
            w.copies.push((from.to_path_buf(), to.to_path_buf(), m.len()));
        }
        return;
    }
    if to.exists() && !to.is_dir() {
        w.conflicts.push(s(to));
    } else if to.is_dir() || (same_volume(from, to) && has_hot(from)) {
        for e in fs::read_dir(from).into_iter().flatten().flatten() {
            walk(&e.path(), &to.join(e.file_name()), w);
        }
    } else if same_volume(from, to) {
        let f = files(from);
        w.renames.push((from.to_path_buf(), to.to_path_buf(), f.iter().map(|x| x.1).sum(), f.len() as u64));
    } else {
        for (file, size) in files(from) {
            if let Ok(rel) = file.strip_prefix(from) {
                w.copies.push((file.clone(), to.join(rel), size));
            }
        }
    }
}

fn drive(p: &Path) -> String {
    let probe = p.ancestors().find(|a| a.exists()).unwrap_or(p);
    crate::disk_usage::disk_name(&normalized(probe))
}

pub type Space<'a> = &'a dyn Fn(&Path) -> Option<(u64, u64)>;

pub fn plan(l: &Layout, problem: Option<String>, space: Space) -> (BackPlan, Walk) {
    let mut all = Walk::default();
    let mut items: BTreeMap<(String, Option<String>), PlanItem> = BTreeMap::new();
    let mut need: BTreeMap<String, (u64, PathBuf)> = BTreeMap::new();
    for u in &l.units {
        let mut w = Walk::default();
        walk(&u.from, &u.to, &mut w);
        let bytes: u64 = w.renames.iter().map(|r| r.2).chain(w.copies.iter().map(|c| c.2)).chain(w.already.iter().map(|a| a.size)).sum();
        let count: u64 = w.renames.iter().map(|r| r.3).sum::<u64>() + (w.copies.len() + w.already.len()) as u64;
        for c in &w.copies {
            let e = need.entry(drive(&c.1)).or_insert((0, c.1.clone()));
            e.0 += c.2;
        }
        let key = (u.group.clone(), u.zomboid.as_deref().map(s));
        let item = items.entry(key.clone()).or_insert_with(|| PlanItem { group: key.0.clone(), zomboid: key.1.clone(), from: Vec::new(), to: s(u.to.parent().unwrap_or(&u.to)), bytes: 0, files: 0, later: false });
        item.bytes += bytes;
        item.files += count;
        item.from.push(s(&u.from));
        all.renames.extend(w.renames);
        all.copies.extend(w.copies);
        all.already.extend(w.already);
        all.conflicts.extend(w.conflicts);
    }
    let mut items: Vec<PlanItem> = items.into_values().collect();
    if let Some((from, to)) = &l.webview {
        let (bytes, files) = crate::disk_usage::size_of(from);
        items.push(PlanItem { group: "webview".into(), zomboid: None, from: vec![s(from)], to: s(to), bytes, files, later: true });
    }
    let probe = l.to.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| l.to.clone());
    let main = space(&probe);
    let mut p = BackPlan {
        kind: l.kind.clone(),
        from_home: s(&l.from_home),
        to: s(&l.to),
        bytes: items.iter().map(|i| i.bytes).sum(),
        files: items.iter().map(|i| i.files).sum(),
        items,
        copy_bytes: all.copies.iter().map(|c| c.2).sum(),
        same_drive: drive(&l.from_home).eq_ignore_ascii_case(&drive(&l.to)) && same_volume(&l.from_home, &l.to),
        drive: drive(&l.to),
        free_bytes: main.map(|x| x.0),
        total_bytes: main.map(|x| x.1),
        problem,
        stays: l.stays.clone(),
        left_behind: l.left.clone(),
        conflicts: all.conflicts.clone(),
    };
    if p.problem.is_none() && !p.conflicts.is_empty() {
        p.problem = Some(format!("occupied: {} files are already in the new places with other content, like {}. Move them away first.", p.conflicts.len(), p.conflicts[0]));
    }
    if p.problem.is_none() {
        for (d, (bytes, at)) in &need {
            let probe = at.ancestors().find(|a| a.exists()).map(Path::to_path_buf).unwrap_or_else(|| at.clone());
            if let Some((free, _)) = space(&probe).filter(|x| x.0 < bytes + MARGIN) {
                p.problem = Some(format!("no_room: {} has {} free; {} must be copied there.", d, crate::disk_usage::size_text(free), crate::disk_usage::size_text(*bytes)));
                break;
            }
        }
    }
    (p, all)
}

pub struct Run<'a> {
    pub env: &'a Env,
    pub space: Space<'a>,
    pub tick: &'a dyn Fn(u64, u64),
    pub stop: &'a dyn Fn() -> bool,
}

pub fn journal_for(l: &Layout) -> PathBuf {
    if l.kind == "standard" {
        l.to.join(STANDARD_JOURNAL)
    } else {
        moving::journal_path(&l.to)
    }
}

fn fail(j: &mut Journal, file: &Path, e: String) -> Result<Journal, String> {
    let back = moving::put_back_journal(j);
    write_journal_file(file, j)?;
    Err(match back {
        Err(b) => format!("{} {}", e, b),
        Ok(_) => e,
    })
}

fn sub_files(from: &Path, to: &Path) -> moving::Pairs {
    walkdir::WalkDir::new(from)
        .follow_links(false)
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file())
        .filter_map(|e| e.path().strip_prefix(from).ok().map(|rel| (e.path().to_path_buf(), to.join(rel), e.metadata().map(|m| m.len()).unwrap_or(0))))
        .collect()
}

pub fn run(r: &Run, l: &Layout, problem: Option<String>) -> Result<Journal, String> {
    jobs::note("measuring");
    let file = journal_for(l);
    let (p, w) = plan(l, problem, r.space);
    if let Some(pr) = p.problem {
        return Err(pr);
    }
    let mut j = match read_journal_file(&file) {
        Some(j) if j.phase == "copying" && j.kind == l.kind => j,
        Some(j) if j.phase == "switched" => return Err(format!("busy: A move into {} is still tidying the old places; start the Studio again first.", j.home)),
        _ => Journal { version: 1, kind: l.kind.clone(), home: s(&l.to), from_home: s(&l.from_home), phase: "copying".into(), started_at: now(), ..Default::default() },
    };
    j.roots = l.units.iter().map(|u| s(&u.from)).collect();
    j.dest_roots = l.units.iter().map(|u| s(&u.to)).collect();
    j.parts = l.parts.iter().map(|p| s(p)).collect();
    j.left_behind = l.left.iter().map(|x| x.path.clone()).collect();
    write_journal_file(&file, &j)?;
    jobs::totals(p.bytes, p.files);
    jobs::note("renaming");
    moving::settle(&mut j);
    let mut copies = w.copies;
    for (from, to, bytes, n) in &w.renames {
        if (r.stop)() {
            return fail(&mut j, &file, STOPPED.into());
        }
        j.renames.push(JRename { from: s(from), to: s(to), done: false });
        write_journal_file(&file, &j)?;
        if moving::rename_one(from, to) {
            if let Some(x) = j.renames.last_mut() {
                x.done = true;
            }
            (r.tick)(*bytes, *n);
        } else {
            j.renames.pop();
            copies.extend(sub_files(from, to));
        }
        write_journal_file(&file, &j)?;
    }
    moving::add_pairs(&mut j, &copies);
    j.already = w.already;
    write_journal_file(&file, &j)?;
    jobs::note("copying");
    let save = |x: &Journal| write_journal_file(&file, x);
    for pass in 0..4 {
        match moving::copy_pass(&mut j, &save, r.tick, r.stop, pass == 0) {
            Ok(0) => break,
            Ok(_) => {}
            Err(e) => return fail(&mut j, &file, e),
        }
    }
    jobs::note("switching");
    j.files.retain(|f| Path::new(&f.from).exists());
    let zomboids: Vec<PathBuf> = l.units.iter().filter_map(|u| u.zomboid.clone()).collect();
    for (old, new, dirs) in &l.repoint {
        for d in dirs {
            if zomboids.contains(d) {
                adopt::repoint_zomboid(d, &s(old), &s(new));
            } else {
                adopt::repoint_tree(d, &s(old), &s(new));
            }
        }
    }
    for f in j.files.iter_mut().filter(|f| f.to.to_lowercase().ends_with(".json")) {
        if let Ok(h) = hash_file(Path::new(&f.to)) {
            f.dest_hash = h;
        }
    }
    if let Err(e) = switch(r.env, l) {
        return fail(&mut j, &file, e);
    }
    j.phase = "switched".into();
    j.switched_at = now();
    write_journal_file(&file, &j)?;
    super::reload();
    Ok(j)
}

fn switch(env: &Env, l: &Layout) -> Result<(), String> {
    let mut answer = super::answer(env);
    answer.moving_to.clear();
    if l.kind == "standard" {
        if let Some(f) = env.exe_dir.as_ref().map(|d| d.join(POINTER_FILE)).filter(|f| f.exists()) {
            if fs::remove_file(&f).is_err() {
                fs::write(&f, "{}").map_err(|e| format!("Cannot clear the pointer {}: {}", f.display(), e))?;
            }
        }
        answer.home.clear();
        answer.declined = true;
    } else {
        moving::write_pointer(env, &l.to)?;
        answer.home = s(&l.to);
        answer.declined = false;
    }
    super::write_answer(env, &answer)
}

pub fn cancel(file: &Path) -> Result<u64, String> {
    let Some(mut j) = read_journal_file(file) else { return Ok(0) };
    if j.phase != "copying" {
        return Err("switched: That move already switched; use Undo to move back.".into());
    }
    let back = moving::put_back_journal(&mut j);
    write_journal_file(file, &j)?;
    back?;
    let mut removed = 0;
    for f in &j.files {
        let (from, to) = (Path::new(&f.from), Path::new(&f.to));
        let ours = f.dest_hash.is_empty() || hash_file(to).is_ok_and(|h| h == f.dest_hash);
        if from.is_file() && to.is_file() && ours && moving::remove_file(to) {
            removed += 1;
        }
    }
    for d in &j.dest_roots {
        moving::remove_empty(Path::new(d));
    }
    let _ = fs::remove_file(file);
    if j.kind == "folder" {
        moving::remove_empty(Path::new(&j.home));
    }
    Ok(removed)
}

pub fn tidy(file: &Path) -> Result<moving::Tidied, String> {
    let mut j = read_journal_file(file).ok_or("No move to finish.")?;
    if j.phase != "switched" {
        return Ok(moving::Tidied { removed: 0, left: j.left });
    }
    let out = moving::tidy_journal(&mut j);
    write_journal_file(file, &j)?;
    Ok(out)
}

#[derive(Debug, Clone, Serialize)]
pub struct BackStatus {
    pub kind: String,
    pub phase: String,
    pub from_home: String,
    pub to: String,
    pub left: Vec<String>,
    pub left_behind: Vec<String>,
}

fn standard_file() -> Option<PathBuf> {
    super::legacy_config_dir().map(|c| c.join(STANDARD_JOURNAL))
}

fn running(paths: &StudioPaths) -> (bool, bool) {
    let srv = crate::server_manager::get_dedicated_server_status(paths.user_zomboid_dir.clone()).is_ok_and(|s| s.is_running);
    (crate::sandbox::find_running_pz_pid().is_some(), srv)
}

fn journal_at(target: &Path) -> Option<(PathBuf, Journal)> {
    [moving::journal_path(target), target.join(STANDARD_JOURNAL)].into_iter().find_map(|f| read_journal_file(&f).filter(|j| !j.kind.is_empty()).map(|j| (f, j)))
}

fn current() -> Option<(PathBuf, Journal)> {
    let e = env();
    let moving_to = super::answer(&e).moving_to;
    if let Some(found) = Some(moving_to).filter(|m| !m.is_empty()).and_then(|m| journal_at(Path::new(&m))).filter(|(_, j)| j.phase == "copying") {
        return Some(found);
    }
    match resolve(&e).home {
        Some(h) => journal_at(&h).filter(|(_, j)| j.kind == "folder"),
        None => standard_file().and_then(|f| read_journal_file(&f).map(|j| (f, j))),
    }
}

pub fn status() -> Option<BackStatus> {
    current().map(|(_, j)| BackStatus { kind: j.kind, phase: j.phase, from_home: j.from_home, to: j.home, left: j.left, left_behind: j.left_behind })
}

fn check(paths: &StudioPaths, home: &Path, target: &Path) -> Option<String> {
    let (game, server) = running(paths);
    if let Err(e) = moving::check(target, &super::app::forbidden(paths), game, server) {
        return Some(e);
    }
    if same_path(home, target) {
        return Some("same: The Studio already uses that folder.".into());
    }
    if inside(target, home) || inside(home, target) {
        return Some(format!("bad_folder: {} is inside the Studio folder, or holds it; choose a folder of its own.", target.display()));
    }
    let busy = |d: &str| std::fs::read_dir(target.join(d)).is_ok_and(|mut it| it.next().is_some());
    (busy("settings") || busy("zomboid")).then(|| format!("not_empty: {} already holds another Studio folder; choose an empty or new folder.", target.display()))
}

fn folder(paths: &StudioPaths, target: &Path) -> Result<(Layout, Option<String>), String> {
    let home = resolve(&env()).home.ok_or("standard: The Studio keeps its things in the usual places; there is no Studio folder to move.")?;
    let problem = check(paths, &home, target);
    Ok((layout::folder_layout(&home, target), problem))
}

fn standard(paths: &StudioPaths) -> Result<(Layout, Option<String>), String> {
    let e = env();
    let home = resolve(&e).home.ok_or("standard: The Studio already keeps its things in the usual places.")?;
    let config = super::legacy_config_dir().ok_or("No configuration folder.")?;
    let (game, server) = running(paths);
    let problem = moving::check(&config, &[], game, server).err();
    Ok((layout::standard_layout(&home, &config, e.local_dir.as_deref()), problem))
}

fn as_plan(r: Result<(Layout, Option<String>), String>) -> BackPlan {
    match r {
        Ok((l, problem)) => plan(&l, problem, &crate::save_backup::disk_space).0,
        Err(e) => BackPlan { problem: Some(e), ..Default::default() },
    }
}

pub fn plan_folder(paths: &StudioPaths, chosen: &str) -> BackPlan {
    as_plan(folder(paths, &moving::target_for(Path::new(chosen.trim()))))
}

pub fn plan_standard(paths: &StudioPaths) -> BackPlan {
    as_plan(standard(paths))
}

fn execute(kind: &str, l: Layout, problem: Option<String>) -> Result<Journal, String> {
    if let Some(p) = problem {
        return Err(p);
    }
    let e = env();
    let mut answer = super::answer(&e);
    answer.moving_to = s(&l.to);
    super::write_answer(&e, &answer)?;
    let spec = crate::jobs::Spec::new(kind, &s(&l.to)).from_to(&l.from_home, &l.to).cancellable("studio_home");
    let out = crate::jobs::run(spec, |job| {
        let tick = |b: u64, f: u64| job.add(b, f);
        let stop = || job.cancelled();
        run(&Run { env: &e, space: &crate::save_backup::disk_space, tick: &tick, stop: &stop }, &l, None)
    });
    if out.is_err() && !journal_for(&l).is_file() {
        let mut a = super::answer(&e);
        a.moving_to.clear();
        super::write_answer(&e, &a)?;
    }
    let j = out?;
    super::app::mark_switched();
    crate::diagnostics::log("INFO", &format!("Studio folder: {} -> {} ({}), {} files copied, {} renamed, {} parts left behind", j.from_home, j.home, j.kind, j.files.len(), j.renames.len(), j.left_behind.len()));
    Ok(j)
}

pub fn move_folder(paths: &StudioPaths, chosen: &str) -> Result<Journal, String> {
    let (l, problem) = folder(paths, &moving::target_for(Path::new(chosen.trim())))?;
    execute("studio_home", l, problem)
}

pub fn to_standard(paths: &StudioPaths) -> Result<Journal, String> {
    let (l, problem) = standard(paths)?;
    execute("studio_home_standard", l, problem)
}

pub fn undo(paths: &StudioPaths) -> Result<String, String> {
    let (file, j) = current().ok_or("nothing: There is nothing to undo.")?;
    if j.phase == "copying" {
        cancel(&file)?;
        let e = env();
        let mut a = super::answer(&e);
        a.moving_to.clear();
        super::write_answer(&e, &a)?;
        return Ok("cancelled".into());
    }
    if j.phase != "done" {
        return Err("busy: Start the Studio again first; it is still tidying the old places.".into());
    }
    if j.kind == "folder" {
        let (l, problem) = folder(paths, Path::new(&j.from_home))?;
        execute("studio_home", l, problem)?;
    } else {
        super::app::move_now(paths, &j.from_home)?;
        let _ = std::fs::remove_file(&file);
    }
    Ok("moved_back".into())
}

pub fn at_start() {
    let e = env();
    if resolve(&e).home.is_some() {
        return;
    }
    let Some(file) = standard_file() else { return };
    let Some(j) = read_journal_file(&file).filter(|j| j.phase == "switched") else { return };
    let old = super::webview_dir_in(Path::new(&j.from_home)).join("EBWebView");
    if let Some(dest) = e.local_dir.map(|d| d.join("EBWebView")).filter(|d| !d.exists() && old.is_dir()) {
        let _ = std::fs::create_dir_all(dest.parent().unwrap_or(&dest));
        if !moving::copy_webview(&old, &dest) {
            crate::diagnostics::log("WARN", "Studio folder: the window's data could not be put back yet; tried again next start");
            return;
        }
    }
    std::thread::spawn(move || match tidy(&file) {
        Ok(t) => crate::diagnostics::log("INFO", &format!("Studio folder: back in the usual places; {} old copies removed, {} left where they were", t.removed, t.left.len())),
        Err(err) => crate::diagnostics::log("WARN", &format!("Studio folder: the old places could not be tidied: {}", err)),
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio_home::layout::{folder_layout, standard_layout};
    use crate::studio_home::moving::Sources;
    use crate::studio_home::tests::{legacy_pc, no_space, put, tmp, Tmp};
    use crate::studio_home::{answer, write_folder_record, zfile_in, FALLBACK_FILE, FOLDER_RECORD};
    use std::cell::Cell;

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
        moving::copy_only(copy);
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
        super::run(&run(p, &never), &l, None).unwrap();
        assert_eq!(resolve(&p.env).home.as_deref(), Some(b));
        assert!(tidy(&journal_for(&l)).unwrap().left.is_empty());
        assert!(!a.exists(), "the old Studio folder is gone");
    }

    fn back(p: &Pc, home: &Path) {
        let l = standard_layout(home, &p.config, p.env.local_dir.as_deref());
        assert!(l.left.is_empty(), "{:?}", l.left);
        super::run(&run(p, &never), &l, None).unwrap();
        assert_eq!(resolve(&p.env).home, None);
        assert!(answer(&p.env).declined);
        assert!(tidy(&journal_for(&l)).unwrap().left.is_empty());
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
        assert!(super::run(&run(&p, &stop), &l, None).unwrap_err().starts_with("stopped:"));
        assert_eq!(resolve(&p.env).home.as_deref(), Some(a.as_path()));
        cancel(&journal_for(&l)).unwrap();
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
        assert!(super::run(&run(&p, &stop), &l, None).is_err());
        assert_eq!(resolve(&p.env).home.as_deref(), Some(a.as_path()), "the pointer stays until all is verified");
        cancel(&journal_for(&l)).unwrap();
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
        super::run(&run(&p, &never), &l, None).unwrap();
        tidy(&journal_for(&l)).unwrap();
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
}
