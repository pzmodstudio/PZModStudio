use super::*;
use crate::live::{LinkLive, LiveMod, LiveSnapshot, ProfilerLive};
use std::collections::BTreeMap;
use std::fs;

fn m(session: u64, fps: f64, p95: u64, vanilla: bool, profile: Option<&str>, mods: &[&str]) -> Measurement {
    Measurement {
        metric_version: METRIC_VERSION,
        source: "link".into(),
        mode: "normal".into(),
        interval_p95_upper_ms: Some(p95),
        session,
        ended: session + 600,
        build: "42.22.2".into(),
        profile_id: profile.map(String::from),
        profile_name: profile.map(|p| format!("Profile {}", p)),
        mods_on: mods.len() as u32,
        mods: mods.iter().map(|s| s.to_string()).collect(),
        vanilla,
        folder: if vanilla { "vanilla".into() } else { "zomboid".into() },
        fps_median: fps,
        fps_low: fps * 0.8,
        worst_ms: Some(p95 * 2),
        minutes: 10.0,
        ..Default::default()
    }
}

fn snap(at: u64, fps: f64, worst: u64, heap: u64, ram: u64) -> LiveSnapshot {
    LiveSnapshot {
        running: true,
        pid: Some(42),
        ram_mb: Some(ram),
        ram_max_mb: Some(8192),
        link: Some(LinkLive {
            sampled_ms: at * 1000,
            mode: "normal".into(),
            intervals: vec![0, 95, 4, 0, 1, 0, 0, 0, 0, 0],
            fps, worst_ms: worst, heap_mb: Some(heap), ..Default::default()
        }),
        ..Default::default()
    }
}

/// Every file under `dir` with its bytes (links not followed).
fn tree(dir: &Path) -> BTreeMap<String, Vec<u8>> {
    walkdir::WalkDir::new(dir)
        .follow_links(false)
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file())
        .map(|e| (e.path().strip_prefix(dir).unwrap().to_string_lossy().to_string(), fs::read(e.path()).unwrap()))
        .collect()
}

fn temp(name: &str) -> PathBuf {
    let t = std::env::temp_dir().join(format!("pzms_perf_{}_{}", name, std::process::id()));
    let _ = fs::remove_dir_all(&t);
    fs::create_dir_all(&t).unwrap();
    t
}

#[test]
fn a_short_session_is_not_kept_and_a_running_one_is_replaced_by_its_newer_summary() {
    let mut f = PerformanceFile::default();
    let mut short = m(100, 60.0, 30, false, Some("a"), &[]);
    short.minutes = 2.9;
    assert!(!record(&mut f, short));
    assert!(f.sessions.is_empty());
    assert!(record(&mut f, m(100, 60.0, 30, false, Some("a"), &[])));
    let mut later = m(100, 50.0, 30, false, Some("a"), &[]);
    later.minutes = 20.0;
    assert!(record(&mut f, later));
    assert_eq!(f.sessions.len(), 1);
    assert_eq!(f.sessions[0].fps_median, 50.0);
}

#[test]
fn the_history_is_capped_and_the_last_measurements_of_the_game_alone_stay() {
    let mut f = PerformanceFile::default();
    for i in 0..3 {
        record(&mut f, m(i, 60.0, 20, true, None, &[]));
    }
    for i in 10..(10 + KEEP as u64 + 20) {
        record(&mut f, m(i, 50.0, 30, false, Some("a"), &["X"]));
    }
    assert_eq!(f.sessions.len(), KEEP);
    assert_eq!(f.sessions.iter().filter(|s| s.vanilla).count(), 3, "the baseline is never pushed out");
    assert!(f.sessions.windows(2).all(|w| w[0].session < w[1].session));
    assert_eq!(f.sessions.last().unwrap().session, 10 + KEEP as u64 + 19);
}

