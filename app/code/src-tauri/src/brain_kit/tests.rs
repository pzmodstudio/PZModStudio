use super::glossary::{chip_of, glossary, kinds_of, LANGUAGES};
use super::mod_graph::{build, neighbours};
use super::perf_drift::{changepoint, drifts, series, with_versions, Point};
use super::search::{doc, search};
use crate::performance::{list_changes, Measurement, TopMod};
use serde_json::json;
use std::collections::BTreeMap;

#[test]
fn every_kind_has_words_in_every_language_and_a_chip() {
    for (kind, k) in &glossary().kinds {
        for lang in LANGUAGES {
            assert!(k.words.get(*lang).is_some_and(|w| !w.is_empty()), "{} has no {} words", kind, lang);
        }
        assert!(["crash", "slow", "errors"].contains(&k.chip.as_str()), "{}", kind);
    }
}

#[test]
fn the_players_words_become_the_brains_kinds() {
    let cases = [
        ("se me crashea todo el tiempo", "crash"),
        ("el juego no arranca", "failed_to_start"),
        ("laguea mucho desde ayer", "slow"),
        ("se traba al cargar la partida", "load"),
        ("Se cierra solo!", "crash"),
        ("won't launch after the update", "failed_to_start"),
        ("stuck loading forever", "load"),
        ("o jogo fecha sozinho", "crash"),
        ("ça rame en ville", "slow"),
        ("Das Spiel stürzt ab", "crash"),
        ("игра вылетает", "crash"),
        ("一直加载", "load"),
        ("se tilda y no responde", "freeze"),
        ("out of memory again", "oom"),
        ("me tira error rojo", "error"),
    ];
    for (text, kind) in cases {
        assert_eq!(kinds_of(text).first().map(String::as_str), Some(kind), "{}", text);
    }
}

#[test]
fn a_longer_phrase_wins_over_the_words_inside_it_and_short_words_are_whole() {
    assert_eq!(kinds_of("se traba al cargar"), vec!["load"]);
    assert_eq!(kinds_of("se traba"), vec!["freeze"]);
    assert!(kinds_of("rampa").is_empty());
    assert!(kinds_of("lagrimas").is_empty());
    assert_eq!(kinds_of("no arranca y despues laguea"), vec!["failed_to_start", "slow"]);
    assert_eq!(chip_of("load"), Some("slow"));
}

fn session(at: u64, build: &str, tops: &[(&str, f64)], mods: &[&str]) -> Measurement {
    Measurement {
        session: at,
        build: build.into(),
        profiler: true,
        minutes: 30.0,
        mods: mods.iter().map(|s| s.to_string()).collect(),
        top_mods: tops.iter().map(|(id, ms)| TopMod { mod_id: Some(id.to_string()), name: id.to_uppercase(), ms_per_s: *ms }).collect(),
        ..Default::default()
    }
}

fn pts(v: &[f64]) -> Vec<Point> {
    v.iter().enumerate().map(|(i, x)| Point { session: i as u64, ms_per_s: *x, below_top: false }).collect()
}

#[test]
fn a_step_is_found_where_it_is_and_noise_is_not_a_step() {
    let s = changepoint(&pts(&[1.0, 1.2, 0.9, 3.1, 3.4, 3.0])).expect("step");
    assert_eq!((s.at, s.up), (3, true));
    assert!(changepoint(&pts(&[1.0, 2.5, 0.9, 2.4, 1.1, 2.6])).is_none());
    assert!(changepoint(&pts(&[1.0, 1.1, 1.3, 1.2])).is_none());
    assert!(changepoint(&pts(&[1.0, 1.0, 3.0])).is_none());
    assert!(changepoint(&pts(&[0.1, 0.2, 0.5, 0.6])).is_none());
}

#[test]
fn a_mod_slower_right_after_its_own_update_is_likely_and_names_the_versions() {
    let mods = ["a", "b", "c"];
    let s = vec![
        session(100, "42.21", &[("a", 1.0), ("b", 0.8)], &mods),
        session(200, "42.21", &[("a", 1.1), ("b", 0.7)], &mods),
        session(300, "42.21", &[("a", 0.9), ("b", 0.8)], &mods),
        session(400, "42.21", &[("a", 3.0), ("b", 0.8)], &mods),
        session(500, "42.21", &[("a", 3.2), ("b", 0.7)], &mods),
    ];
    let versions = |at: u64| BTreeMap::from([("a".to_string(), if at >= 400 { "2.0" } else { "1.0" }.to_string())]);
    let d = drifts(&s, &with_versions(&versions));
    assert_eq!(d.len(), 1);
    let x = &d[0];
    assert_eq!((x.mod_id.as_str(), x.direction.as_str(), x.cause.as_str(), x.honesty.as_str()), ("a", "slower", "mod_update", "likely"));
    assert_eq!((x.before_session, x.since, x.before, x.after), (300, 400, 1.0, 3.1));
    assert!(x.changes.iter().any(|c| c.kind == "updated" && c.from == "1.0" && c.to == "2.0"));
}

#[test]
fn after_a_game_update_it_is_a_guess_and_the_game_alone_is_left_out() {
    let mods = ["a"];
    let mut s = vec![
        session(1, "42.21", &[("a", 1.0)], &mods),
        session(2, "42.21", &[("a", 1.0)], &mods),
        session(3, "42.22", &[("a", 2.5)], &mods),
        session(4, "42.22", &[("a", 2.6)], &mods),
    ];
    let mut alone = session(5, "42.22", &[("a", 9.0)], &mods);
    alone.vanilla = true;
    s.push(alone);
    let d = drifts(&s, &list_changes);
    assert_eq!((d[0].cause.as_str(), d[0].honesty.as_str(), d[0].sessions_after), ("game_update", "guess", 2));
}

