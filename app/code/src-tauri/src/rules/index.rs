//! The Studio's mod index: one registry per mod in `app/release/community/index/` of the Studio's own
//! repository, built into one `app/release/community/index.json` by the repository's own check and carried
//! inside the app. Nothing is downloaded. On top of it, each player's own
//! `Zomboid/PZModStudio_LocalIndex.json` keeps the known issues they marked as no longer
//! happening, and the health check also leaves out an issue the mod's own files show is gone.
//!
//! What a registry says, every entry with the build it was seen on and whether the Studio
//! verified it or a person reported it: which builds the mod runs on, what it needs, what it
//! does not go with, what it must load after, where its Build 42 successor is, and the issues
//! it is known to have in the log, each with the fix the Studio can apply when there is one.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;


/// The index as this build of the app carries it.
const BUNDLED: &str = include_str!("../../../../release/community/index.json");
/// The player's own layer: what they marked as no longer happening.
const LOCAL_FILE: &str = "PZModStudio_LocalIndex.json";

/// How sure an entry is: the Studio checked it (the log, mod.info), or a person said so.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Verified,
    #[default]
    Reported,
}

/// A relation to another mod: incompatible with it, or must load after it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Relation {
    pub id: String,
    #[serde(default)]
    pub note: Option<String>,
    /// The game build it was seen on ("42.21").
    #[serde(default)]
    pub build: Option<String>,
    #[serde(default)]
    pub date: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub status: Status,
    /// Where it comes from (a ficha's relations carry it; the hand-written ones say `source`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prov: Option<super::ficha::Prov>,
}

/// What the Studio can do about a known issue in one click, or nothing but say it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum IssueFix {
    /// One of the shim's part-7 patches, by its switch name.
    ShimPatch { name: String },
    /// The mod's own file requires a module Build 42 moved: a compatible copy rewrites it, and the
    /// Monitor Center's "Fix the path" publishes the one file into the Studio package.
    RequirePath {
        /// The module as the mod requires it.
        from: String,
        /// Where Build 42 has it.
        to: String,
    },
    /// Copy the mod to Zomboid/mods and adapt it to the installed build.
    CompatibleCopy,
    /// Switch the mod off until its author updates it: it stops the game (EPRZB 1.1.7 at load).
    DisableMod,
    /// Put another mod in its place in the list: the item now ships the version to use under
    /// another id (Viewpoint RTX: `ViewpointRTX` is the legacy one for Viewpoint 0.1.6.2,
    /// `ViewpointRTXNightly` the current).
    ReplaceMod { with: String },
    /// Nothing to do: the line is harmless, or no fix is known yet.
    None,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct KnownIssue {
    pub title: String,
    #[serde(default)]
    pub note: Option<String>,
    /// The file in the mod, from its root (`media/lua/shared/aFancyHandwork.lua`).
    #[serde(default)]
    pub file: Option<String>,
    #[serde(default)]
    pub line: Option<u32>,
    /// What the log said, as evidence.
    #[serde(default)]
    pub log: Option<String>,
    #[serde(default = "no_fix")]
    pub fix: IssueFix,
    #[serde(default)]
    pub build: Option<String>,
    #[serde(default)]
    pub date: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub status: Status,
    /// The mod's versions (modversion= of its mod.info) the issue is about. Empty: every version.
    /// With versions, an update of the mod ends the note by itself (Viewpoint 0.1.7's signature).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub mod_versions: Vec<String>,
    /// Other mods it happens with: the issue applies only while each is on (in those versions,
    /// in that order). Empty: with any list.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub with: Vec<IssueWith>,
    /// The game builds it was seen on ("42.22" also covers 42.22.2). Empty: every build.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub builds: Vec<String>,
    /// Where it comes from (a ficha's issues carry it): seen in N sessions, measured, tested...
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prov: Option<super::ficha::Prov>,
    /// Reported, fixed upstream, last seen, last checked still needed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lifecycle: Option<super::ficha::Lifecycle>,
}

/// Another mod a known issue needs on: its id, its versions (empty: any), and where this mod
/// loads against it ("after" / "before"; none: either).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct IssueWith {
    pub id: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub versions: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<String>,
}