#[test]
fn a_session_sums_up_only_its_time_in_a_game() {
    let mut acc = Acc::new(42, 1000, PathBuf::from("x"), "zomboid");
    // At the menu: no frame meter.
    acc.add(&LiveSnapshot { running: true, pid: Some(42), ram_mb: Some(99_999), ..Default::default() }, 1000);
    for i in 0..100u64 {
        let fps = if i < 5 { 20.0 } else { 60.0 };
        let worst = if i == 50 { 400 } else { 30 + (i % 10) };
        acc.add(&snap(1002 + i * 2, fps, worst, 2000 + i, 5000 + i), 1002 + i * 2);
    }
    assert!((acc.minutes() - 99.0 * 2.0 / 60.0).abs() < 1e-9);
    let ctx = Context { build: "42.22.2".into(), loaded: vec!["Z_StudioLink".into(), "ModA".into(), "PZModStudio_Profiler".into()], log_read: true, ..Default::default() };
    let r = acc.measurement(&ctx);
    assert_eq!(r.fps_median, 60.0);
    assert_eq!(r.fps_low, 20.0, "the slowest 5 %");
    assert_eq!(r.worst_ms, Some(400));
    assert_eq!(r.frame_p95_ms, None);
    assert_eq!(r.interval_p95_upper_ms, Some(16));
    assert_eq!(r.heap_peak_mb, Some(2099));
    assert_eq!(r.ram_peak_mb, Some(5099), "the menu's reading does not count");
    assert_eq!(r.ram_max_mb, Some(8192));
    assert_eq!(r.mods, vec!["ModA".to_string()], "the Studio's own mods are not counted");
    assert!(!r.vanilla && !r.profiler);
    // Only the Link loaded: the game alone, wherever it ran.
    let alone = Context { loaded: vec!["Z_StudioLink".into()], log_read: true, ..Default::default() };
    assert!(acc.measurement(&alone).vanilla);
    // A log not read says nothing of the mods.
    assert!(!acc.measurement(&Context::default()).vanilla);
}

#[test]
fn counts_unique_writes_and_excludes_mixed_paused_or_unobserved_time() {
    let mut a = Acc::new(3, 100, "z".into(), "zomboid");
    let s = snap(100, 45.0, 44, 100, 1024);
    a.add(&s, 100);
    a.add(&s, 102);
    a.add(&snap(103, 50.0, 40, 200, 2048), 104);
    let mut paused = snap(105, 2.0, 1000, 500, 4000);
    paused.link.as_mut().unwrap().mode = "paused".into();
    a.add(&paused, 105);
    a.add(&snap(107, 55.0, 60, 300, 2048), 107);
    let mut gap = snap(115, 0.0, 0, 0, 0);
    let l = gap.link.as_mut().unwrap();
    l.mode = "unknown".into();
    l.gap_ms = 7500;
    a.add(&gap, 115);
    a.add(&snap(116, 60.0, 20, 250, 2048), 116);
    a.add(&snap(200, 65.0, 20, 250, 2048), 200);
    assert_eq!(a.measured_ms, 3000);
    assert_eq!(a.fps, [45.0, 50.0, 55.0, 60.0, 65.0]);
    assert_eq!(a.intervals[1], 475);
    assert_eq!(a.measurement(&Context::default()).gap_ms, 7500);
}

#[test]
fn old_data_stays_readable_and_out_of_comparisons() {
    let mut row = serde_json::to_value(m(1, 60.0, 16, true, None, &[])).unwrap();
    for key in ["metric_version", "source", "mode", "interval_p95_upper_ms", "gap_ms"] {
        row.as_object_mut().unwrap().remove(key);
    }
    row["frame_p95_ms"] = 300.into();
    let old: Measurement = serde_json::from_value(row).unwrap();
    let mut file = PerformanceFile::default();
    record(&mut file, old);
    record(&mut file, m(2, 40.0, 25, false, Some("a"), &["A"]));
    let v = view(&file, None, None);
    assert_eq!(v.history[1].frame_p95_ms, Some(300));
    assert!(v.profiles[0].vs_baseline.is_none() && v.baseline.is_none());
    assert_eq!(v.suggestion.unwrap().code, "measure_vanilla");
}

#[test]
fn a_missing_match_or_unexplained_slowdown_never_gives_an_all_clear() {
    let mut f = PerformanceFile::default();
    record(&mut f, m(1, 60.0, 16, true, None, &[]));
    let mut slow = m(2, 35.0, 50, false, Some("a"), &["A"]);
    slow.profiler = true;
    record(&mut f, slow.clone());
    assert_eq!(view(&f, None, None).suggestion.unwrap().code, "inconclusive");
    slow.mode = "mp".into();
    record(&mut f, slow);
    let v = view(&f, None, None);
    assert!(v.profiles[0].vs_baseline.is_none());
    assert_eq!(v.suggestion.unwrap().code, "inconclusive");
}

