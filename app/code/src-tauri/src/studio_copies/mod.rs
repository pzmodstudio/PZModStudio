//! "The Studio's copies": every place the Studio stored a copy (frozen builds, kept versions,
//! compatible copies, the pre-release's data folder, player 2's folder, save and list backups,
//! the game code archive, appearance pictures), each measured, with its drive's free space,
//! whether something uses it now, and whether the Recycle Bin can take it. Removing goes to the
//! Recycle Bin or the Studio's own bin, never deleted for good (`remove`).

pub mod bin;
pub mod commands;
pub mod remove;

use serde::Serialize;
use std::path::{Path, PathBuf};

use crate::disk_usage::{reported_disk_name, size_of};

#[derive(Debug, Clone, Serialize, Default, PartialEq)]
pub struct CopyPlace {
    /// `kind` or `kind:<what>` (frozen:<dir>, compat:<folder>, bin:<id>).
    pub key: String,
    /// frozen, versions, compat, prerelease, second, save_backups, list_backups, game_archive, appearance, studio_bin.
    pub kind: String,
    /// The version, the mod's name, the folder's name.
    pub label: String,
    pub path: String,
    pub bytes: u64,
    /// Frozen builds: files shared with Steam's install (no extra room).
    pub shared_bytes: u64,
    pub files: u64,
    pub disk: String,
    pub free_bytes: Option<u64>,
    /// Why it cannot go now: game_running, runs_from_it, copy_running, version_in_use, server_lists_it.
    pub in_use: Option<String>,
    /// Who uses it (mod names, servers).
    pub in_use_detail: Option<String>,
    /// Saves inside (the pre-release's and player 2's folders hold their own).
    pub saves: u64,
    /// Kept versions: the Studio keeps them again by itself (Settings > App).
    pub keeps_again: bool,
    /// None: the Recycle Bin takes it. Else why not: too_big, bin_off.
    pub recycle_refused: Option<String>,
    /// In the Studio's bin: where it came from, and when it went there.
    pub original: Option<String>,
    pub at: Option<u64>,
}

/// What decides each place's state, read once (tests build it by hand).
#[derive(Debug, Clone, Default)]
pub struct Ctx {
    pub zomboid: PathBuf,
    pub frozen: Vec<PathBuf>,
    pub prerelease: Option<PathBuf>,
    pub appearance: Option<PathBuf>,
    /// Command lines of the running games and servers.
    pub cmdlines: Vec<String>,
    pub game_running: bool,
    /// Copies under way: (kind, destination).
    pub running_jobs: Vec<(String, String)>,
    /// Mod ids a server's `Mods=` lists, with the servers.
    pub server_mods: std::collections::BTreeMap<String, Vec<String>>,
    /// Local mods by folder: (id, name).
    pub local_mods: Vec<(String, String, String)>,
    pub keeping_on: bool,
}

fn norm(s: &str) -> String {
    s.replace('\\', "/").trim_end_matches('/').to_lowercase()
}

/// A running program's command line names that folder (its program, or `-cachedir=`), not just a
/// folder whose name starts the same (Zomboid vs Zomboid2).
pub fn cmd_uses(cmd: &str, dir: &Path) -> bool {
    let (cmd, d) = (norm(cmd), norm(&dir.to_string_lossy()));
    if d.is_empty() {
        return false;
    }
    let mut from = 0;
    while let Some(at) = cmd[from..].find(&d) {
        let end = from + at + d.len();
        if matches!(cmd[end..].chars().next(), None | Some('/') | Some('"') | Some(' ')) {
            return true;
        }
        from = end;
    }
    false
}

fn saves_in(dir: &Path) -> u64 {
    std::fs::read_dir(dir.join("Saves")).into_iter().flatten().flatten().filter(|m| m.path().is_dir()).map(|m| std::fs::read_dir(m.path()).into_iter().flatten().flatten().filter(|w| w.path().is_dir()).count() as u64).sum()
}

/// The size the Recycle Bin is weighed against: the full size, files shared with Steam's install
/// (hardlinks) counted whole. Windows weighs a folder by every file's own size when it decides
/// whether its bin keeps it (a hardlinked file is as big there as anywhere, even though deleting
/// it frees only the bytes no other link holds), and `disk_usage::to_recycle_bin` measures the
/// same way: the list never offers what the move then refuses. What it frees is `bytes - shared`.
pub(crate) fn recycle_bytes(p: &CopyPlace) -> u64 {
    p.bytes
}

fn recycle_refusal(parts: &[PathBuf], bytes: u64) -> Option<String> {
    let first = parts.first()?;
    crate::disk_usage::bin_takes(first, bytes).err().map(|e| if e.contains("switched off") { "bin_off".to_string() } else { "too_big".to_string() })
}

impl Ctx {
    fn job_to(&self, kind: &str, dir: &Path) -> bool {
        self.running_jobs.iter().any(|(k, to)| k == kind && (to.is_empty() || norm(to).starts_with(&norm(&dir.to_string_lossy()))))
    }

