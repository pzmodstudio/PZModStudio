use super::{Case, Check};

const METRICS: &[(&str, &str)] = &[
    ("session", "Bad sessions told right"),
    ("suspect", "Suspects right"),
    ("onset", "Onset (what changed) right"),
    ("closed", "Learned errors found / closed right"),
    ("fix", "Fix verdicts right"),
    ("game_update", "Game update insight right"),
    ("play", "Blocked Play (pre-launch warning) right"),
    ("card", "Monitor cards true (wanted there, forbidden absent)"),
    ("card_count", "Monitor card counts right"),
    ("finding", "Mod check findings true"),
    ("action", "Buttons offered on findings right"),
    ("perf_drift", "Performance drifts right"),
    ("graph", "Mod graph neighbours right"),
];

fn pick<'a>(cases: &'a [Case], results: &'a [Vec<Check>], set: Option<&'a str>) -> impl Iterator<Item = &'a Check> + 'a {
    cases.iter().zip(results).filter(move |(c, _)| set.is_none_or(|s| c.set == s)).flat_map(|(_, r)| r.iter())
}

fn ratio<'a>(checks: impl Iterator<Item = &'a Check>) -> String {
    let (mut ok, mut all) = (0, 0);
    for c in checks {
        all += 1;
        ok += c.ok as u32;
    }
    if all == 0 {
        "-".into()
    } else {
        format!("{}/{}", ok, all)
    }
}

fn count<'a>(checks: impl Iterator<Item = &'a Check>, f: impl Fn(&Check) -> bool) -> usize {
    checks.filter(|c| f(c)).count()
}

fn cell(s: &str) -> String {
    s.replace('|', "/").replace('\n', " ")
}

pub fn markdown(cases: &[Case], results: &[Vec<Check>], date: &str, version: &str, calibration: &str) -> String {
    let sets = [Some("tune"), Some("held"), None];
    let n = |s: &str| cases.iter().filter(|c| c.set == s).count();
    let mut out = String::new();
    out.push_str("# Brain scorecard\n\n");
    out.push_str(&format!(
        "Date: {}. App version: {}. Cases: {} ({} tuning, {} held out). Made by `npm run brain:judge`; see docs/BRAIN-JUDGE.md.\n\n",
        date,
        version,
        cases.len(),
        n("tune"),
        n("held")
    ));
    out.push_str("| Score | Tuning | Held out | All |\n|---|---|---|---|\n");
    for (metric, label) in METRICS {
        let row: Vec<String> = sets.iter().map(|s| ratio(pick(cases, results, *s).filter(|c| c.metric == *metric))).collect();
        out.push_str(&format!("| {} | {} | {} | {} |\n", label, row[0], row[1], row[2]));
    }
    let all: Vec<String> = sets.iter().map(|s| ratio(pick(cases, results, *s))).collect();
    out.push_str(&format!("| **All checks** | {} | {} | {} |\n", all[0], all[1], all[2]));
    let tally = |f: &dyn Fn(&Check) -> bool| -> Vec<String> { sets.iter().map(|s| count(pick(cases, results, *s), f).to_string()).collect() };
    let alarms = tally(&|c: &Check| c.alarm);
    let closed = tally(&|c: &Check| c.early && c.metric == "closed");
    let worked = tally(&|c: &Check| c.early && c.metric == "fix");
    out.push_str(&format!("| False alarms (lower is better) | {} | {} | {} |\n", alarms[0], alarms[1], alarms[2]));
    out.push_str(&format!("| Closed too early (lower is better) | {} | {} | {} |\n", closed[0], closed[1], closed[2]));
    out.push_str(&format!("| Fix called \"worked\" too early (lower is better) | {} | {} | {} |\n\n", worked[0], worked[1], worked[2]));
    out.push_str(&format!("{}\n\n", calibration));
    out.push_str("## Cases\n\n| Case | Set | Right | What went wrong |\n|---|---|---|---|\n");
    for (case, checks) in cases.iter().zip(results) {
        let wrong: Vec<String> = checks.iter().filter(|c| !c.ok).map(|c| format!("{}: {}", c.metric, cell(&c.note))).collect();
        let right = checks.iter().filter(|c| c.ok).count();
        out.push_str(&format!("| {} | {} | {}/{} | {} |\n", case.id, case.set, right, checks.len(), if wrong.is_empty() { "-".into() } else { wrong.join("; ") }));
    }
    out
}
