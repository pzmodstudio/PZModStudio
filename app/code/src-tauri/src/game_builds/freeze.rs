//! Making a frozen build from a plan: each file hardlinked or copied, every one hashed (SHA-256)
//! and real copies checked against their source, with progress and cancel. A copy that does not
//! finish is removed whole; Steam's install is only read.

use super::plan::{CopyPlan, PlannedFile};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

pub const RECORD: &str = "PZModStudio_Build.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FrozenFile {
    pub path: String,
    pub size: u64,
    /// Modification time when frozen (unix seconds), for the quick check before a launch.
    pub mtime: u64,
    pub sha256: String,
    /// Shares its data with Steam's install.
    pub linked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct BuildRecord {
    pub version: String,
    pub build_id: Option<String>,
    /// Steam's branch it was frozen from ("public" = stable).
    pub branch: String,
    pub frozen_at: u64,
    pub source: String,
    pub total_bytes: u64,
    pub linked_bytes: u64,
    pub files: Vec<FrozenFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct FreezeProgress {
    pub running: bool,
    /// copying, done, error, cancelled.
    pub phase: String,
    pub files_done: u64,
    pub files_total: u64,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub current: String,
    pub error: Option<String>,
    pub dest: String,
    pub version: String,
    /// Files that were to be hardlinked and had to be copied (the volume refused links).
    pub link_fallbacks: u64,
}

static PROGRESS: Mutex<Option<FreezeProgress>> = Mutex::new(None);
static CANCEL: AtomicBool = AtomicBool::new(false);
/// A freeze is starting or running: taken atomically before its thread starts.
static STARTED: AtomicBool = AtomicBool::new(false);

/// The one freeze that may start: held from before its thread is spawned until the copy ends.
pub struct FreezeSlot(());

impl Drop for FreezeSlot {
    fn drop(&mut self) {
        STARTED.store(false, Ordering::SeqCst);
    }
}

/// Takes the slot, or refuses while another freeze starts or runs (a double click, the MCP and
/// the window at once): a second start never copies into, or removes, the first one's folder.
pub fn claim() -> Result<FreezeSlot, String> {
    const BUSY: &str = "freeze_running: A copy is already being made.";
    if STARTED.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst).is_err() {
        return Err(BUSY.into());
    }
    let slot = FreezeSlot(());
    if progress().is_some_and(|p| p.running) {
        return Err(BUSY.into());
    }
    Ok(slot)
}

pub fn progress() -> Option<FreezeProgress> {
    PROGRESS.lock().ok().and_then(|g| g.clone())
}

fn set(f: impl FnOnce(&mut FreezeProgress)) {
    if let Ok(mut g) = PROGRESS.lock() {
        if let Some(p) = g.as_mut() {
            f(p);
        }
    }
}

pub fn cancel() -> bool {
    let running = progress().is_some_and(|p| p.running);
    if running {
        CANCEL.store(true, Ordering::Relaxed);
    }
    running
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn mtime(path: &Path) -> u64 {
    std::fs::metadata(path).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

/// Reads `src` once: hashes it and, with `out`, writes it there. Stops when cancelled.
fn pump(src: &Path, mut out: Option<&mut std::fs::File>, on_bytes: &mut dyn FnMut(u64)) -> Result<String, String> {
    let mut f = std::fs::File::open(src).map_err(|e| format!("{}: {}", src.display(), e))?;
    let mut h = Sha256::new();
    let mut buf = vec![0u8; 1 << 20];
    loop {
        if CANCEL.load(Ordering::Relaxed) {
            return Err("cancelled".into());
        }
        let n = f.read(&mut buf).map_err(|e| format!("{}: {}", src.display(), e))?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
        if let Some(o) = out.as_deref_mut() {
            o.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        }
        on_bytes(n as u64);
    }
    Ok(hex(&h.finalize()))
}

pub fn hash_file(path: &Path) -> Result<String, String> {
    pump(path, None, &mut |_| {})
}

/// One file: linked when asked and possible, else copied; the result hashed and checked.
fn one(src_root: &Path, dest_root: &Path, f: &PlannedFile, link: bool, on_bytes: &mut dyn FnMut(u64), fallbacks: &mut u64) -> Result<FrozenFile, String> {
    let src = src_root.join(&f.path);
    let dst = dest_root.join(&f.path);
    if let Some(dir) = dst.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("{}: {}", dir.display(), e))?;
    }
    if link && f.linkable {
        if std::fs::hard_link(&src, &dst).is_ok() {
            let sha = pump(&dst, None, on_bytes)?;
            return Ok(FrozenFile { path: f.path.clone(), size: f.size, mtime: mtime(&dst), sha256: sha, linked: true });
        }
        *fallbacks += 1;
    }
    let mut out = std::fs::File::create(&dst).map_err(|e| format!("{}: {}", dst.display(), e))?;
    let sha = pump(&src, Some(&mut out), on_bytes)?;
    out.flush().map_err(|e| e.to_string())?;
    drop(out);
    let back = pump(&dst, None, on_bytes)?;
    if back != sha {
        return Err(format!("check_failed: {} differs from the original after copying.", f.path));
    }
    Ok(FrozenFile { path: f.path.clone(), size: f.size, mtime: mtime(&dst), sha256: sha, linked: false })
}

