use std::fs;
use std::path::{Path, PathBuf};

use super::tree::{copy_verified, is_link, link_target, make_link, remove_link, remove_tree, Copy};
use super::{drive_of, existing, forget, now, read_journal, rename, s, with_suffix, write_journal, Ctx, Journal, MARGIN, OLD, PARTIAL};

pub(super) fn copy_into(ctx: &Ctx, j: &mut Journal, from: &Path, to: &Path) -> Result<(), String> {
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
            if j.phase == "copied" && from.is_dir() && !is_link(&from) {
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
    let size = super::tree::measure(to);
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
