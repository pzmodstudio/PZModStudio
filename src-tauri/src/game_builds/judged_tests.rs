use super::*;

fn opt(key: &str, kind: &str, version: &str, branch: &str, dir: &str) -> JudgeOption {
    JudgeOption { key: key.into(), kind: kind.into(), version: Some(version.into()), branch: branch.into(), dir: dir.into(), plays: false, pre_release: crate::game_news::branches::is_pre_release(branch, &[]) }
}

fn on_pre_with_frozen() -> Vec<JudgeOption> {
    vec![opt("steam", "steam", "42.23", "pre-release", "D:/Steam/common/ProjectZomboid"), opt("frozen:D:/B/42.22.2", "frozen", "42.22.2", "public", "D:/B/42.22.2")]
}

#[test]
fn the_zomboid_folder_is_judged_for_the_frozen_stable_while_steam_is_on_the_pre_release() {
    let j = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
    assert_eq!((j.build.key.as_str(), j.build.plays, j.why.as_str()), ("frozen:D:/B/42.22.2", true, "default"));
    assert_eq!(j.version_int(), Some(42_022));
    // The pre-release is offered only as a preview of the Zomboid folder.
    assert_eq!(j.options.len(), 2);
    assert!(!j.options.iter().find(|o| o.key == "steam").unwrap().plays);
}

#[test]
fn the_pre_release_folder_is_judged_for_steams_pre_release() {
    let j = pick("prerelease", &on_pre_with_frozen(), None, None).unwrap();
    assert_eq!((j.build.key.as_str(), j.build.plays), ("steam", true));
    assert_eq!(j.version_int(), Some(42_023));
    assert_eq!(j.options.len(), 1);
}

#[test]
fn steam_on_stable_wins_unless_the_last_session_ran_a_frozen_copy() {
    let all = vec![opt("steam", "steam", "42.24", "public", "D:/Steam/common/ProjectZomboid"), opt("frozen:D:/B/42.22.2", "frozen", "42.22.2", "public", "D:/B/42.22.2")];
    assert_eq!(pick("normal", &all, None, None).unwrap().build.key, "steam");
    let j = pick("normal", &all, None, Some(("D:\\B\\42.22.2\\jre64", 100))).unwrap();
    assert_eq!((j.build.key.as_str(), j.why.as_str()), ("frozen:D:/B/42.22.2", "last_session"));
}

#[test]
fn a_switch_holds_until_the_folder_plays_another_session() {
    let all = on_pre_with_frozen();
    let j = pick("normal", &all, Some(("steam", 200)), Some(("D:/B/42.22.2/jre64", 100))).unwrap();
    assert_eq!((j.build.key.as_str(), j.build.plays, j.why.as_str()), ("steam", false, "chosen"));
    let later = pick("normal", &all, Some(("steam", 200)), Some(("D:/B/42.22.2/jre64", 300))).unwrap();
    assert_eq!(later.build.key, "frozen:D:/B/42.22.2");
    let gone = pick("normal", &all, Some(("frozen:D:/old", 200)), None).unwrap();
    assert_eq!(gone.why, "default");
}

#[test]
fn with_no_stable_on_the_pc_the_zomboid_folder_gets_a_preview_only() {
    let all = vec![opt("steam", "steam", "42.23", "pre-release", "D:/Steam/common/ProjectZomboid")];
    let j = pick("normal", &all, None, None).unwrap();
    assert_eq!((j.why.as_str(), j.build.plays), ("no_stable", false));
    assert!(pick("prerelease", &[opt("steam", "steam", "42.22", "public", "G")], None, None).is_none());
}

#[test]
fn the_catalog_says_not_loadable_only_for_the_build_it_is_judged_for() {
    let t = std::env::temp_dir().join(format!("pzms_judged_cat_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&t);
    let z = t.join("Zomboid");
    let info = z.join("mods/Viewpoint/42.22");
    std::fs::create_dir_all(&info).unwrap();
    std::fs::write(info.join("mod.info"), "id=Viewpoint\nname=Viewpoint\nversionMax=42.22\n").unwrap();
    let j = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
    let ws = t.join("ws").to_string_lossy().to_string();
    let stable = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), j.version_int());
    assert_eq!(stable.get("Viewpoint").unwrap().loadability, crate::catalog::Loadability::Loadable);
    let pre = pick("prerelease", &on_pre_with_frozen(), None, None).unwrap();
    let on_pre = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), pre.version_int());
    assert_ne!(on_pre.get("Viewpoint").unwrap().loadability, crate::catalog::Loadability::Loadable);
    let _ = std::fs::remove_dir_all(&t);
}

#[test]
fn files_steam_does_not_ship_are_found() {
    let t = std::env::temp_dir().join(format!("pzms_foreign_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&t);
    std::fs::create_dir_all(t.join("zombie/popman")).unwrap();
    std::fs::write(t.join("zombie/popman/Renderer.class"), "x").unwrap();
    std::fs::write(t.join("ZombieBuddy.jar"), "x").unwrap();
    std::fs::write(t.join("projectzomboid.jar"), "x").unwrap();
    assert_eq!(foreign_files(&t), vec!["ZombieBuddy.jar".to_string(), "zombie/ (1 .class)".to_string()]);
    let _ = std::fs::remove_dir_all(&t);
}

#[test]
fn a_preview_offers_no_fix_that_changes_the_folders_mods() {
    use crate::catalog::{HealthIssue, HealthReport, Severity, SuggestedFix};
    let issue = HealthIssue {
        severity: Severity::Warning,
        state: Default::default(),
        code: "outside_version_range".into(),
        mod_id: Some("Viewpoint".into()),
        message: String::new(),
        fixes: vec![SuggestedFix::MakeCompatibleCopy { mod_id: "Viewpoint".into() }, SuggestedFix::RemoveCompatibleCopy { folder: "Viewpoint".into() }, SuggestedFix::DisableMod { mod_id: "Viewpoint".into() }],
        related: vec![],
        details: vec![],
        params: Default::default(),
        own_mod: false,
    };
    let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 1, errors: 0, warnings: 1, issues: vec![issue], incomplete: vec![], judged: None };
    let plays = pick("normal", &on_pre_with_frozen(), None, None).unwrap();
    crate::catalog::preview_only(&mut report, &plays);
    assert_eq!(report.issues[0].fixes.len(), 3);
    let preview = pick("normal", &on_pre_with_frozen(), Some(("steam", 1)), None).unwrap();
    crate::catalog::preview_only(&mut report, &preview);
    assert_eq!(report.issues[0].fixes, vec![SuggestedFix::DisableMod { mod_id: "Viewpoint".into() }]);
}

#[test]
fn steam_on_another_branch_is_what_the_zomboid_folder_plays() {
    let all = vec![opt("steam", "steam", "41.78.16", "legacy41", "D:/Steam/common/ProjectZomboid"), opt("frozen:D:/B/42.22.2", "frozen", "42.22.2", "public", "D:/B/42.22.2")];
    let j = pick("normal", &all, None, Some(("D:/Steam/common/ProjectZomboid/jre64", 100))).unwrap();
    assert_eq!((j.build.key.as_str(), j.build.plays, j.why.as_str()), ("steam", true, "last_session"));
    assert!(pick("prerelease", &all, None, None).is_none(), "legacy41 is no pre-release");
}
