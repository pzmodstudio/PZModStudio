use super::*;

fn items() -> Vec<NewsItem> {
    news::parse_news(include_str!("testdata/news_108600.json")).unwrap()
}

fn steam() -> Vec<Branch> {
    branches::parse_app_info(include_str!("testdata/app_info_108600.txt"))
}

fn installed(version: &str, build: &str) -> Option<InstalledSeen> {
    Some(InstalledSeen { version: Some(version.into()), build_id: Some(build.into()), branch: Some("public".into()), up_to_date: None })
}

#[test]
fn steamcmds_branches_get_their_versions_from_the_news() {
    let now = observe(&items(), Some(&steam()), installed("42.22.2", "26486631"));
    let stable = now.stable.unwrap();
    assert_eq!((stable.build_id.as_deref(), stable.version.as_deref()), (Some("26486631"), Some("42.22.2")));
    let pre = now.pre_release.unwrap();
    assert_eq!((pre.name.as_str(), pre.version.as_deref(), pre.active), ("pre-release", Some("42.23.0-RC2"), true));
    assert_eq!(now.installed.unwrap().up_to_date, Some(true));
}

#[test]
fn without_steamcmd_the_news_names_the_versions_and_builds_stay_unknown() {
    let now = observe(&items(), None, installed("42.22.2", "26486631"));
    assert_eq!(now.source, "news");
    let (stable, pre) = (now.stable.unwrap(), now.pre_release.unwrap());
    assert_eq!((stable.version.as_deref(), stable.build_id), (Some("42.22.2"), None));
    assert_eq!((pre.version.as_deref(), pre.active), (Some("42.23.0-RC2"), true));
    assert_eq!(now.installed.unwrap().up_to_date, Some(true));
    assert!(observe(&[], None, None).source.is_empty());
}

#[test]
fn a_new_pre_release_then_stable_then_the_update_are_each_said_once() {
    let first = observe(&items(), Some(&steam()), installed("42.22.2", "26486631"));
    let ev = detect(&BuildsFile::default(), &first, 10);
    assert_eq!(ev.len(), 1);
    assert_eq!(ev[0].text, "New pre-release 42.23.0-RC2 (pre-release): your game is 42.22.2 stable.");
    assert!(detect(&first, &first, 20).is_empty(), "nothing new, nothing said");

    // 42.23 goes stable: public takes the pre-release's build, the installed game is behind.
    let mut moved = steam();
    for b in moved.iter_mut().filter(|b| b.name == "public") {
        b.build_id = "27118762".into();
        b.time_updated = 1796380067;
    }
    let mut news = items();
    news.insert(0, NewsItem { gid: "1".into(), title: "42.23.0 STABLE Released".into(), url: String::new(), date: 1796380100, author: String::new(), excerpt: String::new(), patch_notes: true });
    let stable = observe(&news, Some(&moved), installed("42.22.2", "26486631"));
    assert!(!stable.pre_release.as_ref().unwrap().active);
    let ev = detect(&first, &stable, 30);
    assert_eq!(ev.len(), 1);
    assert_eq!((ev[0].kind.as_str(), ev[0].will_update), ("stable_new", true));
    assert_eq!(ev[0].text, "42.23.0 is now stable: Steam will update your game.");

    let updated = observe(&news, Some(&moved), installed("42.23.0", "27118762"));
    let ev = detect(&stable, &updated, 40);
    assert_eq!(ev.len(), 1);
    assert_eq!(ev[0].text, "Your game updated to 42.23.0.");
}

#[test]
fn finding_or_losing_steamcmd_starts_over_quietly() {
    let by_news = observe(&items(), None, installed("42.22.2", "26486631"));
    let first = detect(&BuildsFile::default(), &by_news, 1);
    assert_eq!(first.len(), 1, "a pre-release on the first look");
    let by_steam = observe(&items(), Some(&steam()), installed("42.22.2", "26486631"));
    assert!(detect(&by_news, &by_steam, 2).is_empty());
    assert!(detect(&by_steam, &by_news, 3).is_empty());
}

#[test]
fn the_doctor_hears_of_a_change_from_the_last_week() {
    let dir = std::env::temp_dir().join(format!("pzms_game_news_{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    assert!(brain_insight(&dir).is_none());
    let mut hist = BuildsFile::default();
    let now = observe(&items(), Some(&steam()), installed("42.22.2", "26486631"));
    hist.events = detect(&BuildsFile::default(), &now, now_secs());
    write_json(&dir.join(HISTORY_FILE), &hist);
    let i = brain_insight(&dir).unwrap();
    assert_eq!((i.code.as_str(), i.params["kind"].as_str(), i.params["version"].as_str()), ("game_build", "pre_release_new", "42.23.0-RC2"));
    let _ = std::fs::remove_dir_all(&dir);
}

/// Live: Steam's news and SteamCMD on this PC, into a temp folder (`cargo test -- --ignored live_look`).
#[test]
#[ignore]
fn live_look() {
    let dir = std::env::temp_dir().join(format!("pzms_game_news_live_{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let game = std::env::var("PZ_GAME_DIR").unwrap_or_default();
    check(Path::new(&game), &dir, false);
    let hist: BuildsFile = read_json(&dir.join(HISTORY_FILE));
    let news: NewsFile = read_json(&dir.join(NEWS_FILE));
    println!("{}\n{} news, error {:?}", serde_json::to_string_pretty(&hist).unwrap(), news.items.len(), news.error);
    let _ = std::fs::remove_dir_all(&dir);
}