    fn used_by_program(&self, dir: &Path) -> bool {
        self.cmdlines.iter().any(|c| cmd_uses(c, dir))
    }
}

fn place(kind: &str, key: String, label: String, path: &Path) -> CopyPlace {
    let (bytes, files) = size_of(path);
    CopyPlace { key, kind: kind.into(), label, path: path.to_string_lossy().to_string(), bytes, files, ..Default::default() }
}

/// The folders a place is made of: what goes to the bin when it goes.
pub fn parts_of(ctx: &Ctx, p: &CopyPlace) -> Vec<PathBuf> {
    let path = PathBuf::from(&p.path);
    match p.kind.as_str() {
        "versions" => ["items", "blobs"].iter().map(|n| path.join(n)).filter(|d| d.exists()).collect(),
        "list_backups" => std::fs::read_dir(&path)
            .into_iter()
            .flatten()
            .flatten()
            .map(|e| e.path())
            .filter(|c| c.file_name().is_some_and(|n| n != "saves") && !c.starts_with(bin::bin_root(&ctx.zomboid)))
            .collect(),
        _ => vec![path],
    }
}

/// Every place, measured; `kinds` limits it (an explanation block asks for its own).
pub fn list_with(ctx: &Ctx, kinds: Option<&[String]>) -> Vec<CopyPlace> {
    let want = |k: &str| kinds.is_none_or(|ks| ks.iter().any(|x| x == k));
    let z = &ctx.zomboid;
    let mut out: Vec<CopyPlace> = Vec::new();
    if want("frozen") {
        for dir in ctx.frozen.iter().filter(|d| d.is_dir()) {
            let Some(rec) = crate::game_builds::freeze::read_record(dir) else { continue };
            let mut p = CopyPlace {
                key: format!("frozen:{}", dir.to_string_lossy()),
                kind: "frozen".into(),
                label: rec.version.clone(),
                path: dir.to_string_lossy().to_string(),
                bytes: rec.total_bytes,
                shared_bytes: rec.linked_bytes,
                files: rec.files.len() as u64,
                ..Default::default()
            };
            if ctx.used_by_program(dir) {
                p.in_use = Some("runs_from_it".into());
            } else if crate::game_builds::sessions::has_sessions(dir) {
                p.in_use = Some("sessions".into());
            } else if ctx.job_to("freeze", dir) {
                p.in_use = Some("copy_running".into());
            }
            out.push(p);
        }
    }
    if want("versions") {
        let store = crate::snapshots::store::Store::at(z);
        if store.root.join("items").is_dir() {
            let mut p = place("versions", "versions".into(), String::new(), &store.root);
            let used: Vec<String> = crate::origins::load(z)
                .into_iter()
                .filter(|(folder, r)| z.join("mods").join(folder).is_dir() && matches!(&r.origin, crate::origins::ModOrigin::Compat { source_dir, .. } if source_dir.ends_with(".json")))
                .map(|(folder, _)| folder)
                .collect();
            p.keeps_again = ctx.keeping_on;
            if !used.is_empty() {
                p.in_use = Some("version_in_use".into());
                p.in_use_detail = Some(used.join(", "));
            } else if ctx.job_to("keep_version", Path::new("")) || ctx.job_to("keep_versions", Path::new("")) {
                p.in_use = Some("copy_running".into());
            }
            out.push(p);
        }
    }
    if want("compat") {
        for (folder, r) in crate::origins::load(z) {
            let crate::origins::ModOrigin::Compat { source_dir, .. } = &r.origin else { continue };
            let dir = z.join("mods").join(&folder);
            if source_dir.ends_with(".json") || !dir.is_dir() {
                continue;
            }
            let mods: Vec<&(String, String, String)> = ctx.local_mods.iter().filter(|(f, _, _)| *f == folder).collect();
            let label = mods.first().map(|m| m.2.clone()).unwrap_or_else(|| folder.clone());
            let mut p = place("compat", format!("compat:{}", folder), label, &dir);
            let servers: Vec<String> = mods.iter().filter_map(|(_, id, _)| ctx.server_mods.get(id)).flatten().cloned().collect();
            if ctx.game_running {
                p.in_use = Some("game_running".into());
            } else if !servers.is_empty() {
                p.in_use = Some("server_lists_it".into());
                p.in_use_detail = Some(servers.join(", "));
            }
            out.push(p);
        }
    }
    if want("prerelease") {
        if let Some(dir) = ctx.prerelease.as_ref().filter(|d| crate::game_builds::data_dir::is_studios(d)) {
            let mut p = place("prerelease", "prerelease".into(), String::new(), dir);
            p.saves = saves_in(dir);
            if ctx.used_by_program(dir) {
                p.in_use = Some("runs_from_it".into());
            } else if ctx.job_to("prerelease_data", dir) {
                p.in_use = Some("copy_running".into());
            }
            out.push(p);
        }
    }
    if want("second") {
        let dir = crate::server_manager::mp_test::second_dir(z);
        if dir.is_dir() && dir != *z {
            let mut p = place("second", "second".into(), String::new(), &dir);
            p.saves = saves_in(&dir);
            if ctx.used_by_program(&dir) {
                p.in_use = Some("runs_from_it".into());
            } else if ctx.job_to("player2", &dir) {
                p.in_use = Some("copy_running".into());
            }
            out.push(p);
        }
    }
    for (kind, name, job) in [("save_backups", "PZModStudio_SaveBackups", "save_backup"), ("list_backups", "PZModStudio_Backups", ""), ("game_archive", "PZModStudio_GameArchive", "game_archive")] {
        let dir = crate::studio_home::zfile(z, name);
        if !want(kind) || !dir.is_dir() {
            continue;
        }
        let mut p = place(kind, kind.into(), String::new(), &dir);
        if kind == "list_backups" {
            let (bytes, files) = parts_of(ctx, &p).iter().map(|c| if c.is_dir() { size_of(c) } else { (std::fs::metadata(c).map(|m| m.len()).unwrap_or(0), 1) }).fold((0, 0), |a, b| (a.0 + b.0, a.1 + b.1));
            p.bytes = bytes;
            p.files = files;
        }
        if !job.is_empty() && ctx.job_to(job, Path::new("")) {
            p.in_use = Some("copy_running".into());
        }
        if p.bytes > 0 {
            out.push(p);
        }
    }
    if want("appearance") {
        if let Some(dir) = ctx.appearance.as_ref().filter(|d| d.is_dir()) {
            let p = place("appearance", "appearance".into(), String::new(), dir);
            if p.bytes > 0 {
                out.push(p);
            }
        }
    }
    if want("studio_bin") {
        for e in bin::entries(z) {
            let folder = PathBuf::from(&e.folder);
            let mut p = place("studio_bin", format!("bin:{}", e.id), e.label.clone(), &folder);
            p.original = Some(e.parts.first().map(|x| x.1.clone()).unwrap_or_default());
            p.at = Some(e.at);
            p.in_use_detail = Some(e.kind.clone());
            out.push(p);
        }
    }
    for p in &mut out {
        p.disk = reported_disk_name(Path::new(&p.path));
        p.free_bytes = crate::save_backup::disk_space(Path::new(&p.path)).map(|s| s.0);
        if p.kind != "studio_bin" {
            p.recycle_refused = recycle_refusal(&parts_of(ctx, p), recycle_bytes(p));
        }
    }
    out
}

