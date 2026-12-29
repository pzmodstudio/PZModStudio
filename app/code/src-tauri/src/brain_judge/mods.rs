use super::{Case, Check, FindingSpec};
use crate::api_lint::{self, Defs, GameApi};
use crate::catalog::{HealthIssue, ModCatalog};
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

const LUA_GLOBALS: &[&str] = &[
    "print", "type", "pairs", "ipairs", "pcall", "require", "tostring", "tonumber", "string", "table", "math", "error", "assert", "select", "unpack",
    "setmetatable", "getmetatable", "rawget", "rawset", "Events", "getActivatedMods", "isModActive", "getText", "getPlayer", "getCore", "ISBaseObject",
    "getModFileReader", "getFileReader", "getFileWriter", "getModFileWriter",
];

fn copy_tree(from: &Path, to: &Path) {
    for e in walkdir::WalkDir::new(from).into_iter().flatten() {
        let rel = e.path().strip_prefix(from).expect("inside");
        let dest = to.join(rel);
        if e.file_type().is_dir() {
            std::fs::create_dir_all(&dest).expect("folder");
        } else {
            std::fs::copy(e.path(), &dest).expect("file");
        }
    }
}

fn game_api(case: &Case) -> GameApi {
    let mut globals: BTreeSet<String> = LUA_GLOBALS.iter().map(|s| s.to_string()).collect();
    let mut methods = BTreeSet::new();
    let mut events = BTreeSet::new();
    for n in &case.api {
        match n.split_once(':') {
            Some(("g", x)) => {
                globals.insert(x.to_string());
            }
            Some(("m", x)) => {
                methods.insert(x.to_string());
            }
            Some(("e", x)) => {
                events.insert(x.to_string());
            }
            _ => {
                globals.insert(n.clone());
                methods.insert(n.clone());
            }
        }
    }
    GameApi { jar_key: "judge".into(), classes: BTreeSet::new(), methods, globals, events, lua_calls: Default::default(), class_files: 0, lua_files: 0 }
}

fn api_reports(case: &Case, catalog: &ModCatalog, z: &Path, active: &[String]) -> Vec<api_lint::ModApiReport> {
    let api = game_api(case);
    let game = catalog.game_version_int();
    let pool: Vec<(String, api_lint::ModLua)> = crate::catalog::game_load_order(catalog, active)
        .iter()
        .filter_map(|e| catalog.resolve(e.trim()))
        .map(|m| (m.id.clone(), api_lint::read_mod(z, &m.id, Path::new(&m.root_dir), game)))
        .collect();
    let mut out = Vec::new();
    for (id, this) in &pool {
        let mut others = Defs::default();
        for (other, o) in &pool {
            if other != id {
                others.absorb(&o.defs);
            }
        }
        let mut report = api_lint::check(&api, this, &others);
        report.mod_id = id.clone();
        out.push(report);
    }
    out
}

fn word<T: serde::Serialize>(v: &T) -> String {
    serde_json::to_value(v).ok().and_then(|v| v.as_str().map(str::to_lowercase)).unwrap_or_default()
}

fn hits<'a>(issues: &'a [HealthIssue], spec: &FindingSpec) -> Vec<&'a HealthIssue> {
    issues.iter().filter(|i| i.code == spec.code && spec.mod_id.as_ref().is_none_or(|m| i.mod_id.as_ref() == Some(m))).collect()
}

fn describe(spec: &FindingSpec) -> String {
    format!("{} {}", spec.code, spec.mod_id.as_deref().unwrap_or("(any mod)"))
}

fn said(i: &HealthIssue) -> String {
    format!("{} {} {}/{} [{}]", i.code, i.mod_id.as_deref().unwrap_or("-"), word(&i.severity), word(&i.state), actions(i).join(", "))
}

fn actions(i: &HealthIssue) -> Vec<String> {
    i.fixes.iter().filter_map(|f| serde_json::to_value(f).ok()?.get("action")?.as_str().map(str::to_string)).collect()
}

