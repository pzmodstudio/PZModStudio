//! Removing a place of the Studio's copies: to the Recycle Bin, or the Studio's bin when the
//! Recycle Bin cannot take it. Refused, with the reason, while something uses it. Never deleted
//! for good.

use super::{bin, list_with, parts_of, CopyPlace, Ctx};
use std::path::{Path, PathBuf};

/// Why this place cannot go now; None when it can.
pub fn refusal(p: &CopyPlace, to: &str) -> Option<String> {
    if p.kind == "studio_bin" {
        return Some("in_bin: It is in the Studio's bin already: delete it there by hand, or put it back.".into());
    }
    if let Some(why) = &p.in_use {
        let who = p.in_use_detail.as_deref().map(|d| format!(" ({})", d)).unwrap_or_default();
        return Some(format!("in_use:{}: {} is in use{}: it stays.", why, p.path, who));
    }
    if to == "recycle" {
        if let Some(why) = &p.recycle_refused {
            return Some(format!("bin_refused:{}: The Recycle Bin cannot take {}: Windows would delete it for good. Move it to the Studio's bin instead.", why, p.path));
        }
    } else if to != "studio_bin" {
        return Some(format!("bad_target: {} is not a place to move it to.", to));
    }
    None
}

/// Links (a mod in development) inside a folder's `mods`: taken out first, never followed.
fn unlink_mod_links(dir: &Path) -> Result<(), String> {
    for entry in std::fs::read_dir(dir.join("mods")).into_iter().flatten().flatten() {
        let p = entry.path();
        if crate::server_manager::mp_test::is_link(&p) {
            std::fs::remove_dir(&p).or_else(|_| std::fs::remove_file(&p)).map_err(|e| format!("Could not unlink {}: {}", p.display(), e))?;
        }
    }
    Ok(())
}

/// Removes the place `key` (`to`: recycle / studio_bin). Returns what went.
pub fn remove_with(ctx: &Ctx, key: &str, to: &str) -> Result<CopyPlace, String> {
    let kind = key.split(':').next().unwrap_or_default().to_string();
    let p = list_with(ctx, Some(&[kind])).into_iter().find(|p| p.key == key).ok_or("not_found: That copy is not there any more.")?;
    if let Some(why) = refusal(&p, to) {
        return Err(why);
    }
    let parts: Vec<PathBuf> = parts_of(ctx, &p);
    if parts.is_empty() {
        return Err("not_found: Nothing of it is on disk.".into());
    }
    // A keep round must not write into the store while it goes.
    let _lock = if p.kind == "versions" { Some(crate::snapshots::store::Store::at(&ctx.zomboid).lock(0).map_err(|_| "in_use:copy_running: The Studio is keeping versions right now: try again in a minute.".to_string())?) } else { None };
    if to == "recycle" {
        if p.kind == "prerelease" || p.kind == "second" {
            unlink_mod_links(&parts[0])?;
        }
        recycle(&parts)?;
    } else {
        bin::move_in(&ctx.zomboid, &p.kind, &p.label, &parts)?;
    }
    after(ctx, &p, to);
    Ok(p)
}

/// One folder straight to the Recycle Bin; several parts, or a file, gathered in one folder
/// beside them first (one trip to the bin), and put back if the bin refuses.
fn recycle(parts: &[PathBuf]) -> Result<(), String> {
    if let [one] = parts {
        if one.is_dir() {
            return crate::disk_usage::to_recycle_bin(one);
        }
    }
    let parent = parts[0].parent().ok_or("No folder above it.")?;
    let stage = parent.join(format!("PZModStudio_Recycle-{}", std::process::id()));
    std::fs::create_dir_all(&stage).map_err(|e| e.to_string())?;
    let mut moved: Vec<(&PathBuf, PathBuf)> = Vec::new();
    let undo = |moved: &[(&PathBuf, PathBuf)]| {
        for (from, to) in moved.iter().rev() {
            let _ = std::fs::rename(to, from);
        }
        let _ = std::fs::remove_dir(&stage);
    };
    for part in parts {
        let to = stage.join(part.file_name().unwrap_or_default());
        if let Err(e) = std::fs::rename(part, &to) {
            undo(&moved);
            return Err(format!("Could not gather {} for the Recycle Bin: {}", part.display(), e));
        }
        moved.push((part, to));
    }
    crate::disk_usage::to_recycle_bin(&stage).inspect_err(|_| undo(&moved))
}

/// What the Studio keeps of a place that went.
fn after(ctx: &Ctx, p: &CopyPlace, to: &str) {
    match p.kind.as_str() {
        "frozen" => {
            let mut cfg = crate::game_builds::load_config();
            cfg.frozen.retain(|d| !d.eq_ignore_ascii_case(&p.path));
            let _ = crate::game_builds::save_config(&cfg);
        }
        // Kept in the Studio's bin, its record stays for "Put back".
        "compat" if to == "recycle" => {
            let _ = crate::origins::forget(&ctx.zomboid, p.key.trim_start_matches("compat:"));
        }
        _ => {}
    }
}

/// Puts a bin entry back; a frozen build is listed again.
pub fn put_back(zomboid: &Path, key: &str) -> Result<(), String> {
    let e = bin::put_back(zomboid, key.trim_start_matches("bin:"))?;
    if e.kind == "frozen" {
        if let Some((_, original)) = e.parts.first() {
            let mut cfg = crate::game_builds::load_config();
            if !cfg.frozen.iter().any(|d| d.eq_ignore_ascii_case(original)) {
                cfg.frozen.push(original.clone());
                let _ = crate::game_builds::save_config(&cfg);
            }
        }
    }
    Ok(())
}