#[test]
fn a_last_spike_or_change_in_build_cannot_establish_a_trend() {
    let mut s = vec![m(1, 60.0, 16, false, Some("a"), &[]), m(2, 60.0, 16, false, Some("a"), &[]), m(3, 30.0, 50, false, Some("a"), &[])];
    assert!(trend(&s.iter().collect::<Vec<_>>()).is_none());
    s.push(m(4, 30.0, 50, false, Some("a"), &[]));
    s[3].build = "42.23.0".into();
    assert!(trend(&s.iter().collect::<Vec<_>>()).is_none());
}

#[test]
fn the_profilers_readings_give_the_mods_costing_most() {
    let mut acc = Acc::new(1, 0, PathBuf::from("x"), "zomboid");
    let prof = |a: f64, b: f64| ProfilerLive {
        in_game: true,
        fps: 55.0,
        worst_ms: 40,
        mods: vec![
            LiveMod { mod_id: Some("A".into()), name: "Alpha".into(), ms_per_s: a, ..Default::default() },
            LiveMod { mod_id: Some("B".into()), name: "Beta".into(), ms_per_s: b, ..Default::default() },
            LiveMod { mod_id: None, name: "".into(), ms_per_s: 1.0, ..Default::default() },
        ],
        ..Default::default()
    };
    for i in 0..10 {
        let sample = ProfilerLive { sampled_ms: (i + 1) * 2000, ..prof(2.0, 6.0 + i as f64) };
        acc.add(&LiveSnapshot { running: true, pid: Some(1), profiler: Some(sample), ..Default::default() }, (i + 1) * 2);
    }
    let r = acc.measurement(&Context::default());
    assert!(r.profiler);
    assert_eq!(r.fps_median, 55.0, "the profiler's frames when the Link says none");
    assert_eq!(r.top_mods[0].mod_id.as_deref(), Some("B"));
    assert_eq!(r.top_mods[0].ms_per_s, 10.5);
    assert_eq!(r.top_mods[1].name, "Alpha");
    assert_eq!(r.top_mods[2].mod_id, None, "the game's own Lua is shown, not blamed");
}

#[test]
fn the_log_says_the_build_the_mods_running_and_the_saves_load_time() {
    let log = "LOG  : General      f:0> version=42.22.2 3d39148846 2026-11-01\n\
LOG  : Mod          f:0> loading Z_StudioLink\n\
LOG  : Mod          f:0> loading ModA\n\
LOG  : General      f:0> game loading took 41 seconds\n";
    let c = context_from_log(log);
    assert_eq!(c.build, "42.22.2");
    assert_eq!(c.loaded, ["Z_StudioLink", "ModA"]);
    assert_eq!(c.load_game_secs, Some(41));
    assert!(c.log_read);
}

#[test]
fn a_profile_is_said_against_the_game_alone() {
    let base = m(1, 60.0, 20, true, None, &[]);
    assert_eq!(compare(&m(2, 58.0, 25, false, Some("a"), &[]), &base).verdict, "close");
    let c = compare(&m(2, 45.0, 25, false, Some("a"), &[]), &base);
    assert_eq!((c.verdict.as_str(), c.fps_percent), ("slower", 75.0));
    assert_eq!(compare(&m(2, 60.0, 60, false, Some("a"), &[]), &base).verdict, "much_slower", "long frames three times the game's");
    assert!(compare(&m(2, 60.0, 20, false, None, &[]), &base).same_build);
}

#[test]
fn a_lasting_slow_down_is_found_with_what_changed_then_and_a_single_spike_is_not() {
    let s = [
        m(1, 60.0, 20, false, Some("a"), &["A"]),
        m(2, 60.0, 22, false, Some("a"), &["A"]),
        m(3, 58.0, 50, false, Some("a"), &["A", "Big"]),
        m(4, 57.0, 48, false, Some("a"), &["A", "Big"]),
    ];
    let refs: Vec<&Measurement> = s.iter().collect();
    let t = trend(&refs).expect("found");
    assert_eq!((t.kind.as_str(), t.since, t.before_session), ("frame_longer", 3, 2));
    assert_eq!(t.before, 21.0);
    assert!(t.factor >= 2.0);
    assert_eq!(t.changes.len(), 1);
    assert_eq!((t.changes[0].kind.as_str(), t.changes[0].mod_id.as_str()), ("added", "Big"));

    let spike = [m(1, 60.0, 20, false, Some("a"), &[]), m(2, 60.0, 60, false, Some("a"), &[]), m(3, 60.0, 21, false, Some("a"), &[])];
    assert_eq!(trend(&spike.iter().collect::<Vec<_>>()), None, "one bad session is not a change");

    let fps = [m(1, 60.0, 20, false, Some("a"), &[]), m(2, 40.0, 25, false, Some("a"), &[]), m(3, 42.0, 25, false, Some("a"), &[])];
    assert_eq!(trend(&fps.iter().collect::<Vec<_>>()).unwrap().kind, "fps_lower");
    assert_eq!(trend(&fps[..1].iter().collect::<Vec<_>>()), None);
}

