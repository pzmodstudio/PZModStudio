use std::fs;
use std::path::{Path, PathBuf};

use super::layout::{Layout, STANDARD_JOURNAL};
use super::moving::{self, now, read_journal_file, write_journal_file, Journal, STOPPED};
use super::relocate::{plan, Space};
use super::renaming::{self, JRename};
use super::{copying, repoint, Env, POINTER_FILE};
use crate::jobs;
use crate::snapshots::place::hash_file;

pub struct Run<'a> {
    pub env: &'a Env,
    pub space: Space<'a>,
    pub tick: &'a dyn Fn(u64, u64),
    pub stop: &'a dyn Fn() -> bool,
}

fn s(p: &Path) -> String {
    p.to_string_lossy().to_string()
}

pub fn journal_for(l: &Layout) -> PathBuf {
    if l.kind == "standard" {
        l.to.join(STANDARD_JOURNAL)
    } else {
        moving::journal_path(&l.to)
    }
}

fn fail(j: &mut Journal, file: &Path, e: String) -> Result<Journal, String> {
    let back = renaming::put_back_journal(j);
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
    renaming::settle(&mut j);
    let mut copies = w.copies;
    for (from, to, bytes, n) in &w.renames {
        if (r.stop)() {
            return fail(&mut j, &file, STOPPED.into());
        }
        j.renames.push(JRename { from: s(from), to: s(to), done: false });
        write_journal_file(&file, &j)?;
        if renaming::rename_one(from, to) {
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
    copying::add_pairs(&mut j, &copies);
    j.already = w.already;
    write_journal_file(&file, &j)?;
    jobs::note("copying");
    let save = |x: &Journal| write_journal_file(&file, x);
    for pass in 0..4 {
        match copying::copy_pass(&mut j, &save, r.tick, r.stop, pass == 0) {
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
                repoint::repoint_zomboid(d, &s(old), &s(new));
            } else {
                repoint::repoint_tree(d, &s(old), &s(new));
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
    let back = renaming::put_back_journal(&mut j);
    write_journal_file(file, &j)?;
    back?;
    let mut removed = 0;
    for f in &j.files {
        let (from, to) = (Path::new(&f.from), Path::new(&f.to));
        let ours = f.dest_hash.is_empty() || hash_file(to).is_ok_and(|h| h == f.dest_hash);
        if from.is_file() && to.is_file() && ours && copying::remove_file(to) {
            removed += 1;
        }
    }
    for d in &j.dest_roots {
        copying::remove_empty(Path::new(d));
    }
    let _ = fs::remove_file(file);
    if j.kind == "folder" {
        copying::remove_empty(Path::new(&j.home));
    }
    Ok(removed)
}

pub fn tidy(file: &Path) -> Result<moving::Tidied, String> {
    let mut j = read_journal_file(file).ok_or("No move to finish.")?;
    if j.phase != "switched" {
        return Ok(moving::Tidied { removed: 0, left: j.left });
    }
    let out = copying::tidy_journal(&mut j);
    write_journal_file(file, &j)?;
    Ok(out)
}