/// Runs the whole copy (in the caller's thread). On any failure or cancel `dest` is removed.
pub fn run(plan: &CopyPlan, hardlinks: bool, mut record: BuildRecord) -> Result<BuildRecord, String> {
    let (src, dest) = (Path::new(&plan.source), Path::new(&plan.dest));
    if dest.read_dir().is_ok_and(|mut r| r.next().is_some()) {
        return Err("not_empty: That folder already has files: pick a new or empty one.".into());
    }
    let initial = super::steam_state::read(src);
    if initial.as_ref().is_some_and(|s| (!s.ready && !s.queued) || s.build_id != record.build_id || s.mounted_branch != record.branch)
        || initial.is_none() && record.build_id.is_some() {
        let msg = "steam_updating: Steam changed the install.";
        if let Ok(mut g) = PROGRESS.lock() {
            *g = Some(FreezeProgress { phase:"error".into(),dest:plan.dest.clone(),error:Some(msg.into()),..Default::default() });
        }
        return Err(msg.into());
    }
    let link = hardlinks && plan.same_volume;
    let total: u64 = plan.files.iter().map(|f| if link && f.linkable { f.size } else { f.size * 2 }).sum();
    CANCEL.store(false, Ordering::Relaxed);
    if let Ok(mut g) = PROGRESS.lock() {
        *g = Some(FreezeProgress { running: true, phase: "copying".into(), files_total: plan.files.len() as u64, bytes_total: total, dest: plan.dest.clone(), version: record.version.clone(), ..Default::default() });
    }
    let job = crate::jobs::start(
        crate::jobs::Spec::new("freeze", &record.version)
            .from_to(src, dest)
            .totals(total, plan.files.len() as u64)
            .cancellable("nothing")
            .on_cancel(|| {
                cancel();
            }),
    );
    let result = (|| -> Result<BuildRecord, String> {
        std::fs::create_dir_all(dest).map_err(|e| format!("{}: {}", dest.display(), e))?;
        let mut fallbacks = 0u64;
        for f in &plan.files {
            set(|p| p.current = f.path.clone());
            let mut on = |n: u64| {
                set(|p| p.bytes_done += n);
                job.add(n, 0);
            };
            let done = one(src, dest, f, link, &mut on, &mut fallbacks)?;
            job.add(0, 1);
            if done.linked {
                record.linked_bytes += done.size;
            }
            record.total_bytes += done.size;
            record.files.push(done);
            set(|p| {
                p.files_done += 1;
                p.link_fallbacks = fallbacks;
            });
        }
        // Without it the game asks Steam to start the installed copy instead of this one.
        let appid = dest.join("steam_appid.txt");
        if !appid.is_file() {
            std::fs::write(&appid, "108600").map_err(|e| e.to_string())?;
        }
        let checked = super::plan::make_plan(src, dest)?;
        if checked.files != plan.files || checked.skipped_links != plan.skipped_links || super::steam_state::read(src) != initial {
            return Err("steam_updating: Steam changed the install.".into());
        }
        record.source = plan.source.clone();
        record.frozen_at = now();
        let text = serde_json::to_string(&record).map_err(|e| e.to_string())?;
        crate::load_order::ini_parser::atomic_write(dest.join(RECORD), text).map_err(|e| e.to_string())?;
        Ok(record)
    })();
    match &result {
        Ok(_) => set(|p| {
            p.running = false;
            p.phase = "done".into();
            p.current.clear();
        }),
        Err(e) => {
            // It was new or empty: everything in it is this copy's.
            let _ = std::fs::remove_dir_all(dest);
            let cancelled = e == "cancelled";
            set(|p| {
                p.running = false;
                p.phase = if cancelled { "cancelled".into() } else { "error".into() };
                p.error = (!cancelled).then(|| e.clone());
            });
        }
    }
    CANCEL.store(false, Ordering::Relaxed);
    job.finish(&result);
    result
}

