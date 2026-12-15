use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

use super::tree::{is_link, link_target, measure, Link};
use super::{drive_of, existing, now, read_journal, s, same_drive, steps, with_suffix, write_journal, Ctx, Journal, MARGIN, OLD, PARTIAL};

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

fn problem(ctx: &Ctx, place: &Path, data: &Path, bytes: u64, copy: bool) -> Option<String> {
    if ctx.game_running {
        return Some("game_running: The game is open. Close it first.".into());
    }
    if read_journal(&ctx.journal).is_some_and(|j| j.phase != "done") {
        return Some("unfinished: A move of the game's folder is not finished. Finish it or undo it first.".into());
    }
    if !is_link(place) {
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
        return Some(format!("space: {} has {} MB free; the game's folder needs {} MB.", drive_of(place), free.unwrap_or(0) >> 20, (bytes + MARGIN) >> 20));
    }
    None
}

pub fn plan(ctx: &Ctx, zomboid: &Path) -> BackPlan {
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
        problem: problem(ctx, &place, &data, size.bytes, !same),
    }
}

pub fn bring_back(ctx: &Ctx, zomboid: &Path) -> Result<Journal, String> {
    let p = plan(ctx, zomboid);
    if let Some(problem) = p.problem {
        return Err(problem);
    }
    let j = Journal { from: p.place, to: p.data, phase: "done".into(), copy: !p.same_drive, back: false, started_at: read_journal(&ctx.journal).map(|j| j.started_at).unwrap_or_else(now) };
    write_journal(&ctx.journal, &j)?;
    steps::undo(ctx)
}
