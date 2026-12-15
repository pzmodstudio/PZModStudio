//! A mod's knowledge sheet ("ficha"): what the Studio knows about one mod, carried inside its
//! registry of the mod index (`app/release/community/index/<id>.json`, field `ficha`) so every player starts
//! with it and their own PC's sessions add to it.
//!
//! Every fact says where it comes from (`prov`): the Studio measured it in the mod's files
//! (`measured`), the author declared it in mod.info (`author`), the Workshop says it
//! (`workshop`), the Studio saw it in game sessions (`seen_in_sessions`, with how many), the
//! Studio tested it (`studio_verified`), it comes from an open dataset (`imported`, with the
//! source and its licence) or players said it in the Workshop thread (`reported_by_users`, with
//! the thread, the date and how many different players). Each fact also carries the game build and
//! the mod version it was observed on, so it fades when either changes.
//!
//! Nothing personal goes into a ficha: no paths, profile names, notes or user names (the
//! repository's check refuses a path; [`personal_data`] is the same test here).
//!
//! The ficha's issues reach Mod Health only when the Studio saw them itself: seen in 5 or more
//! sessions, verified, or measured ([`Ficha::shipped_issues`]). What players report stays a
//! signal: shown as such, never a finding.

use serde::{Deserialize, Serialize};

use super::index::KnownIssue;

/// How many sessions a learned error must be seen in before a ficha carries it.
pub const SEEN_SESSIONS_MIN: u32 = 5;

/// Where a fact comes from, most trusted first (the order the app shows them in).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[serde(rename_all = "snake_case")]
pub enum ProvBy {
    /// Read by the Studio's own analysers from the mod's files, against an installed build.
    Measured,
    /// Seen in the game's own logs, in `count` sessions.
    SeenInSessions,
    /// The Studio tested it in the game.
    StudioVerified,
    /// The author wrote it in mod.info.
    Author,
    /// The Steam Workshop says it (tags, dates, visibility).
    Workshop,
    /// From an open dataset: `source` names it, `licence` its licence.
    Imported,
    /// Players said it in the item's public Workshop thread: `source` is the thread, `count` the
    /// number of different players, `date` the latest.
    ReportedByUsers,
}

/// The provenance of one fact.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Prov {
    pub by: ProvBy,
    /// The game build it was observed on ("42.22.2").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub build: Option<String>,
    /// The mod's version (modversion=) it was observed on.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mod_version: Option<String>,
    /// When (YYYY-MM-DD).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
    /// Sessions it was seen in, or players who reported it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub count: Option<u32>,
    /// A dataset's name, or the thread's link.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub licence: Option<String>,
}

/// One fact and where it comes from.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Fact<T> {
    pub value: T,
    pub prov: Prov,
}

/// The build and mod version a ficha was measured on.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct Observed {
    #[serde(default)]
    pub build: Option<String>,
    #[serde(default)]
    pub mod_version: Option<String>,
}

/// Another id this mod went by, or a sibling the same Workshop item ships.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Alias {
    pub id: String,
    /// `renamed` (the author changed the id), `variant` (the same item ships it as another
    /// edition: legacy, stable, experimental), `b41` (the Build 41 edition), `previous_name`.
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    pub prov: Prov,
}

/// The mod to go on with: a new edition, a re-upload, a fork that took over.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct FichaSuccessor {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workshop_id: Option<String>,
    /// `renamed`, `reupload`, `fork`, `abandoned`, `edition`.
    pub why: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    pub prov: Prov,
}