pub fn read_record(dir: &Path) -> Option<BuildRecord> {
    serde_json::from_str(&std::fs::read_to_string(dir.join(RECORD)).ok()?).ok()
}

/// Linked files whose size or time changed since freezing: something wrote into Steam's copy in
/// place, which would change the frozen one too. Real copies are the copy's own and not checked.
pub fn quick_check(dir: &Path, rec: &BuildRecord) -> Vec<String> {
    rec.files
        .iter()
        .filter(|f| f.linked)
        .filter(|f| std::fs::metadata(dir.join(&f.path)).map(|m| m.len() != f.size).unwrap_or(true) || mtime(&dir.join(&f.path)) != f.mtime)
        .map(|f| f.path.clone())
        .collect()
}

/// Hashes the files `quick_check` named: the same content is only a new time (written back to
/// the record); a different one is a real change.
pub fn full_check(dir: &Path, rec: &mut BuildRecord, only: &[String]) -> Vec<String> {
    let mut changed = Vec::new();
    for f in rec.files.iter_mut().filter(|f| only.contains(&f.path)) {
        let p = dir.join(&f.path);
        match hash_file(&p) {
            Ok(h) if h == f.sha256 => f.mtime = mtime(&p),
            _ => changed.push(f.path.clone()),
        }
    }
    if let Ok(text) = serde_json::to_string(rec) {
        let _ = crate::load_order::ini_parser::atomic_write(dir.join(RECORD), text);
    }
    changed
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game_builds::plan::{make_plan, tests::fixture};
    use std::fs;

    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    fn tmp(name: &str) -> std::path::PathBuf {
        let t = std::env::temp_dir().join(format!("pzms_freeze_{}_{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&t);
        t
    }

    #[test]
    fn pending_update_is_freezable_but_changed_sources_are_rejected() {
        let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let t = tmp("pending");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fixture(&game);
        let dest = t.join("frozen");
        let manifest = super::super::steam_state::manifest_path(&game).unwrap();
        fs::write(&manifest, r#""AppState" { "StateFlags" "6" "buildid" "1" "TargetBuildID" "2" }"#).unwrap();
        let rec = BuildRecord {build_id:Some("1".into()),branch:"public".into(),..Default::default()};
        let plan = make_plan(&game,&dest).unwrap();
        fs::write(game.join("projectzomboid.jar"),"different length").unwrap();
        assert!(run(&plan,false,rec.clone()).is_err());
        assert!(!dest.exists());
        let plan = make_plan(&game,&dest).unwrap();
        run(&plan,false,rec).unwrap();
        assert_eq!(read_record(&dest).unwrap().build_id.as_deref(),Some("1"));
        let _ = fs::remove_dir_all(t);
    }

    #[test]
    fn freezing_links_game_files_copies_editable_ones_and_records_hashes() {
        let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let t = tmp("ok");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fixture(&game);
        let dest = t.join("lib/PZModStudio_GameBuilds/42.22.2");
        let plan = make_plan(&game, &dest).unwrap();
        let rec = run(&plan, true, BuildRecord { version: "42.22.2".into(), branch: "public".into(), ..Default::default() }).unwrap();
        assert_eq!(progress().unwrap().phase, "done");
        assert_eq!(fs::read_to_string(dest.join("media/lua/client/ISUI.lua")).unwrap(), "lua");
        assert!(dest.join("steam_appid.txt").is_file());
        assert!(!dest.join("steamapps").exists() && !dest.join("hs_err_pid123.log").exists());
        let jar = rec.files.iter().find(|f| f.path == "projectzomboid.jar").unwrap();
        let json = rec.files.iter().find(|f| f.path == "ProjectZomboid64.json").unwrap();
        assert!(!json.linked, "edited in place: a real copy");
        assert_eq!(jar.sha256, hash_file(&game.join("projectzomboid.jar")).unwrap());
        fs::write(dest.join("ProjectZomboid64.json"), "{\"vmArgs\":[\"-Xmx8g\"]}").unwrap();
        assert_eq!(fs::read_to_string(game.join("ProjectZomboid64.json")).unwrap(), "{\"vmArgs\":[]}");
        let back = read_record(&dest).unwrap();
        assert_eq!(back.files.len(), rec.files.len());
        assert!(quick_check(&dest, &back).is_empty());
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn a_full_copy_shares_nothing_and_a_changed_link_is_caught() {
        let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let t = tmp("full");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fixture(&game);
        let dest = t.join("Builds/full");
        let plan = make_plan(&game, &dest).unwrap();
        let rec = run(&plan, false, BuildRecord { version: "42.22.2".into(), ..Default::default() }).unwrap();
        assert!(rec.files.iter().all(|f| !f.linked));
        assert_eq!(rec.linked_bytes, 0);

        let linked = t.join("Builds/linked");
        let plan = make_plan(&game, &linked).unwrap();
        let mut rec = run(&plan, true, BuildRecord::default()).unwrap();
        if rec.linked_bytes == 0 {
            return;
        }
        fs::write(game.join("media/lua/client/ISUI.lua"), "changed!").unwrap();
        let odd = quick_check(&linked, &rec);
        assert_eq!(odd, vec!["media/lua/client/ISUI.lua".to_string()]);
        assert_eq!(full_check(&linked, &mut rec, &odd), odd);
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn a_cancelled_or_refused_copy_leaves_nothing_behind() {
        let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let t = tmp("cancel");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fixture(&game);
        let busy = t.join("Builds/busy");
        fs::create_dir_all(&busy).unwrap();
        fs::write(busy.join("mine.txt"), "player's").unwrap();
        let plan = make_plan(&game, &busy).unwrap();
        assert!(run(&plan, true, BuildRecord::default()).unwrap_err().starts_with("not_empty"));
        assert!(busy.join("mine.txt").is_file(), "never removes what it did not make");

        let dest = t.join("Builds/gone");
        let mut plan = make_plan(&game, &dest).unwrap();
        plan.files.push(crate::game_builds::plan::PlannedFile { path: "missing.bin".into(), size: 1, linkable: false, modified: None });
        assert!(run(&plan, true, BuildRecord::default()).is_err());
        assert!(!dest.exists());
        assert_eq!(progress().unwrap().phase, "error");
        let _ = fs::remove_dir_all(&t);
    }

    #[test]
    fn only_one_freeze_can_start_at_a_time() {
        let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let gate = std::sync::Arc::new(std::sync::Barrier::new(8));
        let starts: Vec<_> = (0..8)
            .map(|_| {
                let gate = gate.clone();
                std::thread::spawn(move || {
                    gate.wait();
                    claim()
                })
            })
            .collect();
        let mut results: Vec<Result<FreezeSlot, String>> = starts.into_iter().map(|h| h.join().unwrap()).collect();
        assert_eq!(results.iter().filter(|r| r.is_ok()).count(), 1);
        assert!(results.iter().filter_map(|r| r.as_ref().err()).all(|e| e.starts_with("freeze_running")));
        assert!(claim().is_err(), "still held while the first copy runs");
        results.clear();
        let again = claim().expect("free again once the first one ended");
        drop(again);
    }

    #[test]
    fn a_refused_second_copy_leaves_the_first_ones_folder() {
        let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let t = tmp("second");
        let game = t.join("lib/steamapps/common/ProjectZomboid");
        fixture(&game);
        let dest = t.join("lib/PZModStudio_GameBuilds/42.22.2");
        let plan = make_plan(&game, &dest).unwrap();
        fs::create_dir_all(&dest).unwrap();
        fs::write(dest.join("projectzomboid.jar"), "first").unwrap();
        assert!(run(&plan, true, BuildRecord::default()).unwrap_err().starts_with("not_empty"));
        assert_eq!(fs::read_to_string(dest.join("projectzomboid.jar")).unwrap(), "first");
        let _ = fs::remove_dir_all(&t);
    }
}
