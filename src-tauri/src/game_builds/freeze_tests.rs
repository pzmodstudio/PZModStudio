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
    // A real copy is the copy's own: editing it leaves Steam's file alone.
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
        return; // this volume takes no hardlinks: nothing shared to check
    }
    // Something writes Steam's file in place: the frozen one changes with it.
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
    plan.files.push(crate::game_builds::plan::PlannedFile { path: "missing.bin".into(), size: 1, linkable: false });
    assert!(run(&plan, true, BuildRecord::default()).is_err());
    assert!(!dest.exists());
    assert_eq!(progress().unwrap().phase, "error");
    let _ = fs::remove_dir_all(&t);
}

#[test]
fn only_one_freeze_can_start_at_a_time() {
    let _one = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    // Eight starts at once (a double click, the MCP and the window): exactly one gets the slot.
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
    // The first copy has begun writing: a second run into the same folder is refused and removes nothing.
    fs::create_dir_all(&dest).unwrap();
    fs::write(dest.join("projectzomboid.jar"), "first").unwrap();
    assert!(run(&plan, true, BuildRecord::default()).unwrap_err().starts_with("not_empty"));
    assert_eq!(fs::read_to_string(dest.join("projectzomboid.jar")).unwrap(), "first");
    let _ = fs::remove_dir_all(&t);
}