/// What the mod adds, counted in its files.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct Adds {
    #[serde(default)]
    pub items: u32,
    /// craftRecipe and old-style recipe blocks.
    #[serde(default)]
    pub recipes: u32,
    #[serde(default)]
    pub vehicles: u32,
    /// Model script blocks and model files.
    #[serde(default)]
    pub models: u32,
    #[serde(default)]
    pub textures: u32,
    #[serde(default)]
    pub sounds: u32,
    #[serde(default)]
    pub sandbox_options: u32,
    #[serde(default)]
    pub lua_files: u32,
    /// Lua files that build a window or panel (derive from ISPanel, ISCollapsableWindow...).
    #[serde(default)]
    pub ui_files: u32,
    /// Languages it translates into.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub translations: Vec<String>,
    #[serde(default)]
    pub map_cells: u32,
    #[serde(default)]
    pub tile_packs: u32,
    #[serde(default)]
    pub java_jars: u32,
}

/// What a build band says: `status` is `declared` (the author's versionMin/versionMax),
/// `loads` / `not_loadable` (the installed build's own rules on it), `errors` (the game blamed
/// it), `works` (seen clean), `broken` / `fixed` (players said so).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BuildBand {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<String>,
    pub status: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    pub prov: Prov,
}

/// What the author declared in mod.info.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct Declared {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub requires: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub incompatible: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub load_after: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub load_before: Vec<String>,
    /// The old sorter's keys some authors still write (loadFirst / loadLast / category).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub load_first: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub load_last: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version_min: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub version_max: Option<String>,
}

/// A conflict the Studio measured with another mod: `kind` is `same_function`, `same_file`,
/// `same_java_method`, `same_java_class`, `same_item`, `same_tiledef`, `same_tile_pack`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MeasuredConflict {
    pub kind: String,
    /// The other mods.
    pub with: Vec<String>,
    /// What they share (a function, a file from the mod's root, a class).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub what: Vec<String>,
    /// How many shared things in all (`what` lists a few).
    #[serde(default)]
    pub count: u32,
    /// Who wins or what follows, in plain words (`this mod's change is cut off`, `identical`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    pub prov: Prov,
}

/// Whether it works in multiplayer: `sp_only`, `partial`, `likely_ok`, `ok`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MpVerdict {
    pub verdict: String,
    /// Client calls the game routes through the server, not guarded.
    #[serde(default)]
    pub findings: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    pub prov: Prov,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct JavaFacts {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub jar: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub package: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub zombiebuddy_min: Option<String>,
    /// Game classes it patches.
    #[serde(default)]
    pub classes_patched: u32,
    #[serde(default)]
    pub methods_patched: u32,
    /// Its own code patches beyond what annotations declare.
    #[serde(default)]
    pub patches_in_code: bool,
    /// Game classes, methods or fields it uses that the build no longer has.
    #[serde(default)]
    pub links_broken: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signed: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct MapFacts {
    /// Folders under media/maps.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub folders: Vec<String>,
    #[serde(default)]
    pub cells: u32,
    /// tiledef= numbers it claims.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tiledefs: Vec<u32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub packs: Vec<String>,
    /// A map added to a running save needs that save's map list changed (save_mod_maps).
    #[serde(default)]
    pub needs_save_maps: bool,
}

/// Calls the installed build does not have.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct ApiFacts {
    #[serde(default)]
    pub lua_files: u32,
    #[serde(default)]
    pub calls_checked: u32,
    #[serde(default)]
    pub missing: u32,
    /// A few of them (kind:name).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub examples: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct SecurityFacts {
    /// `none`, `info`, `low`, `medium`, `high` (heuristics, never a verdict).
    pub risk: String,
    /// Rule -> how many times.
    #[serde(default)]
    pub rules: std::collections::BTreeMap<String, u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct WorkshopFacts {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    #[serde(default)]
    pub subscribers: u64,
    /// `public`, `friends`, `private`, `unlisted`, `removed`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visibility: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thread: Option<String>,
}

/// When a known issue was reported, fixed upstream, last seen and last checked still needed.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct Lifecycle {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reported: Option<String>,
    /// The mod version or update date that fixed it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fixed_upstream_in: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_seen: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_verified_needed: Option<String>,
}