#[test]
fn one_suggestion_at_a_time() {
    let active = Some(("a".to_string(), "Main".to_string()));
    let code = |f: &PerformanceFile, a: Option<(String, String)>| view(f, a, None).suggestion.map(|s| s.code);
    // Nothing yet: measure the game alone first.
    let mut f = PerformanceFile::default();
    assert_eq!(code(&f, active.clone()).as_deref(), Some("measure_vanilla"));
    record(&mut f, m(1, 60.0, 20, true, None, &[]));
    // The active profile never measured.
    assert_eq!(code(&f, active.clone()).as_deref(), Some("measure_profile"));
    record(&mut f, m(2, 59.0, 22, false, Some("a"), &["A"]));
    assert_eq!(code(&f, active.clone()).as_deref(), Some("all_good"));
    // Slower than the game alone, no profiler: measure each mod.
    record(&mut f, m(3, 40.0, 24, false, Some("a"), &["A"]));
    record(&mut f, m(4, 41.0, 24, false, Some("a"), &["A"]));
    let v = view(&f, active.clone(), None);
    assert_eq!(v.profiles[0].vs_baseline.as_ref().unwrap().verdict, "much_slower", "41 fps of 60");
    assert_eq!(v.suggestion.unwrap().code, "trend", "the fps fell from session 3 on");
    let mut g = PerformanceFile::default();
    record(&mut g, m(1, 60.0, 20, true, None, &[]));
    record(&mut g, m(2, 40.0, 24, false, Some("a"), &["A"]));
    assert_eq!(code(&g, active.clone()).as_deref(), Some("turn_on_profiler"));
    let mut with_prof = m(3, 40.0, 24, false, Some("a"), &["A"]);
    with_prof.fps_median = 41.0;
    with_prof.profiler = true;
    with_prof.top_mods = vec![TopMod { mod_id: Some("A".into()), name: "Alpha".into(), ms_per_s: 8.0 }];
    record(&mut g, with_prof);
    let s = view(&g, active.clone(), None).suggestion.unwrap();
    assert_eq!((s.code.as_str(), s.mod_name.as_deref()), ("top_mod", Some("Alpha")));
    // The game alone measured on another build: measure it again first.
    let mut other = m(9, 41.0, 24, false, Some("a"), &["A"]);
    other.build = "42.23.0".into();
    record(&mut g, other);
    assert_eq!(code(&g, active).as_deref(), Some("remeasure"));
}

#[test]
fn the_view_puts_the_active_profile_first_with_its_name_now() {
    let mut f = PerformanceFile::default();
    record(&mut f, m(1, 60.0, 20, true, None, &[]));
    record(&mut f, m(2, 50.0, 20, false, Some("a"), &[]));
    record(&mut f, m(3, 50.0, 20, false, Some("b"), &[]));
    let v = view(&f, Some(("a".into(), "Renamed".into())), None);
    assert_eq!(v.baseline.as_ref().unwrap().session, 1);
    assert_eq!(v.profiles[0].profile_id, "a");
    assert!(v.profiles[0].active);
    assert_eq!(v.profiles[0].profile_name.as_deref(), Some("Renamed"));
    assert_eq!(v.profiles[1].profile_name.as_deref(), Some("Profile b"));
    assert_eq!(v.history.first().unwrap().session, 3, "newest first");
}

