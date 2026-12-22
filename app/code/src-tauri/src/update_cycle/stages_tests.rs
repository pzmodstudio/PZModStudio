use super::*;

#[derive(Deserialize)]
struct Expect {
    key: String,
    phase: String,
    current: Option<String>,
    states: Vec<String>,
    #[serde(default)]
    done: Option<bool>,
    #[serde(default)]
    try_it: Option<String>,
    /// (step, state, detail) of each note.
    #[serde(default)]
    protected: Option<Vec<(String, String, Option<String>)>>,
}

#[derive(Deserialize)]
struct Case {
    name: String,
    facts: Facts,
    expect: Vec<Expect>,
}

fn cases() -> Vec<Case> {
    serde_json::from_str(include_str!("testdata/cycles.json")).unwrap()
}

#[test]
fn each_event_walks_its_steps_from_the_facts_on_disk() {
    let cases = cases();
    assert!(cases.len() >= 14);
    for c in cases {
        let got = cycles(&c.facts);
        assert_eq!(got.len(), c.expect.len(), "{}: {:?}", c.name, got);
        for (g, e) in got.iter().zip(&c.expect) {
            assert_eq!(g.key, e.key, "{}", c.name);
            assert_eq!(g.phase, e.phase, "{}", c.name);
            assert_eq!(g.current, e.current, "{}", c.name);
            assert_eq!(g.steps.iter().map(|s| s.state.clone()).collect::<Vec<_>>(), e.states, "{}", c.name);
            if let Some(d) = e.done {
                assert_eq!(g.done, d, "{}", c.name);
            }
            if let Some(t) = &e.try_it {
                assert_eq!(&g.try_it, t, "{}", c.name);
            }
            if let Some(p) = &e.protected {
                let got: Vec<_> = g.protected.iter().map(|n| (n.step.clone(), n.state.clone(), n.detail.clone())).collect();
                assert_eq!(&got, p, "{}", c.name);
            }
        }
    }
}

#[test]
fn a_step_that_cannot_be_done_says_why() {
    let cases = cases();
    let moved = cases.iter().find(|c| c.name.starts_with("Steam moved")).unwrap();
    let cycle = &cycles(&moved.facts)[0];
    assert_eq!(cycle.steps[0].reason.as_deref(), Some("steam_moved"));
    assert_eq!(cycle.steps[2].state, "todo", "mods are kept whatever branch the game is on");
}

#[test]
fn only_the_protective_steps_are_recommended() {
    let cases = cases();
    let first = cases.iter().find(|c| c.name.starts_with("a new pre-release")).unwrap();
    let cycle = &cycles(&first.facts)[0];
    let optional: Vec<_> = cycle.steps.iter().filter(|s| s.optional).map(|s| s.id.as_str()).collect();
    assert_eq!(optional, ["switch", "data", "play"]);
    assert_eq!(cycle.steps[5].reason.as_deref(), Some("needs_switch"));
}

#[test]
fn a_skip_undone_brings_the_step_back() {
    let cases = cases();
    let skipped = cases.iter().find(|c| c.name.starts_with("a skipped recommended step")).unwrap();
    let mut facts = skipped.facts.clone();
    let mut file = crate::update_cycle::CycleFile { marks: facts.marks.clone(), ..Default::default() };
    crate::update_cycle::commands::set_mark(&mut file, "pre_release:42.24", "skip:freeze", false).unwrap();
    facts.marks = file.marks;
    let cycle = &cycles(&facts)[0];
    assert_eq!(cycle.steps[0].state, "current");
    assert_eq!(cycle.current.as_deref(), Some("freeze"));
    assert!(!cycle.done);
    assert_eq!(cycle.phase, "prepare");
}

#[test]
fn a_skip_never_hides_what_the_disk_says_is_done() {
    let cases = cases();
    let c = cases.iter().find(|c| c.name.starts_with("protected and not trying")).unwrap();
    let mut facts = c.facts.clone();
    facts.marks.insert("pre_release:42.24".into(), vec!["skip:freeze".into()]);
    assert_eq!(cycles(&facts)[0].steps[0].state, "done");
}

fn event(at: u64, kind: &str, version: &str, installed: &str, branch: &str) -> BuildEvent {
    BuildEvent { at, kind: kind.into(), version: Some(version.into()), branch: branch.into(), installed_version: Some(installed.into()), installed_branch: Some(branch.into()), will_update: false, text: String::new() }
}

#[test]
fn a_pre_release_closes_once_the_stable_build_reaches_it() {
    let mut f = Facts {
        now: 9000,
        events: vec![event(1000, "pre_release_new", "42.23.0-RC4", "42.22.2", "public"), event(8000, "game_updated", "42.23.0", "42.23.0", "public")],
        installed_version: Some("42.23.0".into()),
        steam_branch: Some("public".into()),
        steam_chosen: Some("public".into()),
        pre_release_active: true,
        pre_release_version: Some("42.23.0-RC4".into()),
        ..Default::default()
    };
    let keys = |f: &Facts| cycles(f).into_iter().map(|c| c.key).collect::<Vec<_>>();
    assert_eq!(keys(&f), ["game_update:42.23"]);
    f.installed_version = Some("42.24.1".into());
    assert_eq!(keys(&f), ["game_update:42.23"], "a later stable closes it too");
    f.events.truncate(1);
    f.installed_version = Some("42.23.0-RC4".into());
    f.steam_branch = Some("unstable".into());
    assert_eq!(keys(&f), ["pre_release:42.23"], "still a pre-release while the stable is older");
}

#[test]
fn switching_to_preview_does_not_start_post_update_checks() {
    let f = Facts {
        now: 9000,
        events: vec![event(8000, "game_updated", "42.23.0", "42.23.0", "pre-release")],
        ..Default::default()
    };
    assert!(cycles(&f).is_empty());
}