/// The command lines of the running games and Studio servers (none read when nothing runs).
fn running_cmdlines() -> Vec<String> {
    if crate::platform::game_pids().is_empty() && crate::server_manager::mp_test::running_servers().is_empty() {
        return Vec::new();
    }
    crate::server_manager::mp_test::running_command_lines()
}

/// The Studio's media folder (pictures and sounds the player added; `media.rs`).
pub fn appearance_dir() -> Option<PathBuf> {
    crate::media::root().ok()
}

/// Reads what decides the states on this PC now; only what the asked kinds need (the mods for
/// compatible copies, the running programs for the folders a game runs from).
pub fn read_ctx(paths: &crate::vfs::StudioPaths, kinds: Option<&[String]>) -> Result<Ctx, String> {
    let want = |k: &[&str]| kinds.is_none_or(|ks| ks.iter().any(|x| k.contains(&x.as_str())));
    let zomboid = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    let cfg = crate::game_builds::load_config();
    let local_mods = if want(&["compat"]) {
        crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None)
            .mods
            .iter()
            .filter(|m| m.source == crate::catalog::ModSource::Local)
            .filter_map(|m| Path::new(&m.root_dir).file_name().map(|f| (f.to_string_lossy().to_string(), m.id.clone(), m.name.clone())))
            .collect()
    } else {
        Vec::new()
    };
    let running_jobs = crate::jobs::list().into_iter().filter(|j| j.running()).map(|j| (j.kind, j.to)).collect();
    Ok(Ctx {
        frozen: cfg.frozen.iter().map(PathBuf::from).collect(),
        prerelease: Some(crate::game_builds::prerelease_dir(&cfg, &zomboid)),
        appearance: appearance_dir(),
        cmdlines: if want(&["frozen", "prerelease", "second"]) { running_cmdlines() } else { Vec::new() },
        game_running: crate::sandbox::find_running_pz_pid().is_some(),
        running_jobs,
        server_mods: if want(&["compat"]) { crate::server_manager::mod_sync::server_mod_lists(&zomboid) } else { Default::default() },
        local_mods,
        keeping_on: crate::snapshots::store::Store::at(&zomboid).settings().enabled,
        zomboid,
    })
}

pub fn list(paths: &crate::vfs::StudioPaths, kinds: Option<&[String]>) -> Result<Vec<CopyPlace>, String> {
    Ok(list_with(&read_ctx(paths, kinds)?, kinds))
}

#[cfg(test)]
mod tests;
