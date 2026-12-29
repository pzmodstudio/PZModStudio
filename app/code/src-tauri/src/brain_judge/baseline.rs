use super::{Case, Check};
use serde::Deserialize;
use std::collections::BTreeMap;

#[derive(Deserialize)]
struct Baseline {
    version: String,
    perfect_cases: BTreeMap<String, usize>,
}

pub struct Comparison {
    pub version: String,
    pub covered: usize,
    pub additional: usize,
    pub regressions: Vec<String>,
}

pub fn compare(sets: &[&str], cases: &[Case], results: &[Vec<Check>]) -> Comparison {
    let baseline: Baseline = serde_json::from_str(include_str!("../../brain-judge/baseline.json")).expect("invalid brain judge baseline");
    assert_eq!(cases.len(), results.len());
    let current: BTreeMap<_, _> = cases.iter().zip(results).map(|(c, checks)| (format!("{}/{}", c.set, c.id), checks)).collect();
    assert_eq!(current.len(), cases.len(), "duplicate case id within one split");
    let mut comparison = Comparison {
        version: baseline.version,
        covered: 0,
        additional: current.keys().filter(|key| !baseline.perfect_cases.contains_key(*key)).count(),
        regressions: vec![],
    };
    for (key, expected) in baseline.perfect_cases {
        if !key.split_once('/').is_some_and(|(set, _)| sets.contains(&set)) {
            continue;
        }
        let Some(checks) = current.get(&key) else {
            comparison.regressions.push(format!("{key} missing"));
            continue;
        };
        comparison.covered += 1;
        let wrong = checks.iter().filter(|c| !c.ok).count();
        if checks.len() < expected || wrong > 0 {
            comparison.regressions.push(format!("{key} ({wrong} wrong, {} checks, minimum {expected})", checks.len()));
        }
    }
    comparison
}

#[test]
fn regression_cannot_hide_behind_more_cases_or_a_changed_denominator() {
    let case = Case { id: "clean-history-control".into(), set: "tune".into(), ..Default::default() };
    let other = Case { id: "extra".into(), ..case.clone() };
    let good = Check::new("session", true, String::new());
    let mut wrong = good.clone();
    wrong.ok = false;
    let report = compare(&["tune"], &[case.clone(), other], &[vec![good.clone(), good.clone(), good.clone(), wrong], vec![good.clone(); 20]]);
    assert_eq!(report.additional, 1);
    assert!(report.regressions.iter().any(|e| e.contains("clean-history-control (1 wrong")));
    assert!(!report.regressions.iter().any(|e| e.starts_with("held/")));
    assert!(report.regressions.iter().any(|e| e.ends_with(" missing")));
    let reduced = compare(&["tune"], &[case], &[vec![good]]);
    assert!(reduced.regressions.iter().any(|e| e.contains("clean-history-control (0 wrong")));
}