/// Whether the issue's conditions hold here: the game build, and each mod it needs on (its
/// version, the order). `position` gives a mod's place in the list when it is on, `version` its
/// installed modversion; `mine` is this mod's place.
pub fn issue_conditions_hold(
    issue: &KnownIssue,
    game_version: Option<&str>,
    mine: usize,
    position: &dyn Fn(&str) -> Option<usize>,
    version: &dyn Fn(&str) -> Option<String>,
) -> bool {
    if !issue.builds.is_empty() {
        let Some(game) = game_version.map(str::trim) else { return false };
        let fits = |b: &str| game == b || game.strip_prefix(b).is_some_and(|rest| rest.starts_with('.'));
        if !issue.builds.iter().any(|b| fits(b.trim())) {
            return false;
        }
    }
    issue.with.iter().all(|w| {
        let Some(at) = position(&w.id) else { return false };
        if !w.versions.is_empty() && !version(&w.id).is_some_and(|v| w.versions.iter().any(|x| x.trim() == v.trim())) {
            return false;
        }
        match w.order.as_deref() {
            Some("after") => mine > at,
            Some("before") => mine < at,
            _ => true,
        }
    })
}

/// Whether a known issue is about the installed version of its mod (no versions named: always).
pub fn issue_applies_to_version(issue: &KnownIssue, installed: Option<&str>) -> bool {
    issue.mod_versions.is_empty() || installed.is_some_and(|v| issue.mod_versions.iter().any(|w| w.trim() == v.trim()))
}

fn no_fix() -> IssueFix {
    IssueFix::None
}

/// The Build 42 version of a Build 41 mod, when it is a different Workshop item.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Successor {
    pub id: String,
    #[serde(default)]
    pub workshop_id: Option<String>,
    #[serde(default)]
    pub note: Option<String>,
    /// `renamed`, `reupload`, `fork`, `abandoned`, `edition` (a ficha says it).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub why: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prov: Option<super::ficha::Prov>,
}

/// What makes a mod no longer needed: the game itself since a build, or another mod that now does
/// the same (a Viewpoint fix Viewpoint took in). Verified entries only; said in Mod Health.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Unneeded {
    /// The build it is unneeded from (`42.22`): earlier builds still need it.
    pub since: String,
    /// The mod id that now does it; None: the game does.
    #[serde(default)]
    pub by: Option<String>,
    #[serde(default)]
    pub note: Option<String>,
}

/// One mod's registry: `app/release/community/index/<id>.json`.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Registry {
    /// The `id=` line of mod.info.
    pub id: String,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub workshop_id: Option<String>,
    /// Every Workshop item it is published under, when more than `workshop_id` (a mod id can
    /// move to a new item; B41 and B42 editions).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub workshop_ids: Vec<String>,
    #[serde(default)]
    pub authors: Vec<String>,
    /// Major builds it runs on: "41", "42".
    #[serde(default)]
    pub builds: Vec<String>,
    #[serde(default)]
    pub requires: Vec<String>,
    #[serde(default)]
    pub incompatible: Vec<Relation>,
    #[serde(default)]
    pub load_after: Vec<Relation>,
    #[serde(default)]
    pub successor: Option<Successor>,
    #[serde(default)]
    pub unneeded: Option<Unneeded>,
    #[serde(default)]
    pub issues: Vec<KnownIssue>,
    /// The mod's knowledge sheet (rules::ficha): every fact with where it comes from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ficha: Option<super::ficha::Ficha>,
}

impl Registry {
    /// The known issues Mod Health goes through: the registry's own, then those of its ficha the
    /// Studio saw itself (seen in 5+ sessions, measured, tested), each title once.
    pub fn known_issues(&self) -> Vec<&KnownIssue> {
        let mut out: Vec<&KnownIssue> = self.issues.iter().collect();
        if let Some(f) = &self.ficha {
            for i in f.shipped_issues() {
                if !out.iter().any(|o| o.title == i.title) {
                    out.push(i);
                }
            }
        }
        out
    }

    /// Whether it is published under this Workshop item.
    pub fn has_workshop_id(&self, workshop_id: &str) -> bool {
        self.workshop_id.as_deref() == Some(workshop_id)
            || self.workshop_ids.iter().any(|w| w == workshop_id)
            || self.ficha.as_ref().is_some_and(|f| f.workshop_id_list().iter().any(|w| w == workshop_id))
    }
}

/// The built file the app carries.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CommunityIndex {
    #[serde(default)]
    pub version: u32,
    #[serde(default)]
    pub updated: Option<String>,
    #[serde(default)]
    pub mods: BTreeMap<String, Registry>,
}