fn extra_actions(offered: &[String], wanted: &[String]) -> usize {
    let mut remaining = wanted.to_vec();
    offered.iter().filter(|action| {
        if let Some(index) = remaining.iter().position(|w| w == *action) {
            remaining.swap_remove(index);
            false
        } else {
            true
        }
    }).count()
}

#[test]
fn action_excess_includes_replacements_and_duplicates_but_not_reordering() {
    let expected = ["enable".into(), "move".into()];
    assert_eq!(extra_actions(&["move".into(), "enable".into()], &expected), 0);
    assert_eq!(extra_actions(&["move".into(), "move".into()], &expected), 1);
    assert_eq!(extra_actions(&["remove".into()], &expected), 1);
}

pub fn findings(case: &Case) -> Vec<HealthIssue> {
    let root: PathBuf = std::env::temp_dir().join("pzms-brain-judge").join(format!("{}-{}", std::process::id(), case.id));
    let _ = std::fs::remove_dir_all(&root);
    copy_tree(&case.dir.join("files"), &root);
    for d in ["workshop", "Zomboid/mods", "game"] {
        std::fs::create_dir_all(root.join(d)).expect("folder");
    }
    let z = root.join("Zomboid");
    let paths = crate::vfs::StudioPaths {
        pz_install_dir: root.join("game").to_string_lossy().into_owned(),
        workshop_dir: root.join("workshop").to_string_lossy().into_owned(),
        user_zomboid_dir: z.to_string_lossy().into_owned(),
        mod_list_ini_path: z.join("mods").join("default.txt").to_string_lossy().into_owned(),
        carrier_workshop_id: None,
        is_valid: true,
    };
    let health = crate::catalog::mod_health_checked(&paths, &case.active, false);
    let mut report = health.report;
    let reports = api_reports(case, &health.catalog, &z, &case.active);
    crate::catalog::add_api_issues(&mut report, &health.catalog, &reports, &[]);
    let _ = std::fs::remove_dir_all(&root);
    report.issues
}

pub fn run(case: &Case) -> Vec<Check> {
    let issues = findings(case);
    if std::env::var_os("BRAIN_JUDGE_SHOW").is_some() {
        for i in &issues {
            println!("  {}: {}", case.id, said(i));
        }
    }
    let mut out = Vec::new();
    for spec in &case.expect.findings {
        let found = hits(&issues, spec);
        let right = found.iter().find(|i| spec.severity.as_ref().is_none_or(|s| *s == word(&i.severity)) && spec.state.as_ref().is_none_or(|s| *s == word(&i.state)));
        let want = format!("want {}{}{}", describe(spec), spec.severity.as_deref().map(|s| format!(" {}", s)).unwrap_or_default(), spec.state.as_deref().map(|s| format!("/{}", s)).unwrap_or_default());
        let got = if found.is_empty() { "missing".to_string() } else { found.iter().map(|i| said(i)).collect::<Vec<_>>().join(", ") };
        out.push(Check::new("finding", right.is_some(), format!("{}: {}", want, got)));
        if let (Some(wanted), Some(issue)) = (&spec.actions, right) {
            let offered = actions(issue);
            let mut check = Check::new("action", &offered == wanted, format!("{} offers [{}], want [{}]", describe(spec), offered.join(", "), wanted.join(", ")));
            check.extra_actions = extra_actions(&offered, wanted);
            check.alarm = check.extra_actions > 0;
            out.push(check);
        } else if spec.actions.is_some() {
            out.push(Check::new("action", false, format!("{}: no finding to offer anything", describe(spec))));
        }
    }
    for spec in &case.expect.no_findings {
        let found = hits(&issues, spec);
        let got = found.iter().map(|i| said(i)).collect::<Vec<_>>().join(", ");
        out.push(Check::new("finding", found.is_empty(), format!("forbid {}: {}", describe(spec), if got.is_empty() { "none".into() } else { got })).alarm(!found.is_empty()));
    }
    out
}