/// What players say in the item's public thread, as a signal: `kind` is `build_broken`,
/// `build_fixed`, `conflict`, `error`, `mp_broken`, `mp_works`, `abandoned`, `successor`.
/// Never their words beyond a few of the error, never their names.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Signal {
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub build: Option<String>,
    /// The other mod, as a Workshop id or a mod id the comment named exactly.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub with: Vec<String>,
    /// A few words of the error ("attempted index: getId of non-table").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
    /// Different players who said it.
    pub reporters: u32,
    /// The author said it (weighs more than any number of players).
    #[serde(default)]
    pub by_author: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub first: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last: Option<String>,
    /// Said before the mod's last update (it may be fixed since).
    #[serde(default)]
    pub before_last_update: bool,
    /// The author's own word on it ("fixed in the update of 2026-11-20").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub author_says: Option<String>,
    pub prov: Prov,
}

/// The knowledge sheet of one mod.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct Ficha {
    #[serde(default)]
    pub schema: u32,
    /// When it was made (YYYY-MM-DD).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub generated: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub observed_on: Option<Observed>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<Fact<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub authors: Option<Fact<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workshop_ids: Option<Fact<Vec<String>>>,
    /// The other mod ids the same Workshop item ships.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub same_item: Option<Fact<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub aliases: Vec<Alias>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub successor: Option<FichaSuccessor>,
    /// `lua`, `java_zb`, `model_pack`, `map`, `tiles`, `library`, `translation`, `ui`, `sounds`,
    /// `items`, `vehicles`, `patch`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<Fact<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub adds: Option<Fact<Adds>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub builds: Vec<BuildBand>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub declared: Option<Fact<Declared>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub conflicts: Vec<MeasuredConflict>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub mp: Vec<MpVerdict>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub java: Option<Fact<JavaFacts>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub map: Option<Fact<MapFacts>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub api: Option<Fact<ApiFacts>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub security: Option<Fact<SecurityFacts>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workshop: Option<Fact<WorkshopFacts>>,
    /// Known issues, each with its `prov` and `lifecycle`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub issues: Vec<KnownIssue>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub signals: Vec<Signal>,
}

/// Whether an issue is the Studio's own observation, strong enough for Mod Health: measured,
/// tested, or seen in [`SEEN_SESSIONS_MIN`] sessions or more. Without provenance (the index's
/// hand-written issues) it is the registry's to say, not the ficha's: not shipped from here.
pub fn issue_is_studio_seen(issue: &KnownIssue) -> bool {
    match &issue.prov {
        Some(p) => match p.by {
            ProvBy::Measured | ProvBy::StudioVerified => true,
            ProvBy::SeenInSessions => p.count.unwrap_or(0) >= SEEN_SESSIONS_MIN,
            _ => false,
        },
        None => false,
    }
}

impl Ficha {
    /// The issues Mod Health may show: the ones the Studio saw itself.
    pub fn shipped_issues(&self) -> impl Iterator<Item = &KnownIssue> {
        self.issues.iter().filter(|i| issue_is_studio_seen(i))
    }

    /// The Workshop ids it was published under.
    pub fn workshop_id_list(&self) -> &[String] {
        self.workshop_ids.as_ref().map(|f| f.value.as_slice()).unwrap_or(&[])
    }
}

/// The first piece of text in a ficha that looks personal: a drive or home path, a user
/// folder. The index's check refuses such a ficha; the generator never writes one.
pub fn personal_data(value: &serde_json::Value) -> Option<String> {
    fn walk(v: &serde_json::Value, out: &mut Option<String>) {
        if out.is_some() {
            return;
        }
        match v {
            serde_json::Value::String(s) => {
                if looks_personal(s) {
                    *out = Some(s.chars().take(80).collect());
                }
            }
            serde_json::Value::Array(a) => a.iter().for_each(|x| walk(x, out)),
            serde_json::Value::Object(o) => o.iter().for_each(|(k, x)| {
                if looks_personal(k) {
                    *out = Some(k.clone());
                }
                walk(x, out)
            }),
            _ => {}
        }
    }
    let mut out = None;
    walk(value, &mut out);
    out
}

