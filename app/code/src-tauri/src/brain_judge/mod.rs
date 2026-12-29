mod brain;
mod baseline;
mod calibrate;
mod cards;
mod extra;
mod mods;
mod score;
mod sessions;

use serde::Deserialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct ModSpec {
    pub name: Option<String>,
    pub version: Option<String>,
    pub changed: Option<String>,
    pub requires: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct ErrSpec {
    #[serde(rename = "mod")]
    pub mod_id: String,
    #[serde(rename = "fn")]
    pub func: String,
    pub msg: String,
    pub file: String,
    pub line: u32,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct SessionSpec {
    pub log: Option<String>,
    pub server: bool,
    pub at: String,
    pub build: Option<String>,
    pub mods: Vec<String>,
    pub reached: String,
    pub exit: bool,
    pub minutes: u64,
    pub errors: Vec<ErrSpec>,
    pub fatal: bool,
    pub oom: bool,
    pub pattern: Option<String>,
    pub repeat: Option<u32>,
    pub every_hours: Option<u64>,
    pub bad: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct FixSpec {
    pub at: String,
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub action: String,
    pub keyed: bool,
    pub worked: bool,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct IssueSpec {
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub found: Option<bool>,
    pub closed: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct OnsetSpec {
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub first: String,
    pub max_changes: Option<usize>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct CardSpec {
    pub log: Option<String>,
    #[serde(rename = "mod")]
    pub mod_name: Option<Value>,
    pub text: Option<String>,
    pub count: Option<u64>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct FindingSpec {
    pub code: String,
    #[serde(rename = "mod")]
    pub mod_id: Option<String>,
    pub severity: Option<String>,
    pub state: Option<String>,
    pub actions: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct Expect {
    pub suspect: Option<Value>,
    pub onset: Option<OnsetSpec>,
    pub issues: Vec<IssueSpec>,
    pub game_update: Option<Vec<String>>,
    pub block_play: Option<bool>,
    pub cards: Vec<CardSpec>,
    pub no_cards: Vec<CardSpec>,
    pub findings: Vec<FindingSpec>,
    pub no_findings: Vec<FindingSpec>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct Case {
    pub id: String,
    pub about: String,
    pub source: String,
    pub kind: String,
    pub build: String,
    pub mods: BTreeMap<String, ModSpec>,
    pub lists: BTreeMap<String, Vec<String>>,
    pub sessions: Vec<SessionSpec>,
    pub fixes: Vec<FixSpec>,
    pub active: Vec<String>,
    pub api: Vec<String>,
    pub expect: Expect,
    #[serde(skip)]
    pub dir: PathBuf,
    #[serde(skip)]
    pub set: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Check {
    pub metric: &'static str,
    pub ok: bool,
    pub alarm: bool,
    pub early: bool,
    pub abstention: bool,
    pub expected_success: bool,
    pub extra_actions: usize,
    pub note: String,
}

impl Check {
    pub fn new(metric: &'static str, ok: bool, note: String) -> Check {
        Check { metric, ok, alarm: false, early: false, abstention: false, expected_success: false, extra_actions: 0, note }
    }
    pub fn alarm(mut self, on: bool) -> Check {
        self.alarm = on;
        self
    }
    pub fn early(mut self, on: bool) -> Check {
        self.early = on;
        self
    }
}

pub fn cases_root() -> PathBuf {
    match std::env::var_os("BRAIN_JUDGE_CASES") {
        Some(dir) => PathBuf::from(dir),
        None => Path::new(env!("CARGO_MANIFEST_DIR")).join("brain-judge"),
    }
}

pub fn load_cases(root: &Path, sets: &[&str]) -> Vec<Case> {
    let mut out = Vec::new();
    for set in sets {
        let mut dirs: Vec<PathBuf> = std::fs::read_dir(root.join(set)).map(|r| r.flatten().map(|e| e.path()).filter(|p| p.join("case.json").is_file()).collect()).unwrap_or_default();
        dirs.sort();
        for dir in dirs {
            let text = std::fs::read_to_string(dir.join("case.json")).unwrap_or_default();
            let mut case: Case = serde_json::from_str(&text).unwrap_or_else(|e| panic!("{}: {}", dir.display(), e));
            case.dir = dir;
            case.set = set.to_string();
            out.push(case);
        }
    }
    out
}

pub fn run_case(case: &Case) -> Vec<Check> {
    match case.kind.as_str() {
        "mods" => mods::run(case),
        "perf" => extra::run_perf(case),
        "graph" => extra::run_graph(case),
        _ => brain::run(case),
    }
}

pub fn judge(sets: &[&str]) -> (Vec<Case>, Vec<Vec<Check>>) {
    let cases = load_cases(&cases_root(), sets);
    let results = cases.iter().map(run_case).collect();
    (cases, results)
}

#[test]
fn brain_judge_scorecard() {
    let _home = crate::zomboid_folder::empty_test_home();
    let only = std::env::var("BRAIN_JUDGE_SET").unwrap_or_default();
    let sets: Vec<&str> = if only.is_empty() { vec!["tune", "held"] } else { vec![only.as_str()] };
    let (cases, first) = judge(&sets);
    assert!(!cases.is_empty(), "no cases under {}", cases_root().display());
    let (_, second) = judge(&sets);
    assert_eq!(first, second, "the judge must give the same score twice");
    let date = chrono::Local::now().format("%Y-%m-%d").to_string();
    let calibration = calibrate::line();
    assert_eq!(calibration, calibrate::line(), "calibration must replay the same");
    let comparison = baseline::compare(&sets, &cases, &first);
    let card = score::markdown(&cases, &first, &date, env!("CARGO_PKG_VERSION"), &calibration, &comparison);
    println!("{}", card);
    if std::env::var_os("BRAIN_JUDGE_STRICT").is_some() {
        assert!(comparison.regressions.is_empty(), "baseline regressions: {:?}", comparison.regressions);
    }
    if std::env::var_os("BRAIN_JUDGE_WRITE").is_some() && sets.len() == 2 {
        let out = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../work/ops/brain-scorecard.md");
        let runs = std::fs::read_to_string(&out).ok().map(|old| old.replace("\r\n", "\n")).and_then(|old| old.find("\n## Runs\n").map(|at| old[at..].to_string())).unwrap_or_default();
        std::fs::write(&out, format!("{}\n{}", card.trim_end(), runs)).unwrap_or_else(|e| panic!("{}: {}", out.display(), e));
        println!("written: {}", out.display());
    }
}