impl CommunityIndex {
    pub fn get(&self, mod_id: &str) -> Option<&Registry> {
        self.mods.get(mod_id)
    }

    /// The registry whose Workshop item this is, for the Browse page before anything is installed.
    pub fn by_workshop_id(&self, workshop_id: &str) -> Vec<&Registry> {
        self.mods.values().filter(|r| r.has_workshop_id(workshop_id)).collect()
    }

    /// The load-after relations in the player's own shape, for the sort.
    pub fn as_user_rules(&self) -> Vec<super::UserRule> {
        self.mods
            .values()
            .flat_map(|r| {
                r.load_after
                    .iter()
                    .map(move |a| super::UserRule { mod_id: r.id.clone(), after: a.id.clone(), note: a.note.clone() })
            })
            .collect()
    }
}

/// Reads an index, refusing what is not the shape expected. A registry's key is its id.
pub fn parse(text: &str) -> Result<CommunityIndex, String> {
    let index: CommunityIndex = serde_json::from_str(text).map_err(|e| format!("The community index is not readable: {}", e))?;
    for (key, r) in &index.mods {
        if r.id.trim().is_empty() || &r.id != key {
            return Err(format!("A registry is filed under \"{}\" but says its id is \"{}\"", key, r.id));
        }
        if r.incompatible.iter().chain(r.load_after.iter()).any(|rel| rel.id.trim().is_empty() || rel.id == r.id) {
            return Err(format!("A relation of {} is malformed", r.id));
        }
        if r.known_issues().iter().any(|i| i.title.trim().is_empty()) {
            return Err(format!("An issue of {} has no title", r.id));
        }
        if let Some(found) = r.ficha.as_ref().and_then(|f| serde_json::to_value(f).ok()).and_then(|v| super::ficha::personal_data(&v)) {
            return Err(format!("The ficha of {} carries something personal: {}", r.id, found));
        }
        if r.issues.iter().any(|i| i.title.trim().is_empty()) {
            return Err(format!("An issue of {} has no title", r.id));
        }
    }
    Ok(index)
}

/// The index this build carries (the repository's test keeps the file well formed).
pub fn bundled() -> &'static CommunityIndex {
    static INDEX: OnceLock<CommunityIndex> = OnceLock::new();
    INDEX.get_or_init(|| parse(BUNDLED).unwrap_or_default())
}

/// A known issue the player said no longer happens: the mod and the issue's title.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Dismissed {
    pub mod_id: String,
    pub title: String,
    /// When they said so (unix seconds).
    #[serde(default)]
    pub at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct LocalIndex {
    #[serde(default)]
    dismissed: Vec<Dismissed>,
}

fn local_path(user_zomboid_dir: &str) -> Option<PathBuf> {
    crate::zomboid_folder::resolve(user_zomboid_dir).ok().map(|d| d.studio(LOCAL_FILE))
}