fn looks_personal(s: &str) -> bool {
    let lower = s.to_ascii_lowercase();
    let b = s.as_bytes();
    // A drive letter on its own ("C:\", "D:/"), not the end of a word ("Lua:/", "https://").
    let drive = (0..b.len().saturating_sub(2)).any(|i| {
        b[i].is_ascii_alphabetic() && b[i + 1] == b':' && (b[i + 2] == b'\\' || b[i + 2] == b'/') && (i == 0 || !b[i - 1].is_ascii_alphanumeric())
    });
    drive ||lower.contains("/users/") || lower.contains("\\users\\") || lower.contains("/home/") || lower.contains("appdata")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn issue(prov: &str) -> KnownIssue {
        serde_json::from_str(&format!(r#"{{"title":"t","prov":{}}}"#, prov)).unwrap()
    }

    #[test]
    fn only_what_the_studio_saw_itself_reaches_mod_health() {
        assert!(issue_is_studio_seen(&issue(r#"{"by":"seen_in_sessions","count":5}"#)));
        assert!(!issue_is_studio_seen(&issue(r#"{"by":"seen_in_sessions","count":4}"#)), "under 5 sessions");
        assert!(issue_is_studio_seen(&issue(r#"{"by":"measured","build":"42.22"}"#)));
        assert!(issue_is_studio_seen(&issue(r#"{"by":"studio_verified"}"#)));
        assert!(!issue_is_studio_seen(&issue(r#"{"by":"reported_by_users","count":40,"source":"https://steamcommunity.com/x"}"#)), "players' word is a signal");
        assert!(!issue_is_studio_seen(&issue(r#"{"by":"author"}"#)));
        let plain: KnownIssue = serde_json::from_str(r#"{"title":"t"}"#).unwrap();
        assert!(!issue_is_studio_seen(&plain));
    }

    #[test]
    fn a_ficha_reads_with_provenance_on_its_facts() {
        let f: Ficha = serde_json::from_str(
            r#"{"schema":1,"name":{"value":"Mod","prov":{"by":"author","mod_version":"1.0"}},
                "workshop_ids":{"value":["123"],"prov":{"by":"workshop","date":"2026-12-08"}},
                "builds":[{"min":"42.12","max":"42.22","status":"declared","prov":{"by":"author"}}],
                "signals":[{"kind":"build_broken","build":"42.13","reporters":3,"prov":{"by":"reported_by_users","source":"https://steamcommunity.com/sharedfiles/filedetails/comments/123","count":3}}],
                "issues":[{"title":"x","prov":{"by":"seen_in_sessions","count":9,"build":"42.22","mod_version":"1.0"},"lifecycle":{"last_seen":"2026-12-01"}}],
                "a_field_from_a_newer_generator":{"anything":true}}"#,
        )
        .unwrap();
        assert_eq!(f.workshop_id_list(), &["123".to_string()]);
        assert_eq!(f.signals[0].prov.by, ProvBy::ReportedByUsers);
        assert_eq!(f.shipped_issues().count(), 1);
        assert_eq!(f.issues[0].lifecycle.as_ref().unwrap().last_seen.as_deref(), Some("2026-12-01"));
        assert!(ProvBy::Measured < ProvBy::ReportedByUsers, "trust order");
    }

    #[test]
    fn paths_and_home_folders_are_personal_and_lua_lines_are_not() {
        let personal = |s: &str| personal_data(&serde_json::json!({ "x": [s] })).is_some();
        assert!(personal(r"E:\Zomboid\mods\X"));
        assert!(personal("C:/Users/someone/Zomboid"));
        assert!(personal("/home/someone/.steam"));
        assert!(!personal("media/lua/client/X.lua:48"));
        assert!(!personal("attempted index: getId of non-table"));
        assert!(!personal("Lua:/not a drive"));
        assert!(!personal("https://steamcommunity.com/sharedfiles/filedetails/comments/1"));
    }
}
