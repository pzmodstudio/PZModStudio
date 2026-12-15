use super::*;
use crate::rules::doubts;

pub(crate) fn session(l: &mut Learned, started: u64, mods: &[&str], bad: bool) {
    let mut s = LearnedSession { id: started.to_string(), started, kind: "client".into(), build: "42.22.2".into(), reached: "game".into(), oom: bad, last_line: started + 600, ..Default::default() };
    for m in mods {
        let at = l.ids.iter().position(|x| x == m).unwrap_or_else(|| {
            l.ids.push(m.to_string());
            l.ids.len() - 1
        });
        s.loaded.push(at as u32);
    }
    l.sessions.push(s);
}

fn at() -> Replay {
    Replay::new(1_000_000, 9)
}

#[test]
fn the_mod_on_in_the_sessions_that_fail_is_the_suspect() {
    let mut l = Learned::default();
    let base = ["A", "B", "C", "D", "E", "F"];
    let with_bad = ["A", "B", "C", "D", "E", "F", "Bad"];
    for n in 0..6 {
        session(&mut l, 100 + n, &base, false);
    }
    for n in 0..5 {
        session(&mut l, 200 + n, &with_bad, true);
    }
    session(&mut l, 300, &with_bad, false);
    let s = suspects(&l, "42.22", "any", None, &at());
    assert_eq!(s[0].mod_id, "Bad");
    assert_eq!((s[0].with, s[0].with_bad, s[0].without, s[0].without_bad, s[0].confidence.as_str()), (6, 5, 6, 0, "sure"));
    assert!(s.iter().all(|x| x.mod_id == "Bad"), "mods on in every session are never named");
    assert!(s[0].settle_off.is_empty(), "nothing left to settle");
}

#[test]
fn mods_always_on_together_are_one_suspect_and_many_comparisons_raise_the_bar() {
    let mut l = Learned::default();
    for n in 0..6 {
        session(&mut l, 100 + n, &["A", "B"], false);
    }
    for n in 0..5 {
        session(&mut l, 200 + n, &["A", "B", "Pack1", "Pack2"], true);
    }
    let s = suspects(&l, "42.22", "any", None, &at());
    assert_eq!((s[0].mod_id.as_str(), s[0].together.clone()), ("Pack1", vec!["Pack2".to_string()]));
    assert_eq!(s[0].settle_off, "Pack1", "one game without one of them splits the pair");
    let mut l = Learned::default();
    for n in 0..40u64 {
        let own = format!("M{}", n);
        let mine: Vec<&str> = if n == 0 { vec!["X", own.as_str()] } else { vec![own.as_str()] };
        session(&mut l, 100 + n, &mine, false);
    }
    for n in 0..6u64 {
        session(&mut l, 300 + n, &["X", "P1", "P2", "P3", "P4", "P5"], n < 3);
    }
    for n in 0..9u64 {
        session(&mut l, 400 + n, &["Y", "Q1", "Q2", "Q3", "Q4", "Q5"], n == 0);
    }
    let s = suspects(&l, "42.22", "any", None, &at());
    assert!(s.iter().all(|x| x.confidence != "sure"), "3 of 7 among 40 mods is never sure: {:?}", s);
}

#[test]
fn a_mod_often_on_beside_the_culprit_is_told_apart_or_called_a_twin() {
    let mut l = Learned::default();
    let mut rng = Replay::new(0, 3).rng(5);
    for n in 0..80u64 {
        let culprit = n % 2 == 0;
        let friend = if n % 10 == 0 { !culprit } else { culprit };
        let mut mods = vec!["Base"];
        if culprit {
            mods.push("Culprit");
        }
        if friend {
            mods.push("Friend");
        }
        let bad = rng.unit() < if culprit { 0.6 } else { 0.05 };
        session(&mut l, 1000 + n * 10, &mods, bad);
    }
    let s = suspects(&l, "42.22", "any", None, &at());
    assert_eq!(s[0].mod_id, "Culprit", "{:?}", s);
    let friend = s.iter().find(|x| x.mod_id == "Friend");
    assert!(friend.is_none_or(|f| f.chance < s[0].chance && f.confidence != "sure"), "{:?}", s);
}

#[test]
fn one_bad_game_is_not_enough_and_says_what_would_settle_it() {
    let mut l = Learned::default();
    for n in 0..8 {
        session(&mut l, 100 + n, &["A"], false);
    }
    session(&mut l, 200, &["A", "New"], true);
    let s = suspects(&l, "42.22", "any", None, &at());
    assert!(s.is_empty(), "{:?}", s);
    let d = doubts::doubts(&l, "42.22", &at(), &[], &[]);
    assert_eq!(d[0].kind, "not_enough");
    assert_eq!(d[0].settle_off, "New");
}

#[test]
fn the_same_input_and_clock_give_the_same_answer() {
    let mut l = Learned::default();
    for n in 0..10 {
        session(&mut l, 100 + n, &["A", "T1", "T2"][..if n % 3 == 0 { 1 } else { 3 }], n % 3 != 0 && n % 2 == 0);
    }
    let a = suspects(&l, "42.22", "any", None, &replay(&l, 1_000_000));
    let b = suspects(&l, "42.22", "any", None, &replay(&l, 1_000_000));
    assert_eq!(a, b);
    assert_eq!(replay(&l, 5), replay(&l, 5));
}