/// A player's Zomboid folder: their list, a profile, a save, options.
fn players_folder(t: &Path) -> PathBuf {
    let primary = t.join("Zomboid");
    fs::create_dir_all(primary.join("mods")).unwrap();
    fs::write(primary.join("mods/default.txt"), "VERSION = 1,\r\n\r\nmods\r\n{\r\n    mod = ModA,\r\n    mod = ModB,\r\n}\r\n").unwrap();
    fs::create_dir_all(primary.join("PZModStudio_Instances")).unwrap();
    fs::write(primary.join("PZModStudio_Instances/main.json"), r#"{"id":"main","name":"Main","active_mod_ids":["ModA","ModB"],"is_active":true}"#).unwrap();
    fs::create_dir_all(primary.join("Saves/Sandbox/World")).unwrap();
    fs::write(primary.join("Saves/Sandbox/World/mods.txt"), "ModA\nModB\n").unwrap();
    fs::write(primary.join("Saves/Sandbox/World/map_ver.bin"), [1u8, 2, 3]).unwrap();
    fs::write(primary.join("options.ini"), "fullScreen=true\nvsync=false\n").unwrap();
    primary
}

#[test]
fn measuring_the_game_alone_leaves_the_players_list_profiles_and_saves_untouched() {
    let t = temp("vanilla");
    let primary = players_folder(&t);
    let game = t.join("lib/steamapps/common/ProjectZomboid");
    fs::create_dir_all(&game).unwrap();
    let before = tree(&primary);

    let d = vanilla::dir(&primary);
    assert_eq!(vanilla::problem(&d, &primary, &game), None);
    vanilla::prepare(&primary, &d).unwrap();
    // Again (the next measurement): still fine, still nothing written in the player's folder.
    assert_eq!(vanilla::problem(&d, &primary, &game), None, "the Studio's own folder can be used again");
    vanilla::prepare(&primary, &d).unwrap();
    assert_eq!(tree(&primary), before, "not one byte of the player's Zomboid folder changed");

    // Its own folder, beside the player's, not inside it.
    assert!(!d.starts_with(&primary) && !same_dir(&d, &primary));
    assert_eq!(d.file_name().unwrap().to_string_lossy(), "Zomboid_vanilla");
    let list = crate::load_order::ini_parser::try_parse_default_txt(&d.join("mods/default.txt")).unwrap();
    assert_eq!(list, vec![crate::studio_link::LINK_MOD_ID.to_string()], "only the Link, which measures the frames");
    assert_eq!(fs::read(d.join("options.ini")).unwrap(), fs::read(primary.join("options.ini")).unwrap(), "the same settings");
    assert!(d.join("mods").join(crate::studio_link::LINK_MOD_ID).join("42/mod.info").is_file());
    assert!(!d.join("Saves").exists() && !d.join("PZModStudio_Instances").exists());
    assert_eq!(folder_kind(&primary, &d), "vanilla");
    assert_eq!(folder_kind(&primary, &primary), "zomboid");

    // The game is pointed at that folder; the player's is never named.
    let args = vanilla::launch_args(&d, &[]);
    assert_eq!(args[0], format!("-cachedir={}", d.to_string_lossy().replace('\\', "/")));
    assert!(args.iter().any(|a| a == "-modfolders"));
    assert!(!args.iter().any(|a| a.contains(&*primary.to_string_lossy().replace('\\', "/")) && !a.contains("_vanilla")));
    assert_eq!(vanilla::launch_args(&d, &["-modfolders".into(), "mods,workshop,steam".into()]).len(), 1, "the folder order given once");

    // A folder inside the player's is refused.
    assert!(vanilla::problem(&primary.join("sub"), &primary, &game).is_some());
    let _ = fs::remove_dir_all(&t);
}

#[test]
fn a_session_in_the_studios_folder_is_kept_as_the_game_alone_when_it_closes() {
    let t = temp("observe");
    let primary = players_folder(&t);
    let d = vanilla::dir(&primary);
    vanilla::prepare(&primary, &d).unwrap();
    fs::write(d.join("console.txt"), "LOG  : General      f:0> version=42.22.2 abc\nLOG  : Mod          f:0> loading Z_StudioLink\nLOG  : General      f:0> game loading took 30 seconds\n").unwrap();
    let before = tree(&primary);
    // Four minutes in a game, then the game closes.
    for i in 0..120u64 {
        observe(&primary, Some(&d), &snap(10_000 + i * 2, 60.0, 25, 1500, 4000), 10_000 + i * 2);
    }
    assert!(current().is_some_and(|c| c.enough && c.folder == "vanilla"));
    observe(&primary, None, &LiveSnapshot::default(), 10_300);
    assert!(current().is_none());
    let f = load(&primary);
    assert_eq!(f.sessions.len(), 1);
    let s = &f.sessions[0];
    assert!(s.vanilla && s.profile_id.is_none());
    assert_eq!((s.build.as_str(), s.load_game_secs, s.mods_on), ("42.22.2", Some(30), 0));
    // The only file the measurement adds to the player's folder is the Studio's own record.
    let mut after = tree(&primary);
    assert!(after.remove(FILE).is_some());
    assert_eq!(after, before);
    let _ = fs::remove_dir_all(&t);
}