#[test]
fn a_mod_below_the_top_five_counts_as_at_most_the_fifth_and_never_makes_a_step_up() {
    let mods = ["a", "b"];
    let s = vec![
        session(1, "", &[("b", 1.0)], &mods),
        session(2, "", &[("b", 1.0)], &mods),
        session(3, "", &[("a", 4.0), ("b", 1.0)], &mods),
        session(4, "", &[("a", 4.0), ("b", 1.0)], &mods),
    ];
    let a = series(&s).into_iter().find(|x| x.mod_id == "a").expect("a");
    assert_eq!(a.points.iter().filter(|p| p.below_top).count(), 2);
    assert_eq!(drifts(&s, &list_changes)[0].cause, "nothing_seen");
    let back = vec![
        session(1, "", &[("a", 4.0), ("b", 1.0)], &mods),
        session(2, "", &[("a", 4.0), ("b", 1.0)], &mods),
        session(3, "", &[("b", 1.0)], &mods),
        session(4, "", &[("b", 1.0)], &mods),
    ];
    assert_eq!(drifts(&back, &list_changes)[0].direction, "faster");
    let hidden = vec![
        session(1, "", &[("b", 1.0)], &mods),
        session(2, "", &[("b", 1.0)], &mods),
        session(3, "", &[("b", 3.0)], &mods),
        session(4, "", &[("b", 3.0)], &mods),
    ];
    assert!(drifts(&hidden, &list_changes).iter().all(|d| d.mod_id != "a"));
}

fn list(ids: &[&str]) -> Vec<String> {
    ids.iter().map(|s| s.to_string()).collect()
}

#[test]
fn neighbours_come_by_requires_then_order_and_mods_always_on_add_nothing() {
    let mut sessions = Vec::new();
    for i in 0..10 {
        let mut s = list(&["base", "lib", "x"]);
        if i % 2 == 0 {
            s.extend(list(&["patch_a", "a"]));
        } else {
            s.push("other".into());
        }
        sessions.push(s);
    }
    let requires = BTreeMap::from([("x".to_string(), list(&["lib"])), ("lib".to_string(), list(&["core"]))]);
    let g = build(&sessions, &requires);
    assert!(g.edges.values().all(|e| !(e.together > 0.0 && (e.a == "base" || e.b == "base"))));
    let n = neighbours(&g, &list(&["x"]), 10);
    assert_eq!(n[0].mod_id, "lib");
    assert_eq!(n[0].why, vec!["required_by_it", "next_in_load_order"]);
    let core = n.iter().find(|m| m.mod_id == "core").expect("two hops");
    assert_eq!((core.hops, core.via.as_str()), (2, "lib"));
    let a = neighbours(&g, &list(&["a"]), 10);
    assert_eq!(a[0].mod_id, "patch_a");
    assert!(a[0].why.contains(&"on_together".to_string()));
    assert!(a.iter().all(|m| m.mod_id != "other"));
}

#[test]
fn the_graph_is_the_same_twice_and_empty_without_sessions() {
    let s = vec![list(&["a", "b"]), list(&["a", "b"]), list(&["c"])];
    let one = neighbours(&build(&s, &BTreeMap::new()), &list(&["a"]), 5);
    assert_eq!(one, neighbours(&build(&s, &BTreeMap::new()), &list(&["a"]), 5));
    assert!(neighbours(&build(&[], &BTreeMap::new()), &list(&["a"]), 5).is_empty());
}

#[test]
fn search_reads_the_players_words_and_mod_names() {
    let docs = vec![
        doc("learned_error", "tsarslib", "Lua error in a vehicle file", "attempted index of nil", &["error"], Some(10), json!({})),
        doc("insight", "", "load_slower", "secs 190", &["load"], Some(20), json!({})),
        doc("perf_drift", "hydrocraft", "perf_drift_slower", "slower mod_update", &["slow"], Some(30), json!({})),
        doc("insight", "", "failed_to_start", "", &["failed_to_start"], Some(40), json!({})),
    ];
    let r = search(&docs, "se traba al cargar", 5);
    assert_eq!(r.kinds, vec!["load"]);
    assert_eq!(r.found[0].doc.title, "load_slower");
    let r = search(&docs, "hydrocraft laguea", 5);
    assert_eq!(r.found[0].doc.mod_id, "hydrocraft");
    assert!(r.found[0].matched.contains(&"mod:hydrocraft".to_string()));
    assert_eq!(search(&docs, "no arranca", 5).found[0].doc.title, "failed_to_start");
    assert_eq!(search(&docs, "vehicle", 5).found[0].doc.mod_id, "tsarslib");
    assert!(search(&docs, "hola", 5).found.is_empty());
}

#[test]
fn the_brain_tools_are_listed_and_answer_without_a_zomboid_folder() {
    let _home = crate::zomboid_folder::empty_test_home();
    let names: Vec<String> = crate::mcp::brain_tools::tools().into_iter().map(|t| t.name).collect();
    assert_eq!(names, vec!["brain_perf_drift", "brain_mod_graph", "brain_search"]);
    for n in &names {
        assert!(crate::mcp::tools::DOCTOR_READ_TOOLS.contains(&n.as_str()));
    }
    let r = crate::mcp::tools::execute_tool("brain_search", json!({}));
    assert!(r.is_error);
    let r = crate::mcp::tools::execute_tool("brain_mod_graph", json!({ "mod_ids": [] }));
    assert!(r.is_error);
}
