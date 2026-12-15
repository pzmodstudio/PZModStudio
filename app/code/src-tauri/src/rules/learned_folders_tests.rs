use super::*;
use std::fs;

fn session(day: u32, build: &str, with_error: bool) -> String {
    let mut s = format!(
        "[1{d}-11-27 05:47:58.253] LOG  : General      f:0> version={b} 3d39148846 demo\n[1{d}-11-27 05:48:00.000] LOG  : Mod          f:0> loading RC_RealisticColdMod.\n",
        d = day,
        b = build
    );
    if with_error {
        s.push_str(&format!("[1{}-11-27 05:49:00.000] ERROR: General      f:3> Lua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare> Exception thrown\n\tjava.lang.RuntimeException: No implementation found for function: get at KahluaThread.call(KahluaThread.java:1).\n\tLua((MOD:Realistic Temperature)).edgeHasBlockingOnSquare(RC_RoomLogic.lua:439)\n", day));
    }
    s.push_str(&format!("[1{}-11-27 05:49:01.000] LOG  : General      f:3> after\n", day));
    s
}

fn folder(root: &Path, build: &str, with_error: bool) {
    let info = root.join("mods/RC/42");
    fs::create_dir_all(&info).unwrap();
    fs::write(info.join("mod.info"), "id=RC_RealisticColdMod\nname=Realistic Temperature\nmodversion=2.4.0\n").unwrap();
    fs::create_dir_all(root.join("Logs")).unwrap();
    for day in 1..=3 {
        fs::write(root.join("Logs").join(format!("1{}-11-26_05-47-58_DebugLog.txt", day)), session(day, build, with_error)).unwrap();
    }
}

#[test]
fn the_pre_release_folder_learns_into_its_own_file_and_never_into_the_stables() {
    let t = std::env::temp_dir().join(format!("pzms_learned_folders_{}", std::process::id()));
    let _ = fs::remove_dir_all(&t);
    let (z, pre) = (t.join("Zomboid"), t.join("Zomboid_prerelease"));
    folder(&z, "42.22.2", false);
    folder(&pre, "42.23.0", true);
    let ws = t.join("ws").to_string_lossy().to_string();
    let stable_cat = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), Some(42_022));
    let pre_cat = crate::catalog::build_catalog(&ws, &pre.to_string_lossy(), Some(42_023));
    learn(&z, &stable_cat).unwrap();
    learn(&pre, &pre_cat).unwrap();
    assert!(path_in(&z).is_file() && path_in(&pre).is_file());
    let on_pre = current_issues(&pre, &pre_cat);
    assert_eq!(on_pre.len(), 1, "{:?}", on_pre);
    assert_eq!(on_pre[0].build, "42.23");
    assert!(current_issues(&z, &stable_cat).is_empty());
    assert!(load(&z).sessions.iter().all(|s| s.build.starts_with("42.22")));
    let _ = fs::remove_dir_all(&t);
}