fn load_local(user_zomboid_dir: &str) -> LocalIndex {
    local_path(user_zomboid_dir)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

fn save_local(user_zomboid_dir: &str, local: &LocalIndex) -> Result<(), String> {
    let path = local_path(user_zomboid_dir).ok_or_else(|| format!("Zomboid folder not found: {}", user_zomboid_dir))?;
    let json = serde_json::to_string_pretty(local).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::guard_overwrite::<LocalIndex>(&path)?;
    crate::load_order::ini_parser::atomic_write(path, json).map_err(|e| e.to_string())
}

/// The issues this player marked as no longer happening.
pub fn dismissed(user_zomboid_dir: &str) -> Vec<Dismissed> {
    load_local(user_zomboid_dir).dismissed
}

/// Marks a known issue as no longer happening on this machine (`on: false` brings it back).
pub fn set_dismissed(user_zomboid_dir: &str, mod_id: &str, title: &str, on: bool) -> Result<(), String> {
    let _held = crate::file_lock::hold_store_of(user_zomboid_dir, "local_index.lock")?;
    let mut local = load_local(user_zomboid_dir);
    local.dismissed.retain(|d| !(d.mod_id == mod_id && d.title == title));
    if on {
        local.dismissed.push(Dismissed { mod_id: mod_id.to_string(), title: title.to_string(), at: Some(chrono::Utc::now().timestamp()) });
    }
    save_local(user_zomboid_dir, &local)
}

/// Brings back every issue this player dismissed; how many.
pub fn clear_dismissed(user_zomboid_dir: &str) -> Result<usize, String> {
    let _held = crate::file_lock::hold_store_of(user_zomboid_dir, "local_index.lock")?;
    let mut local = load_local(user_zomboid_dir);
    let n = local.dismissed.len();
    local.dismissed.clear();
    save_local(user_zomboid_dir, &local)?;
    Ok(n)
}

/// The index with this player's layer applied: the issues they dismissed are left out.
pub fn current(user_zomboid_dir: &str) -> CommunityIndex {
    with_dismissed(bundled().clone(), &dismissed(user_zomboid_dir))
}

fn with_dismissed(mut index: CommunityIndex, dismissed: &[Dismissed]) -> CommunityIndex {
    for d in dismissed {
        if let Some(r) = index.mods.get_mut(&d.mod_id) {
            r.issues.retain(|i| i.title != d.title);
            if let Some(f) = r.ficha.as_mut() {
                f.issues.retain(|i| i.title != d.title);
            }
        }
    }
    index
}

/// Whether an issue that quotes a log line is gone: the mod changed after the issue was seen
/// (its mod.info is newer than the issue's date) and the line is not in the session at hand.
/// An author's update usually mends what the index says, and nobody comes back to say so.
pub fn log_issue_outdated(issue: &KnownIssue, mod_changed: Option<chrono::NaiveDate>, session_log: Option<&str>) -> bool {
    let (Some(log), Some(date), Some(changed), Some(session)) = (issue.log.as_deref(), issue.date.as_deref(), mod_changed, session_log) else {
        return false;
    };
    let Ok(seen) = chrono::NaiveDate::parse_from_str(date, "%Y-%m-%d") else { return false };
    if changed <= seen {
        return false;
    }
    // The part of the line that names the problem, without the frame counter and level.
    let key = log.split_once("> ").map(|(_, rest)| rest).unwrap_or(log);
    let key: String = key.chars().take(160).collect();
    !session.contains(key.trim())
}

/// Whether a known issue is already dealt with on this machine: its shim patch is on, or the
/// Studio package carries the file the Monitor Center fixed.
/// `package_root`: the folder of the Studio package the list loads (empty when it loads none).
pub fn issue_is_handled(issue: &KnownIssue, shim_on: &dyn Fn(&str) -> bool, package_root: &Path) -> bool {
    match &issue.fix {
        IssueFix::ShimPatch { name } => shim_on(name),
        IssueFix::RequirePath { .. } | IssueFix::CompatibleCopy => issue
            .file
            .as_deref()
            .filter(|_| !package_root.as_os_str().is_empty())
            .map(|f| package_root.join(f).is_file() || package_root.join("42").join(f).is_file())
            .unwrap_or(false),
        IssueFix::DisableMod | IssueFix::ReplaceMod { .. } | IssueFix::None => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_built_index_in_this_repository_parses_and_matches_its_registries() {
        let text = include_str!("../../../../release/community/index.json");
        let index = parse(text).expect("the built index parses");
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../release/community/index");
        let mut on_disk = 0;
        for entry in std::fs::read_dir(&dir).expect("app/release/community/index exists") {
            let path = entry.unwrap().path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            on_disk += 1;
            let registry: Registry = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap_or_else(|e| panic!("{}: {}", path.display(), e));
            let built = index.get(&registry.id).unwrap_or_else(|| panic!("{} is not in index.json: run node scripts/community-index.js build", registry.id));
            assert!(built.issues.len() >= registry.issues.len(), "{} differs from index.json: run node scripts/community-index.js build", registry.id);
        }
        // Reports (app/release/community/reports) add issues, and mods no registry has yet.
        assert!(index.mods.len() >= on_disk, "index.json lacks a registry: run node scripts/community-index.js build");
    }

    #[test]
    fn a_registry_filed_under_the_wrong_id_is_refused_and_relations_become_rules() {
        assert!(parse(r#"{"mods":{"A":{"id":"B"}}}"#).is_err());
        assert!(parse(r#"{"mods":{"A":{"id":"A","incompatible":[{"id":"A"}]}}}"#).is_err());
        let index = parse(r#"{"version":1,"mods":{"Overhaul":{"id":"Overhaul","load_after":[{"id":"Library","note":"recipes","build":"42.21","status":"verified"}],"issues":[{"title":"x","fix":{"kind":"shim_patch","name":"p"}}]}}}"#).unwrap();
        let rules = index.as_user_rules();
        assert_eq!(rules.len(), 1);
        assert_eq!(rules[0].after, "Library");
        let issue = &index.get("Overhaul").unwrap().issues[0];
        assert!(issue_is_handled(issue, &|n| n == "p", Path::new("/nowhere")));
        assert!(!issue_is_handled(issue, &|_| false, Path::new("/nowhere")));
        // A file fix counts when the package the list loads has the file, never with no package.
        let index = parse(r#"{"version":1,"mods":{"M":{"id":"M","issues":[{"title":"x","file":"media/lua/client/a.lua","fix":{"kind":"compatible_copy"}}]}}}"#).unwrap();
        let issue = &index.get("M").unwrap().issues[0];
        let pkg = std::env::temp_dir().join(format!("pzms-index-pkg-{}", std::process::id()));
        std::fs::create_dir_all(pkg.join("42/media/lua/client")).unwrap();
        assert!(!issue_is_handled(issue, &|_| false, &pkg));
        std::fs::write(pkg.join("42/media/lua/client/a.lua"), "x").unwrap();
        assert!(issue_is_handled(issue, &|_| false, &pkg));
        assert!(!issue_is_handled(issue, &|_| false, Path::new("")));
        let _ = std::fs::remove_dir_all(&pkg);
    }

    #[test]
    fn a_dismissed_issue_is_left_out_and_the_others_stay() {
        let index = parse(r#"{"mods":{"M":{"id":"M","issues":[{"title":"gone"},{"title":"still"}]}}}"#).unwrap();
        let shown = with_dismissed(index, &[Dismissed { mod_id: "M".into(), title: "gone".into(), at: None }]);
        let titles: Vec<_> = shown.get("M").unwrap().issues.iter().map(|i| i.title.as_str()).collect();
        assert_eq!(titles, vec!["still"]);
    }

    #[test]
    fn a_log_issue_is_outdated_once_the_mod_changed_and_the_line_is_gone() {
        let issue: KnownIssue = serde_json::from_str(r#"{"title":"t","date":"2026-10-18","log":"WARN : General      f:0> Translator.x> Formatting \"Sandbox_A\""}"#).unwrap();
        let day = |d: &str| chrono::NaiveDate::parse_from_str(d, "%Y-%m-%d").ok();
        let clean = Some("LOG : nothing of the sort");
        let still = Some("WARN : General      f:12> Translator.x> Formatting \"Sandbox_A\"");
        assert!(log_issue_outdated(&issue, day("2026-10-25"), clean), "updated since, and the line is gone");
        assert!(!log_issue_outdated(&issue, day("2026-10-25"), still), "updated, but the line is still there");
        assert!(!log_issue_outdated(&issue, day("2026-10-10"), clean), "not updated since: no session proves anything");
        assert!(!log_issue_outdated(&issue, day("2026-10-25"), None), "no session log at hand");
    }
}

#[cfg(test)]
mod ficha_tests {
    use super::*;

    /// A registry written before fichas reads as it did; one with a ficha keeps its old fields for
    /// the readers that know only those.
    #[test]
    fn old_registries_read_unchanged_and_a_ficha_adds_to_them() {
        let old = parse(r#"{"version":1,"mods":{"A":{"id":"A","workshop_id":"1","requires":["B"],"issues":[{"title":"x"}]}}}"#).unwrap();
        let a = old.get("A").unwrap();
        assert!(a.ficha.is_none() && a.workshop_ids.is_empty());
        assert_eq!(a.known_issues().len(), 1);
        assert_eq!(old.by_workshop_id("1").len(), 1);
        let back = serde_json::to_value(a).unwrap();
        assert!(back.get("ficha").is_none() && back.get("workshop_ids").is_none(), "nothing new written for an old registry: {}", back);

        let new = parse(
            r#"{"version":1,"mods":{"N":{"id":"N","workshop_id":"10","workshop_ids":["10","11"],"requires":["B"],
                "issues":[{"title":"hand-written"}],
                "ficha":{"schema":1,"workshop_ids":{"value":["10","11","12"],"prov":{"by":"workshop"}},
                  "issues":[{"title":"hand-written","prov":{"by":"seen_in_sessions","count":7}},{"title":"learned","prov":{"by":"seen_in_sessions","count":7},"mod_versions":["1.0"]}]}}}}"#,
        )
        .unwrap();
        let n = new.get("N").unwrap();
        let titles: Vec<&str> = n.known_issues().iter().map(|i| i.title.as_str()).collect();
        assert_eq!(titles, vec!["hand-written", "learned"], "each title once, the registry's first");
        assert_eq!(new.by_workshop_id("11").len(), 1, "workshop_ids");
        assert_eq!(new.by_workshop_id("12").len(), 1, "the ficha's workshop ids");
        assert!(new.by_workshop_id("13").is_empty());
    }

    #[test]
    fn a_dismissed_ficha_issue_is_left_out_too() {
        let index = parse(r#"{"mods":{"M":{"id":"M","ficha":{"issues":[{"title":"gone","prov":{"by":"measured"}},{"title":"still","prov":{"by":"measured"}}]}}}}"#).unwrap();
        let shown = with_dismissed(index, &[Dismissed { mod_id: "M".into(), title: "gone".into(), at: None }]);
        let titles: Vec<String> = shown.get("M").unwrap().known_issues().iter().map(|i| i.title.clone()).collect();
        assert_eq!(titles, vec!["still".to_string()]);
    }

    #[test]
    fn a_ficha_with_a_path_in_it_is_refused() {
        let err = parse(r#"{"mods":{"M":{"id":"M","ficha":{"name":{"value":"E:\\Zomboid\\mods\\M","prov":{"by":"author"}}}}}}"#).unwrap_err();
        assert!(err.contains("personal"), "{}", err);
        assert!(parse(r#"{"mods":{"M":{"id":"M","ficha":{"name":{"value":"M","prov":{"by":"author"}}}}}}"#).is_ok());
    }
}

#[cfg(test)]
mod version_tests {
    use super::*;

    #[test]
    fn a_note_about_one_version_ends_when_the_mod_is_updated() {
        let mut issue: KnownIssue = serde_json::from_str(r#"{"title":"t"}"#).unwrap();
        assert!(issue_applies_to_version(&issue, Some("2.0")), "no versions: every version");
        issue.mod_versions = vec!["0.1.7".into()];
        assert!(issue_applies_to_version(&issue, Some("0.1.7")));
        assert!(!issue_applies_to_version(&issue, Some("0.1.8")));
        assert!(!issue_applies_to_version(&issue, None), "a mod that says no version is not that version");
    }

    /// EPRZB 1.1.7's issue happens only after Viewpoint 0.1.7, on 42.22.
    #[test]
    fn an_issue_with_another_mod_needs_it_on_in_that_version_and_order() {
        let issue: KnownIssue = serde_json::from_str(
            r#"{"title":"t","mod_versions":["1.1.7"],"builds":["42.22"],"with":[{"id":"Viewpoint","versions":["0.1.7"],"order":"after"}]}"#,
        )
        .unwrap();
        let vp = |v: &'static str| move |id: &str| (id == "Viewpoint").then(|| v.to_string());
        let at = |p: Option<usize>| move |id: &str| if id == "Viewpoint" { p } else { None };
        assert!(issue_conditions_hold(&issue, Some("42.22.2"), 5, &at(Some(2)), &vp("0.1.7")));
        assert!(!issue_conditions_hold(&issue, Some("42.22.2"), 5, &at(None), &vp("0.1.7")), "Viewpoint off");
        assert!(!issue_conditions_hold(&issue, Some("42.22.2"), 5, &at(Some(2)), &vp("0.1.8")), "another Viewpoint");
        assert!(!issue_conditions_hold(&issue, Some("42.22.2"), 1, &at(Some(2)), &vp("0.1.7")), "loaded before it");
        assert!(!issue_conditions_hold(&issue, Some("42.23"), 5, &at(Some(2)), &vp("0.1.7")), "another build");
        assert!(!issue_conditions_hold(&issue, Some("42.220"), 5, &at(Some(2)), &vp("0.1.7")), "42.22 is not 42.220");
        let plain: KnownIssue = serde_json::from_str(r#"{"title":"t"}"#).unwrap();
        assert!(issue_conditions_hold(&plain, None, 0, &at(None), &vp("")), "no conditions: always");
    }

    #[test]
    fn issues_dismissed_at_once_are_all_kept() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = std::env::temp_dir().join(format!("pzms-dismissed-race-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&z);
        std::fs::create_dir_all(z.join("mods")).unwrap();
        let user = z.to_string_lossy().to_string();
        let writer = user.clone();
        crate::file_lock::race::in_threads(4, 20, move |w, i| {
            set_dismissed(&writer, &format!("Mod{}_{}", w, i), "Breaks", true).unwrap();
        });
        assert_eq!(dismissed(&user).len(), 80);
        let _ = std::fs::remove_dir_all(&z);
    }
}
