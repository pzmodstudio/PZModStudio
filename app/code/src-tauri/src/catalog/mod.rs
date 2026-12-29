//! The mod catalog: a read-only picture of every installed mod as the game sees it, and a
//! health report of what will go wrong with an active mod list. Nothing here writes to disk.
//!
//! Game rules reproduced (decompiled 42.20.4):
//! - mod folders are searched Workshop uploads (`Zomboid/Workshop/*/Contents/mods`), then
//!   subscribed Workshop items, then `Zomboid/mods` (or `Zomboid/mods` first when the Studio
//!   launches with `-modfolders mods,workshop,steam` for compatible copies); the first copy of an id wins;
//! - each mod's mod.info comes from its version folder for the installed build, else `common/`
//!   (`select_mod_info_for_build`); Build 41 reads the root;
//! - a mod is unavailable outside versionMin..versionMax or when a required mod (at any depth)
//!   is missing or unavailable.

pub mod commands;
mod health;
pub mod modinfo;

pub use health::*;

use crate::studio_home::StudioJoin;
use crate::load_order::mod_info::{
    get_subscribed_workshop_ids, read_installed_game_version,
    select_mod_info_from_entries, version_dir_int,
};
use modinfo::{detailed_version, parse_for_build, GameModInfo};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum ModSource {
    /// A Workshop item the user uploads (Zomboid/Workshop/<item>/Contents/mods).
    WorkshopUpload { item_folder: String },
    /// A subscribed Steam Workshop item.
    Workshop { workshop_id: String },
    /// Zomboid/mods.
    Local,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum Loadability {
    Loadable,
    /// No mod.info the installed build reads (B41-only, or only folders for newer builds).
    NoFolderForBuild { available_folders: Vec<String> },
    /// mod.info found, but the build is outside versionMin..versionMax.
    OutsideVersionRange { version_min: Option<String>, version_max: Option<String> },
    /// The game rejects the mod.info (no id, invalid version string).
    InvalidModInfo { reason: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CatalogMod {
    pub id: String,
    pub name: String,
    pub source: ModSource,
    /// The mod folder (direct child of a `mods` folder).
    pub root_dir: String,
    /// The mod.info the game reads on the installed build (or the one used for listing).
    pub mod_info_path: Option<String>,
    /// Version folders present (`42`, `42.13`, ...) and whether `common/` / a root mod.info exist.
    pub version_folders: Vec<String>,
    pub has_common: bool,
    pub has_root_mod_info: bool,
    pub loadability: Loadability,
    /// When another copy with the same id is found first, the root of that copy: this one is ignored.
    pub shadowed_by: Option<String>,
    /// For mods in Zomboid/mods installed by the Studio: where they were downloaded from.
    #[serde(default)]
    pub origin: Option<crate::origins::ModOrigin>,
    /// For subscribed Workshop items: what Steam has installed vs the latest version.
    #[serde(default)]
    pub workshop_state: Option<crate::workshop::InstalledItemState>,
    /// The player's own mod in development: its folder in Zomboid/mods is a link (junction or
    /// symlink) to a folder elsewhere, outside the Workshop.
    #[serde(default)]
    pub in_development: bool,
    pub info: GameModInfo,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ModCatalog {
    /// "42.21" when Zomboid/version.txt was found.
    pub game_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub game_patch: Option<u32>,
    /// In game search order; shadowed duplicates included (marked with `shadowed_by`).
    pub mods: Vec<CatalogMod>,
    /// Every mod id ever seen in a Workshop item -> that item, kept across runs: when an update
    /// changes a mod's id the old id is gone from disk, and this is what still ties it to the item.
    #[serde(default)]
    pub known_workshop: BTreeMap<String, String>,
}

impl ModCatalog {
    /// The copy of `id` the game uses (the first one found), if installed.
    pub fn get(&self, id: &str) -> Option<&CatalogMod> {
        let direct = self.mods.iter().find(|m| m.id == id && m.shadowed_by.is_none());
        if direct.is_some_and(claims_id) || self.game_version_int().is_none_or(|v| v < 42_023) {
            return direct;
        }
        self.mods.iter().find(|m| claims_id(m) && m.info.renamed_from.iter().any(|old| old == id)).or(direct)
    }

    /// The mod a default.txt entry refers to (`ModId` or `<workshopId>/<ModId>`).
    pub fn resolve(&self, entry: &str) -> Option<&CatalogMod> {
        resolve_entry(self, entry)
    }

    /// The installed build as major*1000+minor, when known.
    pub fn game_version_int(&self) -> Option<u32> {
        self.game_version.as_deref().and_then(crate::load_order::mod_info::version_dir_int)
    }
}

fn entry_is_dir(entry: &fs::DirEntry) -> bool {
    match entry.file_type() {
        Ok(kind) if !kind.is_symlink() => kind.is_dir(),
        _ => entry.path().is_dir(),
    }
}

fn child_dirs(dir: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = fs::read_dir(dir)
        .map(|entries| entries.flatten().filter(entry_is_dir).map(|e| e.path()).collect())
        .unwrap_or_default();
    out.sort();
    out
}

fn version_entries(root: &Path) -> (Option<Vec<String>>, Vec<String>) {
    let Ok(entries) = fs::read_dir(root) else { return (None, Vec::new()) };
    let mut names = Vec::new();
    let mut folders = Vec::new();
    let mut complete = true;
    for result in entries {
        let Ok(entry) = result else {
            complete = false;
            continue;
        };
        let name = entry.file_name().to_string_lossy().into_owned();
        if let Some(v) = version_dir_int(&name) {
            if entry_is_dir(&entry) {
                folders.push((v, entry.path(), name.clone()));
            }
            names.push(name);
        }
    }
    folders.sort_unstable();
    (complete.then_some(names), folders.into_iter().map(|(_, _, n)| n).collect())
}

/// Every `mods` folder the game searches, in its order, with the source each one represents.
fn mod_folders_in_game_order(workshop_dir: &str, user_zomboid_dir: &str) -> Vec<(PathBuf, ModSource)> {
    let mut folders = Vec::new();
    let user_dir = crate::zomboid_folder::resolve(user_zomboid_dir).ok();

    if let Some(user_dir) = &user_dir {
        for item in child_dirs(&user_dir.join("Workshop")) {
            let mods = item.join("Contents").join("mods");
            if mods.is_dir() {
                let item_folder = item.file_name().unwrap_or_default().to_string_lossy().to_string();
                folders.push((mods, ModSource::WorkshopUpload { item_folder }));
            }
        }
    }

    let workshop = Path::new(workshop_dir);
    if !workshop_dir.is_empty() && workshop.is_dir() {
        let subscribed = get_subscribed_workshop_ids(workshop);
        // Items the player unsubscribed from, whose folders Steam has not deleted yet: gone.
        let unsubscribed = crate::instance_manager::unsubscribed::pending_in(workshop_dir, user_zomboid_dir);
        let mut items: Vec<(u64, PathBuf, String)> = child_dirs(workshop)
            .into_iter()
            .filter_map(|p| {
                let id = p.file_name()?.to_string_lossy().to_string();
                Some((id.parse::<u64>().ok()?, p, id))
            })
            .filter(|(_, _, id)| subscribed.as_ref().is_none_or(|s| s.contains(id)) && !unsubscribed.contains(id))
            .collect();
        items.sort();
        for (_, item, workshop_id) in items {
            let mods = item.join("mods");
            if mods.is_dir() {
                folders.push((mods, ModSource::Workshop { workshop_id }));
            }
        }
    }

    if let Some(user_dir) = &user_dir {
        let local = (user_dir.join("mods"), ModSource::Local);
        // When the Studio launches the game with "-modfolders mods,workshop,steam" (compatible
        // copies, the Link's local copy, the pre-release's data folder), Zomboid/mods is searched
        // first, so its copies win over the Workshop originals.
        if crate::compat::launches_local_first(user_dir) {
            folders.insert(0, local);
        } else {
            folders.push(local);
        }
    }
    folders
}

fn claims_id(m: &CatalogMod) -> bool {
    m.shadowed_by.is_none() && matches!(m.loadability, Loadability::Loadable | Loadability::OutsideVersionRange { .. })
}

fn resolve_manifest_aliases(mods: &mut [CatalogMod]) {
    let owners: HashSet<String> = mods.iter().filter(|m| claims_id(m)).map(|m| m.id.clone()).collect();
    let mut aliases = HashMap::new();
    for m in mods.iter().filter(|m| claims_id(m)) {
        for old in &m.info.renamed_from {
            if !owners.contains(old) {
                aliases.entry(old.clone()).or_insert_with(|| m.id.clone());
            }
        }
    }
    if aliases.is_empty() {
        return;
    }
    for m in mods {
        let info = &mut m.info;
        for ids in [&mut info.require, &mut info.incompatible, &mut info.load_after, &mut info.load_before] {
            for id in ids {
                if let Some(new) = aliases.get(id) {
                    id.clone_from(new);
                }
            }
        }
    }
}

fn read_game_mod_info(path: &Path, modern: bool) -> Option<GameModInfo> {
    let bytes = fs::read(path).ok()?;
    Some(parse_for_build(&String::from_utf8_lossy(&bytes), modern))
}

/// Builds the catalog for the installed game build (read from `Zomboid/version.txt` unless
/// `game_version_override` is given, e.g. 42_015).
pub fn build_catalog(workshop_dir: &str, user_zomboid_dir: &str, game_version_override: Option<u32>) -> ModCatalog {
    catalog_with_history(workshop_dir, user_zomboid_dir, game_version_override, true)
}

pub(crate) fn build_catalog_readonly(workshop_dir: &str, user_zomboid_dir: &str, game_version_override: Option<u32>) -> ModCatalog {
    catalog_with_history(workshop_dir, user_zomboid_dir, game_version_override, false)
}

fn catalog_with_history(workshop_dir: &str, user_zomboid_dir: &str, game_version_override: Option<u32>, remember: bool) -> ModCatalog {
    let game_version = game_version_override.or_else(|| read_installed_game_version(user_zomboid_dir));
    let modern = game_version.is_some_and(|v| v >= 42_023);
    let patch = game_version.and_then(|v| crate::load_order::mod_info::catalog_patch(user_zomboid_dir, v));
    let mut mods: Vec<CatalogMod> = Vec::new();
    // Whether each folder can have its id in the game: listed (a mod.info in common/ or the
    // build's folder, ZomboidFileSystem.getAllModFoldersAux) and that mod.info read.
    let mut claims: Vec<bool> = Vec::new();
    let steam_state = crate::workshop::local_state(workshop_dir).unwrap_or_default();
    let recorded_origins = crate::zomboid_folder::resolve(user_zomboid_dir)
        .ok()
        .map(|dir| crate::origins::load(&dir))
        .unwrap_or_default();

    for (mods_dir, source) in mod_folders_in_game_order(workshop_dir, user_zomboid_dir) {
        for root in child_dirs(&mods_dir) {
            let folder_name = root.file_name().unwrap_or_default().to_string_lossy().to_string();
            if folder_name.eq_ignore_ascii_case("examplemod") {
                continue; // the game refuses to list it
            }
            let (names, version_folders) = version_entries(&root);
            let has_common = root.join("common").is_dir();
            let has_root_mod_info = root.join("mod.info").is_file();

            let selected = select_mod_info_from_entries(&root, game_version, names.as_deref());
            // Not loadable on this build: still list it from its newest mod.info, else the root one.
            let listed = selected.clone()
                .or_else(|| select_mod_info_from_entries(&root, None, names.as_deref()))
                .or_else(|| has_root_mod_info.then(|| root.join("mod.info")));
            let Some(mod_info_path) = listed else {
                continue; // not a mod folder
            };
            let Some(info) = read_game_mod_info(&mod_info_path, modern) else { continue };

            let loadability = if let Some(reason) = &info.invalid_reason {
                Loadability::InvalidModInfo { reason: reason.clone() }
            } else if info.id.is_none() {
                Loadability::InvalidModInfo {
                    reason: "mod.info has no line starting with \"id=\" (check spelling, case and a UTF-8 BOM)".into(),
                }
            } else if selected.is_none() {
                let mut available = version_folders.clone();
                if has_common {
                    available.push("common".into());
                }
                if has_root_mod_info {
                    available.push("(root, Build 41 layout)".into());
                }
                Loadability::NoFolderForBuild { available_folders: available }
            } else if game_version.is_some_and(|v| !info.fits_build(v, patch)) {
                Loadability::OutsideVersionRange {
                    version_min: info.version_min.map(|v| detailed_version(v, info.min_patch)),
                    version_max: info.version_max.map(|v| detailed_version(v, info.max_patch)),
                }
            } else {
                Loadability::Loadable
            };

            let id = info.id.clone().unwrap_or_else(|| folder_name.clone());
            let root_str = root.to_string_lossy().to_string();
            claims.push(selected.is_some() && info.invalid_reason.is_none() && info.id.is_some());
            mods.push(CatalogMod {
                name: info.name.clone().map(|n| n.trim().to_string()).unwrap_or_else(|| id.clone()),
                id,
                source: source.clone(),
                root_dir: root_str,
                mod_info_path: Some(mod_info_path.to_string_lossy().to_string()),
                version_folders,
                has_common,
                has_root_mod_info,
                loadability,
                shadowed_by: None,
                origin: if source == ModSource::Local { recorded_origins.get(&folder_name).map(|r| r.origin.clone()) } else { None },
                workshop_state: match &source {
                    ModSource::Workshop { workshop_id } => steam_state.items.get(workshop_id).cloned(),
                    _ => None,
                },
                in_development: source == ModSource::Local && crate::security::is_dev_link(&root),
                info,
            });
        }
    }

    // The copy that has each id: the first the game lists and reads (an old B41 copy in
    // Zomboid/mods does not hide the Workshop one), else the first of them.
    let mut owner: HashMap<String, usize> = HashMap::new();
    for (i, m) in mods.iter().enumerate().filter(|(i, _)| claims[*i]) {
        owner.entry(m.id.clone()).or_insert(i);
    }
    for (i, m) in mods.iter().enumerate() {
        owner.entry(m.id.clone()).or_insert(i);
    }
    let roots: Vec<String> = mods.iter().map(|m| m.root_dir.clone()).collect();
    for (i, m) in mods.iter_mut().enumerate() {
        let o = owner[&m.id];
        m.shadowed_by = (o != i).then(|| roots[o].clone());
    }
    let known_workshop = crate::zomboid_folder::resolve(user_zomboid_dir).map(|z| if remember { remember_workshop_ids(&z, &mods) } else { known_workshop_ids(&z) }).unwrap_or_default();
    if modern {
        resolve_manifest_aliases(&mut mods);
    }
    ModCatalog { game_version: game_version.map(modinfo::format_game_version), game_patch: patch, mods, known_workshop }
}

/// `<Zomboid>/PZModStudio_Cache/mod_workshop_ids.json`: mod id -> Workshop item it was seen in.
const KNOWN_WORKSHOP_FILE: &str = "mod_workshop_ids.json";

/// Adds the Workshop mods on disk now to the ids remembered before, writes the file when it
/// grew, and returns the whole map. Only the folder given is used (never a guessed one).
/// Every mod id the Studio has seen in a Workshop item, and that item: kept when the author
/// renames the id, so the old one still points at its item. Read only.
pub fn known_workshop_ids(user_zomboid_dir: &Path) -> BTreeMap<String, String> {
    let path = user_zomboid_dir.studio("PZModStudio_Cache").join(KNOWN_WORKSHOP_FILE);
    fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn remember_workshop_ids(user_zomboid_dir: &Path, mods: &[CatalogMod]) -> BTreeMap<String, String> {
    let path = user_zomboid_dir.studio("PZModStudio_Cache").join(KNOWN_WORKSHOP_FILE);
    let mut known: BTreeMap<String, String> = fs::read_to_string(&path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    let mut changed = false;
    for m in mods.iter().filter(|m| m.shadowed_by.is_none()) {
        if let ModSource::Workshop { workshop_id } = &m.source {
            if known.get(&m.id) != Some(workshop_id) {
                known.insert(m.id.clone(), workshop_id.clone());
                changed = true;
            }
        }
    }
    if changed && user_zomboid_dir.is_dir() {
        let _ = fs::create_dir_all(path.parent().unwrap());
        if let Ok(text) = serde_json::to_string_pretty(&known) {
            let _ = crate::load_order::ini_parser::atomic_write(&path, text);
        }
    }
    known
}

/// Says which issues are about a mod the player is making (its folder is a link from elsewhere).
pub fn mark_own_mods(report: &mut HealthReport, catalog: &ModCatalog) {
    for issue in report.issues.iter_mut() {
        issue.own_mod = issue.mod_id.as_deref().and_then(|id| catalog.get(id)).is_some_and(|m| m.in_development);
    }
}

/// How many names an `api_missing` row spells out.
const API_NAMES_SHOWN: usize = 5;

/// A call as the row writes it: `:Is(`, `getFoo(`, `Events.OnGone`.
fn api_call_text(f: &crate::api_lint::ApiFinding) -> String {
    match f.kind.as_str() {
        "method" => format!(":{}(", f.name),
        "event" => format!("Events.{}", f.name),
        _ => format!("{}(", f.name),
    }
}

/// One row per active mod whose Lua calls names nothing has: not the installed build, not the
/// mod, not another mod on (the Studio's shim among them, when its mod or a package is on).
///
/// The check goes by name, so the row says what it knows and no more: where the call is, that the
/// name is nowhere, and what happens if that line runs. It is "worth doing" only when the last
/// session's log holds errors the game laid at that mod's door; otherwise it is worth knowing.
/// A mod that ships Java may give Lua names the check cannot read: its row says so and is only
/// worth knowing. Nothing is offered to press: the mend is in the mod's own file.
/// A log line less the function Kahlua names in `Object tried to call nil in X`: X is the
/// function the call was made inside (the running closure's name, op CALL), not the missing
/// one, so it says nothing of whether the missing name was called. The line's file:line does.
fn without_call_site(line: &str) -> String {
    const AT: &str = "tried to call nil in ";
    let mut out = String::new();
    let mut rest = line;
    while let Some(at) = rest.find(AT) {
        out.push_str(&rest[..at + AT.len()]);
        let after = &rest[at + AT.len()..];
        let end = after.find(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '$')).unwrap_or(after.len());
        rest = &after[end..];
    }
    out.push_str(rest);
    out
}

pub fn add_api_issues(report: &mut HealthReport, catalog: &ModCatalog, reports: &[crate::api_lint::ModApiReport], stats: &[crate::sandbox::ModErrorStat]) {
    let mut list = IssueList(Vec::new());
    for r in reports.iter().filter(|r| !r.findings.is_empty() || !r.storage.is_empty()) {
        let Some(m) = catalog.get(&r.mod_id) else { continue };
        // The Studio's own mods (bridge, packages, profiler) are not the player's to mend.
        if m.id.starts_with("Z_PZModStudio_") || m.id.starts_with("PZModStudio") {
            continue;
        }
        if let Some(site) = r.storage.first().filter(|_| catalog.game_version_int() == Some(42_023)) {
            let name = describe(m);
            let message = format!("{name} calls {} at {}:{}. If this line runs, Build 42.23 may reject the file name. If saving or loading fails, send the author this location. Use a relative path without double dots, reserved names or blocked extensions.", site.name, site.file, site.line);
            list.push(Severity::Info, "mod_storage_name", Some(&m.id), message, Vec::new());
            list.with(&[("mod", &name), ("call", &site.name), ("file", &site.file), ("line", &site.line.to_string())]);
            if let Some(last) = list.0.last_mut() {
                last.state = IssueState::Info;
            }
        }
        if r.findings.is_empty() { continue; }
        let mut names: Vec<String> = Vec::new();
        for f in &r.findings {
            let text = api_call_text(f);
            if !names.contains(&text) {
                names.push(text);
            }
        }
        let first = &r.findings[0];
        let shown = names.iter().take(API_NAMES_SHOWN).cloned().collect::<Vec<_>>().join(", ");
        let more_names = names.len().saturating_sub(API_NAMES_SHOWN);
        let more_places = r.findings.len() - 1;
        let stat = stats.iter().find(|s| s.mod_name == m.name || s.mod_name == m.id);
        let exceptions = stat.map(|s| s.exceptions).unwrap_or(0);
        // Its errors back the row only when they are at these names or places (a call by one of
        // the names, or the file and line reported): an unrelated error says nothing of them.
        let at_these = stat.is_some_and(|s| {
            s.samples.iter().any(|l| {
                let named = without_call_site(l);
                r.findings.iter().any(|f| {
                    let file = f.file.rsplit(['/', '\\']).next().unwrap_or(&f.file);
                    crate::java_seen::names(&named, &f.name) || l.contains(&format!("{}:{}", file, f.line))
                })
            })
        });
        let name = describe(m);
        let one = names.len() == 1;
        let mut message = format!(
            "{} calls {} this build of the game does not have, by name: {}{} ({}:{}{}). If that code runs, it fails there; a mod that fails on every frame fills the log. The check goes by name only: a name made while the game runs is not seen.",
            name,
            if one { "something".to_string() } else { format!("{} things", names.len()) },
            shown,
            if more_names > 0 { format!(" and {} more", more_names) } else { String::new() },
            first.file,
            first.line,
            if more_places > 0 { format!(" and {} more places", more_places) } else { String::new() },
        );
        if r.has_java {
            message.push_str(" This mod ships Java, which can give Lua names this check cannot read: it may be nothing. Nothing to do unless you see this mod fail in the game.");
        } else if exceptions > 0 && at_these {
            message.push_str(&format!(" The last session's log has {} errors from this mod: the Monitor shows them. Nothing to press: its author has to update the mod; the Studio cannot mend it, and the Monitor tells you if it fails while you play.", exceptions));
        } else if exceptions > 0 {
            message.push_str(&format!(" The last session's log has {} errors from this mod, none at these names or places: they are something else (the Monitor shows them). Nothing to do for this row unless something of this mod stops working.", exceptions));
        } else {
            message.push_str(" Nothing to do now: no error from this mod is in the log. If something of this mod stops working, switch it off or tell its author; the mend goes in the mod's own file, the Studio cannot make it.");
        }
        // A warning only with the log behind it (errors from this mod, no Java to explain the
        // name away); a by-name finding alone is information, as its row says.
        let worth_doing = exceptions > 0 && at_these && !r.has_java;
        list.push(if worth_doing { Severity::Warning } else { Severity::Info }, "api_missing", Some(&m.id), message, Vec::new());
        list.with(&[
            ("mod", &name),
            ("count", &names.len().to_string()),
            ("names", &shown),
            // Empty, not "0", when there are no more: the app shows the value as it is when no phrase stands in for it.
            ("moreNames", &if more_names > 0 { more_names.to_string() } else { String::new() }),
            ("moreNamesKey", if more_names > 0 { "api_more_names" } else { "" }),
            ("file", &first.file),
            ("line", &first.line.to_string()),
            ("more", &if more_places > 0 { more_places.to_string() } else { String::new() }),
            ("moreKey", if more_places > 0 { "and_more_places" } else { "" }),
            ("variant", if one { "one" } else { "" }),
            ("exceptions", &exceptions.to_string()),
            ("tailKey", if r.has_java { "api_tail_java" } else if exceptions > 0 && at_these { "api_tail_errors" } else if exceptions > 0 { "api_tail_other" } else { "api_tail_none" }),
        ]);
        if let Some(last) = list.0.last_mut() {
            last.state = IssueState::Info;
        }
    }
    if list.0.is_empty() {
        return;
    }
    report.issues.extend(list.0);
    report.issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
}

/// A compatible copy a server's `Mods=` lists is not offered for removal: a server without Steam
/// reads only Zomboid/mods, and "back to the original" would take the mod away from it. The row
/// says which server; one the originals no longer need becomes worth knowing, not worth doing.
fn guard_server_copies(report: &mut HealthReport, servers: &BTreeMap<String, Vec<String>>) {
    let incompatible: std::collections::BTreeSet<String> = report.issues.iter()
        .filter(|i| i.code == "outside_version_range")
        .filter_map(|i| i.mod_id.clone()).collect();
    for issue in report.issues.iter_mut() {
        if issue.code != "compatible_copy_unneeded" && issue.code != "compatible_copy" {
            continue;
        }
        let Some(listed) = issue.mod_id.as_ref().and_then(|id| servers.get(id)) else { continue };
        let listed = listed.join(", ");
        issue.fixes.retain(|f| !matches!(f, SuggestedFix::RemoveCompatibleCopy { .. }));
        if issue.code == "compatible_copy_unneeded" {
            if let Some(id) = issue.mod_id.clone().filter(|id| incompatible.contains(id)) {
                issue.message = format!("The local copy of {} is outside the selected build range. Workshop has a compatible version. Refresh the local copy shared with {}.",id,listed);
                issue.fixes = vec![SuggestedFix::MakeCompatibleCopy { mod_id: id }];
                issue.state = IssueState::Act;
                issue.params.insert("variant".into(), "server_range".into());
                issue.params.insert("servers".into(), listed);
                continue;
            }
        }
        let version = |k: &str| issue.params.get(k).cloned().filter(|v| !v.is_empty());
        let (copy, workshop) = (version("copy_version"), version("workshop_version"));
        if let (true, Some(copy), Some(workshop), Some(id)) = (issue.code == "compatible_copy_unneeded", &copy, &workshop, issue.mod_id.clone()) {
            if copy != workshop {
                let name = issue.params.get("mod").cloned().unwrap_or_default();
                issue.message = format!(
                    "{} runs from a Studio fixed copy in Zomboid/mods of version {}, and the Workshop has {}. The server {} lists it, and a server without Steam reads only Zomboid/mods, so the copy stays; but your games and that server run the old version. Make the copy again from the new version.",
                    name, copy, workshop, listed
                );
                issue.fixes = vec![SuggestedFix::MakeCompatibleCopy { mod_id: id }];
                issue.params.insert("variant".to_string(), "server_stale".to_string());
                issue.params.insert("servers".to_string(), listed);
                continue;
            }
        }
        if issue.code == "compatible_copy_unneeded" {
            // Said whole: "go back to the original" and then "the copy stays" read as two orders.
            let name = issue.params.get("mod").cloned().unwrap_or_default();
            let build = issue.params.get("build").cloned().unwrap_or_default();
            issue.message = format!(
                "{} runs from a Studio fixed copy in Zomboid/mods, and the Workshop original now loads on {} as it is. But the server {} lists it, and a server without Steam reads only Zomboid/mods: the copy stays while that server uses it. Nothing to do now.",
                name, build, listed
            );
        } else {
            issue.message.push_str(&format!(" The server {} lists it, and a server without Steam reads only Zomboid/mods: the copy stays while it does.", listed));
        }
        if issue.code == "compatible_copy_unneeded" {
            issue.severity = Severity::Info;
            issue.state = IssueState::Info;
        }
        issue.params.insert("variant".to_string(), "server".to_string());
        issue.params.insert("servers".to_string(), listed);
    }
}

/// Whether a server's `Mods=` lists this mod (its compatible copy is not to be removed then).
pub fn listed_by_a_server(user_zomboid_dir: &str, mod_id: &str) -> Option<String> {
    let z = crate::zomboid_folder::resolve(user_zomboid_dir).ok()?;
    crate::server_manager::mod_sync::server_mod_lists(&z).get(mod_id).map(|s| s.join(", "))
}

/// Java mods on this list that ZombieBuddy left out of the last game or server session (a
/// signature that did not verify, a "no" saved in its approvals, a jar never approved for a server),
/// with the active mods that require them. Without its Java, an
/// addon exposed to Lua takes the session down at boot; the player only saw "did not start".
/// What a log says of ZombieBuddy (the mods it left out, the jars it loaded), read once per
/// version of the file: a server log runs to tens of MB and every health check asks again.
fn zb_log_facts(path: &Path, modified: std::time::SystemTime) -> Option<(Vec<crate::zb_exclusions::ExcludedMod>, Vec<String>)> {
    type Facts = (Vec<crate::zb_exclusions::ExcludedMod>, Vec<String>);
    static CACHE: std::sync::Mutex<Option<HashMap<std::path::PathBuf, (u64, std::time::SystemTime, Facts)>>> = std::sync::Mutex::new(None);
    let len = fs::metadata(path).ok()?.len();
    if let Ok(cache) = CACHE.lock() {
        if let Some((l, m, facts)) = cache.as_ref().and_then(|c| c.get(path)) {
            if *l == len && *m == modified {
                return Some(facts.clone());
            }
        }
    }
    let text = crate::sandbox::read_log_text(path).ok()?;
    let facts = (crate::zb_exclusions::analyze(&text, |_| Vec::new()), crate::zb_exclusions::classpath_entries(&text));
    if let Ok(mut cache) = CACHE.lock() {
        cache.get_or_insert_with(HashMap::new).insert(path.to_path_buf(), (len, modified, facts.clone()));
    }
    Some(facts)
}

pub fn add_zb_exclusion_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String], user_zomboid_dir: &str) {
    let Ok(z) = crate::zomboid_folder::resolve(user_zomboid_dir) else { return };
    let on: Vec<String> = active.iter().map(|e| e.trim().rsplit('/').next().unwrap_or_default().trim_start_matches('\\').to_string()).collect();
    // The newest log first: a mod a later session loaded is no longer left out, whatever an older
    // log says (the server's from before the author's fix, the game's since).
    let mut logs: Vec<(std::path::PathBuf, &str, std::time::SystemTime)> = [("console.txt", "game"), ("server-console.txt", "server")]
        .into_iter()
        .filter_map(|(file, place)| {
            let path = z.join(file);
            let t = fs::metadata(&path).ok()?.modified().ok()?;
            Some((path, place, t))
        })
        .collect();
    logs.sort_by(|a, b| b.2.cmp(&a.2));
    // The folder a mod sits in (\mods\<folder>\), as ZombieBuddy's paths show it.
    let folder_of = crate::java_seen::mod_folder;
    let mut seen: Vec<String> = Vec::new();
    let mut list = IssueList(Vec::new());
    for (path, place, modified) in logs {
        let Some((found, classpath)) = zb_log_facts(&path, modified) else { continue };
        let when = chrono::DateTime::<chrono::Local>::from(modified).format("%Y-%m-%d %H:%M").to_string();
        // Mods whose Java loaded in this session: older logs say nothing more about them.
        for m in catalog.mods.iter().filter(|m| on.contains(&m.id) && m.shadowed_by.is_none()) {
            if !seen.contains(&m.id) && !found.iter().any(|e| e.mod_id == m.id) && crate::zb_exclusions::java_loaded_in(&classpath, &folder_of(m)) {
                seen.push(m.id.clone());
            }
        }
        for ex in found {
            if !on.contains(&ex.mod_id) || seen.contains(&ex.mod_id) {
                continue;
            }
            seen.push(ex.mod_id.clone());
            let Some(m) = catalog.resolve(&ex.mod_id) else { continue };
            let users: Vec<&CatalogMod> = catalog
                .mods
                .iter()
                .filter(|o| o.shadowed_by.is_none() && o.id != m.id && on.contains(&o.id))
                .filter(|o| o.info.require.iter().any(|r| r.trim().trim_start_matches('\\') == m.id))
                .collect();
            let user_names: Vec<String> = users.iter().map(|u| u.name.clone()).collect();
            let why = match ex.kind.as_str() {
                "signature" => "its signature (.zbs) does not match the key its author shows on Steam, so its Java never loaded",
                "denied" => "ZombieBuddy has \"don't allow\" saved for this version of its Java (or it was denied in its window), so it did not load and the window no longer asks",
                "unapproved" => "this version of its Java was never allowed on this PC, and a server cannot ask",
                _ => "its Java never loaded",
            };
            let users_text = if user_names.is_empty() { "none on".to_string() } else { user_names.join(", ") };
            let what = match ex.kind.as_str() {
                "denied" => format!(
                    "To use it: close the game and hold Shift while it loads; ZombieBuddy shows its window again, allow {} there. Otherwise switch it off along with the mods that use it ({}).",
                    m.name, users_text
                ),
                "unapproved" => format!(
                    "Start the game once with it on and allow it in ZombieBuddy's window; the server then loads it. Otherwise switch it off along with the mods that use it ({}).",
                    users_text
                ),
                _ => format!(
                    "Its author has to fix it; until then switch it off along with the mods that use it ({}), or wait for the author's update.",
                    users_text
                ),
            };
            let crashed = if ex.fatal && !ex.addons.is_empty() {
                format!(" Without it, {} took the {} down at boot.", ex.addons.join(", "), place)
            } else if !ex.addons.is_empty() {
                format!(" Without it, {} stopped working.", ex.addons.join(", "))
            } else {
                String::new()
            };
            let mut fixes = vec![SuggestedFix::DisableMod { mod_id: m.id.clone() }];
            fixes.extend(users.iter().map(|u| SuggestedFix::DisableMod { mod_id: u.id.clone() }));
            list.push(
                if ex.fatal { Severity::Error } else { Severity::Warning },
                "zb_excluded",
                Some(&m.id),
                format!(
                    "ZombieBuddy left {} out of your last {} session ({}): {}.{} {}",
                    m.name, place, when, why, crashed, what
                ),
                fixes,
            );
            list.with(&[
                ("mod", &m.name),
                ("place", place),
                ("when", &when),
                ("addons", &ex.addons.join(", ")),
                ("users", &user_names.join(", ")),
                ("variant", match (ex.kind.as_str(), ex.fatal && !ex.addons.is_empty(), !ex.addons.is_empty()) {
                    ("denied", true, _) => "denied_fatal",
                    ("denied", false, true) => "denied_addons",
                    ("denied", _, _) => "denied",
                    ("unapproved", true, _) => "unapproved_fatal",
                    ("unapproved", _, _) => "unapproved",
                    ("signature", true, _) => "signature_fatal",
                    ("signature", false, true) => "signature_addons",
                    ("signature", _, _) => "signature",
                    (_, true, _) => "other_fatal",
                    _ => "other",
                }),
            ]);
        }
    }
    if list.0.is_empty() {
        return;
    }
    report.issues.extend(list.0);
    report.issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    report.errors = report.issues.iter().filter(|i| i.severity == Severity::Error).count();
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
}

/// From this many console lines of trouble in one session, a mod "floods the console". Measured
/// on real sessions: Fancy Handwork's key handler threw 359 times for 9,330 lines; a mod that threw
/// 51 times made 407, which is a broken mod (the Monitor's business) more than a flood.
pub const FLOOD_LINES: usize = 1000;

fn removed_flood_sources(root: &str, stat: &crate::sandbox::ModErrorStat) -> bool {
    if stat.source_files.is_empty() || stat.sourced_blocks != stat.exceptions + stat.warnings || stat.warnings != 0 {
        return false;
    }
    if !std::path::Path::new(root).join("patch_metadata.json").is_file() { return false; }
    for entry in walkdir::WalkDir::new(root) {
        let Ok(entry) = entry else { return false };
        if entry.file_type().is_symlink() || stat.source_files.iter().any(|f| entry.file_name().to_string_lossy().eq_ignore_ascii_case(f)) {
            return false;
        }
    }
    true
}

/// The mods on in this list whose errors filled the last session's console (`console.txt`): the
/// game slows down writing them, and every other mod's errors are lost among them.
pub fn add_console_flood_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String], stats: &[crate::sandbox::ModErrorStat]) {
    let total: usize = stats.iter().map(|s| s.lines).sum();
    let on: Vec<&CatalogMod> = active.iter().filter_map(|e| resolve_entry(catalog, e.trim())).collect();
    let mut list = IssueList(Vec::new());
    for stat in stats.iter().filter(|s| s.lines >= FLOOD_LINES) {
        // The game writes the name from mod.info; a mod with none is written by its id.
        let Some(m) = on.iter().find(|m| m.name == stat.mod_name).or_else(|| on.iter().find(|m| m.id == stat.mod_name)) else { continue };
        if crate::studio_mods::is_package(&m.id) && removed_flood_sources(&m.root_dir, stat) {
            let files = stat.source_files.join(", ");
            let name = describe(m);
            list.push(Severity::Info, "package_retest", Some(&m.id),
                format!("{name}: {files} no longer in the package. Test the same action in a new session to check the fix."), Vec::new());
            list.with(&[("mod", &name), ("files", &files)]);
            continue;
        }
        let share = if total > 0 { stat.lines * 100 / total } else { 0 };
        let (lines, share_s, exceptions, warnings) = (stat.lines.to_string(), share.to_string(), stat.exceptions.to_string(), stat.warnings.to_string());
        let on_ids: Vec<String> = on.iter().map(|o| o.id.clone()).collect();
        let required = on_dependents(catalog, &on_ids, &m.id).join(", ");
        let (tail, fixes) = if !required.is_empty() {
            (format!("{} require it, so the game loads it anyway: look at them in the Monitor and tell its author.", required), Vec::new())
        } else if never_switched_off(&m.id) {
            ("Look at them in the Monitor, or turn it off in this profile.".to_string(), Vec::new())
        } else {
            ("Look at them in the Monitor, or turn it off in this profile.".to_string(), vec![SuggestedFix::DisableMod { mod_id: m.id.clone() }])
        };
        list.push(Severity::Warning, "floods_console", Some(&m.id),
            format!("{} filled the console in the last session: {} lines of errors ({}% of all of them), from {} exceptions and {} warnings. Writing them slows the game, and other mods' errors are lost among them. {}",
                describe(m), lines, share_s, exceptions, warnings, tail),
            fixes);
        let name = describe(m);
        let mut params = vec![("mod", name.as_str()), ("lines", lines.as_str()), ("share", share_s.as_str()), ("exceptions", exceptions.as_str()), ("warnings", warnings.as_str())];
        if !required.is_empty() {
            params.extend([("requiredBy", required.as_str()), ("variant", "required")]);
        }
        list.with(&params);
    }
    if list.0.is_empty() {
        return;
    }
    report.issues.extend(list.0);
    report.issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
}

/// The package was built with one list and this profile has another: the mods it merged that
/// are off here still have their merged files in it, and the mods on here that it never saw
/// are not covered. Info: nothing breaks by itself, but the Merger's rescan and publish
/// settle it. None when the lists agree.
pub fn package_list_issue(package_id: &str, packaged: &[String], active: &[String]) -> Option<HealthIssue> {
    // The Studio's own mods (the Link, the agent, the profiler) carry nothing a package merges.
    let is_mod = |id: &String| {
        !id.starts_with("Z_PZModStudio_")
            && ![
                "PZModStudioCarrier",
                crate::studio_link::LINK_MOD_ID,
                "Z_ClaudeAgent",
                crate::sandbox::profiler::PROFILER_ID,
            ]
            .contains(&id.as_str())
    };
    let missing: Vec<&String> = active.iter().filter(|id| is_mod(id) && !packaged.contains(id)).collect();
    let extra: Vec<&String> = packaged.iter().filter(|id| is_mod(id) && !active.contains(id)).collect();
    if missing.is_empty() && extra.is_empty() {
        return None;
    }
    let few = |list: &[&String]| {
        let shown: Vec<&str> = list.iter().take(4).map(|s| s.as_str()).collect();
        format!("{}{}", shown.join(", "), if list.len() > 4 { format!(", and {} more", list.len() - 4) } else { String::new() })
    };
    let mut parts = Vec::new();
    if !missing.is_empty() {
        parts.push(format!("{} mod{} on in this profile that it never saw ({})", missing.len(), if missing.len() == 1 { " is" } else { "s are" }, few(&missing)));
    }
    if !extra.is_empty() {
        parts.push(format!("{} mod{} it merged {} off here, and its merged files stay in the package ({})", extra.len(), if extra.len() == 1 { "" } else { "s" }, if extra.len() == 1 { "is" } else { "are" }, few(&extra)));
    }
    Some(HealthIssue {
        severity: Severity::Info,
        state: IssueState::Recommended,
        code: "package_built_for_other_list".to_string(),
        mod_id: Some(package_id.to_string()),
        message: format!(
            "{} was built with a different list: {}. A package is a mod of its own, so it shows in every profile; its merges only settle the mods it was built with. In the Mod Merger, open it, rescan and publish to rebuild it for this list, or switch it off in this profile.",
            package_id,
            parts.join("; ")
        ),
        // Rebuilding it for this list is the fix; switching it off loses its merges, so it comes second.
        fixes: vec![SuggestedFix::UpdatePackage { package: package_id.to_string() }, SuggestedFix::DisableMod { mod_id: package_id.to_string() }],
        related: Vec::new(),
        details: Vec::new(),
        params: {
            let shown = |list: &[&String]| list.iter().take(4).map(|s| s.as_str()).collect::<Vec<_>>().join(", ");
            let count = |list: &[&String], one: &'static str, other: &'static str| match list.len() {
                0 => "",
                1 => one,
                _ => other,
            };
            let more = |list: &[&String]| list.len().saturating_sub(4);
            issue_params(&[
                ("package", package_id),
                ("missingN", &missing.len().to_string()),
                ("missingList", &shown(&missing)),
                ("missingMoreN", &more(&missing).to_string()),
                ("missingMoreKey", if more(&missing) > 0 { "more_missing" } else { "" }),
                ("missingKey", count(&missing, "pkg_missing_one", "pkg_missing_other")),
                ("extraN", &extra.len().to_string()),
                ("extraList", &shown(&extra)),
                ("extraMoreN", &more(&extra).to_string()),
                ("extraMoreKey", if more(&extra) > 0 { "more_extra" } else { "" }),
                ("extraKey", count(&extra, "pkg_extra_one", "pkg_extra_other")),
                ("sep", if missing.is_empty() || extra.is_empty() { "" } else { "; " }),
            ])
        },
        own_mod: false,
    })
}

/// The quiet conflict: two mods defining the same item, recipe or vehicle in differently named
/// files, which collide nowhere on disk. The game keeps whichever was read last, so the earlier
/// mod's version of that one thing is simply gone, and nothing says so.
pub fn script_definition_issues(paths: &crate::vfs::StudioPaths, active: &[String]) -> Vec<HealthIssue> {
    let catalog = build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let conflicts = crate::scripts::script_definition_conflicts_from(&catalog, active, &paths.pz_install_dir);
    let states = crate::vfs::definition_merge_states(&catalog, active, &conflicts);
    let mut issues = issues_for_script_conflicts_with_state(&conflicts, &states);
    let language = crate::translations::game_language(&paths.user_zomboid_dir);
    let translations: Vec<_> = crate::translations::translation_conflicts(&catalog, active, Some(&language)).into_iter().filter(|c| c.lang == language).collect();
    let package = crate::vfs::active_package_dir(&catalog, active).map(|(_, root)| root);
    issues.extend(issues_for_translation_conflicts(&translations, package.as_ref()));
    issues
}

/// A thing two mods name differently in the same language: one row per language, category and
/// set of mods, Info, since the game shows one of the two and nothing breaks. "Settled" once the
/// package carries the file the Merger wrote.
pub fn issues_for_translation_conflicts(conflicts: &[crate::translations::TranslationConflict], package_root: Option<&std::path::PathBuf>) -> Vec<HealthIssue> {
    let mut groups: Vec<((String, String, Vec<String>), Vec<&crate::translations::TranslationConflict>)> = Vec::new();
    for c in conflicts {
        let key = (c.lang.clone(), c.category.clone(), c.mod_ids.clone());
        match groups.iter_mut().find(|(k, _)| k == &key) {
            Some((_, list)) => list.push(c),
            None => groups.push((key, vec![c])),
        }
    }
    let mut list = IssueList(Vec::new());
    for ((lang, category, mod_ids), group) in groups {
        let c = group[0];
        let files: Vec<String> = group.iter().flat_map(|x| x.absolute_files.iter().cloned()).collect();
        let state = crate::translations::merge_state(package_root, &lang, &category, &files);
        let winner = c.mods.last().cloned().unwrap_or_default();
        let winner_id = mod_ids.last().cloned().unwrap_or_default();
        let others: Vec<&str> = c.mods[..c.mods.len().saturating_sub(1)].iter().map(String::as_str).collect();
        let named: Vec<String> = group.iter().take(3).map(|x| x.key.clone()).collect();
        let example = format!(" {} is {}.", c.key, crate::translations::distinct_values(c));
        let what = if group.len() == 1 { c.key.clone() } else { format!("{} things ({}{})", group.len(), named.join(", "), if group.len() > 3 { ", ..." } else { "" }) };
        let settled = match state.as_str() {
            "merged" => " Your package already carries the words you chose; it loads last, so they show.",
            "stale" => " The words you chose are in your package, but a mod changed since: look again.",
            _ => "",
        };
        let message = format!(
            "{} and {} name {} differently in {} ({}).{} The game reads every mod's translations and keeps the last loaded, so {}'s words show today.{}",
            others.join(", "), winner, what, lang, category, example, winner, settled
        );
        let rel = crate::translations::merged_file_path(&lang, &category);
        // Only a merge made from older copies asks for something; a plain difference is "good to
        // know" (the last mod wins, nothing breaks), and a button there would say otherwise.
        let fixes = if state == "stale" { vec![SuggestedFix::OpenInMerger { relative_path: rel }] } else { Vec::new() };
        let (severity, code) = match state.as_str() {
            "stale" => (Severity::Warning, "translation_stale"),
            "merged" => (Severity::Info, "translation_settled"),
            _ => (Severity::Info, "translation_conflict"),
        };
        list.push(severity, code, Some(&winner_id), message, fixes);
        list.with(&[
            ("template", "translation"),
            ("losers", &others.join(", ")), ("winner", &winner), ("lang", &lang), ("category", &category),
            ("what", if group.len() == 1 { &c.key } else { "" }), ("whatKey", if group.len() == 1 { "" } else { "things" }),
            ("n", &group.len().to_string()), ("named", &named.join(", ")), ("ellipsis", if group.len() > 3 { ", ..." } else { "" }),
            ("exName", &c.key), ("exValuesVs", &crate::translations::distinct_value_list(c).join("\u{1f}")), ("exampleKey", "tr_example"),
            ("settledKey", match state.as_str() { "merged" => "tr_merged", "stale" => "tr_stale", _ => "" }),
        ]);
        if let Some(last) = list.0.last_mut() {
            last.related = mod_ids[..mod_ids.len().saturating_sub(1)].to_vec();
            last.details = group
                .iter()
                .flat_map(|x| x.mod_ids.iter().enumerate().map(move |(i, id)| (id.clone(), x.mods[i].clone(), x.absolute_files[i].clone(), x.key.clone())))
                .fold(Vec::<IssueDetail>::new(), |mut acc, (id, name, file, key)| {
                    let merged_path = crate::translations::merged_file_path(&lang, &category);
                    let thing = DeclaredThing { definition: format!("{} = {}", key, group.iter().find(|x| x.key == key).and_then(|x| x.mod_ids.iter().position(|m| m == &id).map(|i| x.values[i].clone())).unwrap_or_default()), merged_path, state: state.clone() };
                    match acc.iter_mut().find(|d| d.mod_id == id && d.file == file) {
                        Some(d) => d.declares.push(thing),
                        None => acc.push(IssueDetail { mod_id: id, mod_name: name, file, declares: vec![thing] }),
                    }
                    acc
                });
        }
    }
    list.0
}

/// Whether each conflict is already settled in the active package, and whether a mod has changed
/// since it was. Same three words the file conflicts use: pending, merged, stale.
pub fn issues_for_script_conflicts(conflicts: &[crate::scripts::ScriptDefConflict]) -> Vec<HealthIssue> {
    let states = vec!["pending".to_string(); conflicts.len()];
    issues_for_script_conflicts_with_state(conflicts, &states)
}

/// The same group file by file: for each mod and each of its files, the things in it that the
/// group is about, in load order, so a person can see which file to open rather than a list of
/// twenty files joined by slashes.
fn details_by_file(group: &[(&crate::scripts::ScriptDefConflict, &str)]) -> Vec<IssueDetail> {
    let mut details: Vec<IssueDetail> = Vec::new();
    for (conflict, state) in group {
        for (i, mod_id) in conflict.mod_ids.iter().enumerate() {
            let file = conflict.files.get(i).cloned().unwrap_or_default();
            let thing = DeclaredThing { definition: conflict.definition.clone(), merged_path: crate::scripts::merged_file_path(conflict), state: state.to_string() };
            match details.iter_mut().find(|d| &d.mod_id == mod_id && d.file == file) {
                Some(d) => d.declares.push(thing),
                None => details.push(IssueDetail {
                    mod_id: mod_id.clone(),
                    mod_name: conflict.mods.get(i).cloned().unwrap_or_else(|| mod_id.clone()),
                    file,
                    declares: vec![thing],
                }),
            }
        }
    }
    details
}

/// Turns what two mods both declare into issues, newest first, capped so one messy list cannot
/// bury the problems that stop the game loading.
pub fn issues_for_script_conflicts_with_state(
    conflicts: &[crate::scripts::ScriptDefConflict],
    states: &[String],
) -> Vec<HealthIssue> {
    const SHOWN: usize = 30;
    let mut list = IssueList(Vec::new());

    // Two mods that disagree about one item usually disagree about twenty: the same pair, the
    // same files, the same decision. Grouped by the mods involved, in the order they were found.
    let mut groups: Vec<(Vec<String>, Vec<(&crate::scripts::ScriptDefConflict, &str)>)> = Vec::new();
    for (i, c) in conflicts.iter().enumerate() {
        let state = states.get(i).map(String::as_str).unwrap_or("pending");
        match groups.iter_mut().find(|(ids, _)| ids == &c.mod_ids) {
            Some((_, list)) => list.push((c, state)),
            None => groups.push((c.mod_ids.clone(), vec![(c, state)])),
        }
    }

    for (_, group) in groups.iter().take(SHOWN) {
        let c = group[0].0;
        // A group is settled only when every definition in it is, and stale if any mod changed
        // after the merge was made.
        let pending: Vec<&crate::scripts::ScriptDefConflict> =
            group.iter().filter(|(_, s)| *s != "merged").map(|(c, _)| *c).collect();
        let stale = group.iter().any(|(_, s)| *s == "stale");
        let settled = pending.is_empty();
        let winner = c.mods.last().cloned().unwrap_or_default();
        let winner_id = c.mod_ids.last().cloned().unwrap_or_default();
        let losers: Vec<&str> = c.mods[..c.mods.len().saturating_sub(1)].iter().map(String::as_str).collect();
        // What they disagree about, with a few named so it is recognisable.
        let named: Vec<&str> = group.iter().take(3).map(|(x, _)| x.definition.as_str()).collect();
        let what = if group.len() == 1 {
            named[0].to_string()
        } else {
            format!(
                "{} things ({}{})",
                group.len(),
                named.join(", "),
                if group.len() > named.len() { ", ..." } else { "" }
            )
        };
        // The game applies every declaration to the same thing in turn, so what is at stake is
        // not the whole definition but the handful of properties two mods set differently.
        let mut keys: Vec<&str> = group
            .iter()
            .flat_map(|(x, _)| x.clashing.iter().map(|p| p.key.as_str()))
            .collect();
        keys.sort_unstable();
        keys.dedup();
        let shown: Vec<&str> = keys.iter().take(4).copied().collect();
        let properties = format!(
            "{}{}",
            shown.join(", "),
            if keys.len() > shown.len() { ", ..." } else { "" }
        );
        // One example, with long values cut: a recipe list can run to three hundred characters.
        let short = |v: &str| {
            if v.chars().count() > 60 {
                format!("{}...", v.chars().take(60).collect::<String>())
            } else {
                v.to_string()
            }
        };
        let example = group
            .iter()
            .find_map(|(x, _)| x.clashing.first().map(|p| (x, p)))
            .map(|(x, p)| {
                let values: Vec<String> = p
                    .values
                    .iter()
                    .enumerate()
                    .filter_map(|(i, v)| v.as_ref().map(|v| format!("{} = {}", x.mods[i], short(v))))
                    .collect();
                format!(" On {}, that is {}.", x.definition, values.join(" against "))
            })
            .unwrap_or_default();

        let each = if c.mod_ids.len() > 2 { "every one of them" } else { "both mods" };
        let skin = keys.is_empty() && crate::scripts::is_added_up(&c.kind);
        let message = if skin {
            format!(
                "{} and {} all declare {}, in different files ({}), and write the same block in it \
                 differently. Blocks with different names add up, so only that block is at stake, \
                 and {} loads last.",
                losers.join(", "),
                winner,
                what,
                c.files.join(" / "),
                winner,
            )
        } else if keys.is_empty() {
            format!(
                "{} and {} all declare {}, in different files ({}), and their contents differ. \
                 What differs is inside nested blocks, which the Studio does not compare, so it \
                 cannot say what is at stake here — only that {} loads last.",
                losers.join(", "),
                winner,
                what,
                c.files.join(" / "),
                winner,
            )
        } else {
            format!(
                "{} and {} {} set {} on {}, in different files ({}). The game applies {} to the \
                 same {}, so everything else each of them sets is kept; only {} decided by the \
                 load order, and {} loads last.{}",
                losers.join(", "),
                winner,
                if c.mod_ids.len() > 2 { "all" } else { "both" },
                properties,
                what,
                c.files.join(" / "),
                each,
                if group.len() == 1 { "thing" } else { "things" },
                if keys.len() == 1 { "that property is" } else { "those properties are" },
                winner,
                example,
            )
        };

        // What has already been done about it, which is the difference between a decision to
        // make and one that only needs making again because a mod changed underneath it.
        let settled_note = if settled {
            " Your package already settles this; it loads last, so what is in it wins.".to_string()
        } else if stale {
            format!(
                " {} of these were merged into your package before one of the mods changed, so \
                 the package no longer matches them: merge them again.",
                group.len() - pending.len() + pending.len()
            )
        } else {
            String::new()
        };
        let message = format!("{}{}", message, settled_note);
        // Settling it properly means a small file in the package, which is the Merger's job:
        // it keeps what both mods added where that is possible and leaves one word to choose
        // where it is not. Swapping the load order is still offered, as the blunt way to the
        // same answer, but it comes last.
        let mergeable: Vec<String> = pending
            .iter()
            .filter(|x| !x.clashing.is_empty() && x.clashing.iter().all(|p| crate::scripts::union_of(&p.values).is_some()))
            .map(|x| crate::scripts::merged_file_path(x))
            .collect();
        let mut fixes: Vec<SuggestedFix> = Vec::new();
        if !mergeable.is_empty() {
            fixes.push(SuggestedFix::MergeFiles { relative_paths: mergeable });
        }
        if let Some(first) = pending.first() {
            fixes.push(SuggestedFix::OpenInMerger {
                relative_path: crate::scripts::merged_file_path(first),
            });
        }
        let severity = if stale { Severity::Warning } else { Severity::Info };
        // A plain difference is "good to know": the last mod wins and nothing breaks, so it offers
        // nothing to do. Only a merge made from older copies (stale) asks to merge again, and a
        // settled one keeps the way to open what was merged.
        if !stale && !settled {
            fixes.clear();
        }
        // A settled group has its own code, so a row can say "settled" instead of "conflict".
        let code = if stale {
            "script_definition_stale"
        } else if settled {
            "script_definition_settled"
        } else {
            "script_definition_conflict"
        };
        let example_params = group.iter().find_map(|(x, _)| x.clashing.first().map(|p| (x, p))).map(|(x, p)| {
            let values: Vec<String> = p.values.iter().enumerate().filter_map(|(i, v)| v.as_ref().map(|v| format!("{} = {}", x.mods[i], short(v)))).collect();
            (x.definition.clone(), values.join("\u{1f}"))
        });
        list.push(severity, code, Some(&winner_id), message, fixes);
        let many = c.mod_ids.len() > 2;
        list.with(&[
            ("template", if skin { "definition_skin" } else if keys.is_empty() { "definition_nested" } else { "definition" }),
            ("losers", &losers.join(", ")), ("winner", &winner), ("files", &c.files.join(" / ")), ("properties", &properties),
            ("what", if group.len() == 1 { named[0] } else { "" }), ("whatKey", if group.len() == 1 { "" } else { "things" }),
            ("n", &group.len().to_string()), ("named", &named.join(", ")), ("ellipsis", if group.len() > named.len() { ", ..." } else { "" }),
            ("allKey", if many { "all" } else { "both" }), ("eachKey", if many { "each_all" } else { "each_both" }),
            ("thingsKey", if group.len() == 1 { "thing_one" } else { "thing_other" }), ("propsKey", if keys.len() == 1 { "props_one" } else { "props_other" }),
            ("exDef", example_params.as_ref().map(|e| e.0.as_str()).unwrap_or("")), ("exValuesVs", example_params.as_ref().map(|e| e.1.as_str()).unwrap_or("")),
            ("exampleKey", if example_params.is_some() { "def_example" } else { "" }),
            ("staleN", &group.len().to_string()),
            ("settledKey", if settled { "def_settled" } else if stale { "def_stale" } else { "" }),
        ]);
        if let Some(last) = list.0.last_mut() {
            last.related = c.mod_ids[..c.mod_ids.len().saturating_sub(1)].to_vec();
            last.details = details_by_file(group);
        }
    }
    if groups.len() > SHOWN {
        let left: usize = groups.iter().skip(SHOWN).map(|(_, g)| g.len()).sum();
        list.push(
            Severity::Info,
            "script_definition_conflict_more",
            None,
            format!(
                "{} more things, across {} other pairs of mods, have a property two mods set \
                 differently. Whichever mod loads last decides each one.",
                left,
                groups.len() - SHOWN
            ),
            Vec::new(),
        );
        list.with(&[("left", &left.to_string()), ("pairs", &(groups.len() - SHOWN).to_string())]);
    }
    list.0
}

/// Shared files the game would load from only one mod: "pending" (not merged) and "stale"
/// (merged, but a mod changed since) become warnings; "merged" ones are fine.
/// What the game's log says about files mods replace (`mod "X" overrides media/...`, written as
/// each mod loads): the path (lowercase) and the id of the last mod that replaced it. Only when
/// that session loaded the same mods as this list: else its log is about another list.
pub fn logged_file_winners(console: &str, catalog: &ModCatalog, active: &[String]) -> Option<HashMap<String, String>> {
    let mut loaded: HashSet<String> = HashSet::new();
    let mut loaded_order: Vec<String> = Vec::new();
    let mut winners: HashMap<String, String> = HashMap::new();
    for line in console.lines() {
        let Some(at) = line.find("> ") else { continue };
        let rest = &line[at + 2..];
        if let Some(id) = rest.strip_prefix("loading ") {
            if loaded.insert(id.trim().to_string()) {
                loaded_order.push(id.trim().to_string());
            }
        } else if let Some(r) = rest.strip_prefix("mod \"") {
            if let Some((id, path)) = r.split_once("\" overrides ") {
                winners.insert(path.trim().replace('\\', "/").to_lowercase(), id.to_string());
            }
        }
    }
    // The game's own order (requirements first, those that are off loaded too), which its log follows.
    let wanted: Vec<String> = game_load_order(catalog, active);
    // The same mods, in the same order: after a reorder the log is about the order before it.
    let same_order = loaded_order.iter().filter(|id| wanted.contains(id)).cloned().collect::<Vec<_>>() == wanted;
    (!loaded.is_empty() && !winners.is_empty() && same_order).then_some(winners)
}

pub fn add_file_conflict_issues(report: &mut HealthReport, conflicts: &[crate::vfs::FileConflictState], seen: Option<&HashMap<String, String>>) {
    let apart: Vec<BTreeSet<String>> = report
        .issues
        .iter()
        .filter(|i| i.code == "incompatible" || i.code == "community_incompatible")
        .map(|i| i.mod_id.iter().chain(i.related.iter()).cloned().collect())
        .collect();
    let mut list = IssueList(Vec::new());
    for c in conflicts.iter().filter(|c| c.state != "merged") {
        let winner = c.mods.last().cloned().unwrap_or_default();
        let others: Vec<&str> = c.mods[..c.mods.len().saturating_sub(1)].iter().map(String::as_str).collect();
        // A patch replacing its base mod's file: the game uses the patch's copy, which is what
        // its author meant. Something to know, with nothing to do (no merge: it would bring back
        // what the patch took out).
        if c.on_purpose && c.state == "pending" {
            let message = format!(
                "{} replaces {}'s {} on purpose (it requires it): the game uses its copy, as its author meant. Nothing to do.",
                winner, others.join(", "), c.relative_path
            );
            list.push(Severity::Info, "file_conflict_on_purpose", c.mod_ids.last().map(String::as_str), message, Vec::new());
            list.with(&[("path", &c.relative_path), ("mods", &c.mods.join(" / ")), ("others", &others.join(", ")), ("winner", &winner)]);
            if let Some(last) = list.0.last_mut() {
                last.related = c.mod_ids[..c.mod_ids.len().saturating_sub(1)].to_vec();
            }
            continue;
        }
        // The package still carries a merge of a file a patch replaces on purpose, made before the
        // scan knew it (or a decision kept since), and a mod changed it since: the game reads that
        // outdated copy. Nothing to merge again: the copy is no longer needed, take it out.
        if c.on_purpose && c.state == "stale" {
            let package = c.package_folder.clone().unwrap_or_default();
            let message = format!(
                "{} still carries a merge of {}, but {} replaces {}'s copy on purpose (it requires it), so the merge is no longer needed, and {} changed since. Take the file out of the package: the game then uses {}'s own copy.",
                if package.is_empty() { "The Studio's package" } else { package.as_str() },
                c.relative_path, winner, others.join(", "), c.mods.join(" / "), winner
            );
            let fixes = match &c.package_folder {
                Some(folder) => vec![SuggestedFix::RemoveFromPackage { relative_path: c.relative_path.clone(), package: folder.clone() }],
                None => Vec::new(),
            };
            list.push(Severity::Warning, "file_conflict_on_purpose_stale", c.mod_ids.last().map(String::as_str), message, fixes);
            list.with(&[("path", &c.relative_path), ("mods", &c.mods.join(" / ")), ("others", &others.join(", ")), ("winner", &winner), ("package", &package)]);
            if let Some(last) = list.0.last_mut() {
                last.related = c.mod_ids[..c.mod_ids.len().saturating_sub(1)].to_vec();
            }
            continue;
        }
        let held = c.state != "stale" && apart.iter().any(|pair| c.mod_ids.iter().filter(|m| pair.contains(*m)).count() >= 2);
        let how = if held {
            format!("They are marked as not going together, so no merge is offered: nothing crashes, and the game uses {}'s file.", winner)
        } else if c.auto_mergeable {
            "It can be merged automatically.".to_string()
        } else {
            "They change the same lines differently: choose in the Mod Merger.".to_string()
        };
        let message = if c.state == "stale" {
            format!("{} was merged, but {} changed since. Merge it again so the package matches the current versions.", c.relative_path, c.mods.join(" / "))
        } else {
            format!(
                "{} and {} both ship {}. Without a merge the game only uses {}'s copy, so {}'s version is ignored. {}",
                others.join(", "), winner, c.relative_path, winner, others.join(", "), how
            )
        };
        let mut fixes = Vec::new();
        if c.auto_mergeable && !held {
            fixes.push(SuggestedFix::MergeFiles { relative_paths: vec![c.relative_path.clone()] });
        }
        if !held {
            fixes.push(SuggestedFix::OpenInMerger { relative_path: c.relative_path.clone() });
        }
        let code = if c.state == "stale" { "file_conflict_stale" } else { "file_conflict" };
        list.push(if held { Severity::Info } else { Severity::Warning }, code, c.mod_ids.last().map(String::as_str), message, fixes);
        // What the game's log says it took: the same mod's copy, or another's.
        let path_key = c.relative_path.replace('\\', "/").to_lowercase();
        let logged = seen.and_then(|m| m.get(&path_key).or_else(|| m.iter().find(|(k, _)| k.ends_with(&path_key) || path_key.ends_with(k.as_str())).map(|(_, v)| v)));
        let (checked_key, seen_name) = match logged {
            Some(id) if c.mod_ids.last() == Some(id) => ("fc_seen", String::new()),
            Some(id) => {
                let name = c.mod_ids.iter().position(|m| m == id).and_then(|i| c.mods.get(i).cloned()).unwrap_or_else(|| id.clone());
                ("fc_seen_other", name)
            }
            None => ("", String::new()),
        };
        if let Some(last) = list.0.last_mut() {
            match checked_key {
                "fc_seen" => last.message.push_str(" The game's log of its last session confirms it."),
                "fc_seen_other" => last.message.push_str(&format!(" But the game's log of its last session says it used {}'s copy.", seen_name)),
                _ => {}
            }
        }
        list.with(&[
            ("path", &c.relative_path), ("mods", &c.mods.join(" / ")), ("others", &others.join(", ")), ("winner", &winner),
            ("howKey", if held { "fc_incompatible" } else if c.auto_mergeable { "fc_auto" } else { "fc_manual" }),
            ("checkedKey", checked_key), ("seenWinner", &seen_name),
        ]);
        if let Some(last) = list.0.last_mut() {
            last.related = c.mod_ids[..c.mod_ids.len().saturating_sub(1)].to_vec();
        }
    }
    report.issues.extend(list.0);
    report.issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
}

//// Functions one active mod replaces after another changed them: that change never runs. The
/// order alone fixes it when the replacing mod can load first (the others then wrap it); else the
/// two do the same job and one is to be chosen. The game's own functions, and those of a mod that
/// another mod redefines without requiring it. When the Studio Link has looked in the running
/// game, what it saw is said too: the same version (seen), or another one (the reading was wrong).
pub fn add_override_issues(report: &mut HealthReport, catalog: &ModCatalog, shared: &[crate::overrides::SharedFunction]) {
    let name_of = |id: &str| catalog.resolve(id).map(|m| m.name.clone()).unwrap_or_else(|| id.to_string());
    // A winner that requires every mod it cuts builds on them: it replaces their version on
    // purpose (a patch of its base mod), and the game always loads them first.
    let on_purpose = |winner: &str, cut: &[String]| !cut.is_empty() && cut.iter().all(|c| requires_reach(catalog, winner, c));
    let on_purpose_text = |winner: &str, cut_names: &[String]| {
        format!("{} requires {} and replaces its version on purpose: nothing to do.", name_of(winner), cut_names.join(", "))
    };
    let mut list = IssueList(Vec::new());
    // A mod's functions that one other mod replaces by the dozen (two versions of one mod both on,
    // a mod that rewrites another): one finding for the pair, not one per function.
    let grouped = |f: &crate::overrides::SharedFunction| f.owner.is_some() && f.winner.is_some() && f.checked.as_ref().is_none_or(|c| c.agrees);
    let mut groups: BTreeMap<(String, Vec<String>), Vec<&crate::overrides::SharedFunction>> = BTreeMap::new();
    for f in shared.iter().filter(|f| grouped(f)) {
        groups.entry((f.winner.clone().unwrap_or_default(), f.cut.clone())).or_default().push(f);
    }
    for ((winner, cut), fs) in groups.iter().filter(|(_, fs)| fs.len() > 1) {
        let owner_name = fs[0].owner.as_deref().map(|o| name_of(o)).unwrap_or_default();
        let cut_names: Vec<String> = cut.iter().map(|id| name_of(id)).collect();
        let examples: Vec<&str> = fs.iter().take(3).map(|f| f.function.as_str()).collect();
        let same_fix = fs.iter().all(|f| f.fixed_by_moving_before.is_some() && f.fixed_by_moving_before == fs[0].fixed_by_moving_before && crate::overrides::cut_is_certain(f));
        let (fixes, how, how_key) = match fs[0].fixed_by_moving_before.as_ref().filter(|_| same_fix) {
            Some(before) => (
                vec![SuggestedFix::MoveBefore { mod_id: winner.clone(), before: before.clone() }],
                format!("Loading {} before {} should fix it: they would then build on its version.", name_of(winner), name_of(before)),
                "fo_move",
            ),
            None if on_purpose(winner, cut) => (Vec::new(), on_purpose_text(winner, &cut_names), "fo_on_purpose"),
            None => (Vec::new(), format!("Only {}'s version stays. If nothing of {} seems missing in the game, there is nothing to do; if something is, keep only one of the two on.", name_of(winner), cut_names.join(", ")), "fo_choose"),
        };
        let own = fs[0].owner.as_deref() == Some(winner.as_str());
        let message = if own {
            format!(
                "{} defines {} of its own functions again ({}...) after {} changed them, so those changes never run. {}",
                name_of(winner), fs.len(), examples.join(", "), cut_names.join(", "), how
            )
        } else {
            format!(
                "{} replaces {} functions of {} ({}...) after {} changed them, so those changes never run. {}",
                name_of(winner), fs.len(), owner_name, examples.join(", "), cut_names.join(", "), how
            )
        };
        let severity = if fixes.is_empty() { Severity::Info } else { Severity::Warning };
        list.push(severity, "function_overridden", Some(winner), message, fixes);
        let before_name = fs[0].fixed_by_moving_before.as_deref().filter(|_| same_fix).map(|b| name_of(b)).unwrap_or_default();
        list.with(&[
            ("winner", &name_of(winner)),
            ("count", &fs.len().to_string()),
            ("owner", &owner_name),
            ("examples", &examples.join(", ")),
            ("cut", &cut_names.join(", ")),
            ("before", &before_name),
            ("howKey", how_key),
            ("variant", if own { "own_many" } else { "mod_many" }),
            // Follows from the load order alone (see `cut_is_certain`): a game rule, not a guess.
            ("certain", if fs.iter().all(|f| crate::overrides::cut_is_certain(f)) { "load" } else { "" }),
        ]);
        if let Some(last) = list.0.last_mut() {
            last.related = cut.clone();
        }
    }
    for f in shared {
        if grouped(f) && groups.get(&(f.winner.clone().unwrap_or_default(), f.cut.clone())).is_some_and(|g| g.len() > 1) {
            continue;
        }
        let seen = f.checked.as_ref();
        // The game has another version than the files suggest: said as what the game has.
        if let Some(c) = seen.filter(|c| !c.agrees) {
            let expected = f.redefinitions.iter().rev().find(|r| c.when == "game" || crate::overrides::runs_by_menu(r));
            let actual = c.mod_id.as_deref().map(|id| name_of(id)).unwrap_or_else(|| "the game".to_string());
            let actual_key = if c.mod_id.is_some() { "" } else { "fo_the_game" };
            let expected_name = expected.map(|r| name_of(&r.mod_id)).unwrap_or_else(|| "the game".to_string());
            let place = format!("{}:{}", short_lua_path(&c.file), c.line);
            let message = format!(
                "In the running game, the version of {} that runs is {}'s ({}), not {}'s as their files suggest. A mod sets it later than its files show (from a function or an event of its own). Nothing to do unless something of {} seems missing in the game.",
                f.function, actual, place, expected_name, expected_name
            );
            list.push(Severity::Info, "function_seen_other", c.mod_id.as_deref(), message, Vec::new());
            list.with(&[("function", &f.function), ("actual", &actual), ("actualKey", actual_key), ("place", &place), ("expected", &expected_name)]);
            if let Some(last) = list.0.last_mut() {
                last.related = f.redefinitions.iter().map(|r| r.mod_id.clone()).filter(|id| Some(id.as_str()) != c.mod_id.as_deref()).collect::<BTreeSet<_>>().into_iter().collect();
            }
            continue;
        }
        let Some(winner) = f.winner.as_deref() else { continue };
        let at = f.redefinitions.iter().rev().find(|r| r.mod_id == winner && !r.keeps_original);
        let place = at.map(|r| format!("{}:{}", r.file, r.line)).unwrap_or_default();
        let reset = at.is_some_and(|r| r.reset);
        let cut_names: Vec<String> = f.cut.iter().map(|id| name_of(id)).collect();
        let sure = crate::overrides::cut_is_certain(f) || seen.is_some_and(|c| c.agrees && c.mod_id.as_deref() == Some(winner));
        let (fixes, how, how_key) = match f.fixed_by_moving_before.as_ref().filter(|_| sure) {
            Some(before) => (
                vec![SuggestedFix::MoveBefore { mod_id: winner.to_string(), before: before.clone() }],
                format!("Loading {} before {} should fix it: they would then build on its version.", name_of(winner), name_of(before)),
                "fo_move",
            ),
            None if on_purpose(winner, &f.cut) => (Vec::new(), on_purpose_text(winner, &cut_names), "fo_on_purpose"),
            None => (Vec::new(), format!("Only {}'s version stays. If nothing of {} seems missing in the game, there is nothing to do; if something is, keep only one of the two on.", name_of(winner), cut_names.join(", ")), "fo_choose"),
        };
        let table = f.function.split('.').next().unwrap_or("").to_string();
        let owner_name = f.owner.as_deref().map(|o| name_of(o)).unwrap_or_default();
        let whose = if f.owner.is_some() { format!("{}'s", owner_name) } else { "the game's".to_string() };
        // The winner is the function's own author defining it again (later, or from an event).
        let own = f.owner.as_deref() == Some(winner);
        let what = if reset {
            format!("{} makes {} new ({}) after {} changed {} on it, which wipes that change", name_of(winner), table, place, cut_names.join(", "), f.function)
        } else if own {
            format!("{} defines its own {} again ({}) after {} changed it: by the order the files load, that change likely never runs", name_of(winner), f.function, place, cut_names.join(", "))
        } else {
            format!("{} replaces {} {} ({}) after {} changed it: by the order the files load, that change likely never runs", name_of(winner), whose, f.function, place, cut_names.join(", "))
        };
        // Seen only when the game had the winner's own version (a later wrapper's says less).
        let seen = seen.filter(|c| c.agrees && c.mod_id.as_deref() == Some(winner));
        let seen_text = if seen.is_some() { " Seen in the running game: that is the version it has." } else { "" };
        let message = format!("{}. {}{}", what, how, seen_text);
        // With the order as a fix it is worth doing; without one, the text says when to act (only if
        // something is missing in the game), so it is something to know, not a to-do.
        let severity = if fixes.is_empty() { Severity::Info } else { Severity::Warning };
        list.push(severity, "function_overridden", Some(winner), message, fixes);
        let before_name = f.fixed_by_moving_before.as_deref().map(|b| name_of(b)).unwrap_or_default();
        let variant = if reset { "reset" } else if own { "own" } else if f.owner.is_some() { "mod" } else { "" };
        list.with(&[
            ("winner", &name_of(winner)),
            ("function", &f.function),
            ("place", &place),
            ("cut", &cut_names.join(", ")),
            ("before", &before_name),
            ("howKey", how_key),
            ("owner", &owner_name),
            ("table", &table),
            ("variant", variant),
            ("checkedKey", if seen.is_some() { "fo_seen" } else { "" }),
            ("certain", if crate::overrides::cut_is_certain(f) { "load" } else { "" }),
        ]);
        if let Some(last) = list.0.last_mut() {
            if variant.is_empty() {
                last.params.remove("variant");
            }
            last.related = f.cut.clone();
        }
    }
    report.issues.extend(list.0);
}

/// `client/ISUI/ISFoo.lua` from a full path the game reported (or the path as it is).
fn short_lua_path(file: &str) -> String {
    let n = file.replace('\\', "/");
    match n.to_lowercase().rfind("/media/lua/") {
        Some(at) => n[at + "/media/lua/".len()..].to_string(),
        None => n,
    }
}

/// Two active mods that file their tiles under the same tiledef number with different sheets:
/// the game loads the sheet of the first in its load order and skips the other's whole sheet
/// (ZomboidFileSystem.loadModTileDefs: "used by more than one mod"), so that mod's tiles are
/// missing. The same sheet shipped by two mods is the same tiles: no clash.
pub fn add_tiledef_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String]) {
    let mut by_number: BTreeMap<u32, Vec<(String, String, String)>> = BTreeMap::new();
    let mut seen = HashSet::new();
    for entry in game_load_order(catalog, active) {
        let Some(m) = catalog.get(&entry) else { continue };
        if m.loadability != Loadability::Loadable || !seen.insert(m.id.clone()) {
            continue;
        }
        for (file, number) in &m.info.tiledefs {
            by_number.entry(*number).or_default().push((m.id.clone(), m.name.clone(), file.clone()));
        }
    }
    let mut list = IssueList(Vec::new());
    for (number, users) in by_number {
        let files: BTreeSet<String> = users.iter().map(|u| u.2.to_lowercase()).collect();
        let mods: BTreeSet<&str> = users.iter().map(|u| u.0.as_str()).collect();
        if mods.len() < 2 || files.len() < 2 {
            continue;
        }
        let names: Vec<String> = users.iter().map(|u| format!("{} ({})", u.1, u.2)).collect::<BTreeSet<_>>().into_iter().collect();
        // The first in the game's load order keeps the number; another sheet under it is skipped.
        let (winner, winner_name, winner_file) = users[0].clone();
        let losers: Vec<&(String, String, String)> = users.iter().filter(|u| u.0 != winner && !u.2.eq_ignore_ascii_case(&winner_file)).collect();
        if losers.is_empty() {
            continue;
        }
        let loser_names: Vec<String> = losers.iter().map(|u| format!("{} ({})", u.1, u.2)).collect::<BTreeSet<_>>().into_iter().collect();
        let message = format!(
            "{} file their tiles under the same number, {}. The game loads {}'s sheet ({}) and skips the other: the tiles of {} are missing in the game (walls, floors or furniture). Keep one of them on, or ask an author to change the number.",
            names.join(" and "),
            number,
            winner_name,
            winner_file,
            loser_names.join(", ")
        );
        list.push(Severity::Warning, "tiledef_clash", Some(&losers[0].0), message, Vec::new());
        list.with(&[("mods", &names.join(", ")), ("number", &number.to_string()), ("winner", &winner_name), ("winnerFile", &winner_file), ("losers", &loser_names.join(", "))]);
        if let Some(last) = list.0.last_mut() {
            last.related = mods.iter().filter(|m| **m != losers[0].0).map(|m| m.to_string()).collect();
        }
    }
    report.issues.extend(list.0);
}

/// The active package's copies of mod files that the mod has changed since (the game reads the
/// copy, so the mod's change never runs), and the copies no mod in the list ships.
pub fn add_package_file_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String]) {
    let mut list = IssueList(Vec::new());
    for f in crate::patch_generator::stale::package_file_states(catalog, active) {
        if f.conflict {
            continue; // two mods ship it: a merge, reported with the file conflicts
        }
        if f.stale {
            let mod_name = f.mod_name.clone().unwrap_or_default();
            let mod_date = f.mod_date.clone().unwrap_or_default();
            let message = format!(
                "{} carries a copy of {} made on {}, and {} changed its own file on {}. The game reads the copy, so that change never runs, and the copy may call things the new version no longer has. Take the file out of the package, or patch the new version in the Merger.",
                f.package, f.relative_path, f.copy_date, mod_name, mod_date
            );
            let fixes = vec![
                SuggestedFix::RemoveFromPackage { relative_path: f.relative_path.clone(), package: f.package_folder.clone() },
                SuggestedFix::OpenInMerger { relative_path: f.relative_path.clone() },
            ];
            list.push(Severity::Warning, "package_file_stale", f.mod_id.as_deref(), message, fixes);
            list.with(&[("package", &f.package), ("path", &f.relative_path), ("copyDate", &f.copy_date), ("mod", &mod_name), ("modDate", &mod_date)]);
        } else if f.differs {
            let mod_name = f.mod_name.clone().unwrap_or_default();
            let message = format!(
                "{} carries a copy of {} that is not what {} ships, and {} is the only mod in this list with that file. Either a merge made when another mod shipped it too (that mod is off now), or a patch of yours. If the merge is no longer needed, take it out: the game then reads {}'s own file.",
                f.package, f.relative_path, mod_name, mod_name, mod_name
            );
            let fixes = vec![
                SuggestedFix::RemoveFromPackage { relative_path: f.relative_path.clone(), package: f.package_folder.clone() },
                SuggestedFix::OpenInMerger { relative_path: f.relative_path.clone() },
            ];
            list.push(Severity::Info, "package_file_differs", f.mod_id.as_deref(), message, fixes);
            list.with(&[("package", &f.package), ("path", &f.relative_path), ("mod", &mod_name)]);
        } else if f.orphan {
            let message = format!(
                "{} carries {} (copied on {}), and no mod in this list ships that file. It loads anyway. If it is a patch of yours it is fine there; if it came from a mod that is off or gone, take it out.",
                f.package, f.relative_path, f.copy_date
            );
            let fixes = vec![SuggestedFix::RemoveFromPackage { relative_path: f.relative_path.clone(), package: f.package_folder.clone() }];
            list.push(Severity::Info, "package_file_orphan", None, message, fixes);
            list.with(&[("package", &f.package), ("path", &f.relative_path), ("copyDate", &f.copy_date)]);
        }
    }
    if list.0.is_empty() {
        return;
    }
    report.issues.extend(list.0);
    report.issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
}

/// What the active mods could do beyond modding, one issue per mod and kind: programs shipped
/// (`security_executable`), Java that runs programs or reaches the net (`security_java`), Lua
/// that does what the game's never does (`security_lua`). A capability is information ("Good
/// to know"); only a pattern with no good reason in a mod (credential files, a Discord webhook,
/// input control, code fetched from the net, a telling file name) is a Warning. Never a verdict.
pub fn add_security_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String], user_zomboid_dir: &Path) {
    use crate::security::{capability, Risk};
    /// A pattern no mod has a good reason for, as opposed to a capability many mods use.
    fn is_red_flag(rule: &str) -> bool {
        matches!(rule, "java_credentials" | "java_webhook" | "java_input" | "lua_remote_require" | "suspect_name")
    }
    let mut list = IssueList(Vec::new());
    let active_ids: Vec<String> = active.iter().map(|e| e.trim().to_string()).collect();
    for scan in crate::security::scan_mods(user_zomboid_dir, catalog, &active_ids) {
        let Some(m) = catalog.get(&scan.mod_id) else { continue };
        let fixes: Vec<SuggestedFix> = Vec::new();
        push_unreadable_jars(&mut list, &m.id, &m.name, &scan);
        let flagged: Vec<&crate::security::Finding> = scan.findings.iter().filter(|f| f.risk >= Risk::Medium).collect();
        if flagged.is_empty() {
            continue;
        }
        // programs
        let programs: Vec<&&crate::security::Finding> = flagged.iter().filter(|f| f.rule == "executable" || f.rule == "suspect_name" || f.rule == "script").collect();
        if !programs.is_empty() {
            let files: Vec<String> = programs.iter().take(4).map(|f| f.file.clone()).collect();
            let more = programs.len().saturating_sub(4);
            let binaries = programs.iter().any(|f| f.rule != "script");
            let red_flag = programs.iter().any(|f| is_red_flag(&f.rule));
            let message = if binaries {
                format!(
                    "{} ships {} program file(s): {}{}. A program in a mod runs with your rights, outside the game's Lua; keep the mod only if you trust its author. Nothing here says the file is harmful.",
                    m.name, programs.len(), files.join(", "), if more > 0 { format!(" and {} more", more) } else { String::new() }
                )
            } else {
                format!(
                    "{} ships {} script(s): {}{}. A script in a mod folder runs only if you run it yourself (these are usually the author's build helpers); nothing to do unless you open them.",
                    m.name, programs.len(), files.join(", "), if more > 0 { format!(" and {} more", more) } else { String::new() }
                )
            };
            list.push(if red_flag { Severity::Warning } else { Severity::Info }, if binaries { "security_executable" } else { "security_script" }, Some(&m.id), message, fixes.clone());
            list.with(&[("mod", &m.name), ("count", &programs.len().to_string()), ("files", &files.join(", ")), ("more", &if more > 0 { more.to_string() } else { String::new() }), ("moreKey", if more > 0 { "and_more" } else { "" })]);
        }
        // Java
        let java: Vec<&&crate::security::Finding> = flagged.iter().filter(|f| f.rule.starts_with("java_")).collect();
        if !java.is_empty() {
            let mut rules: Vec<&str> = java.iter().map(|f| f.rule.as_str()).collect();
            rules.sort();
            rules.dedup();
            let what: Vec<&str> = rules.iter().map(|r| capability(r)).collect::<BTreeSet<_>>().into_iter().collect();
            let mut classes: Vec<String> = java.iter().map(|f| f.file.rsplit('!').next().unwrap_or(&f.file).trim_end_matches(".class").to_string()).collect();
            classes.sort();
            classes.dedup();
            let shown: Vec<String> = classes.iter().take(3).cloned().collect();
            let high = java.iter().any(|f| is_red_flag(&f.rule));
            let message = format!(
                "{} carries Java code that can {} ({}{}). Build 42 runs a mod's Java with your rights, through ZombieBuddy, which asks before loading a new jar. Many mods do this for good reasons; keep the mod only if you trust its author.",
                m.name, what.join(", "), shown.join(", "), if classes.len() > 3 { format!(" and {} more classes", classes.len() - 3) } else { String::new() }
            );
            list.push(if high { Severity::Warning } else { Severity::Info }, "security_java", Some(&m.id), message, fixes.clone());
            list.with(&[("mod", &m.name), ("rulesList", &rules.join(",")), ("where", &shown.join(", ")), ("more", &if classes.len() > 3 { (classes.len() - 3).to_string() } else { String::new() }), ("moreKey", if classes.len() > 3 { "and_more_classes" } else { "" })]);
        }
        // Lua
        let lua: Vec<&&crate::security::Finding> = flagged.iter().filter(|f| f.rule.starts_with("lua_")).collect();
        if !lua.is_empty() {
            let mut rules: Vec<&str> = lua.iter().map(|f| f.rule.as_str()).collect();
            rules.sort();
            rules.dedup();
            let what: Vec<&str> = rules.iter().map(|r| capability(r)).collect::<BTreeSet<_>>().into_iter().collect();
            let mut places: Vec<String> = lua.iter().map(|f| match f.line { Some(l) => format!("{}:{}", f.file, l), None => f.file.clone() }).collect();
            places.sort();
            places.dedup();
            let shown: Vec<String> = places.iter().take(3).cloned().collect();
            let high = lua.iter().any(|f| is_red_flag(&f.rule));
            let message = format!(
                "{}'s Lua does things the game's own scripts never do: {} ({}{}). The game's Lua cannot run programs or reach the internet by itself, so this is odd rather than dangerous; the file says what it is for.",
                m.name, what.join(", "), shown.join(", "), if places.len() > 3 { format!(" and {} more places", places.len() - 3) } else { String::new() }
            );
            list.push(if high { Severity::Warning } else { Severity::Info }, "security_lua", Some(&m.id), message, fixes.clone());
            list.with(&[("mod", &m.name), ("rulesList", &rules.join(",")), ("where", &shown.join(", ")), ("more", &if places.len() > 3 { (places.len() - 3).to_string() } else { String::new() }), ("moreKey", if places.len() > 3 { "and_more_places" } else { "" })]);
        }
    }
    if list.0.is_empty() {
        return;
    }
    report.issues.extend(list.0);
    report.issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    report.warnings = report.issues.iter().filter(|i| i.severity == Severity::Warning).count();
}

/// A mod whose jar the security scan could not read (not a readable zip, or too big): said as
/// "not checked", never as clean. Something to know, with nothing to do (no buttons).
fn push_unreadable_jars(list: &mut IssueList, mod_id: &str, mod_name: &str, scan: &crate::security::ModScan) {
    let mut jars: Vec<&str> = scan.findings.iter().filter(|f| f.rule == "java_unreadable").map(|f| f.file.as_str()).collect();
    jars.sort();
    jars.dedup();
    if jars.is_empty() {
        return;
    }
    let message = format!(
        "{}'s Java ({}) could not be read, so it was not checked: not checked, which is not the same as clean. Nothing to do.",
        mod_name,
        jars.join(", ")
    );
    list.push(Severity::Info, "security_java_unreadable", Some(mod_id), message, Vec::new());
    list.with(&[("mod", mod_name), ("files", &jars.join(", "))]);
}

// ---------------------------------------------------------------------------------------------
// Health report
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    /// The game will not load the mod, or it will break.
    Error,
    /// Likely problems (load order, duplicates).
    Warning,
    /// Worth knowing, nothing to fix.
    Info,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum SuggestedFix {
    EnableMod { mod_id: String },
    DisableMod { mod_id: String },
    MoveBefore { mod_id: String, before: String },
    RemoveFromList { entry: String },
    /// Put `mod_id` where `entry` is in the list, switched on, and take `entry` out.
    ReplaceInList { entry: String, mod_id: String },
    SubscribeWorkshop { hint: String },
    /// Open the item's Workshop page in the browser.
    OpenWorkshopPage { workshop_id: String },
    /// Copy the mod to Zomboid/mods and adapt it to the installed build.
    MakeCompatibleCopy { mod_id: String },
    /// Keep a copy of the version installed today, before Steam replaces it.
    KeepVersion { mod_id: String },
    /// Remove a compatible copy (back to the original).
    RemoveCompatibleCopy { folder: String },
    /// Merge these shared files automatically into the Studio package and publish it.
    MergeFiles { relative_paths: Vec<String> },
    /// Open this shared file in the Mod Merger to decide by hand.
    OpenInMerger { relative_path: String },
    /// Switch one of the shim's per-mod patches on (Settings > Build 42 shim).
    EnableShimPatch { name: String },
    /// Take a mod file's copy out of the Studio package (it is published again without it).
    RemoveFromPackage { relative_path: String, package: String },
    /// Say a known issue of the Studio's index no longer happens: it is not shown again here.
    DismissKnownIssue { mod_id: String, title: String },
    /// Let the Studio keep a copy of a Workshop mod someone made by hand in Zomboid/mods (a
    /// marker), so a Workshop update shows.
    AdoptWorkshopCopy { folder: String },
    /// Copy a Workshop mod into Zomboid/mods again (the Studio's copy, outgrown by the item).
    RecopyWorkshop { mod_id: String },
    /// Rebuild a patch package for the list as it is now (the Merger's Update patch: rescan, publish).
    UpdatePackage { package: String },
}

/// What the player has to do about an issue, in the four words every screen uses. Severity says
/// how bad a thing is for the game; this says whose move it is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum IssueState {
    /// The game breaks or will not load the mod until the player acts.
    Act,
    /// It works, but acting makes it better (or keeps it from going wrong later).
    #[default]
    Recommended,
    /// Nothing to do: worth knowing.
    Info,
    /// The Studio already fixed it (a copy, a merge, a package file): leave it; it can be undone.
    Handled,
}

/// The state of an issue, from its code (and its severity where the code alone does not say).
pub fn issue_state(severity: Severity, code: &str) -> IssueState {
    match code {
        // Breaks the game or the mod does not load, whatever the severity says.
        // (A requirement off or later in the list is not here: the game loads it first by itself.)
        "missing_mod" | "not_for_build" | "outside_version_range" | "invalid_mod_info" | "missing_dependency"
        | "dependency_unavailable" | "incompatible" | "require_spaced" | "require_cycle"
        | "server_item_missing" | "server_map_missing" | "server_java_denied" | "server_java_not_approved"
        | "server_java_changed"
        | "server_mod_workshop_only" | "server_mod_workshop_linked" | "server_mod_not_for_build" => IssueState::Act,
        // Something the Studio did that works as it is.
        "compatible_copy" | "kept_version_in_use" | "translation_settled" | "script_definition_settled" | "package_file_differs" | "workshop_copy_kept" => {
            IssueState::Handled
        }
        // Asks for a rebuild or a switch-off though it is told as information.
        "package_built_for_other_list" | "package_file_orphan" => IssueState::Recommended,
        // Two mods' Java on one method: worth knowing, with nothing to do about it.
        "java_patch_overlap" => IssueState::Info,
        _ => match severity {
            Severity::Error => IssueState::Act,
            Severity::Warning => IssueState::Recommended,
            Severity::Info => IssueState::Info,
        },
    }
}

/// Everything a screen (or an MCP client) needs to place a finding, decided here once: whose
/// move it is, whose problem (the mod against the game, the mods together, this PC's install, or
/// the player's own mod), how sure it is, and whether "fix all" may apply its fix unasked.
/// Serialized with every `HealthIssue` as `class`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct IssueClass {
    pub state: IssueState,
    /// `mod`, `combo`, `install`, `own`, or none.
    pub scope: Option<&'static str>,
    /// `seen` (the game showed it), `verified` (seen on the Studio's test PC), `rule` (follows from
    /// the game's rules and the files), `suspicion` (read from code or reports: can be wrong).
    pub certainty: &'static str,
    /// Its fix only switches a mod on or moves one, and the finding is not a matter of taste.
    pub auto_fix: bool,
}

const SCOPE_MOD: &[&str] = &[
    "community_unneeded", "not_for_build", "outside_version_range", "invalid_mod_info", "require_spaced", "require_cycle",
    "community_known_issue", "api_missing", "mod_storage_name", "package_retest", "floods_console", "zb_excluded", "learned_issue", "java_link_broken",
];
const SCOPE_COMBO: &[&str] = &[
    "incompatible", "community_incompatible", "dependency_after", "dependency_not_enabled", "dependency_unavailable",
    "missing_dependency", "load_after_order", "load_before_order", "community_rule_order", "user_rule_order",
    "translation_conflict", "two_mod_managers", "community_successor", "java_patch_overlap", "function_overridden",
    "function_seen_other",
];
const SCOPE_INSTALL: &[&str] = &[
    "compatible_copy", "compatible_copy_unneeded", "compatible_copy_renamed", "shadowed_copy", "duplicate_entry",
    "missing_mod", "translation_settled", "translation_stale", "server_item_unused", "updated_since_last_play",
    "workshop_update_pending", "script_definition_settled", "imgui_layout", "game_folder_changed",
];
/// Codes that belong to no one scope on purpose. A new code goes in one of these lists (the test
/// `every_finding_code_is_classified` fails until it does), and its certainty is decided in
/// `certainty_of` (by default a rule).
#[cfg(test)]
const SCOPE_NONE: &[&str] = &[
    "script_definition_stale", "kept_version_in_use", "tiledef_clash", "security_executable", "security_script",
    "security_java", "security_java_unreadable", "security_lua", "server_item_missing", "server_map_missing",
    "server_java_denied", "server_java_not_approved", "server_java_without_zombiebuddy", "server_mod_workshop_only",
    "server_java_changed", "server_java_dependents",
    "server_mod_workshop_linked", "server_mod_not_for_build", "server_item_unreachable", "server_base_map_last",
    "server_mod_copy_stale", "server_mod_not_from_workshop", "server_mod_not_installed",
];
const SEEN: &[&str] = &["package_retest", "floods_console", "zb_excluded", "learned_issue", "function_seen_other", "imgui_layout", "game_folder_changed"];
const SUSPICION: &[&str] = &["api_missing", "mod_storage_name", "function_overridden", "java_patch_overlap", "two_mod_managers"];
/// Findings whose fix is a matter of taste: kept out of "fix all".
const YOUR_CALL: &[&str] = &[
    "script_definition_conflict", "script_definition_stale", "script_definition_settled", "translation_conflict",
    "translation_stale", "translation_settled", "package_built_for_other_list",
];

/// Whose problem a finding is, from its code alone (see `IssueClass::scope`); None for no scope.
pub fn scope_of(code: &str) -> Option<&'static str> {
    if SCOPE_MOD.contains(&code) {
        Some("mod")
    } else if SCOPE_COMBO.contains(&code) || code.contains("conflict") {
        Some("combo")
    } else if SCOPE_INSTALL.contains(&code) || code.starts_with("package_") || code.starts_with("workshop_copy") {
        Some("install")
    } else {
        None
    }
}

/// Whether a code is one this table has decided on (a scope, or none on purpose).
#[cfg(test)]
fn code_classified(code: &str) -> bool {
    scope_of(code).is_some() || SCOPE_NONE.contains(&code)
}

/// How sure a finding is (see `IssueClass::certainty`).
pub fn certainty_of(code: &str, params: &BTreeMap<String, String>) -> &'static str {
    let param = |k: &str| params.get(k).map(String::as_str).filter(|v| !v.is_empty());
    if SEEN.contains(&code) {
        return "seen";
    }
    match code {
        // What the Studio Link looked at in the running game, or the game's log said it took.
        "function_overridden" | "file_conflict" if param("checkedKey").is_some() => return "seen",
        // A cut made while the files load follows from the load order alone.
        "function_overridden" if param("certain") == Some("load") => return "rule",
        _ => {}
    }
    // The index's entries say whether someone verified them in the game, or only reported them.
    let verified = param("seenKey").is_some_and(|v| v.starts_with("verified"));
    match code {
        "community_known_issue" => return if verified { "verified" } else { "suspicion" },
        "community_incompatible" | "community_rule_order" => return if verified { "rule" } else { "suspicion" },
        // A jar the scan could not read: a fact about the file, not a reading of its code.
        "security_java_unreadable" => return "rule",
        _ => {}
    }
    if code.starts_with("security_") || SUSPICION.contains(&code) {
        "suspicion"
    } else {
        "rule"
    }
}

impl HealthIssue {
    pub fn class(&self) -> IssueClass {
        let scope = scope_of(&self.code).map(|s| if s == "mod" && self.own_mod { "own" } else { s });
        let safe = self.fixes.iter().any(|f| matches!(f, SuggestedFix::EnableMod { .. } | SuggestedFix::MoveBefore { .. }));
        let certainty = certainty_of(&self.code, &self.params);
        let guessed = self.params.get("variant").is_some_and(|v| v == "similar");
        IssueClass {
            state: self.state,
            scope,
            certainty,
            auto_fix: safe && certainty != "suspicion" && !guessed && !YOUR_CALL.contains(&self.code.as_str()),
        }
    }
}

// Every issue goes out with its class; read back, the class is left out (it is worked out again).
impl Serialize for HealthIssue {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::Error;
        let mut value = HealthIssue::serialize(self, serde_json::value::Serializer).map_err(S::Error::custom)?;
        if let Some(map) = value.as_object_mut() {
            map.insert("class".to_string(), serde_json::to_value(self.class()).map_err(S::Error::custom)?);
        }
        value.serialize(serializer)
    }
}

impl<'de> Deserialize<'de> for HealthIssue {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        HealthIssue::deserialize(deserializer)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(remote = "Self")]
pub struct HealthIssue {
    pub severity: Severity,
    /// Whose move it is: act, recommended, info or handled (see `issue_state`).
    #[serde(default)]
    pub state: IssueState,
    /// Stable machine code: missing_mod, not_for_build, outside_version_range, invalid_mod_info,
    /// missing_dependency, dependency_not_enabled, dependency_unavailable, dependency_after,
    /// load_after_order, load_before_order, incompatible, duplicate_entry, shadowed_copy.
    pub code: String,
    pub mod_id: Option<String>,
    pub message: String,
    pub fixes: Vec<SuggestedFix>,
    /// The other mod ids involved (the dependency, the incompatible mod, ...), for UIs that
    /// show the issue next to each mod.
    pub related: Vec<String>,
    /// The same thing file by file, when the message lumps several: what each mod declares in
    /// which file, and where the merged block for each would live. Empty for most issues.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub details: Vec<IssueDetail>,
    /// The values the message is made of, so the app can say it in the player's language: the
    /// key is `code` (or `code_variant`, or `template`), and a `fooKey` param names a phrase the
    /// app looks up for `{{foo}}`. The English `message` stays the text for everyone else.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub params: BTreeMap<String, String>,
    /// The issue is about a mod the player is making (`CatalogMod::in_development`): theirs to
    /// mend, not something to report to an author or to switch off.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub own_mod: bool,
}

/// One file of one mod, and the things in it that another mod also declares.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct IssueDetail {
    pub mod_id: String,
    pub mod_name: String,
    pub file: String,
    pub declares: Vec<DeclaredThing>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DeclaredThing {
    /// `item Base.Axe`, as the game would name it.
    pub definition: String,
    /// The package file a merged block of it is written to.
    pub merged_path: String,
    /// pending, merged or stale, as the file conflicts say it.
    pub state: String,
}

/// A message's values as `HealthIssue::params` holds them.
pub fn issue_params(params: &[(&str, &str)]) -> BTreeMap<String, String> {
    params.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
}

/// Collects issues; `related` is filled from the fixes (every fix names the other mod).
struct IssueList(Vec<HealthIssue>);

impl IssueList {
    fn push(&mut self, severity: Severity, code: &str, mod_id: Option<&str>, message: String, fixes: Vec<SuggestedFix>) {
        let mut related: Vec<String> = Vec::new();
        for fix in &fixes {
            let other = match fix {
                SuggestedFix::EnableMod { mod_id: m } | SuggestedFix::DisableMod { mod_id: m } => Some(m),
                SuggestedFix::MoveBefore { mod_id: m, before } => Some(if Some(m.as_str()) == mod_id { before } else { m }),
                SuggestedFix::SubscribeWorkshop { hint } => Some(hint),
                SuggestedFix::ReplaceInList { mod_id: m, .. } => Some(m),
                SuggestedFix::RemoveFromList { .. }
                | SuggestedFix::OpenWorkshopPage { .. }
                | SuggestedFix::MakeCompatibleCopy { .. }
                | SuggestedFix::KeepVersion { .. }
                | SuggestedFix::RemoveCompatibleCopy { .. }
                | SuggestedFix::MergeFiles { .. }
                | SuggestedFix::OpenInMerger { .. }
                | SuggestedFix::EnableShimPatch { .. }
                | SuggestedFix::RemoveFromPackage { .. }
                | SuggestedFix::DismissKnownIssue { .. }
                | SuggestedFix::AdoptWorkshopCopy { .. }
                | SuggestedFix::RecopyWorkshop { .. }
                | SuggestedFix::UpdatePackage { .. } => None,
            };
            if let Some(other) = other.filter(|o| Some(o.as_str()) != mod_id && !related.contains(o)) {
                related.push(other.clone());
            }
        }
        let fixes: Vec<SuggestedFix> = fixes.into_iter().filter(|f| !matches!(f, SuggestedFix::DisableMod { mod_id } if never_switched_off(mod_id))).collect();
        self.0.push(HealthIssue { severity, state: issue_state(severity, code), code: code.to_string(), mod_id: mod_id.map(str::to_string), message, fixes, related, details: vec![], params: BTreeMap::new(), own_mod: false });
    }

    /// The message's values, on the issue just pushed.
    fn with(&mut self, params: &[(&str, &str)]) {
        if let Some(last) = self.0.last_mut() {
            last.params = issue_params(params);
        }
    }

    fn relate_last(&mut self, other: &str) {
        if let Some(last) = self.0.last_mut() {
            last.related.push(other.to_string());
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthReport {
    pub game_version: Option<String>,
    /// What Steam says about the installed game: the branch and when it last updated.
    #[serde(default)]
    pub install: Option<GameInstall>,
    /// The community rules in use, when a copy is at hand.
    #[serde(default)]
    pub community: Option<crate::rules::community::CommunitySummary>,
    pub active_count: usize,
    pub errors: usize,
    pub warnings: usize,
    pub issues: Vec<HealthIssue>,
    /// Parts of the check that did not fit in the time a refresh may take and are being read
    /// behind ("api_lint"): their findings are missing from this report, and the next has them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub incomplete: Vec<String>,
    /// The build this check judged the folder for (a frozen stable beside Steam's pre-release).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub judged: Option<crate::game_builds::judged::JudgedBuild>,
}

/// A build the folder does not play is judged as a preview: no fix that changes its mods for it.
pub fn preview_only(report: &mut HealthReport, judged: &crate::game_builds::judged::JudgedBuild) {
    if judged.build.plays {
        return;
    }
    for issue in report.issues.iter_mut() {
        issue.fixes.retain(|f| !matches!(f, SuggestedFix::MakeCompatibleCopy { .. } | SuggestedFix::RemoveCompatibleCopy { .. }));
    }
}

/// The player's own load-order rules, checked against the active list. A broken rule is a
/// warning in the player's words, with the move that mends it; a rule about a mod that is off
/// or not installed says nothing, like the game's own rules.
pub fn add_user_rule_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String], rules: &[crate::rules::UserRule]) {
    if rules.is_empty() {
        return;
    }
    // Checked where the game loads each mod, as the mods' own rules are.
    let position = game_positions(catalog, active);
    let mut list = IssueList(Vec::new());
    for rule in rules {
        let (Some(&at), Some(&after_at)) = (position.get(rule.mod_id.as_str()), position.get(rule.after.as_str())) else { continue };
        if at < after_at {
            let name = |id: &str| catalog.get(id).map(describe).unwrap_or_else(|| id.to_string());
            list.push(Severity::Warning, "user_rule_order", Some(&rule.mod_id),
                format!("You asked for {} to load after {}{}, and it comes before it in the list",
                    name(&rule.mod_id), name(&rule.after),
                    rule.note.as_deref().map(|n| format!(" ({})", n)).unwrap_or_default()),
                mend_order(catalog, active, &rule.after, &rule.mod_id));
            list.with(&[("mod", &name(&rule.mod_id)), ("after", &name(&rule.after)), ("note", &rule.note.as_deref().map(|n| format!(" ({})", n)).unwrap_or_default())]);
        }
    }
    for issue in list.0 {
        match issue.severity {
            Severity::Error => report.errors += 1,
            Severity::Warning => report.warnings += 1,
            Severity::Info => {}
        }
        report.issues.push(issue);
    }
}

/// The community's rules against the active list: a broken load-after rule and an incompatible
/// pair both on, each named as the Studio's with its note and source.
pub fn add_community_rule_issues(report: &mut HealthReport, catalog: &ModCatalog, active: &[String], community: &crate::rules::community::CommunityRules) {
    let active_ids: Vec<String> = active
        .iter()
        .map(|e| resolve_entry(catalog, e.trim()).map(|m| m.id.clone()).unwrap_or_else(|| e.trim().to_string()))
        .collect();
    let position: HashMap<&str, usize> = active_ids.iter().enumerate().rev().map(|(i, id)| (id.as_str(), i)).collect();
    let name = |id: &str| catalog.get(id).map(describe).unwrap_or_else(|| id.to_string());
    // The same, as values: the note as written, and the source behind a phrase of its own.
    let why_params = |note: &Option<String>, source: &Option<String>| {
        (note.as_deref().map(|n| format!(" ({})", n)).unwrap_or_default(), source.clone().unwrap_or_default())
    };
    let why = |note: &Option<String>, source: &Option<String>| {
        let mut s = String::new();
        if let Some(n) = note {
            s.push_str(&format!(" ({})", n));
        }
        if let Some(src) = source {
            s.push_str(&format!(" [source: {}]", src));
        }
        s
    };
    let mut list = IssueList(Vec::new());
    let game_position = game_positions(catalog, active);
    for rule in &community.load_after {
        let (Some(&at), Some(&after_at)) = (game_position.get(rule.mod_id.as_str()), game_position.get(rule.after.as_str())) else { continue };
        if at < after_at {
            list.push(Severity::Info, "community_rule_order", Some(&rule.mod_id),
                format!("The Studio's rules have it that {} loads after {}{}, and it comes before it in the list. {}",
                    name(&rule.mod_id), name(&rule.after), why(&rule.note, &rule.source), ORDER_GUESS),
                Vec::new());
            let (note, source) = why_params(&rule.note, &rule.source);
            list.with(&[("variant", "rules_guess"), ("mod", &name(&rule.mod_id)), ("after", &name(&rule.after)), ("note", &note), ("source", &source), ("sourceTextKey", if source.is_empty() { "" } else { "source" })]);
            list.relate_last(&rule.after);
        }
    }
    for pair in &community.incompatible {
        if position.contains_key(pair.a.as_str()) && position.contains_key(pair.b.as_str()) {
            list.push(Severity::Info, "community_incompatible", Some(&pair.a),
                format!("The Studio's rules have it that {} and {} do not go together{}, and both are on. {}",
                    name(&pair.a), name(&pair.b), why(&pair.note, &pair.source), CLASH_GUESS),
                Vec::new());
            let (note, source) = why_params(&pair.note, &pair.source);
            list.with(&[("variant", "rules_guess"), ("mod", &name(&pair.a)), ("other", &name(&pair.b)), ("note", &note), ("source", &source), ("sourceTextKey", if source.is_empty() { "" } else { "source" })]);
            list.relate_last(&pair.b);
        }
    }
    for issue in list.0 {
        match issue.severity {
            Severity::Error => report.errors += 1,
            Severity::Warning => report.warnings += 1,
            Severity::Info => {}
        }
        report.issues.push(issue);
    }
}

/// The Studio's mod index against the active list: an incompatible pair both on, a load-after
/// relation the list breaks, a known issue not yet dealt with on this machine (with the fix the
/// Studio can apply), and the Build 42 successor of a mod this build cannot load. Each named as
/// the index's, with the build it was seen on and whether it was verified or reported.
/// The day the mod as installed last changed: its newest mod.info (an update rewrites it).
fn mod_changed_on(m: &CatalogMod) -> Option<chrono::NaiveDate> {
    let root = std::path::Path::new(&m.root_dir);
    let mut infos = vec![root.join("mod.info"), root.join("common").join("mod.info")];
    infos.extend(m.version_folders.iter().map(|v| root.join(v).join("mod.info")));
    infos
        .iter()
        .filter_map(|p| std::fs::metadata(p).and_then(|md| md.modified()).ok())
        .max()
        .map(|t| chrono::DateTime::<chrono::Local>::from(t).date_naive())
}

/// The mod as installed no longer has the require a community issue is about: the file the game
/// loads (version folder over `common/`) is there and does not name `from`. An author's update
/// mended it, so the warning and its compatible copy would only bring the old file back.
fn require_already_mended(m: &CatalogMod, file: &str, from: &str, game_version: Option<u32>) -> bool {
    let layers = crate::load_order::mod_info::media_layers_for_build(std::path::Path::new(&m.root_dir), game_version);
    let Some(text) = layers.iter().rev().find_map(|dir| std::fs::read_to_string(dir.join(file)).ok()) else {
        return false;
    };
    !text.contains(&format!("\"{}\"", from)) && !text.contains(&format!("'{}'", from))
}

/// A mod the index says is no longer needed on this build: the game does it now (from `since`),
/// or another mod that is on does. Recommended, with Switch off.
fn unneeded_issue(
    id: &str,
    mod_name: &str,
    u: &crate::rules::index::Unneeded,
    game: Option<u32>,
    is_on: &dyn Fn(&str) -> bool,
    name_of: &dyn Fn(&str) -> String,
    required_by: &[String],
) -> Option<HealthIssue> {
    let since = crate::load_order::mod_info::version_dir_int(&u.since)?;
    if game.is_none_or(|g| g < since) {
        return None;
    }
    if u.by.as_deref().is_some_and(|by| !is_on(by)) {
        return None;
    }
    let by = u.by.as_deref().map(name_of).unwrap_or_default();
    let note = u.note.clone().map(|n| format!(" ({})", n)).unwrap_or_default();
    let who = if by.is_empty() { "the game does it itself".to_string() } else { format!("{} does it now", by) };
    // Required by mods that are on: off, it would break them; said, and no switch-off offered.
    let (tail, fixes, safe_key) = if required_by.is_empty() {
        ("Switching it off is safe.".to_string(), vec![SuggestedFix::DisableMod { mod_id: id.to_string() }], "un_safe")
    } else {
        (format!("But {} require it: keep it while they are on.", required_by.join(", ")), Vec::new(), "un_required")
    };
    let message = format!("{} is no longer needed from build {}, per the Studio's mod index: {}{}. {}", mod_name, u.since, who, note, tail);
    let mut list = IssueList(Vec::new());
    list.push(Severity::Warning, "community_unneeded", Some(id), message, fixes);
    list.with(&[("mod", mod_name), ("since", &u.since), ("by", &by), ("note", &note), ("whoKey", if by.is_empty() { "un_game" } else { "un_mod" }), ("requiredBy", &required_by.join(", ")), ("safeKey", safe_key)]);
    list.0.pop()
}

/// What this PC learned from its own sessions (`rules::learned`): an error an active mod gave in
/// three or more of them, with this version and on this build, and still giving it. What the
/// mod index the app is built with already says about the mod is left to it.
pub fn add_learned_issues(
    report: &mut HealthReport,
    catalog: &ModCatalog,
    active: &[String],
    index: &crate::rules::index::CommunityIndex,
    learned: &[crate::rules::learned::LearnedIssue],
    dismissed: &[crate::rules::index::Dismissed],
    onset: &dyn Fn(&crate::rules::learned::LearnedIssue) -> Option<crate::rules::brain::Onset>,
) {
    let active_ids: BTreeSet<String> = active
        .iter()
        .map(|e| resolve_entry(catalog, e.trim()).map(|m| m.id.clone()).unwrap_or_else(|| e.trim().to_string()))
        .collect();
    let name = |id: &str| catalog.get(id).map(describe).unwrap_or_else(|| id.to_string());
    let mut list = IssueList(Vec::new());
    for issue in learned.iter().filter(|i| !i.closed && active_ids.contains(&i.mod_id)) {
        if dismissed.iter().any(|d| d.mod_id == issue.mod_id && d.title == issue.key) {
            continue;
        }
        let installed = catalog.get(&issue.mod_id).and_then(|m| m.info.mod_version.as_deref());
        if index.get(&issue.mod_id).is_some_and(|r| crate::rules::learned::index_says_it(issue, r, installed)) {
            continue;
        }
        let evidence = issue.file.as_deref().map(|f| match issue.line { Some(l) => format!(" ({}:{})", f, l), None => format!(" ({})", f) }).unwrap_or_default();
        let last = chrono::DateTime::<chrono::Local>::from(std::time::UNIX_EPOCH + std::time::Duration::from_secs(issue.last_seen)).format("%Y-%m-%d").to_string();
        let (seen, on) = (issue.seen.to_string(), issue.on.to_string());
        let required = on_dependents(catalog, &active_ids, &issue.mod_id).join(", ");
        let dismiss = SuggestedFix::DismissKnownIssue { mod_id: issue.mod_id.clone(), title: issue.key.clone() };
        let (message, fixes) = if required.is_empty() {
            (
                format!(
                    "Learned on this PC: {} gave the same error in {} of {} of your sessions with this version (the last on {}): {}{}. If it gets in your way, switch it off until its author updates it; once it no longer happens, the button hides it",
                    name(&issue.mod_id), seen, on, last, issue.title, evidence
                ),
                if never_switched_off(&issue.mod_id) { vec![dismiss] } else { vec![SuggestedFix::DisableMod { mod_id: issue.mod_id.clone() }, dismiss] },
            )
        } else {
            (
                format!(
                    "Learned on this PC: {} gave the same error in {} of {} of your sessions with this version (the last on {}): {}{}. {} require it, so the game loads it anyway: wait for its author's update and report it",
                    name(&issue.mod_id), seen, on, last, issue.title, evidence, required
                ),
                vec![dismiss],
            )
        };
        list.push(Severity::Warning, "learned_issue", Some(&issue.mod_id), message, fixes);
        let card_params = serde_json::to_string(&issue.params).unwrap_or_default();
        // what changed when it began, with the names of the mods it names
        let onset_json = onset(issue)
            .map(|o| {
                let names: BTreeMap<String, String> = o.changes.iter().filter(|c| !c.mod_id.is_empty()).map(|c| (c.mod_id.clone(), name(&c.mod_id))).collect();
                serde_json::json!({ "onset": o, "names": names }).to_string()
            })
            .unwrap_or_default();
        list.with(&[("mod", &name(&issue.mod_id)), ("seen", &seen), ("on", &on), ("last", &last), ("what", &issue.title), ("evidence", &evidence),
            ("cardCode", &issue.code), ("cardParams", &card_params), ("version", &issue.version), ("sample", &issue.sample), ("onsetJson", &onset_json)]);
        if let Some(last) = list.0.last_mut().filter(|_| !required.is_empty()) {
            last.params.insert("requiredBy".into(), required.clone());
            last.params.insert("variant".into(), "required".into());
        }
    }
    for issue in list.0 {
        if issue.severity == Severity::Warning {
            report.warnings += 1;
        }
        report.issues.push(issue);
    }
}

pub fn on_dependents<'a>(catalog: &ModCatalog, on: impl IntoIterator<Item = &'a String>, id: &str) -> Vec<String> {
    on.into_iter()
        .filter(|other| other.as_str() != id)
        .filter_map(|other| catalog.get(other))
        .filter(|m| m.info.require.iter().any(|r| r.trim().trim_start_matches('\\') == id))
        .map(|m| m.name.clone())
        .collect()
}

pub fn never_switched_off(id: &str) -> bool {
    id == crate::studio_link::LINK_MOD_ID || id == crate::claude_agent::MOD_ID
}

const ORDER_GUESS: &str = "Nobody has checked it in the game, and nothing known breaks without it: nothing to do unless you see trouble.";
const CLASH_GUESS: &str = "Nobody has checked it in the game: if you see trouble, keep only one of them on.";
const ORDER_REPORTED: &str = "Others report it; nothing known breaks without it: nothing to do unless you see trouble.";
const CLASH_REPORTED: &str = "Reported by others, not checked: if you see trouble, keep only one of them on.";

pub fn add_index_issues(
    report: &mut HealthReport,
    catalog: &ModCatalog,
    active: &[String],
    index: &crate::rules::index::CommunityIndex,
    shim_on: &dyn Fn(&str) -> bool,
    package_root: &std::path::Path,
    session_log: Option<&str>,
) {
    add_index_issues_with_log(report, catalog, active, index, shim_on, package_root, || session_log);
}

fn add_index_issues_with_log<'a>(
    report: &mut HealthReport,
    catalog: &ModCatalog,
    active: &[String],
    index: &crate::rules::index::CommunityIndex,
    shim_on: &dyn Fn(&str) -> bool,
    package_root: &std::path::Path,
    session_log: impl Fn() -> Option<&'a str>,
) {
    use crate::rules::index::{IssueFix, Status};
    let active_ids: Vec<String> = active
        .iter()
        .map(|e| resolve_entry(catalog, e.trim()).map(|m| m.id.clone()).unwrap_or_else(|| e.trim().to_string()))
        .collect();
    let position: HashMap<&str, usize> = active_ids.iter().enumerate().rev().map(|(i, id)| (id.as_str(), i)).collect();
    // Order rules are checked where the game loads each mod.
    let game_position = game_positions(catalog, active);
    let name = |id: &str| catalog.get(id).map(describe).unwrap_or_else(|| id.to_string());
    let seen_on = |build: &Option<String>, status: Status| {
        let who = match status {
            Status::Verified => "verified",
            Status::Reported => "reported",
        };
        match build {
            Some(b) => format!("{} on {}", who, b),
            None => who.to_string(),
        }
    };
    // The same as the phrase the app looks up: verified, reported, verified_on or reported_on.
    let seen_key = |build: &Option<String>, status: Status| {
        match (status, build.is_some()) {
            (Status::Verified, false) => "verified",
            (Status::Reported, false) => "reported",
            (Status::Verified, true) => "verified_on",
            (Status::Reported, true) => "reported_on",
        }
    };
    let note_semi = |note: &Option<String>| note.clone().map(|n| format!("{}; ", n)).unwrap_or_default();
    let mut list = IssueList(Vec::new());
    for id in &active_ids {
        let Some(registry) = index.get(id) else { continue };
        let mine = position[id.as_str()];
        for rel in &registry.incompatible {
            // Each pair once: from the side that comes first in the list, or the only side listed.
            let other_listed = index.get(&rel.id).map(|r| r.incompatible.iter().any(|x| &x.id == id)).unwrap_or(false);
            if let Some(&theirs) = position.get(rel.id.as_str()) {
                if other_listed && theirs < mine {
                    continue;
                }
                let checked = rel.status == Status::Verified;
                list.push(if checked { Severity::Warning } else { Severity::Info }, "community_incompatible", Some(id),
                    format!("The Studio's mod index has it that {} and {} do not go together ({}{}), and both are on{}",
                        name(id), name(&rel.id), rel.note.clone().map(|n| format!("{}; ", n)).unwrap_or_default(), seen_on(&rel.build, rel.status),
                        if checked { String::new() } else { format!(". {}", CLASH_REPORTED) }),
                    if checked { vec![SuggestedFix::DisableMod { mod_id: rel.id.clone() }, SuggestedFix::DisableMod { mod_id: id.clone() }] } else { Vec::new() });
                list.with(&[("variant", if checked { "index" } else { "index_guess" }), ("mod", &name(id)), ("other", &name(&rel.id)), ("note", &note_semi(&rel.note)),
                    ("build", rel.build.as_deref().unwrap_or("")), ("seenKey", seen_key(&rel.build, rel.status))]);
                if !checked {
                    list.relate_last(&rel.id);
                }
            }
        }
        for rel in &registry.load_after {
            if let (Some(&after_at), Some(&mine)) = (game_position.get(rel.id.as_str()), game_position.get(id.as_str())) {
                if mine < after_at {
                    let checked = rel.status == Status::Verified;
                    list.push(if checked { Severity::Warning } else { Severity::Info }, "community_rule_order", Some(id),
                        format!("The Studio's mod index has it that {} loads after {} ({}{}), and it comes before it in the list{}",
                            name(id), name(&rel.id), rel.note.clone().map(|n| format!("{}; ", n)).unwrap_or_default(), seen_on(&rel.build, rel.status),
                            if checked { String::new() } else { format!(". {}", ORDER_REPORTED) }),
                        if checked { mend_order(catalog, active, &rel.id, id) } else { Vec::new() });
                    list.with(&[("variant", if checked { "index" } else { "index_guess" }), ("mod", &name(id)), ("after", &name(&rel.id)), ("note", &note_semi(&rel.note)),
                        ("build", rel.build.as_deref().unwrap_or("")), ("seenKey", seen_key(&rel.build, rel.status))]);
                    if !checked {
                        list.relate_last(&rel.id);
                    }
                }
            }
        }
        // The copy the game loads is the Studio's compatible copy: it already rewrote what a
        // compatible copy fixes, so offering to make one again says the opposite of the truth.
        let compat_copy_loads = catalog
            .get(id)
            .map(|m| matches!(m.origin, Some(crate::origins::ModOrigin::Compat { .. })))
            .unwrap_or(false);
        for issue in registry.known_issues() {
            if crate::rules::index::issue_is_handled(issue, shim_on, package_root) {
                continue;
            }
            // A note about one version of the mod ends when the mod is updated.
            if !crate::rules::index::issue_applies_to_version(issue, catalog.get(id).and_then(|m| m.info.mod_version.as_deref())) {
                continue;
            }
            // Only where it happens: the build it was seen on, the other mods on with it, their order.
            let holds = crate::rules::index::issue_conditions_hold(
                issue,
                catalog.game_version.as_deref(),
                mine,
                &|m: &str| position.get(m).copied(),
                &|m: &str| catalog.get(m).and_then(|x| x.info.mod_version.clone()),
            );
            if !holds {
                continue;
            }
            if compat_copy_loads && matches!(issue.fix, IssueFix::RequirePath { .. } | IssueFix::CompatibleCopy) {
                continue;
            }
            if let (IssueFix::RequirePath { from, .. }, Some(file)) = (&issue.fix, issue.file.as_deref()) {
                if catalog.get(id).is_some_and(|m| require_already_mended(m, file, from, catalog.game_version_int())) {
                    continue;
                }
            }
            if issue.log.is_some() && issue.date.is_some() && crate::rules::index::log_issue_outdated(issue, catalog.get(id).and_then(mod_changed_on), session_log()) {
                continue;
            }
            let evidence = issue.file.as_deref().map(|f| match issue.line { Some(l) => format!(" ({}:{})", f, l), None => format!(" ({})", f) }).unwrap_or_default();
            let note = issue.note.clone().map(|n| format!(": {}", n)).unwrap_or_default();
            let mut required_by_text = String::new();
            let (severity, fixes, how, how_key) = match &issue.fix {
                IssueFix::ShimPatch { name: patch } => (Severity::Warning, vec![SuggestedFix::EnableShimPatch { name: patch.clone() }], "; the shim's patch for it is off".to_string(), "shim_off"),
                IssueFix::RequirePath { from, to } if issue.status == Status::Verified => (
                    Severity::Warning,
                    vec![SuggestedFix::MakeCompatibleCopy { mod_id: id.clone() }],
                    format!("; it requires \"{}\", which Build 42 has at \"{}\" (a fixed copy rewrites it; Fix the path in the Monitor Center publishes the one file)", from, to),
                    "require_path",
                ),
                IssueFix::RequirePath { from, to } => (
                    Severity::Warning,
                    Vec::new(),
                    format!("; it requires \"{}\", which Build 42 has at \"{}\" (reported, not checked: wait for its author's update)", from, to),
                    "require_path_guess",
                ),
                IssueFix::CompatibleCopy if issue.status == Status::Verified => (Severity::Warning, vec![SuggestedFix::MakeCompatibleCopy { mod_id: id.clone() }], "; a fixed copy fixes it".to_string(), "copy_fixes"),
                IssueFix::CompatibleCopy => (Severity::Warning, Vec::new(), "; reported, not checked: wait for its author's update".to_string(), "copy_fixes_guess"),
                IssueFix::DisableMod => {
                    let severity = if issue.status == Status::Verified { Severity::Error } else { Severity::Warning };
                    let required = on_dependents(catalog, &active_ids, id);
                    if !required.is_empty() {
                        required_by_text = required.join(", ");
                        (severity, Vec::new(), format!("; wait for its author's update: {} require it, so the game loads it anyway", required_by_text), "disable_wait")
                    } else if never_switched_off(id) {
                        (severity, Vec::new(), "; wait for its author's update".to_string(), "wait_author")
                    } else {
                        (severity, vec![SuggestedFix::DisableMod { mod_id: id.clone() }], "; switch it off until its author updates it".to_string(), "disable_fixes")
                    }
                }
                IssueFix::ReplaceMod { with } => (
                    Severity::Warning,
                    vec![SuggestedFix::ReplaceInList { entry: id.clone(), mod_id: with.clone() }],
                    format!("; use {} in its place", name(with)),
                    "replace_fixes",
                ),
                IssueFix::None => (Severity::Info, vec![], ". Nothing to do unless you see it happen here".to_string(), "none_known_words"),
            };
            let (from, to) = match &issue.fix {
                IssueFix::RequirePath { from, to } => (from.as_str(), to.as_str()),
                IssueFix::ReplaceMod { with } => ("", with.as_str()),
                _ => ("", ""),
            };
            let mut fixes = fixes;
            if severity != Severity::Info {
                fixes.push(SuggestedFix::DismissKnownIssue { mod_id: id.clone(), title: issue.title.clone() });
            }
            list.push(severity, "community_known_issue", Some(id),
                format!("{} has a known issue, per the Studio's mod index: {}{}{}{} [{}]", name(id), issue.title, evidence, note, how, seen_on(&issue.build, issue.status)),
                fixes);
            list.with(&[("mod", &name(id)), ("title", &issue.title), ("evidence", &evidence), ("note", &note), ("howKey", how_key), ("from", from), ("to", to),
                ("build", issue.build.as_deref().unwrap_or("")), ("seenKey", seen_key(&issue.build, issue.status)), ("requiredBy", &required_by_text)]);
        }
        if let Some(unneeded) = &registry.unneeded {
            let required_by = on_dependents(catalog, &active_ids, id);
            if let Some(issue) = unneeded_issue(id, &name(id), unneeded, catalog.game_version_int(), &|m: &str| position.contains_key(m), &|m: &str| name(m), &required_by) {
                list.0.push(issue);
            }
        }
        if let Some(successor) = &registry.successor {
            let loadable = catalog.get(id).map(|m| matches!(m.loadability, Loadability::Loadable)).unwrap_or(true);
            if !loadable && !position.contains_key(successor.id.as_str()) {
                list.push(Severity::Info, "community_successor", Some(id),
                    format!("{} has a version for this build, per the Studio's mod index: {}{}", name(id), name(&successor.id), successor.note.clone().map(|n| format!(" ({})", n)).unwrap_or_default()),
                    Vec::new());
                list.with(&[("mod", &name(id)), ("successor", &name(&successor.id)), ("note", &successor.note.clone().map(|n| format!(" ({})", n)).unwrap_or_default())]);
            }
        }
    }
    for issue in list.0 {
        match issue.severity {
            Severity::Error => report.errors += 1,
            Severity::Warning => report.warnings += 1,
            Severity::Info => {}
        }
        report.issues.push(issue);
    }
}

/// The installed game as Steam's app manifest describes it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct GameInstall {
    /// "stable" when no beta is opted into, else the beta's name ("unstable", "legacy41", "b41multiplayer"...).
    pub branch: String,
    /// Steam's build id for what is on disk.
    pub build_id: Option<String>,
    /// When Steam last updated the game, as a date.
    pub last_updated: Option<String>,
}

/// What `appmanifest_108600.acf` says. Steam writes the beta under UserConfig (chosen) and
/// MountedConfig (what is on disk); either names it, and neither is written on the default
/// branch.
pub fn game_install_from_manifest(text: &str) -> GameInstall {
    let vdf = crate::vdf::parse(text);
    let state = vdf.get("AppState").unwrap_or(&vdf);
    let beta = ["MountedConfig", "UserConfig"]
        .iter()
        .filter_map(|k| state.get(k))
        .filter_map(|cfg| cfg.str("BetaKey"))
        .map(str::trim)
        .find(|b| !b.is_empty() && !b.eq_ignore_ascii_case("public"));
    GameInstall {
        branch: beta.map(str::to_string).unwrap_or_else(|| "stable".to_string()),
        build_id: state.str("buildid").map(|s| s.trim().to_string()),
        last_updated: state
            .u64("LastUpdated")
            .and_then(|t| chrono::DateTime::from_timestamp(t as i64, 0))
            .map(|d| d.format("%Y-%m-%d").to_string()),
    }
}

/// The manifest beside the game: `<library>/steamapps/common/ProjectZomboid` ->
/// `<library>/steamapps/appmanifest_108600.acf`. None when the game is not a Steam install.
pub fn read_game_install(pz_install_dir: &str) -> Option<GameInstall> {
    let manifest = std::path::Path::new(pz_install_dir).parent()?.parent()?.join("appmanifest_108600.acf");
    let text = std::fs::read_to_string(manifest).ok()?;
    Some(game_install_from_manifest(&text))
}

/// A default.txt entry may be `ModId` or `<workshopId>/<ModId>` (newer B42 builds use the second
/// form to tell apart mods that share an id).
fn resolve_entry<'a>(catalog: &'a ModCatalog, entry: &str) -> Option<&'a CatalogMod> {
    // Some mods put a slash in their own id (e.g. "2858201402/dailystatisticsandgains").
    if let Some(exact) = catalog.get(entry) {
        return Some(exact);
    }
    match entry.split_once('/') {
        Some((workshop_id, id)) if workshop_id.chars().all(|c| c.is_ascii_digit()) => catalog
            .mods
            .iter()
            .find(|m| m.id == id && m.source == ModSource::Workshop { workshop_id: workshop_id.to_string() })
            .or_else(|| catalog.get(id)),
        _ => catalog.get(entry),
    }
}

/// The mods the game loads from a list, in the order it loads them (ZomboidFileSystem.loadMods
/// in 42.22): a mod it cannot load is left out (its own version limits, or a mod it requires
/// missing or unloadable at any depth: `ChooseGameInfo.isAvailable`), and every mod comes after
/// all it requires, which the game loads first by itself, from further down the list or not in
/// it at all. So a requirement placed after the mod is no problem, and one that is installed but
/// off is loaded anyway. Order-dependent findings (which copy of a file wins, which function
/// runs last, load-after rules) are worked out on this order, not on the list's.
/// The list entry in whose turn the game loads `id`: the mod itself, or the first entry that
/// requires it (at any depth).
fn loaded_in_turn_of(catalog: &ModCatalog, active: &[String], id: &str) -> Option<String> {
    let has = |n: usize| game_load_order(catalog, &active[..n]).iter().any(|x| x == id);
    if !has(active.len()) {
        return None;
    }
    let (mut lo, mut hi) = (1, active.len());
    while lo < hi {
        let mid = (lo + hi) / 2;
        if has(mid) {
            hi = mid;
        } else {
            lo = mid + 1;
        }
    }
    resolve_entry(catalog, active[lo - 1].trim()).map(|m| m.id.clone())
}

/// The move in the list that makes the game load `first` before `then`: the entry that brings
/// `first` in goes before the one that brings `then` (moving a mod the game loads as another's
/// requirement does nothing). None when one entry brings both.
fn mend_order(catalog: &ModCatalog, active: &[String], first: &str, then: &str) -> Vec<SuggestedFix> {
    match (loaded_in_turn_of(catalog, active, first), loaded_in_turn_of(catalog, active, then)) {
        (Some(a), Some(b)) if a != b => vec![SuggestedFix::MoveBefore { mod_id: a, before: b }],
        _ => Vec::new(),
    }
}

/// Whether `from` reaches `to` through `require`, directly or through a library in between. A mod
/// that requires another builds on it: a file or a function of the other that it replaces, it
/// replaces on purpose (a patch of its base mod), and the game always loads `to` first, so no
/// move in the list can put `from` before it.
pub fn requires_reach(catalog: &ModCatalog, from: &str, to: &str) -> bool {
    fn plain(id: &str) -> &str {
        id.trim().trim_start_matches('\\')
    }
    let target = catalog.resolve(plain(to)).map(|m| m.id.clone()).unwrap_or_else(|| plain(to).to_string());
    let mut seen: HashSet<String> = HashSet::new();
    let mut stack: Vec<String> = vec![plain(from).to_string()];
    while let Some(id) = stack.pop() {
        if !seen.insert(id.clone()) {
            continue;
        }
        let Some(m) = catalog.resolve(&id) else { continue };
        for r in m.info.require.iter().map(|r| plain(r)).filter(|r| !r.is_empty()) {
            let r_id = catalog.resolve(r).map(|m| m.id.clone()).unwrap_or_else(|| r.to_string());
            if r_id == target {
                return true;
            }
            stack.push(r_id);
        }
    }
    false
}

/// A circle of requirements the game's loader walks into from `start` (A requires B requires A,
/// or a mod requiring itself), as ids with the first one again at the end. The mods screen calls
/// such mods available (ChooseGameInfo.isAvailableRequired keeps a seen list), but
/// ZomboidFileSystem.loadModAndRequired loads each requirement before adding the mod and checks
/// only what it already added: it recurses until a StackOverflowError, an Error that the
/// `catch (Exception)` around loadMods does not catch, and the game stops at "Loading Mods".
/// Only mods the loader reaches count: one that cannot load or has a spaced requirement stops it
/// first.
pub(crate) fn require_cycle(catalog: &ModCatalog, start: &str) -> Option<Vec<String>> {
    fn plain(id: &str) -> &str {
        id.trim().trim_start_matches('\\')
    }
    fn walk(catalog: &ModCatalog, id: &str, path: &mut Vec<String>, done: &mut HashSet<String>) -> Option<Vec<String>> {
        if let Some(at) = path.iter().position(|p| p == id) {
            let mut circle = path[at..].to_vec();
            circle.push(id.to_string());
            return Some(circle);
        }
        if done.contains(id) {
            return None;
        }
        let m = catalog.get(id)?;
        if m.loadability != Loadability::Loadable || !m.info.require_spaced.is_empty() {
            return None;
        }
        path.push(id.to_string());
        for r in m.info.require.iter().map(|r| plain(r)).filter(|r| !r.is_empty()) {
            if let Some(found) = walk(catalog, r, path, done) {
                return Some(found);
            }
        }
        path.pop();
        done.insert(id.to_string());
        None
    }
    walk(catalog, start, &mut Vec::new(), &mut HashSet::new())
}

/// Where the game loads each mod of `active` (requirements first, those that are off too).
fn game_positions(catalog: &ModCatalog, active: &[String]) -> HashMap<String, usize> {
    game_load_order(catalog, active).into_iter().enumerate().map(|(i, id)| (id, i)).collect()
}

pub fn game_load_order(catalog: &ModCatalog, active: &[String]) -> Vec<String> {
    fn plain(id: &str) -> &str {
        id.trim().trim_start_matches('\\')
    }
    fn available<'a>(catalog: &'a ModCatalog, id: &str, memo: &mut HashMap<String, bool>, seen: &mut HashSet<String>) -> bool {
        if let Some(&known) = memo.get(id) {
            return known;
        }
        if !seen.insert(id.to_string()) {
            // A circle of requirements: ChooseGameInfo.isAvailableRequired keeps a seen list and
            // calls it available, but the loader (loadModAndRequired) has none and recurses until
            // a StackOverflowError: `require_cycle` reports it; here it only ends the walk.
            return true;
        }
        let ok = match catalog.get(id) {
            Some(m) if m.loadability == Loadability::Loadable => m.info.require.iter().all(|r| plain(r).is_empty() || available(catalog, plain(r), memo, seen)),
            _ => false,
        };
        memo.insert(id.to_string(), ok);
        ok
    }
    // Whether the mod got in. A requirement written with a space around its id (`require=A, B`)
    // passes the availability check, which trims, but the loader looks " B" up as it is and
    // stops: what it loaded before stays, the mod and every mod requiring it are left out.
    fn load(catalog: &ModCatalog, id: &str, ordered: &mut Vec<String>, visiting: &mut HashSet<String>, memo: &mut HashMap<String, bool>) -> bool {
        if id.is_empty() || ordered.iter().any(|o| o == id) || !visiting.insert(id.to_string()) {
            return true;
        }
        let mut loaded = available(catalog, id, memo, &mut HashSet::new());
        if loaded {
            if let Some(m) = catalog.get(id) {
                for r in &m.info.require {
                    let spaced = m.info.require_spaced.iter().any(|s| {
                        s.trim() == plain(r) || catalog.get(s.trim()).is_some_and(|target| target.id == plain(r))
                    });
                    if spaced || !load(catalog, plain(r), ordered, visiting, memo) {
                        loaded = false;
                        break;
                    }
                }
                // An entry of spaces alone ("A, ") is dropped from `require` but stops the loader too.
                loaded = loaded && !m.info.require_spaced.iter().any(|s| s.trim().is_empty());
            }
            if loaded {
                ordered.push(id.to_string());
            }
        }
        visiting.remove(id);
        loaded
    }
    let mut ordered: Vec<String> = Vec::new();
    let mut memo: HashMap<String, bool> = HashMap::new();
    for entry in active {
        let Some(m) = resolve_entry(catalog, plain(entry)) else { continue };
        let id = m.id.clone();
        load(catalog, &id, &mut ordered, &mut HashSet::new(), &mut memo);
    }
    ordered
}

fn entry_mod_id(entry: &str) -> &str {
    match entry.split_once('/') {
        Some((ws, id)) if ws.chars().all(|c| c.is_ascii_digit()) => id,
        _ => entry,
    }
}

fn describe(m: &CatalogMod) -> String {
    if m.name == m.id {
        m.id.clone()
    } else {
        format!("{} ({})", m.name, m.id)
    }
}

fn near_match<'a>(catalog: &'a ModCatalog, id: &str) -> Option<&'a CatalogMod> {
    catalog.mods.iter().find(|m| m.shadowed_by.is_none() && m.id.eq_ignore_ascii_case(id))
}

/// The id a missing mod has now, when its author changed it in an update: an installed mod
/// whose folder is named like the missing id but whose mod.info says another, or else a mod of
/// the Workshop item the missing id was last seen in (so a change back is caught too). One
/// already in the list is not offered: the old entry is then only a leftover.
/// Every mod the missing id may have become: the folder named like it first, then the other mods
/// of its Workshop item (an author may split one id into two, a stable and an experimental): each
/// is offered, the player picks.
pub(crate) fn renamed_options<'a>(catalog: &'a ModCatalog, id: &str, active_ids: &[&str]) -> Vec<&'a CatalogMod> {
    let mut out: Vec<&CatalogMod> = renamed_to(catalog, id, active_ids).into_iter().collect();
    if let Some(item) = catalog.known_workshop.get(id) {
        for m in catalog.mods.iter().filter(|m| m.shadowed_by.is_none() && m.id != id && !active_ids.contains(&m.id.as_str())) {
            if matches!(&m.source, ModSource::Workshop { workshop_id } if workshop_id == item) && !out.iter().any(|o| o.id == m.id) {
                out.push(m);
            }
        }
    }
    // The one to go on with first: a name that says experimental, beta or test goes after.
    let trial = |m: &CatalogMod| {
        let n = m.name.to_ascii_lowercase();
        ["experimental", "beta", "test", "unstable", "dev"].iter().any(|w| n.split(|c: char| !c.is_ascii_alphanumeric()).any(|x| x == *w))
    };
    out.sort_by_key(|m| trial(m));
    out
}

fn renamed_to<'a>(catalog: &'a ModCatalog, id: &str, active_ids: &[&str]) -> Option<&'a CatalogMod> {
    let candidate = |m: &&CatalogMod| m.shadowed_by.is_none() && m.id != id && !active_ids.contains(&m.id.as_str());
    let by_folder = catalog.mods.iter().filter(candidate).find(|m| {
        std::path::Path::new(&m.root_dir).file_name().and_then(|f| f.to_str()).map(|f| f.eq_ignore_ascii_case(id)).unwrap_or(false)
    });
    by_folder.or_else(|| {
        let item = catalog.known_workshop.get(id)?;
        catalog.mods.iter().filter(candidate).find(|m| matches!(&m.source, ModSource::Workshop { workshop_id } if workshop_id == item))
    })
}

/// The id a mod no longer installed under `id` has now, only when the catalog is sure: the one
/// mod `renamed_options` offers (its folder is named like the old id, or it is the one mod of the
/// Workshop item the old id was last seen in). Several candidates, or none: `None`.
pub(crate) fn renamed_surely(catalog: &ModCatalog, id: &str) -> Option<String> {
    if catalog.get(id).is_some() {
        return None;
    }
    let options = renamed_options(catalog, id, &[]);
    (options.len() == 1).then(|| options[0].id.clone())
}

/// Never seen in an item (it went before the Studio could note it): the one Workshop mod whose
/// id starts the missing one or is started by it. Only a hint: a fork or an addon has such an id
/// too (FletcherViewpoint / FletcherViewpointUnofficial), so it is never said to be the same mod.
fn renamed_maybe<'a>(catalog: &'a ModCatalog, id: &str, active_ids: &[&str]) -> Option<&'a CatalogMod> {
    let low = id.to_ascii_lowercase();
    let mut near = catalog.mods.iter().filter(|m| m.shadowed_by.is_none() && m.id != id && !active_ids.contains(&m.id.as_str())).filter(|m| {
        let other = m.id.to_ascii_lowercase();
        matches!(m.source, ModSource::Workshop { .. }) && other.len().min(low.len()) >= 6 && (low.starts_with(&other) || other.starts_with(&low))
    });
    let first = near.next()?;
    near.next().is_none().then_some(first)
}

/// Everything that will go wrong when the game loads `active` (the default.txt list, in order).
pub fn health_report(catalog: &ModCatalog, active: &[String]) -> HealthReport {
    let mut list = IssueList(Vec::new());

    let active_ids: Vec<&str> = active
        .iter()
        .map(|e| {
            let e = e.trim();
            resolve_entry(catalog, e).map(|m| m.id.as_str()).unwrap_or_else(|| entry_mod_id(e))
        })
        .collect();
    let position: HashMap<&str, usize> = active_ids.iter().enumerate().rev().map(|(i, id)| (*id, i)).collect();
    // Where each mod really loads: the game puts every requirement first by itself (and loads one
    // that is off), so order rules are checked on its order, not on the list's.
    let game_order = game_load_order(catalog, active);
    let game_position: HashMap<&str, usize> = game_order.iter().enumerate().map(|(i, id)| (id.as_str(), i)).collect();

    // Availability like ChooseGameInfo.isAvailable (self + required mods, at any depth).
    // Why: the mod at fault and whether it is missing (`not_installed`) or not for this build
    // (`cannot_load`).
    let mut unavailable_memo: HashMap<String, Option<(&'static str, String)>> = HashMap::new();
    fn why_unavailable(
        catalog: &ModCatalog,
        id: &str,
        seen: &mut HashSet<String>,
        memo: &mut HashMap<String, Option<(&'static str, String)>>,
    ) -> Option<(&'static str, String)> {
        if let Some(r) = memo.get(id) {
            return r.clone();
        }
        if !seen.insert(id.to_string()) {
            return None; // a circle: available to the game's check (see `require_cycle`)
        }
        let reason = match catalog.get(id) {
            None => Some(("not_installed", id.to_string())),
            Some(m) if m.loadability != Loadability::Loadable => Some(("cannot_load", describe(m))),
            Some(m) if !m.info.require_spaced.is_empty() => Some(("spaced_require", describe(m))),
            Some(m) => m.info.require.iter().find_map(|r| why_unavailable(catalog, r, seen, memo)),
        };
        memo.insert(id.to_string(), reason.clone());
        reason
    }

    let mut updated_since_play: Vec<String> = Vec::new();
    let mut seen_entries: HashSet<&str> = HashSet::new();
    for (idx, entry) in active.iter().enumerate() {
        let entry = entry.trim();
        let id = active_ids[idx];
        if !seen_entries.insert(id) {
            list.push(Severity::Warning, "duplicate_entry", Some(id), format!("{} is in the active list more than once", id),
                vec![SuggestedFix::RemoveFromList { entry: entry.to_string() }]);
            list.with(&[("mod", id)]);
            continue;
        }
        let Some(m) = resolve_entry(catalog, entry) else {
            let mut fixes = vec![SuggestedFix::RemoveFromList { entry: entry.to_string() }];
            let (message, params) = match near_match(catalog, id) {
                None if renamed_to(catalog, id, &active_ids).is_some() => {
                    let options = renamed_options(catalog, id, &active_ids);
                    let renamed = options[0];
                    for (n, o) in options.iter().enumerate() {
                        fixes.insert(n, SuggestedFix::ReplaceInList { entry: entry.to_string(), mod_id: o.id.clone() });
                    }
                    if options.len() > 1 {
                        let others: Vec<String> = options[1..].iter().map(|o| o.name.clone()).collect();
                        (format!("{} is not installed: in an update its author replaced it. The version to go on with is {} ({}); the item also has {}", id, renamed.name, renamed.id, others.join(", ")),
                            issue_params(&[("variant", "renamed_many"), ("mod", id), ("renamed", &renamed.id), ("name", &renamed.name), ("others", &others.join(", "))]))
                    } else {
                        (format!("{} is not installed: the same Workshop mod is now {} ({}), its author changed the id in an update", id, renamed.id, renamed.name),
                            issue_params(&[("variant", "renamed"), ("mod", id), ("renamed", &renamed.id), ("name", &renamed.name)]))
                    }
                }
                Some(similar) => {
                    fixes.push(SuggestedFix::ReplaceInList { entry: entry.to_string(), mod_id: similar.id.clone() });
                    (format!("{} is not installed. Mod ids are case-sensitive: did you mean {}?", id, similar.id),
                        issue_params(&[("variant", "similar"), ("mod", id), ("similar", &similar.id)]))
                }
                None => {
                    fixes.push(SuggestedFix::SubscribeWorkshop { hint: id.to_string() });
                    match renamed_maybe(catalog, id, &active_ids) {
                        Some(near) => (
                            format!("{} is enabled but not installed (unsubscribed or deleted); a mod with a similar id is installed: {} ({}), which may or may not be the same", id, near.name, near.id),
                            issue_params(&[("variant", "gone_near"), ("mod", id), ("near", &near.id), ("name", &near.name)]),
                        ),
                        None => (format!("{} is enabled but not installed (unsubscribed or deleted)", id), issue_params(&[("variant", "gone"), ("mod", id)])),
                    }
                }
            };
            list.push(Severity::Error, "missing_mod", Some(id), message, fixes);
            list.0.last_mut().unwrap().params = params;
            continue;
        };

        // Mods from Workshop folders can get an adapted copy in Zomboid/mods; a compatible copy the
        // Studio made for an older build is made again from the Workshop copy (a game update
        // leaves it outside its range: 42.21 copies on 42.22).
        let remade_copy = matches!(m.origin, Some(crate::origins::ModOrigin::Compat { .. }))
            && catalog.mods.iter().any(|o| o.id == m.id && o.source != ModSource::Local);
        let compat_fix = (m.source != ModSource::Local || remade_copy).then(|| SuggestedFix::MakeCompatibleCopy { mod_id: m.id.clone() });
        let name = describe(m);
        let build = catalog.game_version.as_deref().unwrap_or("?");
        match &m.loadability {
            Loadability::Loadable => {}
            Loadability::NoFolderForBuild { available_folders } => {
                list.push(
                Severity::Error, "not_for_build", Some(id),
                format!("{} has no files for game build {} (it has: {}). The game will not load it.",
                    describe(m), catalog.game_version.as_deref().unwrap_or("?"),
                    if available_folders.is_empty() { "nothing usable".to_string() } else { available_folders.join(", ") }),
                compat_fix.clone().into_iter().chain([SuggestedFix::DisableMod { mod_id: m.id.clone() }]).collect(),
                );
                let folders = available_folders.join(", ");
                list.with(&[("variant", if available_folders.is_empty() { "none" } else { "some" }), ("mod", &name), ("build", build), ("folders", &folders)]);
            }
            Loadability::OutsideVersionRange { version_min, version_max } => {
                // Made for a newer build: a copy that lowers its versionMin would only hide that.
                let needs_newer = catalog.game_version_int().is_some_and(|game| m.info.needs_newer(game, catalog.game_patch));
                let exact = catalog.game_version_int().map(|v| detailed_version(v, catalog.game_patch));
                let build = exact.as_deref().unwrap_or(build);
                let message = if needs_newer {
                    format!("{} needs game version {} or newer; you have {}. The game will not load it until the game is updated: update the game, or wait for that version.",
                        describe(m), version_min.as_deref().unwrap_or("?"), build)
                } else {
                    format!("{} supports game versions {} to {}; you have {}. The game will not load it.",
                        describe(m), version_min.as_deref().unwrap_or("any"), version_max.as_deref().unwrap_or("any"),
                        build)
                };
                let patch_only = catalog.game_patch.is_some() && m.info.version_max == catalog.game_version_int();
                let fixes: Vec<SuggestedFix> = compat_fix.clone().filter(|_| !needs_newer && !patch_only).into_iter().chain([SuggestedFix::DisableMod { mod_id: m.id.clone() }]).collect();
                list.push(Severity::Error, "outside_version_range", Some(id), message, fixes);
                list.with(&[
                    ("variant", if needs_newer { "newer" } else { "" }),
                    ("mod", &name), ("build", build),
                    ("min", version_min.as_deref().unwrap_or("")), ("minKey", if version_min.is_none() { "any" } else { "" }),
                    ("max", version_max.as_deref().unwrap_or("")), ("maxKey", if version_max.is_none() { "any" } else { "" }),
                ]);
            }
            Loadability::InvalidModInfo { reason } => {
                list.push(
                Severity::Error, "invalid_mod_info", Some(id),
                format!("{}: {}", describe(m), reason),
                compat_fix.clone().into_iter().chain([SuggestedFix::DisableMod { mod_id: m.id.clone() }]).collect(),
                );
                list.with(&[("mod", &name), ("reason", reason)]);
            }
        }

        // `require=A, B`: the loader looks " B" up with its space and leaves the mod out, though
        // the game's mods screen shows it on (it trims). Only a copy with the line mended loads.
        if !m.info.require_spaced.is_empty() {
            let written: Vec<String> = m.info.require_spaced.iter().map(|s| format!("\"{}\"", s)).collect();
            let written = written.join(", ");
            // Only empty entries (`require=,A`, `require=A,,B`): no space to speak of, a gap.
            let empty = m.info.require_spaced.iter().all(|s| s.trim().is_empty());
            let (variant, remedy) = match (compat_fix.is_some(), empty) {
                (true, false) => ("copy", "A fixed copy mends the line in a copy; the original files stay as they are, and its author can fix it by taking the spaces out."),
                (false, false) => ("local", "Take the spaces out of its require= line (ids separated by commas only) and it loads."),
                (true, true) => ("empty_copy", "A fixed copy mends the line in a copy; the original files stay as they are, and its author can fix it by taking the extra comma out."),
                (false, true) => ("empty_local", "Take the extra comma out of its require= line (one comma between two ids, none at the start) and it loads."),
            };
            let message = if empty {
                format!("{} does not load: its mod.info has an empty entry in its require= line (two commas together, or one at the start). The game looks for a mod with no name, finds none and leaves it out, though its mods screen shows it on. {}",
                    describe(m), remedy)
            } else {
                format!("{} does not load: its mod.info names a required mod with a space around it ({}). The game looks for a mod called exactly that, with the space, finds none and leaves it out, though its mods screen shows it on. {}",
                    describe(m), written, remedy)
            };
            list.push(Severity::Error, "require_spaced", Some(id), message,
                compat_fix.clone().into_iter().chain([SuggestedFix::DisableMod { mod_id: m.id.clone() }]).collect());
            list.with(&[("variant", variant), ("mod", &name), ("written", &written)]);
        }

        // Requirements in a circle: the game's loader recurses until it overflows its stack and
        // the game does not start. Every mod of the list that leads into the circle has to be off
        // (one off is still loaded as the others' requirement).
        if let Some(circle) = require_cycle(catalog, &m.id) {
            let chain = circle.join(" -> ");
            let variant = if circle.len() == 2 && circle[0] == m.id { "self" } else if circle.contains(&m.id) { "member" } else { "reaches" };
            let message = match variant {
                "self" => format!("{} requires itself (require={}). The game's loader follows a requirement before it adds the mod, so it goes round forever, overflows (StackOverflowError) and the game stops at \"Loading Mods\". Switch it off; its author can take its own id out of its require= line.", name, m.id),
                "member" => format!("{} and the mods it requires require each other in a circle ({}). The game's mods screen shows them fine, but its loader goes round the circle forever, overflows (StackOverflowError) and the game stops at \"Loading Mods\". Switch off every mod of the list in the circle or leading to it; their authors can break the circle.", name, chain),
                _ => format!("{} requires mods that require each other in a circle ({}). The game's loader goes round it forever, overflows (StackOverflowError) and the game stops at \"Loading Mods\". Switch off every mod of the list leading to the circle; their authors can break it.", name, chain),
            };
            list.push(Severity::Error, "require_cycle", Some(id), message, vec![SuggestedFix::DisableMod { mod_id: m.id.clone() }]);
            list.with(&[("variant", variant), ("mod", &name), ("chain", &chain)]);
        }

        for req in &m.info.require {
            match catalog.get(req) {
                None => {
                    let similar = near_match(catalog, req);
                    let message = match similar {
                        Some(similar) => format!("{} requires {}, which is not installed (an installed mod is called {}: ids are case-sensitive)", describe(m), req, similar.id),
                        None => format!("{} requires {}, which is not installed", describe(m), req),
                    };
                    list.push(Severity::Error, "missing_dependency", Some(id), message,
                        vec![SuggestedFix::SubscribeWorkshop { hint: req.clone() }, SuggestedFix::DisableMod { mod_id: m.id.clone() }]);
                    match similar {
                        Some(similar) => list.with(&[("variant", "similar"), ("mod", &name), ("dep", req), ("similar", &similar.id)]),
                        None => list.with(&[("variant", "plain"), ("mod", &name), ("dep", req)]),
                    }
                }
                // A requirement placed after the mod is no finding: the game loads it first by
                // itself (ZomboidFileSystem.loadModAndRequired), whatever the list says.
                Some(dep) => match why_unavailable(catalog, req, &mut HashSet::new(), &mut unavailable_memo) {
                    Some((why, culprit)) => {
                        let reason = match why {
                            "not_installed" => format!("{} is not installed", culprit),
                            "spaced_require" => format!("{} does not load (a space in its require= line)", culprit),
                            _ => format!("{} cannot load on this build", culprit),
                        };
                        list.push(Severity::Error, "dependency_unavailable", Some(id),
                            format!("{} requires {}, which is unavailable: {}", describe(m), dep.id, reason), vec![]);
                        list.with(&[("variant", why), ("mod", &name), ("dep", &dep.id), ("culprit", &culprit)]);
                        list.relate_last(&dep.id);
                    }
                    // Off in the list but installed and loadable: the game loads it anyway, as
                    // a requirement. Nothing breaks; on, the list says what really runs.
                    None if !position.contains_key(req.as_str()) => {
                        list.push(Severity::Warning, "dependency_not_enabled", Some(id),
                        format!("{} requires {}, which is installed but off in this list. The game loads it anyway, as a requirement, so nothing breaks; switch it on so the list shows what runs.", describe(m), describe(dep)),
                        vec![SuggestedFix::EnableMod { mod_id: dep.id.clone() }]);
                        list.with(&[("mod", &name), ("dep", &describe(dep))]);
                    }
                    None => {}
                },
            }
        }

        // loadModAfter / loadModBefore are not applied by the game when it loads a list: checked
        // on where the game really loads each mod (its requirements moved first, those it loads
        // though they are off included).
        let here = game_position.get(m.id.as_str()).copied();
        for after in &m.info.load_after {
            if let (Some(&p), Some(here)) = (game_position.get(after.as_str()), here) {
                if p > here {
                    list.push(Severity::Warning, "load_after_order", Some(id),
                        format!("{} asks to load after {}, but {} comes later in the list", describe(m), after, after),
                        mend_order(catalog, active, after, &m.id));
                    list.with(&[("mod", &name), ("other", after)]);
                }
            }
        }
        for before in &m.info.load_before {
            if let (Some(&p), Some(here)) = (game_position.get(before.as_str()), here) {
                if p < here {
                    list.push(Severity::Warning, "load_before_order", Some(id),
                        format!("{} asks to load before {}, but {} comes earlier in the list", describe(m), before, before),
                        mend_order(catalog, active, &m.id, before));
                    list.with(&[("mod", &name), ("other", before)]);
                }
            }
        }
        // Another mod manager that draws the game's Mods screen, on next to the Studio Link.
        if crate::studio_link::OTHER_MANAGERS.contains(&m.id.as_str()) && position.contains_key(crate::studio_link::LINK_MOD_ID) {
            list.push(Severity::Info, "two_mod_managers", Some(id),
                format!("{} also draws the game's Mods screen. Both can stay on: the game asks once which one draws that screen, and the save backups and the check before a save loads stay the Studio's. Nothing to do.", describe(m)),
                Vec::new());
            list.with(&[("mod", &name), ("variant", "both")]);
        }
        for other in &m.info.incompatible {
            // Both must really load: a mod the game leaves out (not for this build, a requirement
            // missing) clashes with nothing.
            let both_load = game_position.contains_key(m.id.as_str()) && game_position.contains_key(other.as_str());
            if let (Some(&p), true) = (position.get(other.as_str()), both_load) {
                // Report each pair once, on the later mod.
                if p < idx || !catalog.get(other).is_some_and(|o| o.info.incompatible.contains(&m.id)) {
                    list.push(Severity::Error, "incompatible", Some(id),
                        format!("{} is marked incompatible with {}, and both are enabled", describe(m), other),
                        vec![SuggestedFix::DisableMod { mod_id: m.id.clone() }, SuggestedFix::DisableMod { mod_id: other.clone() }]);
                    list.with(&[("mod", &name), ("other", other)]);
                }
            }
        }

        if let (ModSource::Workshop { .. }, Some(state)) = (&m.source, &m.workshop_state) {
            if state.update_pending {
                let when = state.latest_time.and_then(|t| chrono::DateTime::from_timestamp(t as i64, 0)).map(|d| d.format("%Y-%m-%d").to_string());
                list.push(Severity::Info, "workshop_update_pending", Some(id),
                    format!("Steam has a newer version of {}{} that is not downloaded yet. Nothing breaks meanwhile: the game runs the version you have. Steam usually downloads it once the game is closed; if it still waits after that, restart Steam. It matters on a server: servers reject players whose mod versions differ (\"Workshop item version is different than the server's\").",
                        describe(m), when.as_ref().map(|w| format!(" (published {})", w)).unwrap_or_default()),
                    Vec::new());
                list.with(&[("mod", &name), ("date", when.as_deref().unwrap_or("")), ("publishedKey", if when.is_some() { "published" } else { "" })]);
            }
            if state.updated_since_last_play {
                updated_since_play.push(describe(m));
            }
        }

        let compat = matches!(&m.origin, Some(crate::origins::ModOrigin::Compat { .. }));
        // A kept version the player put back: an older copy on purpose, not one made to load.
        let kept_copy = match &m.origin {
            Some(crate::origins::ModOrigin::Compat { source_dir, .. }) => {
                let folder = std::path::Path::new(&m.root_dir).file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default();
                crate::snapshots::kept_copy_info(source_dir, &folder).map(|k| (k, folder))
            }
            _ => None,
        };
        if let Some(((kept_at, kept_version), folder)) = &kept_copy {
            let workshop_version = catalog
                .mods
                .iter()
                .find(|o| o.id == m.id && o.source != ModSource::Local)
                .and_then(|o| o.info.mod_version.clone())
                .filter(|v| Some(v) != kept_version.as_ref());
            let kept = format!("{}{}", kept_at, kept_version.as_ref().map(|v| format!(", modversion {}", v)).unwrap_or_default());
            list.push(Severity::Info, "kept_version_in_use", Some(id),
                format!("{} runs from the version kept on {} that you put back in Zomboid/mods; the Workshop version{} is ignored meanwhile. It counts when the game is started from the Studio (from Steam it needs the launch option -modfolders mods,workshop,steam). Nothing to do while the newer one gives trouble; once its author fixes it, \"Back to the Workshop version\" takes the copy out.",
                    describe(m), kept, workshop_version.as_ref().map(|v| format!(" (modversion {})", v)).unwrap_or_default()),
                vec![SuggestedFix::RemoveCompatibleCopy { folder: folder.clone() }]);
            list.with(&[("mod", &name), ("kept", &kept), ("workshop", workshop_version.as_deref().unwrap_or("")), ("variant", if workshop_version.is_some() { "newer" } else { "" })]);
        }
        if let (None, Some(crate::origins::ModOrigin::Compat { changes, .. })) = (&kept_copy, &m.origin) {
            let folder = std::path::Path::new(&m.root_dir).file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default();
            // The Workshop original loads on this build as it is (its author updated it, or the
            // game's range now covers it): the copy only keeps an older version running.
            // Only a copy made just so the mod loads (version range, version folders) is outgrown
            // by an original that loads: one that also rewrote require paths, item fields or
            // translations fixes what loading alone does not (a known issue of the index).
            let only_for_loading = changes.iter().all(|c| {
                c.contains("blocked build") || c.starts_with("Created the Build 42 layout") || c.starts_with("This mod only had files for build") || c.starts_with("Fixed an invalid version value") || c.starts_with("Nothing needed changing") || c.starts_with("require=")
            });
            let original_loads = only_for_loading
                && catalog.mods.iter().any(|o| o.id == m.id && o.source != ModSource::Local && matches!(o.loadability, Loadability::Loadable) && o.info.require_spaced.is_empty());
            // The author of the original renamed its id since the copy was made: no Workshop mod
            // has this id now, its item has another. The copy keeps the version from before.
            let renamed = (!catalog.mods.iter().any(|o| o.id == m.id && o.source != ModSource::Local))
                .then(|| catalog.known_workshop.get(&m.id))
                .flatten()
                .and_then(|item| catalog.mods.iter().find(|o| o.id != m.id && o.shadowed_by.is_none() && matches!(&o.source, ModSource::Workshop { workshop_id } if workshop_id == item)));
            if let Some(now) = renamed {
                let loads = matches!(now.loadability, Loadability::Loadable);
                let version = now.info.mod_version.clone().unwrap_or_default();
                let fixes = if loads {
                    vec![SuggestedFix::ReplaceInList { entry: m.id.clone(), mod_id: now.id.clone() }]
                } else {
                    vec![SuggestedFix::MakeCompatibleCopy { mod_id: now.id.clone() }]
                };
                list.push(Severity::Warning, "compatible_copy_renamed", Some(id),
                    format!("{} runs from a fixed copy the Studio made in Zomboid/mods of the version from before its author renamed it: the Workshop item now has {} ({}){}. Your games keep loading the old copy.",
                        describe(m), now.id, version, if loads { format!(", which loads on build {} as it is: use it", build) } else { ", which this build does not load as it is: make a fixed copy of it".to_string() }),
                    fixes);
                list.with(&[("mod", &name), ("renamed", &now.id), ("version", &version), ("build", build), ("variant", if loads { "loads" } else { "needs_copy" })]);
            } else if original_loads {
                list.push(Severity::Warning, "compatible_copy_unneeded", Some(id),
                    format!("{} runs from a fixed copy the Studio made in Zomboid/mods, but the Workshop original now loads on build {} as it is. The copy keeps the older files running and hides the author's updates: go back to the original.",
                        describe(m), build),
                    vec![SuggestedFix::RemoveCompatibleCopy { folder }]);
                let workshop_version = catalog.mods.iter().find(|o| o.id == m.id && o.source != ModSource::Local).and_then(|o| o.info.mod_version.clone()).unwrap_or_default();
                let copy_version = m.info.mod_version.clone().unwrap_or_default();
                list.with(&[("mod", &name), ("build", build), ("copy_version", &copy_version), ("workshop_version", &workshop_version)]);
            } else {
            list.push(Severity::Info, "compatible_copy", Some(id),
                format!("{} runs from a fixed copy the Studio made in Zomboid/mods ({}); the Workshop original is ignored meanwhile. It is used when the game is started from PZ Mod Studio; starting it from Steam needs the launch option -modfolders mods,workshop,steam. Nothing to do: once the author updates the mod for Build 42, \"Back to the original\" removes the copy.",
                    describe(m), changes.join(" ")),
                vec![SuggestedFix::RemoveCompatibleCopy { folder }]);
            list.with(&[("mod", &name), ("changes", &changes.join(" "))]);
            }
        }

        // A compatible copy shadows the Workshop original on purpose: its own row says so.
        for copy in catalog.mods.iter().filter(|c| !compat && c.id == m.id && c.shadowed_by.is_some()) {
            list.push(Severity::Info, "shadowed_copy", Some(id),
                format!("Another copy of {} at {} is ignored: the game uses the one at {}. Nothing to do.", m.id, copy.root_dir, m.root_dir), vec![]);
            list.with(&[("mod", &m.id), ("ignored", &copy.root_dir), ("used", &m.root_dir)]);
        }
    }

    if !updated_since_play.is_empty() {
        let shown: Vec<&str> = updated_since_play.iter().take(12).map(String::as_str).collect();
        let more = updated_since_play.len().saturating_sub(shown.len());
        list.push(Severity::Info, "updated_since_last_play", None,
            format!("{} active mods were updated since you last played: {}{}. If a save misbehaves, start with these.",
                updated_since_play.len(), shown.join(", "), if more > 0 { format!(" and {} more", more) } else { String::new() }),
            vec![]);
        list.with(&[("n", &updated_since_play.len().to_string()), ("mods", &shown.join(", ")), ("more", &if more > 0 { more.to_string() } else { String::new() }), ("andMoreKey", if more > 0 { "and_more" } else { "" })]);
    }

    let mut issues = list.0;
    issues.sort_by(|a, b| a.severity.cmp(&b.severity));
    let errors = issues.iter().filter(|i| i.severity == Severity::Error).count();
    let warnings = issues.iter().filter(|i| i.severity == Severity::Warning).count();
    HealthReport { game_version: catalog.game_version.clone(), install: None, community: None, active_count: active.len(), errors, warnings, issues, incomplete: Vec::new(), judged: None }
}

// ---------------------------------------------------------------------------------------------
// Load-order sort
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SortResult {
    /// The new order: every input entry exactly once.
    pub order: Vec<String>,
    /// Entries whose position changed.
    pub moved: Vec<String>,
    /// Entries caught in a require/loadModAfter/loadModBefore cycle (kept in their old order).
    pub cycle: Vec<String>,
    /// Why: each rule the old order broke, now kept. The rest moved only to make room.
    #[serde(default)]
    pub reasons: Vec<SortReason>,
}

/// One rule the old order broke: `mod_id` now loads after (or, with load_before, before) `other`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SortReason {
    pub mod_id: String,
    pub other: String,
    /// `require` (it needs the other), `load_after` / `load_before` (its mod.info asks),
    /// `rule` (the player's own rule), `index` (the Studio's mod index), `package` (a Studio
    /// package goes last, over what it merges).
    pub kind: String,
}

/// Studio merge packages go last so they override the mods they merge.
fn is_studio_package(id: &str) -> bool {
    crate::studio_mods::is_package(id)
}

/// Sorts `order` (the full list, enabled and disabled) so every mod comes after what it
/// requires and its loadModAfter mods, and before its loadModBefore mods, using the
/// mod.info data the game reads. Everything else keeps the order the game loads it in now: among
/// mods that are free to go next, the one the game loads earliest goes first. The game already
/// loads a requirement just before its first dependant, so a requirement placed later moves up
/// there (the dependant does not move down past unrelated mods), and a list the game already
/// loads in a valid order keeps its effective order. A rule counts as broken only when the order
/// the game loads breaks it.
pub fn sort_load_order(catalog: &ModCatalog, order: &[String]) -> SortResult {
    let ids: Vec<String> = order
        .iter()
        .map(|e| resolve_entry(catalog, e.trim()).map(|m| m.id.clone()).unwrap_or_else(|| e.trim().to_string()))
        .collect();
    // The Studio's profiler must load before every mod it measures; the packages go last.
    let (first, rest): (Vec<usize>, Vec<usize>) = (0..ids.len()).partition(|&i| ids[i] == crate::sandbox::profiler::PROFILER_ID);
    let (regular, packages): (Vec<usize>, Vec<usize>) = rest.into_iter().partition(|&i| !is_studio_package(&ids[i]));
    let index_of: HashMap<&str, usize> = regular.iter().rev().map(|&i| (ids[i].as_str(), i)).collect();

    // Each entry's place in the order the game loads the list: requirements first (where the
    // game lifts them), entries the game does not load where they stand.
    let game = game_load_order(catalog, order);
    let game_pos: HashMap<&str, usize> = game.iter().enumerate().map(|(p, id)| (id.as_str(), p)).collect();
    let mut prio = vec![usize::MAX; ids.len()];
    let mut next = 0usize;
    let mut cursor = 0usize;
    for &i in &regular {
        if prio[i] != usize::MAX {
            continue;
        }
        if index_of.get(ids[i].as_str()) == Some(&i) {
            if let Some(&gp) = game_pos.get(ids[i].as_str()) {
                // What the game loads up to this mod that no earlier entry placed: its requirements.
                for id in game.iter().take(gp + 1).skip(cursor) {
                    if let Some(&j) = index_of.get(id.as_str()) {
                        if prio[j] == usize::MAX {
                            prio[j] = next;
                            next += 1;
                        }
                    }
                }
                cursor = cursor.max(gp + 1);
            }
        }
        if prio[i] == usize::MAX {
            prio[i] = next;
            next += 1;
        }
    }

    let mut successors: Vec<Vec<usize>> = vec![Vec::new(); ids.len()];
    let mut in_degree = vec![0usize; ids.len()];
    let mut edges: HashSet<(usize, usize)> = HashSet::new();
    // The rules the old order breaks: (the mod whose rule, the other, kind).
    let mut broken: Vec<(usize, usize, &'static str)> = Vec::new();
    let mut add_edge = |before: usize, after: usize, owner: usize, kind: &'static str| {
        if before != after && edges.insert((before, after)) {
            successors[before].push(after);
            in_degree[after] += 1;
            if prio[before] > prio[after] {
                broken.push((owner, if owner == after { before } else { after }, kind));
            }
        }
    };
    for &i in &regular {
        if index_of.get(ids[i].as_str()) != Some(&i) {
            continue; // duplicate entry: only the first one carries constraints
        }
        let Some(m) = catalog.get(&ids[i]) else { continue };
        for dep in &m.info.require {
            if let Some(&d) = index_of.get(dep.as_str()) {
                add_edge(d, i, i, "require");
            }
        }
        for dep in &m.info.load_after {
            if let Some(&d) = index_of.get(dep.as_str()) {
                add_edge(d, i, i, "load_after");
            }
        }
        for later in &m.info.load_before {
            if let Some(&l) = index_of.get(later.as_str()) {
                add_edge(i, l, i, "load_before");
            }
        }
    }

    // A mod that has to come before another rises to where that one is (a requirement to its
    // first dependant, a loadModBefore mod to the mod it goes before), instead of the other
    // waiting and sliding down past mods that have nothing to do with either.
    let mut rise = prio.clone();
    let mut changed = true;
    while changed {
        changed = false;
        for &(b, a) in &edges {
            if rise[a] < rise[b] {
                rise[b] = rise[a];
                changed = true;
            }
        }
    }
    let key = |i: usize| (rise[i], prio[i], i);
    let mut ready: std::collections::BTreeSet<(usize, usize, usize)> = regular.iter().copied().filter(|&i| in_degree[i] == 0).map(key).collect();
    let mut placed = vec![false; ids.len()];
    let mut sorted: Vec<usize> = first;
    while let Some((_, _, i)) = ready.pop_first() {
        placed[i] = true;
        sorted.push(i);
        for &n in &successors[i] {
            in_degree[n] -= 1;
            if in_degree[n] == 0 {
                ready.insert(key(n));
            }
        }
    }
    let cycle: Vec<usize> = regular.iter().copied().filter(|&i| !placed[i]).collect();
    sorted.extend(&cycle);
    sorted.extend(&packages);

    let new_order: Vec<String> = sorted.iter().map(|&i| order[i].clone()).collect();
    let moved = sorted.iter().enumerate().filter(|(pos, &i)| *pos != i).map(|(_, &i)| order[i].clone()).collect();
    let in_cycle: HashSet<usize> = cycle.iter().copied().collect();
    let mut reasons: Vec<SortReason> = broken
        .into_iter()
        .filter(|(owner, other, _)| !in_cycle.contains(owner) && !in_cycle.contains(other))
        .map(|(owner, other, kind)| SortReason { mod_id: order[owner].clone(), other: order[other].clone(), kind: kind.to_string() })
        .collect();
    // A Studio package that was not already after every other mod.
    for &p in &packages {
        if let Some(&last_regular) = regular.iter().max() {
            if p < last_regular {
                reasons.push(SortReason { mod_id: order[p].clone(), other: order[last_regular].clone(), kind: "package".to_string() });
            }
        }
    }
    SortResult { order: new_order, moved, cycle: cycle.iter().map(|&i| order[i].clone()).collect(), reasons }
}

/// Auto-Sort as the app and the MCP tool run it: the mods' own rules plus the player's
/// (`PZModStudio_Rules.json`), the community's and the Studio's index rules, each kept as if the
/// mod had written `loadModAfter` itself; a reason from one of those says `rule` or `index`.
pub fn sort_load_order_with_rules(mut catalog: ModCatalog, user_zomboid_dir: &str, order: &[String]) -> SortResult {
    // What each mod's own mod.info asks, before the rules are added to it.
    let own: HashSet<(String, String)> = catalog
        .mods
        .iter()
        .flat_map(|m| m.info.load_after.iter().map(move |a| (m.id.clone(), a.trim().trim_start_matches('\\').to_string())))
        .map(|(id, a)| (id, catalog.resolve(&a).map(|x| x.id.clone()).unwrap_or(a)))
        .collect();
    // The player's own rules, as if each mod had written loadModAfter itself.
    let user = crate::rules::load_rules(user_zomboid_dir);
    crate::rules::apply_to_catalog(&mut catalog, &user);
    crate::rules::apply_to_catalog(&mut catalog, &crate::rules::community::current().as_user_rules());
    crate::rules::apply_to_catalog(&mut catalog, &crate::rules::index::current(user_zomboid_dir).as_user_rules());
    let mut result = sort_load_order(&catalog, order);
    // Said by whose rule it is: the mod's, the player's, or the Studio's index.
    let user_pairs: HashSet<(String, String)> = user.iter().map(|r| (r.mod_id.clone(), r.after.clone())).collect();
    for r in result.reasons.iter_mut().filter(|r| r.kind == "load_after") {
        let id = catalog.resolve(&r.mod_id).map(|m| m.id.clone()).unwrap_or_else(|| r.mod_id.clone());
        let other = catalog.resolve(&r.other).map(|m| m.id.clone()).unwrap_or_else(|| r.other.clone());
        let pair = (id, other);
        if !own.contains(&pair) {
            r.kind = if user_pairs.contains(&pair) { "rule" } else { "index" }.to_string();
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixture {
        root: PathBuf,
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.root);
        }
    }

    /// A fake Zomboid folder + Workshop folder under the temp dir.
    fn fixture(tag: &str) -> Fixture {
        let root = std::env::temp_dir().join(format!("pzms-catalog-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("Zomboid/mods")).unwrap();
        fs::create_dir_all(root.join("workshop")).unwrap();
        Fixture { root }
    }

    fn write_mod(dir: &Path, info: &str) {
        fs::create_dir_all(dir).unwrap();
        fs::write(dir.join("mod.info"), info).unwrap();
    }

    fn paths(f: &Fixture) -> (String, String) {
        (f.root.join("workshop").to_string_lossy().into(), f.root.join("Zomboid").to_string_lossy().into())
    }

    fn codes(report: &HealthReport) -> Vec<(String, String)> {
        report.issues.iter().map(|i| (i.code.clone(), i.mod_id.clone().unwrap_or_default())).collect()
    }

    #[test]
    fn doctor_rechecks_patches_and_resolves_declared_renames_only_on_new_loaders() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("version-alias");
        let mods = f.root.join("Zomboid/mods");
        fs::write(f.root.join("Zomboid/version.txt"), "42.23.0 build").unwrap();
        write_mod(&mods.join("New/42"), "id=New\nrenamedFromId=Old\nrenamedFromId= First ");
        write_mod(&mods.join("Spaced/42"), "id=Spaced\nrequire= Old");
        write_mod(&mods.join("Other/42"), "id=Other\nrequire=Old\nloadModAfter=First\nincompatible=Old");
        write_mod(&mods.join("Patch/42"), "id=Patch\nversionMin=42.23.1");
        let (w, z) = paths(&f);
        let cat = build_catalog_readonly(&w, &z, Some(42_023));
        assert_eq!(cat.game_version.as_deref(), Some("42.23"));
        assert_eq!(cat.game_patch, Some(0));
        assert_eq!(cat.resolve("Old").unwrap().id, "New");
        let info = &cat.get("Other").unwrap().info;
        assert_eq!(info.require, ["New"]);
        assert_eq!(info.load_after, ["New"]);
        assert_eq!(info.incompatible, ["New"]);
        assert_eq!(game_load_order(&cat, &["Other".into(), "Old".into()]), ["New", "Other"]);
        assert!(game_load_order(&cat, &["Spaced".into()]).is_empty());
        let report = health_report(&cat, &["Patch".into()]);
        let issue = report.issues.iter().find(|i| i.code == "outside_version_range").unwrap();
        assert!(issue.message.contains("42.23.1") && issue.message.contains("42.23.0"));
        let old = build_catalog_readonly(&w, &z, Some(42_022));
        assert!(old.resolve("Old").is_none());
        assert_eq!(old.get("Other").unwrap().info.require, ["Old"]);
        write_mod(&mods.join("Old/42"), "id=Old");
        let both = build_catalog_readonly(&w, &z, Some(42_023));
        assert_eq!(both.resolve("Old").unwrap().id, "Old");
        assert_eq!(both.get("Other").unwrap().info.require, ["Old"]);
    }

    #[test]
    fn catalog_reuses_one_folder_listing_without_changing_selection() {
        let f = fixture("one-listing");
        let root = f.root.join("Zomboid/mods/Many");
        for folder in ["", "42", "42.20.4", "42.20.8", "42.30", "common"] {
            write_mod(&root.join(folder), "name=Many\nid=Many");
        }
        fs::create_dir_all(root.join("42.25")).unwrap();
        fs::write(root.join("42.24"), "").unwrap();
        let (names, dirs) = version_entries(&root);
        assert_eq!(dirs, ["42", "42.20.4", "42.20.8", "42.25", "42.30"]);
        assert!(names.as_ref().unwrap().iter().any(|n| n == "42.24"));
        for game in [None, Some(41_078), Some(42_000), Some(42_020), Some(42_024), Some(42_025), Some(42_030)] {
            assert_eq!(
                select_mod_info_from_entries(&root, game, names.as_deref()),
                crate::load_order::mod_info::select_mod_info_for_build(&root, game)
            );
        }
        assert_eq!(select_mod_info_from_entries(&root, Some(42_024), names.as_deref()), Some(root.join("common/mod.info")));
        fs::remove_file(root.join("common/mod.info")).unwrap();
        assert_eq!(select_mod_info_from_entries(&root, Some(42_025), names.as_deref()), None);
        let (w, z) = paths(&f);
        let first = build_catalog(&w, &z, Some(42_025));
        assert!(matches!(first.get("Many").unwrap().loadability, Loadability::NoFolderForBuild { .. }));
        write_mod(&root.join("42.25.1"), "name=Updated\nid=Many");
        write_mod(&root.join("42.25"), "name=Updated\nid=Many");
        let updated = build_catalog(&w, &z, Some(42_025));
        assert_eq!(updated.get("Many").unwrap().name, "Updated");
        assert_eq!(updated.get("Many").unwrap().loadability, Loadability::Loadable);
    }

    #[cfg(unix)]
    #[test]
    fn catalog_listing_follows_directory_links_only_when_resolvable() {
        let f = fixture("catalog-links");
        let mods = f.root.join("Zomboid/mods");
        let target = f.root.join("external");
        write_mod(&target.join("release"), "name=Linked\nid=Linked");
        std::os::unix::fs::symlink(target.join("release"), target.join("42")).unwrap();
        std::os::unix::fs::symlink(&target, mods.join("Live")).unwrap();
        std::os::unix::fs::symlink(f.root.join("missing"), mods.join("Gone")).unwrap();
        assert_eq!(child_dirs(&mods), [mods.join("Live")]);
        assert_eq!(version_entries(&mods.join("Live")).1, ["42"]);
    }

    #[test]
    fn catalog_follows_game_search_order_and_version_folders() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("order");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("111/mods/Lib/42"), "id=Lib\nname=Library\n");
        write_mod(&ws.join("111/mods/Lib/42.30"), "id=Lib\nname=Too new\n");
        write_mod(&ws.join("222/mods/OldMod"), "id=OldMod\nname=B41 only\n");
        write_mod(&f.root.join("Zomboid/mods/Lib/42"), "id=Lib\nname=Local copy\n");
        let (w, z) = paths(&f);

        let cat = build_catalog(&w, &z, Some(42_021));
        assert_eq!(cat.game_version.as_deref(), Some("42.21"));
        let lib = cat.get("Lib").unwrap();
        assert_eq!(lib.name, "Library", "42.30 is newer than the build; Workshop copy wins over local");
        assert_eq!(lib.source, ModSource::Workshop { workshop_id: "111".into() });
        assert!(cat.mods.iter().any(|m| m.id == "Lib" && m.source == ModSource::Local && m.shadowed_by.is_some()));
        assert!(matches!(cat.get("OldMod").unwrap().loadability, Loadability::NoFolderForBuild { .. }));
        // Build 41 reads only the root.
        let b41 = build_catalog(&w, &z, Some(41_078));
        assert_eq!(b41.get("OldMod").unwrap().loadability, Loadability::Loadable);
    }

    #[test]
    fn health_for_a_given_build_judges_that_build() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("forbuild");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/NewLib/42.23"), "id=NewLib\n");
        write_mod(&ws.join("2/mods/UsesNew/42"), "id=UsesNew\nrequire=NewLib\n");
        let (w, z) = paths(&f);
        let studio = crate::vfs::StudioPaths {
            pz_install_dir: f.root.join("game").to_string_lossy().into(),
            workshop_dir: w,
            user_zomboid_dir: z,
            mod_list_ini_path: String::new(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let active: Vec<String> = vec!["NewLib".into(), "UsesNew".into()];
        let blocked = |build: u32| {
            let h = mod_health_for_build(&studio, &active, true, Some(build));
            h.report.issues.iter().any(|i| i.code == "dependency_unavailable" && i.mod_id.as_deref() == Some("UsesNew"))
        };
        assert!(blocked(42_022), "NewLib has no folder for 42.22");
        assert!(!blocked(42_023), "the newer build loads it");
        assert!(blocked(42_022), "the cache of one build is not the other's");
    }

    #[test]
    fn health_report_finds_what_the_game_would_trip_on() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("health");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Lib/42"), "id=Lib\n");
        write_mod(&ws.join("2/mods/UsesLib/42"), "id=UsesLib\nrequire=\\Lib\nloadModAfter=Lib\n");
        write_mod(&ws.join("3/mods/NeedsMissing/42"), "id=NeedsMissing\nrequire=\\Ghost,\\lib\n");
        write_mod(&ws.join("4/mods/Old/"), "id=Old\n");
        write_mod(&ws.join("5/mods/NeedsOld/42"), "id=NeedsOld\nrequire=Old\n");
        write_mod(&ws.join("6/mods/A/42"), "id=A\nincompatible=\\B\n");
        write_mod(&ws.join("7/mods/B/42"), "id=B\n");
        write_mod(&ws.join("8/mods/Ranged/42"), "id=Ranged\nversionMax=42.15\n");
        write_mod(&ws.join("9/mods/Broken/42"), "id=Broken\nversionMin=42\n");
        write_mod(&ws.join("10/mods/Late/42"), "id=Late\nloadModAfter=B\n");
        write_mod(&ws.join("11/mods/Slashy/42"), "id=11/slashy\n");
        write_mod(&ws.join("12/mods/Radio/42"), "id=RadioLocal\nname=Radio [TEST]\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));

        let active: Vec<String> = ["UsesLib", "Lib", "NeedsMissing", "Old", "NeedsOld", "A", "Late", "B", "Ranged", "Broken", "Gone", "a", "A", "Radio"]
            .iter().map(|s| s.to_string()).collect();
        let report = health_report(&cat, &active);
        let got = codes(&report);
        let has = |code: &str, id: &str| got.contains(&(code.to_string(), id.to_string()));

        assert!(!has("dependency_after", "UsesLib"), "the game loads Lib first by itself");
        assert!(!has("load_after_order", "UsesLib"), "...so its loadModAfter=Lib holds too");
        assert!(has("missing_dependency", "NeedsMissing"), "Ghost and lowercase lib are not installed");
        assert!(has("not_for_build", "Old"));
        assert!(has("dependency_unavailable", "NeedsOld"));
        assert!(has("incompatible", "A"));
        assert!(!report.issues.iter().any(|i| i.code == "two_mod_managers"), "no manager here");
        assert!(has("load_after_order", "Late"));
        assert!(has("outside_version_range", "Ranged"));
        assert!(has("invalid_mod_info", "Broken"));
        assert!(has("missing_mod", "Gone"));
        let radio = report.issues.iter().find(|i| i.code == "missing_mod" && i.mod_id.as_deref() == Some("Radio")).unwrap();
        assert_eq!(radio.fixes[0], SuggestedFix::ReplaceInList { entry: "Radio".into(), mod_id: "RadioLocal".into() }, "the folder named like the old id now holds the new one");
        assert!(has("missing_mod", "a"), "ids are case-sensitive");
        assert!(has("duplicate_entry", "A"));
        assert_eq!(report.issues.iter().filter(|i| i.code == "incompatible").count(), 1);
        let related = |code: &str, id: &str| {
            report.issues.iter().find(|i| i.code == code && i.mod_id.as_deref() == Some(id)).unwrap().related.clone()
        };
        assert_eq!(related("dependency_unavailable", "NeedsOld"), vec!["Old"]);
        assert_eq!(related("incompatible", "A"), vec!["B"]);
        assert_eq!(related("load_after_order", "Late"), vec!["B"]);
        assert!(report.issues.windows(2).all(|w| w[0].severity <= w[1].severity), "errors first");

        // A clean list has no issues.
        let clean = health_report(&cat, &["Lib".to_string(), "UsesLib".to_string()]);
        assert!(clean.issues.is_empty(), "{:?}", clean.issues);
        // Workshop-qualified entries resolve to that item.
        let qualified = health_report(&cat, &["1/Lib".to_string()]);
        assert!(qualified.issues.is_empty(), "{:?}", qualified.issues);
        // ...and an id that itself contains a slash (real mod 2858201402) is matched exactly.
        let slashy = health_report(&cat, &["11/slashy".to_string()]);
        assert!(slashy.issues.is_empty(), "{:?}", slashy.issues);
    }

    #[test]
    fn an_id_changed_back_is_found_through_the_item_it_was_seen_in() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("renamed-back");
        let ws = f.root.join("workshop");
        let (w, z) = paths(&f);
        write_mod(&ws.join("20/mods/Voices/42"), "id=VoicesLocal
name=Voices
");
        build_catalog(&w, &z, Some(42_021));
        // The next update puts the old id back: the folder is not named like the id in the list.
        write_mod(&ws.join("20/mods/Voices/42"), "id=Voices
name=Voices
");
        let cat = build_catalog(&w, &z, Some(42_021));
        let report = health_report(&cat, &["VoicesLocal".to_string()]);
        let issue = report.issues.iter().find(|i| i.code == "missing_mod").unwrap();
        assert_eq!(issue.fixes[0], SuggestedFix::ReplaceInList { entry: "VoicesLocal".into(), mod_id: "Voices".into() });
        // Already in the list: the old entry is only a leftover, nothing to swap in.
        let report = health_report(&cat, &["VoicesLocal".to_string(), "Voices".to_string()]);
        let issue = report.issues.iter().find(|i| i.code == "missing_mod").unwrap();
        assert_eq!(issue.fixes[0], SuggestedFix::RemoveFromList { entry: "VoicesLocal".into() });
        // Gone before it was ever noted: the one Workshop id that starts it is only a hint.
        let mut fresh = cat.clone();
        fresh.known_workshop.clear();
        let report = health_report(&fresh, &["VoicesLocal".to_string()]);
        let issue = report.issues.iter().find(|i| i.code == "missing_mod").unwrap();
        assert_eq!(issue.fixes[0], SuggestedFix::RemoveFromList { entry: "VoicesLocal".into() });
        assert_eq!(issue.params.get("near").map(String::as_str), Some("Voices"));
    }

    #[test]
    fn only_known_window_settings_are_informational() {
        let f = fixture("imgui_layout");
        std::fs::create_dir_all(&f.root).unwrap();
        let path = f.root.join("imgui.ini");
        let mut g = crate::integrity::PlaceChanges { total: 1, changed: vec!["imgui.ini".into()], ..Default::default() };
        std::fs::write(&path, "[Window][ZombieBuddy Java Mod Approval]\nPos=-1,2\nSize=40,50").unwrap();
        assert!(crate::integrity::approval_layout(&f.root, &g));
        g.total = 2;
        assert!(!crate::integrity::approval_layout(&f.root, &g));
        g.total = 1;
        std::fs::write(&path, "[Window][ZombieBuddy Java Mod Approval]\nunknown=value").unwrap();
        assert!(!crate::integrity::approval_layout(&f.root, &g));
    }

    #[test]
    fn removed_package_source_needs_a_retest() {
        if let Ok(log) = std::env::var("PZMS_FLOOD_LOG") {
            let lines = crate::sandbox::lossy_lines(std::io::BufReader::new(std::fs::File::open(log).unwrap()));
            let stats = crate::sandbox::error_stats_per_mod(lines);
            let old = stats.iter().find(|s| s.mod_name.contains("VIO031")).unwrap();
            assert!(removed_flood_sources(&std::env::var("PZMS_FLOOD_ROOT").unwrap(), old), "{:?}", (old.exceptions, old.sourced_blocks, &old.source_files));
        }
        let f = fixture("removed_flood");
        std::fs::create_dir_all(&f.root).unwrap();
        let root = f.root.to_str().unwrap();
        std::fs::write(f.root.join("patch_metadata.json"), "{}").unwrap();
        let mut stat = crate::sandbox::ModErrorStat { sourced_blocks: 1, exceptions: 1, source_files: vec!["Panel.lua".into()], ..Default::default() };
        assert!(removed_flood_sources(root, &stat));
        stat.exceptions += 1;
        assert!(!removed_flood_sources(root, &stat));
        stat.sourced_blocks += 1;
        stat.source_files.push("Other.lua".into());
        std::fs::write(f.root.join("other.lua"), "").unwrap();
        assert!(!removed_flood_sources(root, &stat));
    }

    #[test]
    fn a_mod_that_fills_the_console_is_reported() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("flood");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Noisy/42"), "id=Noisy
name=Noisy Keys
");
        write_mod(&ws.join("2/mods/Quiet/42"), "id=Quiet
");
        write_mod(&ws.join("3/mods/OffNoisy/42"), "id=OffNoisy
name=Off Noisy
");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let stat = |name: &str, lines: usize| crate::sandbox::ModErrorStat { mod_name: name.into(), exceptions: lines / 4, lines, ..Default::default() };
        let stats = vec![stat("Noisy Keys", 2970), stat("Quiet", 407), stat("Off Noisy", 1200)];
        let mut report = health_report(&cat, &["Noisy".to_string(), "Quiet".to_string()]);
        add_console_flood_issues(&mut report, &cat, &["Noisy".to_string(), "Quiet".to_string()], &stats);
        let floods: Vec<&HealthIssue> = report.issues.iter().filter(|i| i.code == "floods_console").collect();
        assert_eq!(floods.len(), 1, "only a mod that is on, and only past the threshold");
        assert_eq!(floods[0].mod_id.as_deref(), Some("Noisy"));
        assert_eq!(floods[0].params["lines"], "2970");
        assert_eq!(floods[0].params["share"], "64");
        assert!(matches!(floods[0].fixes[0], SuggestedFix::DisableMod { .. }));
    }

    #[test]
    fn calls_the_build_does_not_have_are_one_row_per_mod_saying_what_is_known() {
        let _home = crate::zomboid_folder::empty_test_home();
        use crate::api_lint::{ApiFinding, ModApiReport};
        let f = fixture("api");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Remote/42"), "id=Remote\nname=TV Remote\n");
        write_mod(&ws.join("2/mods/Quiet/42"), "id=Quiet\n");
        write_mod(&ws.join("3/mods/Jar/42"), "id=Jar\nname=With Java\n");
        write_mod(&f.root.join("Zomboid/mods/Z_PZModStudio_Bridge/42"), "id=Z_PZModStudio_Bridge\nname=PZ Mod Studio Live Bridge\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let finding = |kind: &str, name: &str, file: &str, line: u32| ApiFinding { kind: kind.into(), name: name.into(), file: file.into(), line, suggestion: None };
        let report_of = |id: &str, findings: Vec<ApiFinding>, has_java: bool| ModApiReport { mod_id: id.into(), files_checked: 1, calls_checked: 9, findings, storage: Vec::new(), has_java, api_key: String::new() };
        let reports = vec![
            report_of(
                "Remote",
                vec![
                    finding("method", "Is", "42/media/lua/server/RemoteSpawn.lua", 353),
                    finding("method", "Is", "42/media/lua/server/Other.lua", 9),
                    finding("global", "getFoo", "42/media/lua/server/Other.lua", 12),
                ],
                false,
            ),
            report_of("Quiet", vec![], false),
            report_of("Jar", vec![finding("event", "OnGone", "42/media/lua/client/J.lua", 3)], true),
            report_of("Z_PZModStudio_Bridge", vec![finding("method", "setLy", "42/media/lua/client/B.lua", 1)], false),
        ];
        let active: Vec<String> = ["Remote", "Quiet", "Jar", "Z_PZModStudio_Bridge"].iter().map(|s| s.to_string()).collect();
        let rows = |stats: &[crate::sandbox::ModErrorStat]| {
            let mut report = health_report(&cat, &active);
            add_api_issues(&mut report, &cat, &reports, stats);
            report.issues.into_iter().filter(|i| i.code == "api_missing").collect::<Vec<_>>()
        };

        let quiet = rows(&[]);
        assert_eq!(quiet.iter().map(|i| i.mod_id.as_deref().unwrap()).collect::<Vec<_>>(), vec!["Remote", "Jar"], "one row per mod with a finding; the Studio's own mod is not the player's to mend");
        let remote = &quiet[0];
        assert_eq!(remote.params["names"], ":Is(, getFoo(", "each name once");
        assert_eq!((remote.params["count"].as_str(), remote.params["variant"].as_str()), ("2", ""));
        assert_eq!((remote.params["file"].as_str(), remote.params["line"].as_str()), ("42/media/lua/server/RemoteSpawn.lua", "353"));
        assert_eq!((remote.params["more"].as_str(), remote.params["moreKey"].as_str()), ("2", "and_more_places"));
        assert!(remote.message.contains("by name") && remote.message.contains("If that code runs"), "{}", remote.message);
        assert!(!remote.message.contains("broken"));
        assert!(remote.fixes.is_empty(), "nothing to press: the mend is in the mod's file");
        // By name alone it is worth knowing, not a thing to do.
        assert_eq!((remote.severity, remote.state), (Severity::Info, IssueState::Info));
        let jar = &quiet[1];
        assert_eq!((jar.params["names"].as_str(), jar.params["variant"].as_str(), jar.params["tailKey"].as_str()), ("Events.OnGone", "one", "api_tail_java"));
        assert!(jar.message.contains("ships Java"), "{}", jar.message);

        // With errors from the mod in the last session's log, it is worth doing; a mod whose Java
        // may define the name stays worth knowing.
        let stat = |name: &str, sample: &str| crate::sandbox::ModErrorStat { mod_name: name.into(), exceptions: 20, lines: 80, samples: vec![sample.into()], ..Default::default() };
        let at_it = "Lua((MOD:TV Remote)).spawn(RemoteSpawn.lua:353)";
        let loud = rows(&[stat("TV Remote", at_it), stat("With Java", at_it)]);
        assert_eq!((loud[0].severity, loud[0].state), (Severity::Warning, IssueState::Info), "no action to take: never Your call");
        assert_eq!((loud[0].params["exceptions"].as_str(), loud[0].params["tailKey"].as_str()), ("20", "api_tail_errors"));
        assert_eq!(loud[1].state, IssueState::Info);
        // Errors elsewhere in the mod do not back a by-name finding.
        let other = rows(&[stat("TV Remote", "ERROR: General f:0> Lua((MOD:TV Remote)).tick> Exception thrown attempted index: x of non-table: null")]);
        assert_eq!((other[0].severity, other[0].params["tailKey"].as_str()), (Severity::Info, "api_tail_other"));
        // "tried to call nil in getFoo" names the function the nil call was made inside, not a
        // missing getFoo: it does not back the row by itself...
        let inside = rows(&[stat("TV Remote", "java.lang.RuntimeException: Object tried to call nil in getFoo at KahluaUtil.fail(KahluaUtil.java:100).")]);
        assert_eq!((inside[0].severity, inside[0].params["tailKey"].as_str()), (Severity::Info, "api_tail_other"));
        // ...the place of a finding does.
        let placed = rows(&[crate::sandbox::ModErrorStat {
            mod_name: "TV Remote".into(),
            exceptions: 20,
            lines: 80,
            samples: vec!["java.lang.RuntimeException: Object tried to call nil in getFoo".into(), "Lua((MOD:TV Remote)).tick(Other.lua:12)".into()],
            ..Default::default()
        }]);
        assert_eq!(placed[0].severity, Severity::Warning);
        assert_eq!(without_call_site("Object tried to call nil in getFoo at X(Other.lua:12), getFoo"), "Object tried to call nil in  at X(Other.lua:12), getFoo");
    }

    #[cfg(windows)]
    #[test]
    fn a_mod_linked_in_from_elsewhere_is_the_players_own() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("own");
        let repo = f.root.join("repo").join("Mine");
        write_mod(&repo.join("42"), "id=Mine\nname=My Mod\n");
        write_mod(&f.root.join("Zomboid/mods/Plain/42"), "id=Plain\nname=Plain Mod\n");
        let link = f.root.join("Zomboid").join("mods").join("Mine");
        let ok = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(&link).arg(&repo).output().map(|o| o.status.success()).unwrap_or(false);
        assert!(ok, "mklink /J failed");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        assert!(cat.get("Mine").unwrap().in_development);
        assert!(!cat.get("Plain").unwrap().in_development);

        // Every issue about it says it is theirs; the others do not.
        let active = vec!["Mine".to_string(), "Plain".to_string()];
        let stat = |name: &str| crate::sandbox::ModErrorStat { mod_name: name.into(), exceptions: 500, lines: 2000, ..Default::default() };
        let mut report = health_report(&cat, &active);
        add_console_flood_issues(&mut report, &cat, &active, &[stat("My Mod"), stat("Plain Mod")]);
        mark_own_mods(&mut report, &cat);
        let own_of = |id: &str| report.issues.iter().find(|i| i.code == "floods_console" && i.mod_id.as_deref() == Some(id)).map(|i| i.own_mod);
        assert_eq!((own_of("Mine"), own_of("Plain")), (Some(true), Some(false)));
        let json = serde_json::to_value(report.issues.iter().find(|i| i.mod_id.as_deref() == Some("Mine")).unwrap()).unwrap();
        assert_eq!(json["own_mod"], true);

        // And the Monitor's cards know it by the name the game writes.
        let own = crate::sandbox::own_mods_of(&cat);
        assert_eq!(own.iter().map(|m| (m.name.as_str(), m.id.as_str())).collect::<Vec<_>>(), vec![("My Mod", "Mine")]);
        assert_eq!(own[0].root, std::fs::canonicalize(&repo).unwrap(), "the folder the link leads to");
        let _ = std::fs::remove_dir(&link);
    }

    /// ZomboidFileSystem.getAllModFoldersAux lists a folder only with a mod.info in common/ or the
    /// build's folder: an old B41-only copy found first does not take the id from the B42 one.
    #[test]
    fn a_copy_the_game_does_not_list_does_not_take_the_id() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("unlisted_copy");
        write_mod(&f.root.join("workshop/1/mods/Foo"), "id=Foo\nname=Old Foo\n");
        write_mod(&f.root.join("workshop/2/mods/Foo/42"), "id=Foo\nname=Foo\n");
        write_mod(&f.root.join("workshop/3/mods/Bar/42"), "id=Bar\nname=First Bar\n");
        write_mod(&f.root.join("workshop/4/mods/Bar/42"), "id=Bar\nname=Bar\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let foo = cat.get("Foo").expect("Foo");
        assert_eq!((foo.name.as_str(), foo.loadability.clone()), ("Foo", Loadability::Loadable));
        assert!(cat.mods.iter().any(|m| m.name == "Old Foo" && m.shadowed_by.is_some()));
        assert_eq!(cat.get("Bar").map(|m| m.name.as_str()), Some("First Bar"), "of two listed copies the first wins");
        let report = health_report(&cat, &["Foo".to_string()]);
        assert!(!report.issues.iter().any(|i| i.code == "not_for_build"), "{:?}", report.issues);
    }

    /// An edit deep in a local mod's build folder changes its stamp.
    #[test]
    fn a_local_mod_s_stamp_sees_an_edit_in_its_build_folder() {
        let f = fixture("local_stamp");
        let root = f.root.join("Zomboid/mods/Dev");
        write_mod(&root.join("42"), "id=Dev\n");
        let file = root.join("42/media/lua/client/Deep/Main.lua");
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(&file, "-- one").unwrap();
        let info = root.join("42/mod.info").to_string_lossy().to_string();
        let before = local_mod_stamp(&root, Some(&info), Some(42_021));
        let later = std::time::SystemTime::now() + std::time::Duration::from_secs(10_000);
        fs::File::options().write(true).open(&file).unwrap().set_modified(later).unwrap();
        let after = local_mod_stamp(&root, Some(&info), Some(42_021));
        assert!(after > before + 9_000, "{} -> {}", before, after);
    }

    /// A mod made for a newer build is told as such, with no compatible copy (lowering its
    /// versionMin would only hide that); one past its versionMax keeps the copy.
    #[test]
    fn a_mod_for_a_newer_build_says_update_the_game() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("newer_build");
        write_mod(&f.root.join("workshop/1/mods/Future/42"), "id=Future\nversionMin=42.23\n");
        write_mod(&f.root.join("workshop/2/mods/Past/42"), "id=Past\nversionMax=42.15\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_022));
        let report = health_report(&cat, &["Future".to_string(), "Past".to_string()]);
        let of = |id: &str| report.issues.iter().find(|i| i.code == "outside_version_range" && i.mod_id.as_deref() == Some(id)).unwrap().clone();
        let future = of("Future");
        assert_eq!(future.params.get("variant").map(String::as_str), Some("newer"));
        assert!(future.message.contains("needs game version 42.23 or newer"), "{}", future.message);
        assert_eq!(future.fixes, vec![SuggestedFix::DisableMod { mod_id: "Future".into() }]);
        let past = of("Past");
        assert!(past.fixes.iter().any(|f| matches!(f, SuggestedFix::MakeCompatibleCopy { .. })), "{:?}", past.fixes);
    }

    #[test]
    fn order_rules_follow_the_order_the_game_loads_in() {
        let _home = crate::zomboid_folder::empty_test_home();
        // ZomboidFileSystem.loadMods: each mod after what it requires (loaded first even when it
        // is further down the list, or off), and a mod it cannot load left out.
        let f = fixture("game_order");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Lib/42"), "id=Lib\n");
        write_mod(&ws.join("2/mods/Addon/42"), "id=Addon\nrequire=\\Lib,\\Core\n");
        write_mod(&ws.join("3/mods/Core/42"), "id=Core\nrequire=\\Lib\n");
        write_mod(&ws.join("4/mods/Old/42"), "id=Old\nversionMax=42.15\nincompatible=\\Addon\n");
        write_mod(&ws.join("5/mods/Patch/42"), "id=Patch\nloadModAfter=Core\n");
        write_mod(&ws.join("6/mods/NeedsOld/42"), "id=NeedsOld\nrequire=\\Old\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let list = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();

        // Core is off: the game loads it anyway, after Lib and before Addon; Old and NeedsOld not at all.
        let active = list(&["Patch", "Addon", "Old", "NeedsOld", "Lib"]);
        assert_eq!(game_load_order(&cat, &active), list(&["Patch", "Lib", "Core", "Addon"]));

        let report = health_report(&cat, &active);
        let got = codes(&report);
        let has = |code: &str, id: &str| got.contains(&(code.to_string(), id.to_string()));
        assert!(!report.issues.iter().any(|i| i.code == "dependency_after"), "Lib after Addon is fine: the game loads it first");
        assert!(has("dependency_not_enabled", "Addon"), "Core is off");
        let off = report.issues.iter().find(|i| i.code == "dependency_not_enabled").unwrap();
        assert_eq!(off.state, IssueState::Recommended, "the game loads it anyway: a tidy-up, not a break");
        assert_eq!(off.fixes, vec![SuggestedFix::EnableMod { mod_id: "Core".into() }]);
        assert!(has("load_after_order", "Patch"), "Core, loaded only as a requirement, still loads after Patch");
        assert!(!has("incompatible", "Old"), "Old does not load on this build: it clashes with nothing");
        assert!(has("outside_version_range", "Old"));
        assert!(has("dependency_unavailable", "NeedsOld"));

        // Patch moved after Addon: Core now loads before it.
        let report = health_report(&cat, &list(&["Addon", "Patch", "Lib"]));
        assert!(!report.issues.iter().any(|i| i.code == "load_after_order"), "{:?}", report.issues);
    }

    /// The fix moves the entry that brings each mod in: [X (requires A), B, A (loadModAfter=B)]
    /// loads A, X, B; moving B before A in the list changes nothing, B before X mends it. The
    /// player's own rules are checked on the same order.
    #[test]
    fn an_order_fix_moves_the_entry_that_brings_the_mod_in() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("order_fix_puller");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/X/42"), "id=X\nrequire=\\A\n");
        write_mod(&ws.join("2/mods/B/42"), "id=B\n");
        write_mod(&ws.join("3/mods/A/42"), "id=A\nloadModAfter=B\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let list = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let active = list(&["X", "B", "A"]);
        assert_eq!(game_load_order(&cat, &active), list(&["A", "X", "B"]));
        let report = health_report(&cat, &active);
        let issue = report.issues.iter().find(|i| i.code == "load_after_order").expect("A loads before B");
        assert_eq!(issue.fixes, vec![SuggestedFix::MoveBefore { mod_id: "B".into(), before: "X".into() }]);
        let mended = list(&["B", "X", "A"]);
        assert!(!health_report(&cat, &mended).issues.iter().any(|i| i.code == "load_after_order"));
        // A rule of the player's, "A after B", is broken in the game's order though the list has A after B.
        let mut r = health_report(&cat, &active);
        add_user_rule_issues(&mut r, &cat, &active, &[crate::rules::UserRule { mod_id: "A".into(), after: "B".into(), note: None }]);
        let rule = r.issues.iter().find(|i| i.code == "user_rule_order").expect("broken in the game's order");
        assert_eq!(rule.fixes, vec![SuggestedFix::MoveBefore { mod_id: "B".into(), before: "X".into() }]);
    }

    #[test]
    fn a_required_id_with_a_space_leaves_the_mod_out_of_the_game() {
        let _home = crate::zomboid_folder::empty_test_home();
        // ZomboidFileSystem.loadModAndRequired looks " Core" up untrimmed: no such mod, so Spaced
        // is left out (Lib, loaded before the failing entry, stays), and so is what requires it.
        let f = fixture("spaced_require");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Lib/42"), "id=Lib\n");
        write_mod(&ws.join("2/mods/Core/42"), "id=Core\n");
        write_mod(&ws.join("3/mods/Spaced/42"), "id=Spaced\nrequire=\\Lib, \\Core\n");
        write_mod(&ws.join("4/mods/OnTop/42"), "id=OnTop\nrequire=\\Spaced\n");
        write_mod(&ws.join("5/mods/Tidy/42"), "id=Tidy\nrequire=\\Lib,\\Core,\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let list = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();

        let active = list(&["Spaced", "OnTop", "Tidy", "Core"]);
        assert_eq!(game_load_order(&cat, &active), list(&["Lib", "Core", "Tidy"]));

        let report = health_report(&cat, &active);
        let spaced: Vec<&HealthIssue> = report.issues.iter().filter(|i| i.code == "require_spaced").collect();
        assert_eq!(spaced.len(), 1, "{:?}", report.issues);
        assert_eq!(spaced[0].mod_id.as_deref(), Some("Spaced"));
        assert_eq!(spaced[0].state, IssueState::Act);
        assert!(spaced[0].message.contains("\" Core\""), "{}", spaced[0].message);
        assert_eq!(spaced[0].fixes[0], SuggestedFix::MakeCompatibleCopy { mod_id: "Spaced".into() });
        assert_eq!(spaced[0].params.get("variant").map(String::as_str), Some("copy"));
        let on_top = report.issues.iter().find(|i| i.code == "dependency_unavailable" && i.mod_id.as_deref() == Some("OnTop")).expect("OnTop needs Spaced");
        assert_eq!(on_top.params.get("variant").map(String::as_str), Some("spaced_require"));
        assert!(!report.issues.iter().any(|i| i.mod_id.as_deref() == Some("Tidy") && i.state == IssueState::Act), "a trailing comma is fine");
    }

    #[test]
    fn an_empty_required_entry_is_told_as_an_extra_comma() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("empty_require");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Lib/42"), "id=Lib\n");
        write_mod(&ws.join("2/mods/Gap/42"), "id=Gap\nrequire=\\Lib,,\\Lib\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let report = health_report(&cat, &["Gap".to_string()]);
        let gap = report.issues.iter().find(|i| i.code == "require_spaced").expect("Gap does not load");
        assert_eq!(gap.params.get("variant").map(String::as_str), Some("empty_copy"));
        assert!(gap.message.contains("empty entry") && !gap.message.contains("space"), "{}", gap.message);
    }

    #[test]
    fn requirements_in_a_circle_stop_the_game_loading_mods() {
        let _home = crate::zomboid_folder::empty_test_home();
        // ZomboidFileSystem.loadModAndRequired recurses into a requirement before adding the mod
        // and has no seen list: A -> B -> A (or A -> A) overflows the stack at "Loading Mods".
        let f = fixture("require_cycle");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/A/42"), "id=A\nrequire=\\B\n");
        write_mod(&ws.join("2/mods/B/42"), "id=B\nrequire=\\A\n");
        write_mod(&ws.join("3/mods/Self/42"), "id=Self\nrequire=\\Self\n");
        write_mod(&ws.join("4/mods/Top/42"), "id=Top\nrequire=\\A\n");
        write_mod(&ws.join("5/mods/Fine/42"), "id=Fine\nrequire=\\Lib\n");
        write_mod(&ws.join("6/mods/Lib/42"), "id=Lib\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        assert_eq!(require_cycle(&cat, "A"), Some(vec!["A".to_string(), "B".to_string(), "A".to_string()]));
        assert_eq!(require_cycle(&cat, "Fine"), None);

        let active: Vec<String> = ["A", "Self", "Top", "Fine"].iter().map(|s| s.to_string()).collect();
        let report = health_report(&cat, &active);
        let cycle = |id: &str| report.issues.iter().find(|i| i.code == "require_cycle" && i.mod_id.as_deref() == Some(id));
        let a = cycle("A").expect("A is in the circle");
        assert_eq!(a.params.get("variant").map(String::as_str), Some("member"));
        assert_eq!(a.params.get("chain").map(String::as_str), Some("A -> B -> A"));
        assert_eq!(a.state, IssueState::Act);
        assert_eq!(a.fixes, vec![SuggestedFix::DisableMod { mod_id: "A".into() }]);
        assert_eq!(cycle("Self").and_then(|i| i.params.get("variant")).map(String::as_str), Some("self"));
        assert_eq!(cycle("Top").and_then(|i| i.params.get("variant")).map(String::as_str), Some("reaches"));
        assert!(cycle("Fine").is_none());
    }

    /// Every finding code the app shows (a label in the locales) or the backend pushes
    /// (`push(Severity::X, "code"`, `issue(Severity::X, "code"`) has its place in the class table.
    #[test]
    fn every_finding_code_is_classified() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR"));
        let en: serde_json::Value = serde_json::from_str(&fs::read_to_string(root.join("../src/locales/en.json")).unwrap()).unwrap();
        let mut codes: BTreeSet<String> = en["modList"]["health"]["labels"].as_object().unwrap().keys().cloned().collect();
        assert!(codes.len() > 50, "{}", codes.len());
        for entry in walkdir::WalkDir::new(root.join("src")).into_iter().flatten() {
            if entry.path().extension().and_then(|e| e.to_str()) != Some("rs") {
                continue;
            }
            let text = fs::read_to_string(entry.path()).unwrap_or_default();
            // The code the app runs, not its tests' made-up codes.
            let text = text.split("#[cfg(test)]").next().unwrap_or_default();
            for (at, _) in text.match_indices("Severity::") {
                let rest = text[at + "Severity::".len()..].trim_start_matches(|c: char| c.is_ascii_alphanumeric());
                let Some(rest) = rest.trim_start().strip_prefix(',') else { continue };
                let Some(rest) = rest.trim_start().strip_prefix('"') else { continue };
                let code: String = rest.chars().take_while(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '_').collect();
                // java_patches' own (severity, kind) pairs are not finding codes.
                if rest[code.len()..].starts_with('"') && !code.is_empty() && code != "class" && code != "method" {
                    codes.insert(code);
                }
            }
        }
        assert!(codes.contains("tiledef_clash") && codes.contains("require_cycle"), "{:?}", codes);
        let unclassified: Vec<&String> = codes.iter().filter(|c| !code_classified(c)).collect();
        assert!(unclassified.is_empty(), "put these in SCOPE_MOD/COMBO/INSTALL/NONE and decide their certainty: {:?}", unclassified);
    }

    #[test]
    fn an_issue_carries_its_class_out_and_reads_back_without_it() {
        let mut issue = HealthIssue {
            severity: Severity::Warning, state: IssueState::Recommended, code: "api_missing".into(), mod_id: Some("M".into()), message: "m".into(),
            fixes: vec![], related: vec![], details: vec![], params: BTreeMap::new(), own_mod: true,
        };
        let json = serde_json::to_value(&issue).unwrap();
        assert_eq!(json["class"]["scope"], "own");
        assert_eq!(json["class"]["certainty"], "suspicion", "a heuristic reads as one over MCP too");
        assert_eq!(json["class"]["state"], "recommended");
        assert_eq!(json["class"]["auto_fix"], false);
        let back: HealthIssue = serde_json::from_value(json).unwrap();
        assert_eq!(back.code, "api_missing");

        issue.code = "dependency_not_enabled".into();
        issue.fixes = vec![SuggestedFix::EnableMod { mod_id: "L".into() }];
        assert_eq!(issue.class(), IssueClass { state: IssueState::Recommended, scope: Some("combo"), certainty: "rule", auto_fix: true });
        issue.code = "translation_conflict".into();
        assert!(!issue.class().auto_fix, "a matter of taste is never fixed unasked");
        issue.code = "community_known_issue".into();
        issue.params.insert("seenKey".into(), "verified_build".into());
        assert_eq!(issue.class().certainty, "verified");
        issue.code = "file_conflict_stale".into();
        assert_eq!(scope_of(&issue.code), Some("combo"));
        assert_eq!(scope_of("package_file_orphan"), Some("install"));
        assert_eq!(scope_of("security_lua"), None);
    }

    #[test]
    fn every_issue_says_whose_move_it_is() {
        // What breaks the game is to act on whatever its severity.
        assert_eq!(issue_state(Severity::Warning, "missing_dependency"), IssueState::Act);
        // A requirement that is off: the game loads it anyway, so switching it on is a tidy-up.
        assert_eq!(issue_state(Severity::Warning, "dependency_not_enabled"), IssueState::Recommended);
        assert_eq!(issue_state(Severity::Error, "missing_mod"), IssueState::Act);
        // What the Studio did and works is handled; its undo is not a thing to do.
        assert_eq!(issue_state(Severity::Info, "compatible_copy"), IssueState::Handled);
        assert_eq!(issue_state(Severity::Info, "translation_settled"), IssueState::Handled);
        // Told as information, but asks for a rebuild or a switch-off.
        assert_eq!(issue_state(Severity::Info, "package_built_for_other_list"), IssueState::Recommended);
        // Everything else follows its severity.
        assert_eq!(issue_state(Severity::Warning, "compatible_copy_unneeded"), IssueState::Recommended);
        assert_eq!(issue_state(Severity::Info, "shadowed_copy"), IssueState::Info);
        assert_eq!(issue_state(Severity::Error, "some_new_code"), IssueState::Act);
        // The state travels with the issue to the app and the MCP.
        let json = serde_json::to_value(HealthIssue {
            severity: Severity::Info,
            state: issue_state(Severity::Info, "compatible_copy"),
            code: "compatible_copy".into(),
            mod_id: None,
            message: String::new(),
            fixes: vec![],
            related: vec![],
            details: vec![],
            params: BTreeMap::new(),
            own_mod: false,
        })
        .unwrap();
        assert_eq!(json["state"], "handled");
    }

    #[test]
    fn a_compatible_copy_is_one_row_not_two() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("compat-row");
        write_mod(&f.root.join("workshop/1/mods/Old/42"), "id=Old\n");
        write_mod(&f.root.join("Zomboid/mods/Old/42"), "id=Old\n");
        let (w, z) = paths(&f);
        let mut cat = build_catalog(&w, &z, Some(42_021));
        let active = vec!["Old".to_string()];
        let codes = |cat: &ModCatalog| health_report(cat, &active).issues.iter().map(|i| i.code.clone()).collect::<Vec<_>>();
        // Two copies of a mod: the one ignored is worth a row.
        assert!(codes(&cat).contains(&"shadowed_copy".to_string()));
        // The copy in use is the Studio's compatible copy: its own row says the original is ignored.
        let used = cat.mods.iter_mut().find(|m| m.id == "Old" && m.shadowed_by.is_none()).unwrap();
        used.origin = Some(crate::origins::ModOrigin::Compat { workshop_id: Some("1".into()), source_dir: "x".into(), changes: vec!["fixed".into()] });
        let after = codes(&cat);
        assert!(!after.contains(&"shadowed_copy".to_string()), "{:?}", after);

        // As the Studio starts the game (-modfolders mods,...): the copy in Zomboid/mods is used
        // and the Workshop original is the one ignored.
        let local_root = cat.mods.iter().find(|m| m.source == ModSource::Local).unwrap().root_dir.clone();
        for m in cat.mods.iter_mut() {
            let local = m.source == ModSource::Local;
            m.shadowed_by = (!local).then(|| local_root.clone());
            m.origin = local.then(|| crate::origins::ModOrigin::Compat { workshop_id: Some("1".into()), source_dir: "x".into(), changes: vec!["versionMax=42.20 -> 42.21 (the game only compares major.minor, so 42.20 blocked build 42.21).".into()] });
        }
        // The Workshop original loads on this build as it is: the copy is no longer needed.
        let after = codes(&cat);
        assert!(after.contains(&"compatible_copy_unneeded".to_string()), "{:?}", after);
        // A copy that also rewrote require paths fixes what loading alone does not: still needed.
        let local = cat.mods.iter_mut().find(|m| m.source == ModSource::Local).unwrap();
        local.origin = Some(crate::origins::ModOrigin::Compat { workshop_id: Some("1".into()), source_dir: "x".into(), changes: vec!["Rewrote 4 require path(s) Build 42 moved, in 2 file(s): a.lua.".into()] });
        let after = codes(&cat);
        assert!(after.contains(&"compatible_copy".to_string()) && !after.contains(&"compatible_copy_unneeded".to_string()), "{:?}", after);
        // An original the build refuses: the copy is what runs it.
        let original = cat.mods.iter_mut().find(|m| m.source != ModSource::Local).unwrap();
        original.loadability = Loadability::OutsideVersionRange { version_min: Some("42.20".into()), version_max: Some("42.20".into()) };
        let after = codes(&cat);
        assert!(after.contains(&"compatible_copy".to_string()), "{:?}", after);
        assert!(!after.contains(&"compatible_copy_unneeded".to_string()), "{:?}", after);
        // A copy made for an older build that the game update left outside its range is made again
        // from the Workshop copy.
        let used = cat.mods.iter_mut().find(|m| m.source == ModSource::Local).unwrap();
        used.loadability = Loadability::OutsideVersionRange { version_min: Some("42.20".into()), version_max: Some("42.20".into()) };
        let report = health_report(&cat, &active);
        let out = report.issues.iter().find(|i| i.code == "outside_version_range").unwrap();
        assert!(matches!(&out.fixes[0], SuggestedFix::MakeCompatibleCopy { mod_id } if mod_id == "Old"), "{:?}", out.fixes);
    }

    #[test]
    fn the_games_log_says_which_copy_it_took_only_for_the_same_list() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("logwin");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/A/42"), "id=A\n");
        write_mod(&ws.join("2/mods/B/42"), "id=B\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let log = "LOG  : Mod          f:0> loading A\nLOG  : Mod          f:0> mod \"A\" overrides media/lua/client/X.lua\nLOG  : Mod          f:0> loading B\nLOG  : Mod          f:0> mod \"B\" overrides media/lua/client/X.lua\n";
        let both = vec!["A".to_string(), "B".to_string()];
        let seen = logged_file_winners(log, &cat, &both).unwrap();
        assert_eq!(seen.get("media/lua/client/x.lua").map(String::as_str), Some("B"), "the last mod that replaced it");
        let more = vec!["A".to_string(), "B".to_string(), "C".to_string()];
        write_mod(&ws.join("3/mods/C/42"), "id=C\n");
        let cat = build_catalog(&w, &z, Some(42_021));
        assert!(logged_file_winners(log, &cat, &more).is_none(), "that session did not load C: its log is about another list");
    }

    #[test]
    fn two_mods_with_one_tiledef_number_clash_unless_it_is_the_same_sheet() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("tiledef");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Walls/42"), "id=Walls\ntiledef=walls_tiles 7811\n");
        write_mod(&ws.join("2/mods/Floors/42"), "id=Floors\ntiledef=floor_tiles 7811\n");
        write_mod(&ws.join("3/mods/WallsCopy/42"), "id=WallsCopy\ntiledef=walls_tiles 7811\n");
        write_mod(&ws.join("4/mods/Other/42"), "id=Other\ntiledef=other 9000\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let run = |active: &[&str]| {
            let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 0, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
            add_tiledef_issues(&mut report, &cat, &active.iter().map(|s| s.to_string()).collect::<Vec<_>>());
            report.issues.into_iter().map(|i| (i.code, i.params.get("number").cloned().unwrap_or_default())).collect::<Vec<_>>()
        };
        assert_eq!(run(&["Walls", "Floors", "Other"]), vec![("tiledef_clash".to_string(), "7811".to_string())]);
        // The game keeps the first in its load order and skips the other's sheet.
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 0, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_tiledef_issues(&mut report, &cat, &["Floors".to_string(), "Walls".to_string()]);
        let clash = &report.issues[0];
        assert_eq!((clash.mod_id.as_deref(), clash.params["winner"].as_str(), clash.params["losers"].as_str()), (Some("Walls"), "Floors", "Walls (walls_tiles)"));
        assert!(run(&["Walls", "WallsCopy", "Other"]).is_empty(), "the same sheet twice is the same tiles");
    }

    #[test]
    fn sort_moves_only_what_the_rules_require() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("sort");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/Lib/42"), "id=Lib\n");
        write_mod(&ws.join("2/mods/UsesLib/42"), "id=UsesLib\nrequire=\\Lib\n");
        write_mod(&ws.join("3/mods/Late/42"), "id=Late\nloadModAfter=Zed\n");
        write_mod(&ws.join("4/mods/Early/42"), "id=Early\nloadModBefore=Alpha\n");
        write_mod(&ws.join("5/mods/Alpha/42"), "id=Alpha\n");
        write_mod(&ws.join("6/mods/Zed/42"), "id=Zed\n");
        write_mod(&ws.join("7/mods/CycA/42"), "id=CycA\nrequire=CycB\n");
        write_mod(&ws.join("8/mods/CycB/42"), "id=CycB\nrequire=CycA\n");
        let (w, z) = paths(&f);
        let cat = build_catalog(&w, &z, Some(42_021));
        let list = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();

        let r = sort_load_order(&cat, &list(&["Z_PZModStudio_Pack", "UsesLib", "Alpha", "Late", "Lib", "Early", "Zed", "NotInstalled"]));
        // Lib moves up to just before UsesLib, Early before Alpha, Zed before Late; the rest keeps its order.
        assert_eq!(r.order, list(&["Lib", "UsesLib", "Early", "Alpha", "Zed", "Late", "NotInstalled", "Z_PZModStudio_Pack"]));
        let pos = |id: &str| r.order.iter().position(|x| x == id).unwrap();
        assert!(pos("Lib") < pos("UsesLib"));
        assert!(pos("Zed") < pos("Late"));
        assert!(pos("Early") < pos("Alpha"));
        assert_eq!(r.order.last().unwrap(), "Z_PZModStudio_Pack", "Studio packages go last");
        assert!(r.cycle.is_empty());
        // Why: each rule the old order broke, by whose rule it is. The game already loaded Lib
        // before UsesLib (it lifts a requirement), so that one was never broken.
        let why = |id: &str| r.reasons.iter().find(|x| x.mod_id == id).map(|x| (x.other.as_str(), x.kind.as_str()));
        assert_eq!(why("UsesLib"), None);
        assert_eq!(why("Late"), Some(("Zed", "load_after")));
        assert_eq!(why("Early"), Some(("Alpha", "load_before")));
        assert_eq!(why("Z_PZModStudio_Pack").map(|w| w.1), Some("package"));
        assert_eq!(r.reasons.len(), 3, "the rest moved only to make room");

        // An already valid order is left alone.
        let valid = list(&["Lib", "UsesLib", "Zed", "Late", "Early", "Alpha"]);
        let again = sort_load_order(&cat, &valid);
        assert_eq!(again.order, valid);
        assert!(again.moved.is_empty());

        // Cycles are kept (not dropped) and reported.
        let c = sort_load_order(&cat, &list(&["CycA", "Lib", "CycB"]));
        assert_eq!(c.order.len(), 3);
        assert_eq!(c.cycle, list(&["CycA", "CycB"]));
    }

    #[test]
    fn sort_lifts_a_requirement_instead_of_moving_its_dependant_down() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("sortlift");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/A/42"), "id=A\nrequire=\\X\n");
        for (n, id) in ["B", "C", "X", "K", "L", "M"].iter().enumerate() {
            write_mod(&ws.join(format!("2{}/mods/{}/42", n, id)), &format!("id={}\n", id));
        }
        write_mod(&ws.join("3/mods/Late/42"), "id=Late\nloadModAfter=X\n");
        write_mod(&ws.join("4/mods/Before/42"), "id=Before\nloadModBefore=X\n");
        let (w, z) = paths(&f);
        let mut cat = build_catalog(&w, &z, Some(42_021));
        let list = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();

        // The game loads X, A, B, C already: X goes up to A, B and C stay after both.
        let r = sort_load_order(&cat, &list(&["A", "B", "C", "X"]));
        assert_eq!(r.order, list(&["X", "A", "B", "C"]));
        assert!(r.reasons.is_empty(), "the game already lifted X: no rule was broken {:?}", r.reasons);
        assert_eq!(game_load_order(&cat, &r.order), game_load_order(&cat, &list(&["A", "B", "C", "X"])), "the effective order is unchanged");

        // loadModAfter on the lifted requirement: already kept by the game's order.
        let r = sort_load_order(&cat, &list(&["A", "Late", "B", "X"]));
        assert_eq!(r.order, list(&["X", "A", "Late", "B"]));
        assert!(r.reasons.is_empty());

        // loadModBefore X: Before rises to where the game loads X, A does not slide past B.
        let r = sort_load_order(&cat, &list(&["A", "B", "Before", "X"]));
        assert_eq!(r.order, list(&["Before", "X", "A", "B"]));
        assert_eq!(r.reasons, vec![SortReason { mod_id: "Before".into(), other: "X".into(), kind: "load_before".into() }]);

        // A loadModAfter that is broken: the mod it goes after rises to it.
        let r = sort_load_order(&cat, &list(&["K", "Late", "B", "C", "X"]));
        assert_eq!(r.order, list(&["K", "X", "Late", "B", "C"]));
        assert_eq!(r.reasons, vec![SortReason { mod_id: "Late".into(), other: "X".into(), kind: "load_after".into() }]);

        // The player's rule "L after M" works the same way through the catalog.
        crate::rules::apply_to_catalog(&mut cat, &[crate::rules::UserRule { mod_id: "L".into(), after: "M".into(), note: None }]);
        let r = sort_load_order(&cat, &list(&["K", "L", "B", "M"]));
        assert_eq!(r.order, list(&["K", "M", "L", "B"]));
        assert_eq!(r.reasons, vec![SortReason { mod_id: "L".into(), other: "M".into(), kind: "load_after".into() }]);
    }

    #[test]
    fn sort_with_rules_follows_the_players_rules() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = fixture("sortrules");
        let ws = f.root.join("workshop");
        write_mod(&ws.join("1/mods/SortRuleLibrary/42"), "id=SortRuleLibrary\n");
        write_mod(&ws.join("2/mods/SortRuleOverhaul/42"), "id=SortRuleOverhaul\n");
        write_mod(&ws.join("3/mods/SortRuleOther/42"), "id=SortRuleOther\nloadModAfter=SortRuleLibrary\n");
        let (w, z) = paths(&f);
        crate::rules::add_rule(&z, "SortRuleOverhaul", "SortRuleLibrary", None).unwrap();
        let cat = build_catalog(&w, &z, Some(42_021));
        let list = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();

        let r = sort_load_order_with_rules(cat, &z, &list(&["SortRuleOverhaul", "SortRuleOther", "SortRuleLibrary"]));
        assert_eq!(r.order, list(&["SortRuleLibrary", "SortRuleOverhaul", "SortRuleOther"]));
        let why = |id: &str| r.reasons.iter().find(|x| x.mod_id == id).map(|x| (x.other.as_str(), x.kind.as_str()));
        assert_eq!(why("SortRuleOverhaul"), Some(("SortRuleLibrary", "rule")), "the player's rule says so");
        assert_eq!(why("SortRuleOther"), Some(("SortRuleLibrary", "load_after")), "its own mod.info says so");
    }

    /// Read-only report over the real install. Run with:
    /// PZMS_WORKSHOP_DIR=... PZMS_ZOMBOID_DIR=... cargo test real_health -- --ignored --nocapture
    #[test]
    #[ignore]
    fn real_health_report() {
        let (Ok(w), Ok(z)) = (std::env::var("PZMS_WORKSHOP_DIR"), std::env::var("PZMS_ZOMBOID_DIR")) else { return };
        let cat = build_catalog(&w, &z, None);
        let active = crate::load_order::ini_parser::read_mod_list_ini(&format!("{}/mods/default.txt", z)).unwrap().active_mods;
        let report = health_report(&cat, &active);
        println!("build {:?}: {} mods in catalog, {} active, {} errors, {} warnings",
            cat.game_version, cat.mods.len(), report.active_count, report.errors, report.warnings);
        for i in &report.issues {
            println!("  [{:?}] {}: {}", i.severity, i.code, i.message);
        }
        let mut by_source: std::collections::BTreeMap<String, Vec<String>> = Default::default();
        for m in cat.mods.iter().filter(|m| m.shadowed_by.is_none()) {
            let key = match &m.source { ModSource::Workshop { .. } => "workshop", ModSource::WorkshopUpload { .. } => "upload", ModSource::Local => "local" };
            by_source.entry(key.to_string()).or_default().push(m.id.clone());
        }
        for (k, v) in &by_source {
            println!("source {}: {} {:?}", k, v.len(), if v.len() <= 10 { v.clone() } else { vec![] });
        }
        let sorted = sort_load_order(&cat, &active);
        println!("sort: {} moved, {} in cycles: {:?}", sorted.moved.len(), sorted.cycle.len(), sorted.moved);
    }

    #[test]
    fn file_conflicts_become_health_issues() {
        let state = |rel: &str, state: &str, auto: bool| crate::vfs::FileConflictState {
            relative_path: rel.into(),
            mods: vec!["Mod A".into(), "Mod B".into()],
            mod_ids: vec!["A".into(), "B".into()],
            state: state.into(),
            auto_mergeable: auto,
            strategy: String::new(),
            collisions: if auto { 0 } else { 1 },
            on_purpose: false,
            package_folder: None,
        };
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 2, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_file_conflict_issues(
            &mut report,
            &[state("a.lua", "pending", true), state("b.lua", "pending", false), state("c.lua", "merged", true), state("d.lua", "stale", true)],
            None,
        );
        assert_eq!(report.warnings, 3, "merged files are not reported");
        let a = report.issues.iter().find(|i| i.message.contains("a.lua")).unwrap();
        assert_eq!(a.code, "file_conflict");
        assert_eq!(a.mod_id.as_deref(), Some("B"));
        assert_eq!(a.related, vec!["A".to_string()]);
        assert!(matches!(&a.fixes[0], SuggestedFix::MergeFiles { relative_paths } if relative_paths == &vec!["a.lua".to_string()]));
        let b = report.issues.iter().find(|i| i.message.contains("b.lua")).unwrap();
        assert_eq!(b.fixes, vec![SuggestedFix::OpenInMerger { relative_path: "b.lua".into() }]);
        assert!(report.issues.iter().any(|i| i.code == "file_conflict_stale"));
    }

    /// Audit 2.0 (H1): a patch replacing its base mod's file on purpose is something to know,
    /// with no merge offered (info findings carry no buttons).
    #[test]
    fn a_file_replaced_on_purpose_is_info_without_a_merge() {
        let on_purpose = crate::vfs::FileConflictState {
            relative_path: "media/scripts/x.txt".into(),
            mods: vec!["Base".into(), "Patch".into()],
            mod_ids: vec!["Base".into(), "Patch".into()],
            state: "pending".into(),
            auto_mergeable: false,
            strategy: String::new(),
            collisions: 0,
            on_purpose: true,
            package_folder: None,
        };
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 2, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_file_conflict_issues(&mut report, &[on_purpose], None);
        assert_eq!(report.warnings, 0);
        let i = &report.issues[0];
        assert_eq!((i.code.as_str(), i.severity), ("file_conflict_on_purpose", Severity::Info));
        assert!(i.fixes.is_empty(), "{:?}", i.fixes);
        assert_eq!(i.mod_id.as_deref(), Some("Patch"));
        assert!(i.message.contains("on purpose"), "{}", i.message);
    }

    /// A stale merge of a file a patch replaces on purpose: the package's copy is no longer
    /// needed, so the row offers to take it out, never to merge it again.
    #[test]
    fn a_stale_merge_of_a_file_replaced_on_purpose_offers_to_take_it_out() {
        let stale = crate::vfs::FileConflictState {
            relative_path: "media/lua/client/x.lua".into(),
            mods: vec!["Base".into(), "Patch".into()],
            mod_ids: vec!["Base".into(), "Patch".into()],
            state: "stale".into(),
            auto_mergeable: false,
            strategy: String::new(),
            collisions: 0,
            on_purpose: true,
            package_folder: Some("Z_PZModStudio_Test_MergePatch".into()),
        };
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 2, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_file_conflict_issues(&mut report, &[stale], None);
        let i = &report.issues[0];
        assert_eq!((i.code.as_str(), i.severity), ("file_conflict_on_purpose_stale", Severity::Warning));
        assert_eq!(
            i.fixes,
            vec![SuggestedFix::RemoveFromPackage { relative_path: "media/lua/client/x.lua".into(), package: "Z_PZModStudio_Test_MergePatch".into() }]
        );
        assert!(i.message.contains("no longer needed"), "{}", i.message);
        assert_eq!(i.params.get("package").map(String::as_str), Some("Z_PZModStudio_Test_MergePatch"));
    }

    /// Audit 2.0: a jar the scan could not read is said as "not checked" (Info, no buttons), never
    /// left out as if the mod were clean.
    #[test]
    fn an_unreadable_jar_is_said_as_not_checked() {
        use crate::security::{Finding, ModScan, Risk};
        let finding = |rule: &str, risk: Risk, file: &str| Finding { rule: rule.into(), risk, file: file.into(), line: None, detail: String::new() };
        let scan = ModScan {
            mod_id: "JavaMod".into(),
            risk: Risk::Low,
            clean: false,
            findings: vec![finding("java_unreadable", Risk::Low, "42/media/java/mod.jar"), finding("java_user_files", Risk::Low, "42/media/java/other.jar!A.class")],
            files_scanned: 2,
            fingerprint: String::new(),
            engine: String::new(),
            scanned_at: 0,
        };
        let mut list = IssueList(Vec::new());
        push_unreadable_jars(&mut list, "JavaMod", "Java Mod", &scan);
        assert_eq!(list.0.len(), 1);
        let i = &list.0[0];
        assert_eq!((i.code.as_str(), i.severity), ("security_java_unreadable", Severity::Info));
        assert!(i.fixes.is_empty(), "{:?}", i.fixes);
        assert_eq!(i.mod_id.as_deref(), Some("JavaMod"));
        assert!(i.message.contains("not checked") && !i.message.contains("nothing flagged"), "{}", i.message);
        assert_eq!(i.params.get("files").map(String::as_str), Some("42/media/java/mod.jar"));

        let mut none = IssueList(Vec::new());
        push_unreadable_jars(&mut none, "JavaMod", "Java Mod", &ModScan { findings: vec![], clean: true, ..scan });
        assert!(none.0.is_empty());
    }
}

#[cfg(test)]
mod script_conflict_issue_tests {
    use super::*;
    use crate::scripts::ScriptDefConflict;

    fn conflict(def: &str, mods: [&str; 2]) -> ScriptDefConflict {
        ScriptDefConflict {
            definition: def.to_string(),
            kind: def.split_whitespace().next().unwrap_or_default().to_string(),
            module: "Base".to_string(),
            name: def.split('.').next_back().unwrap_or(def).to_string(),
            bodies: vec![String::new(), String::new()],
            mod_ids: mods.iter().map(|m| m.to_string()).collect(),
            mods: mods.iter().map(|m| m.to_string()).collect(),
            files: vec!["media/scripts/a.txt".into(), "media/scripts/b.txt".into()],
            absolute_files: vec!["a.txt".into(), "b.txt".into()],
            clashing: vec![crate::scripts::ClashingProperty {
                key: "StaticModel".to_string(),
                values: vec![Some("One".to_string()), Some("Other".to_string())],
            }],
        }
    }

    #[test]
    fn one_pair_of_mods_is_one_row_however_much_they_disagree_about() {
        let conflicts = vec![
            conflict("item Base.ModernTire1", ["Cars", "Carry"]),
            conflict("item Base.ModernTire2", ["Cars", "Carry"]),
            conflict("item Base.ModernTire3", ["Cars", "Carry"]),
            conflict("item Base.NormalTire1", ["Cars", "Carry"]),
            conflict("character_trait_definition Base.base:burglar", ["Details", "Lockpicking"]),
        ];
        let issues = issues_for_script_conflicts(&conflicts);
        assert_eq!(issues.len(), 2, "{:#?}", issues);
        assert!(issues[0].message.contains("4 things"), "{}", issues[0].message);
        assert!(issues[0].message.contains("StaticModel"), "{}", issues[0].message);
        // It no longer claims the loser's whole definition is thrown away.
        assert!(!issues[0].message.contains("is ignored"), "{}", issues[0].message);
        assert!(issues[0].message.contains("Base.ModernTire1"), "{}", issues[0].message);
        assert!(issues[0].message.contains("..."), "{}", issues[0].message);
        // The second pair is named in full, since it is about one thing.
        assert!(issues[1].message.contains("base:burglar"), "{}", issues[1].message);
        // A plain difference is good to know: the last mod wins and nothing breaks, so the row
        // offers nothing to do (a button there would be pressed, and say otherwise).
        assert!(issues[0].fixes.is_empty() && issues[1].fixes.is_empty(), "{:?}", issues[0].fixes);
        // File by file: each mod's file once, with the four things it declares, and the second
        // pair's files apart from the first's.
        let d = &issues[0].details;
        assert_eq!(d.len(), 2, "{:#?}", d);
        assert_eq!(d[0].mod_id, "Cars");
        assert_eq!(d[0].declares.len(), 4);
        assert_eq!(d[0].declares[0].definition, "item Base.ModernTire1");
        assert!(d[0].declares[0].merged_path.starts_with("media/scripts/PZModStudio_"));
        assert_eq!(d[0].declares[0].state, "pending");
        assert_eq!(issues[1].details.len(), 2);
    }

    #[test]
    fn a_skin_block_two_mods_write_differently_is_not_called_uncompared() {
        let skin = ScriptDefConflict { clashing: Vec::new(), ..conflict("xuiSkin Base.default", ["SkinA", "SkinB"]) };
        let vehicle = ScriptDefConflict { clashing: Vec::new(), ..conflict("vehicle Base.Van", ["VanA", "VanB"]) };
        let issues = issues_for_script_conflicts(&[skin, vehicle]);
        assert_eq!(issues[0].params.get("template").map(String::as_str), Some("definition_skin"));
        assert!(!issues[0].message.contains("does not compare"), "{}", issues[0].message);
        assert!(issues[0].message.contains("same block"), "{}", issues[0].message);
        assert_eq!(issues[1].params.get("template").map(String::as_str), Some("definition_nested"));
        assert!(issues[1].message.contains("does not compare"), "{}", issues[1].message);
    }
}

#[cfg(test)]
mod live_script_issue_tests {
    /// How the real list's script conflicts read in Mod Health.
    /// PZMS_PZ_DIR=... PZMS_WORKSHOP_DIR=... PZMS_ZOMBOID_DIR=...
    /// cargo test --release the_real_script_conflict_rows -- --ignored --nocapture
    #[test]
    #[ignore]
    fn the_real_script_conflict_rows() {
        let (Ok(pz), Ok(workshop), Ok(zomboid)) = (
            std::env::var("PZMS_PZ_DIR"),
            std::env::var("PZMS_WORKSHOP_DIR"),
            std::env::var("PZMS_ZOMBOID_DIR"),
        ) else {
            return;
        };
        let active = crate::load_order::ini_parser::read_mod_list_ini(&format!("{}/mods/default.txt", zomboid))
            .map(|d| d.active_mods)
            .unwrap_or_default();
        let paths = crate::vfs::StudioPaths {
            pz_install_dir: pz,
            workshop_dir: workshop.clone(),
            mod_list_ini_path: format!("{}/mods/default.txt", zomboid),
            user_zomboid_dir: zomboid.clone(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let issues = super::script_definition_issues(&paths, &active);
        println!("{} row(s) in Mod Health:", issues.len());
        for i in &issues {
            println!("  - {}", i.message);
            println!("    fixes: {}", i.fixes.len());
        }
    }
}

#[cfg(test)]
mod live_health_tests {
    /// The whole Mod Health for this machine, read-only. PZMS_ZOMBOID_DIR.
    #[test]
    #[ignore]
    fn the_real_mod_health() {
        if std::env::var("PZMS_ZOMBOID_DIR").is_err() { return; }
        let paths = crate::vfs::auto_detect_paths();
        let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
        let health = super::mod_health_full(&paths, &active);
        for i in health.report.issues.iter().filter(|i| i.severity != super::Severity::Info) {
            println!("[{:?}] {} {:?}: {}", i.severity, i.code, i.mod_id, i.message.chars().take(160).collect::<String>());
        }
        println!("warnings {}, errors {}", health.report.warnings, health.report.errors);
    }
}
#[cfg(test)]
mod live_timing {
    /// The health check on a real list, timed step by step.
    /// PZMS_PATHS=<pz>|<workshop>|<zomboid> PZMS_ORDER=<json array file> PZMS_HEALTH_TIMING=1
    /// cargo test --release --lib health_check_timed -- --ignored --nocapture
    #[test]
    #[ignore]
    fn health_check_timed() {
        let (Ok(paths), Ok(order)) = (std::env::var("PZMS_PATHS"), std::env::var("PZMS_ORDER")) else { return };
        let parts: Vec<&str> = paths.split('|').collect();
        let studio = crate::vfs::StudioPaths {
            pz_install_dir: parts[0].to_string(),
            workshop_dir: parts[1].to_string(),
            user_zomboid_dir: parts[2].to_string(),
            mod_list_ini_path: String::new(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let active: Vec<String> = serde_json::from_str(&std::fs::read_to_string(order).unwrap()).unwrap();
        for run in 1..=2 {
            let t = std::time::Instant::now();
            let h = super::mod_health_full(&studio, &active);
            eprintln!("run {}: {} ms, {} issues\n", run, t.elapsed().as_millis(), h.report.issues.len());
        }
        // The quick check after a full one of the same mods: the slow steps' findings come from it.
        let full = super::mod_health_full(&studio, &active);
        let t = std::time::Instant::now();
        let quick = super::mod_health_checked(&studio, &active, true);
        eprintln!("quick: {} ms, {} issues (full: {})", t.elapsed().as_millis(), quick.report.issues.len(), full.report.issues.len());
        assert!(quick.partial && !full.partial);
        for run in 1..=2 {
            let t = std::time::Instant::now();
            let s = super::script_definition_issues(&studio, &active);
            eprintln!("script conflicts {}: {} ms, {} issues", run, t.elapsed().as_millis(), s.len());
        }
        let key = |i: &super::HealthIssue| format!("{} {:?} {}", i.code, i.mod_id, i.message);
        let q: std::collections::HashSet<String> = quick.report.issues.iter().map(key).collect();
        let f: std::collections::HashSet<String> = full.report.issues.iter().map(key).collect();
        for k in f.difference(&q) {
            eprintln!("only in full: {}", k);
        }
        for k in q.difference(&f) {
            eprintln!("only in quick: {}", k);
        }
        let mut counts: std::collections::BTreeMap<String, (usize, usize)> = Default::default();
        for i in &full.report.issues {
            counts.entry(i.code.clone()).or_default().0 += 1;
        }
        for i in &quick.report.issues {
            counts.entry(i.code.clone()).or_default().1 += 1;
        }
        for (code, (a, b)) in counts.iter().filter(|(_, (a, b))| a != b) {
            eprintln!("count {}: full {} quick {}", code, a, b);
        }
    }
}

#[cfg(test)]
mod override_seen_tests {
    use super::*;
    use crate::overrides::{verdict, Checked, Redefinition};

    fn r(mod_id: &str, keeps: bool) -> Redefinition {
        Redefinition { mod_id: mod_id.into(), mod_name: mod_id.into(), file: "client/x.lua".into(), line: 1, keeps_original: keeps, deferred: false, replaces_game_file: false, event: None, reset: false, conditional: false }
    }

    /// "Seen in the running game" only when the game had the winner's own version: a later
    /// wrapper's file says the order is right, not that the cut mod's change is gone.
    #[test]
    fn seen_only_when_the_game_has_the_winner_s_version() {
        let checked = |who: &str| Checked { when: "game".into(), mod_id: Some(who.into()), file: "x.lua".into(), line: 1, agrees: true, at: 0 };
        let key = |f: crate::overrides::SharedFunction| {
            let mut report = health_report(&ModCatalog::default(), &[]);
            add_override_issues(&mut report, &ModCatalog::default(), &[f]);
            report.issues.iter().find(|i| i.code == "function_overridden").map(|i| i.params.get("checkedKey").cloned().unwrap_or_default())
        };
        let mut plain = verdict("ISFoo.bar".into(), vec![(0, r("A", true)), (1, r("B", false))]);
        plain.checked = Some(checked("B"));
        assert_eq!(key(plain).as_deref(), Some("fo_seen"));
        let mut wrapped = verdict("ISFoo.bar".into(), vec![(0, r("A", true)), (1, r("B", false)), (2, r("C", true))]);
        assert_eq!(wrapped.winner.as_deref(), Some("B"));
        wrapped.checked = Some(checked("C"));
        assert_eq!(key(wrapped).as_deref(), Some(""));
    }

    /// A mod defining its own function again after another mod changed it is said as its own,
    /// never as "A replaces A's".
    #[test]
    fn own_function_defined_again_is_said_as_its_own() {
        let mut f = verdict("ISFoo.bar".into(), vec![(0, r("A", false)), (1, r("B", false)), (2, r("A", false))]);
        f.owner = Some("A".into());
        f.winner = Some("A".into());
        f.cut = vec!["B".into()];
        let mut report = health_report(&ModCatalog::default(), &[]);
        add_override_issues(&mut report, &ModCatalog::default(), &[f]);
        let i = report.issues.iter().find(|i| i.code == "function_overridden").expect("finding");
        assert_eq!(i.params.get("variant").map(String::as_str), Some("own"));
        assert!(i.message.contains("defines its own ISFoo.bar again"), "{}", i.message);
        assert!(!i.message.contains("replaces A's"), "{}", i.message);
    }
}

#[cfg(test)]
mod button_tests {
    use super::*;

    fn lone(id: &str, require: &[&str], loadable: bool) -> CatalogMod {
        CatalogMod {
            id: id.into(), name: id.into(), source: ModSource::Local, root_dir: String::new(), mod_info_path: None, version_folders: Vec::new(),
            has_common: false, has_root_mod_info: true,
            loadability: if loadable { Loadability::Loadable } else { Loadability::NoFolderForBuild { available_folders: Vec::new() } },
            shadowed_by: None, origin: None, workshop_state: None, in_development: false,
            info: GameModInfo { require: require.iter().map(|s| s.to_string()).collect(), ..Default::default() },
        }
    }

    fn catalog(mods: Vec<CatalogMod>) -> ModCatalog {
        ModCatalog { game_version: Some("42.22".into()), mods, ..Default::default() }
    }

    fn empty_report() -> HealthReport {
        HealthReport { game_version: None, install: None, community: None, active_count: 0, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None }
    }

    fn ids(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    fn index_issues(cat: &ModCatalog, active: &[&str], index: &str) -> Vec<HealthIssue> {
        let index = crate::rules::index::parse(index).unwrap();
        let mut report = empty_report();
        add_index_issues(&mut report, cat, &ids(active), &index, &|_| false, std::path::Path::new("/nowhere"), None);
        report.issues
    }

    pub(super) fn assert_quiet_rows(issues: &[HealthIssue]) {
        for i in issues {
            match i.state {
                IssueState::Info => assert!(i.fixes.is_empty(), "an info row offers {:?}: {} {:?}", i.fixes, i.code, i.mod_id),
                IssueState::Handled => assert!(
                    i.fixes.iter().all(|f| matches!(f, SuggestedFix::RemoveCompatibleCopy { .. } | SuggestedFix::RemoveFromPackage { .. })),
                    "a handled row offers {:?}: {}", i.fixes, i.code
                ),
                _ => {}
            }
        }
    }

    #[test]
    fn index_reads_the_session_only_for_applicable_log_rules() {
        let cat = catalog(vec![lone("Known", &[], true), lone("Logged", &[], true)]);
        let index = crate::rules::index::parse(r#"{"version":1,"mods":{
            "Known":{"id":"Known","issues":[{"title":"note","fix":{"kind":"none"}}]},
            "Logged":{"id":"Logged","issues":[{"title":"seen","log":"warn","date":"2026-10-10","fix":{"kind":"none"}}]}}}"#).unwrap();
        let checks = std::cell::Cell::new(0);
        let read = || {
            checks.set(checks.get() + 1);
            Some("warn")
        };
        let mut report = empty_report();
        let root = std::path::Path::new("/nowhere");
        add_index_issues_with_log(&mut report, &cat, &ids(&["Known"]), &index, &|_| false, root, read);
        assert_eq!(checks.get(), 0);
        add_index_issues_with_log(&mut report, &cat, &ids(&["Logged"]), &index, &|_| false, root, read);
        assert_eq!(checks.get(), 1);
        assert_eq!(report.issues.iter().filter(|i| i.code == "community_known_issue").count(), 2);
    }

    #[test]
    fn info_rows_from_the_index_offer_no_button() {
        let cat = catalog(vec![lone("Known", &[], true), lone("Old", &[], false)]);
        let issues = index_issues(&cat, &["Known", "Old"], r#"{"version":1,"mods":{
            "Known":{"id":"Known","issues":[{"title":"a tooltip flickers","fix":{"kind":"none"}}]},
            "Old":{"id":"Old","successor":{"id":"OldReborn","workshop_id":"123"}}}}"#);
        let known = issues.iter().find(|i| i.code == "community_known_issue").expect("known issue");
        assert!(known.fixes.is_empty(), "{:?}", known.fixes);
        assert!(!known.message.contains("button"), "{}", known.message);
        let successor = issues.iter().find(|i| i.code == "community_successor").expect("successor");
        assert!(successor.fixes.is_empty(), "{:?}", successor.fixes);
        assert_quiet_rows(&issues);
    }

    #[test]
    fn two_mod_managers_both_stay_on_with_no_button() {
        let cat = catalog(vec![lone("ModManager", &[], true), lone(crate::studio_link::LINK_MOD_ID, &[], true)]);
        let report = health_report(&cat, &ids(&["ModManager", crate::studio_link::LINK_MOD_ID]));
        let i = report.issues.iter().find(|i| i.code == "two_mod_managers").expect("two managers");
        assert!(i.fixes.is_empty(), "{:?}", i.fixes);
        assert_eq!(i.state, IssueState::Info);
        assert!(i.message.contains("Both can stay on"), "{}", i.message);
        assert_eq!(i.params.get("variant").map(String::as_str), Some("both"));
        assert_quiet_rows(&report.issues);
    }

    #[test]
    fn an_update_waiting_on_steam_is_good_to_know() {
        let mut m = lone("Waiting", &[], true);
        m.source = ModSource::Workshop { workshop_id: "42".into() };
        m.workshop_state = Some(crate::workshop::InstalledItemState { installed_time: Some(1), latest_time: Some(2), size: None, update_pending: true, updated_since_last_play: false });
        let report = health_report(&catalog(vec![m]), &ids(&["Waiting"]));
        let i = report.issues.iter().find(|i| i.code == "workshop_update_pending").expect("update waiting");
        assert_eq!((i.state, i.fixes.len()), (IssueState::Info, 0), "{:?}", i.fixes);
        assert_quiet_rows(&report.issues);
    }

    #[test]
    fn a_missing_id_spelt_like_an_installed_one_offers_remove_then_use_it() {
        let report = health_report(&catalog(vec![lone("Bench", &[], true)]), &ids(&["bench"]));
        let i = report.issues.iter().find(|i| i.code == "missing_mod" && i.mod_id.as_deref() == Some("bench")).expect("missing");
        assert_eq!(i.fixes, vec![SuggestedFix::RemoveFromList { entry: "bench".into() }, SuggestedFix::ReplaceInList { entry: "bench".into(), mod_id: "Bench".into() }]);
        assert!(!i.class().auto_fix);
    }

    #[test]
    fn a_rule_others_report_is_words_and_a_verified_one_keeps_its_button() {
        let cat = catalog(vec![lone("A", &[], true), lone("B", &[], true), lone("C", &[], true), lone("D", &[], true)]);
        let rules = crate::rules::community::parse(r#"{"load_after":[{"mod_id":"A","after":"B"}],"incompatible":[{"a":"C","b":"D"}]}"#).unwrap();
        let mut report = empty_report();
        add_community_rule_issues(&mut report, &cat, &ids(&["A", "B", "C", "D"]), &rules);
        for code in ["community_rule_order", "community_incompatible"] {
            let i = report.issues.iter().find(|i| i.code == code).expect(code);
            assert!(i.fixes.is_empty(), "{}: {:?}", code, i.fixes);
            assert_eq!(i.state, IssueState::Info, "{}", code);
            assert_eq!(i.params.get("variant").map(String::as_str), Some("rules_guess"));
        }
        let index = |status: &str| format!(r#"{{"version":1,"mods":{{"A":{{"id":"A","load_after":[{{"id":"B","status":"{s}"}}],"incompatible":[{{"id":"C","status":"{s}"}}]}}}}}}"#, s = status);
        let reported = index_issues(&cat, &["A", "B", "C"], &index("reported"));
        for code in ["community_rule_order", "community_incompatible"] {
            let i = reported.iter().find(|i| i.code == code).expect(code);
            assert!(i.fixes.is_empty() && i.state == IssueState::Info, "{}: {:?}", code, i.fixes);
            assert_eq!(i.params.get("variant").map(String::as_str), Some("index_guess"));
        }
        let verified = index_issues(&cat, &["A", "B", "C"], &index("verified"));
        assert!(matches!(verified.iter().find(|i| i.code == "community_rule_order").unwrap().fixes.as_slice(), [SuggestedFix::MoveBefore { .. }, ..]));
        assert_eq!(verified.iter().find(|i| i.code == "community_incompatible").unwrap().fixes.len(), 2);
        assert_quiet_rows(&report.issues);
        assert_quiet_rows(&reported);
    }

    #[test]
    fn a_reported_path_or_copy_fix_is_words_until_verified() {
        let cat = catalog(vec![lone("P", &[], true), lone("Q", &[], true)]);
        let index = |status: &str| format!(r#"{{"version":1,"mods":{{
            "P":{{"id":"P","issues":[{{"title":"old require","fix":{{"kind":"require_path","from":"ISUI/Old","to":"ISUI/New"}},"status":"{s}"}}]}},
            "Q":{{"id":"Q","issues":[{{"title":"old layout","fix":{{"kind":"compatible_copy"}},"status":"{s}"}}]}}}}}}"#, s = status);
        let copies = |issues: &[HealthIssue]| issues.iter().filter(|i| i.fixes.iter().any(|f| matches!(f, SuggestedFix::MakeCompatibleCopy { .. }))).count();
        let reported = index_issues(&cat, &["P", "Q"], &index("reported"));
        assert_eq!(copies(&reported), 0, "{:#?}", reported);
        let keys: Vec<&str> = reported.iter().filter_map(|i| i.params.get("howKey").map(String::as_str)).collect();
        assert_eq!(keys, vec!["require_path_guess", "copy_fixes_guess"]);
        assert_eq!(copies(&index_issues(&cat, &["P", "Q"], &index("verified"))), 2);
    }

    #[test]
    fn a_function_cut_that_may_not_happen_offers_no_move() {
        use crate::overrides::{verdict, Checked, Redefinition};
        let r = |mod_id: &str, keeps: bool, conditional: bool| Redefinition {
            mod_id: mod_id.into(), mod_name: mod_id.into(), file: "client/x.lua".into(), line: 1, keeps_original: keeps, deferred: false,
            replaces_game_file: false, event: None, reset: false, conditional,
        };
        let issue = |f: crate::overrides::SharedFunction| {
            let mut report = empty_report();
            add_override_issues(&mut report, &ModCatalog::default(), &[f]);
            report.issues.into_iter().find(|i| i.code == "function_overridden").expect("finding")
        };
        let sure = issue(verdict("ISFoo.bar".into(), vec![(0, r("A", true, false)), (1, r("B", false, false))]));
        assert!(matches!(sure.fixes.as_slice(), [SuggestedFix::MoveBefore { .. }]), "{:?}", sure.fixes);
        let maybe = verdict("ISFoo.bar".into(), vec![(0, r("A", true, false)), (1, r("B", false, true))]);
        assert!(maybe.fixed_by_moving_before.is_some());
        let guess = issue(maybe.clone());
        assert!(guess.fixes.is_empty(), "{:?}", guess.fixes);
        assert_eq!((guess.state, guess.params.get("howKey").map(String::as_str)), (IssueState::Info, Some("fo_choose")));
        let mut seen = maybe;
        seen.checked = Some(Checked { when: "game".into(), mod_id: Some("B".into()), file: "x.lua".into(), line: 1, agrees: true, at: 0 });
        assert!(matches!(issue(seen).fixes.as_slice(), [SuggestedFix::MoveBefore { .. }]));
    }

    fn offers_off(i: &HealthIssue) -> bool {
        i.fixes.iter().any(|f| matches!(f, SuggestedFix::DisableMod { .. }))
    }

    #[test]
    fn a_guessed_switch_off_is_not_offered_on_a_library_a_switched_on_mod_requires() {
        let cat = catalog(vec![lone("Lib", &[], true), lone("UsesLib", &["Lib"], true), lone(crate::claude_agent::MOD_ID, &[], true)]);
        let index = r#"{"version":1,"mods":{
            "Lib":{"id":"Lib","issues":[{"title":"breaks the radio","fix":{"kind":"disable_mod"},"status":"verified"}]},
            "Z_ClaudeAgent":{"id":"Z_ClaudeAgent","issues":[{"title":"noisy","fix":{"kind":"disable_mod"},"status":"verified"}]}}}"#;
        let known = |active: &[&str], id: &str| index_issues(&cat, active, index).into_iter().find(|i| i.code == "community_known_issue" && i.mod_id.as_deref() == Some(id)).unwrap();
        let held = known(&["Lib", "UsesLib"], "Lib");
        assert!(!offers_off(&held), "{:?}", held.fixes);
        assert_eq!(held.params.get("howKey").map(String::as_str), Some("disable_wait"));
        assert_eq!(held.params.get("requiredBy").map(String::as_str), Some("UsesLib"));
        assert!(offers_off(&known(&["Lib"], "Lib")), "with its user off it may go off");
        assert!(!offers_off(&known(&[crate::claude_agent::MOD_ID], crate::claude_agent::MOD_ID)));

        let learned = |mod_id: &str| crate::rules::learned::LearnedIssue {
            mod_id: mod_id.into(), version: String::new(), key: "k".into(), title: "attempted index of non-table".into(), code: "lua_error".into(),
            params: BTreeMap::new(), file: None, line: None, sample: String::new(), build: "42.22".into(), seen: 3, on: 3, first_seen: 0, last_seen: 0,
            closed: false, clean_after: 0, clean_needed: 0,
        };
        let learned_issue = |active: &[&str], mod_id: &str| {
            let mut report = empty_report();
            add_learned_issues(&mut report, &cat, &ids(active), &crate::rules::index::CommunityIndex::default(), &[learned(mod_id)], &[], &|_| None);
            report.issues.into_iter().find(|i| i.code == "learned_issue").unwrap()
        };
        let held = learned_issue(&["Lib", "UsesLib"], "Lib");
        assert!(!offers_off(&held) && held.fixes.iter().any(|f| matches!(f, SuggestedFix::DismissKnownIssue { .. })), "{:?}", held.fixes);
        assert_eq!(held.params.get("variant").map(String::as_str), Some("required"));
        let free = learned_issue(&["Lib"], "Lib");
        assert!(offers_off(&free) && !free.params.contains_key("variant"));
        assert!(!offers_off(&learned_issue(&[crate::claude_agent::MOD_ID], crate::claude_agent::MOD_ID)));

        let flood = |active: &[&str], mod_id: &str| {
            let mut report = empty_report();
            let stat = crate::sandbox::ModErrorStat { mod_name: mod_id.into(), exceptions: 900, warnings: 0, lines: FLOOD_LINES + 1, ..Default::default() };
            add_console_flood_issues(&mut report, &cat, &ids(active), &[stat]);
            report.issues.into_iter().find(|i| i.code == "floods_console").unwrap()
        };
        let held = flood(&["Lib", "UsesLib"], "Lib");
        assert!(!offers_off(&held) && held.message.contains("UsesLib require it"), "{}", held.message);
        assert!(offers_off(&flood(&["Lib"], "Lib")));
        assert!(!offers_off(&flood(&[crate::claude_agent::MOD_ID], crate::claude_agent::MOD_ID)));
    }

    #[test]
    fn a_stale_definition_merge_is_merged_again_never_reordered() {
        let c = crate::scripts::ScriptDefConflict {
            definition: "item Base.Axe".into(), kind: "item".into(), module: "Base".into(), name: "Axe".into(),
            mod_ids: ids(&["A", "B"]), mods: ids(&["A", "B"]), files: ids(&["a.txt", "b.txt"]), absolute_files: ids(&["a.txt", "b.txt"]),
            bodies: vec![" Weight = 1, ".into(), " Weight = 2, ".into()],
            clashing: vec![crate::scripts::ClashingProperty { key: "Weight".into(), values: vec![Some("1".into()), Some("2".into())] }],
        };
        let issues = issues_for_script_conflicts_with_state(&[c], &["stale".to_string()]);
        assert_eq!(issues[0].code, "script_definition_stale");
        assert!(!issues[0].fixes.is_empty() && issues[0].fixes.iter().all(|f| matches!(f, SuggestedFix::MergeFiles { .. } | SuggestedFix::OpenInMerger { .. })), "{:?}", issues[0].fixes);
    }

    #[test]
    fn a_package_file_no_mod_ships_is_to_take_out_not_an_undo() {
        assert_eq!(issue_state(Severity::Info, "package_file_orphan"), IssueState::Recommended);
    }

    #[test]
    fn the_studio_link_and_the_claude_agent_mod_are_never_offered_off() {
        let mut agent = lone(crate::claude_agent::MOD_ID, &[], true);
        agent.info.incompatible = vec!["Other".into()];
        let mut other = lone("Other", &[], true);
        other.info.incompatible = vec![crate::claude_agent::MOD_ID.into()];
        let report = health_report(&catalog(vec![agent, other]), &ids(&[crate::claude_agent::MOD_ID, "Other"]));
        let i = report.issues.iter().find(|i| i.code == "incompatible").expect("incompatible");
        assert_eq!(i.fixes, vec![SuggestedFix::DisableMod { mod_id: "Other".into() }]);
        assert!(i.related.iter().any(|r| r == "Other" || r == crate::claude_agent::MOD_ID));
    }

    #[test]
    fn a_file_two_mods_marked_apart_both_ship_is_not_offered_a_merge() {
        let mut a = lone("A", &[], true);
        a.info.incompatible = vec!["B".into()];
        let cat = catalog(vec![a, lone("B", &[], true), lone("C", &[], true)]);
        let state = |mods: [&str; 2]| crate::vfs::FileConflictState {
            relative_path: format!("media/lua/client/{}{}.lua", mods[0], mods[1]), mods: ids(&mods), mod_ids: ids(&mods), state: "pending".into(),
            auto_mergeable: true, strategy: String::new(), collisions: 0, on_purpose: false, package_folder: None,
        };
        let mut report = health_report(&cat, &ids(&["A", "B", "C"]));
        add_file_conflict_issues(&mut report, &[state(["A", "B"]), state(["B", "C"])], None);
        let apart = report.issues.iter().find(|i| i.code == "file_conflict" && i.message.contains("AB.lua")).expect("A and B");
        assert!(apart.fixes.is_empty(), "{:?}", apart.fixes);
        assert_eq!((apart.state, apart.params.get("howKey").map(String::as_str)), (IssueState::Info, Some("fc_incompatible")));
        assert!(apart.message.contains("the game uses B's file"), "{}", apart.message);
        let fine = report.issues.iter().find(|i| i.code == "file_conflict" && i.message.contains("BC.lua")).expect("B and C");
        assert!(matches!(fine.fixes.first(), Some(SuggestedFix::MergeFiles { .. })));
        assert_quiet_rows(&report.issues);
    }

    #[test]
    fn a_settled_translation_offers_no_button() {
        let root = std::env::temp_dir().join(format!("pzms-settled-tr-{}", std::process::id()));
        let merged = root.join("42").join(crate::translations::merged_file_path("EN", "ItemName"));
        fs::create_dir_all(merged.parent().unwrap()).unwrap();
        fs::write(&merged, "{}").unwrap();
        let c = crate::translations::TranslationConflict {
            lang: "EN".into(), category: "ItemName".into(), key: "Axe".into(), mod_ids: ids(&["A", "B"]), mods: ids(&["A", "B"]),
            absolute_files: vec![root.join("missing-a.json").to_string_lossy().into(), root.join("missing-b.json").to_string_lossy().into()],
            written_keys: ids(&["ItemName_Axe", "ItemName_Axe"]), values: ids(&["Axe", "Hatchet"]),
        };
        let issues = issues_for_translation_conflicts(&[c], Some(&root));
        let _ = fs::remove_dir_all(&root);
        assert_eq!(issues[0].code, "translation_settled");
        assert!(issues[0].fixes.is_empty(), "{:?}", issues[0].fixes);
        assert_quiet_rows(&issues);
    }

    #[test]
    fn a_program_in_a_mod_is_said_and_offers_no_page_button() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-sec-button-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let dir = root.join("workshop").join("777").join("mods").join("Tool");
        fs::create_dir_all(dir.join("42")).unwrap();
        fs::write(dir.join("mod.info"), "id=Tool\nname=Tool\n").unwrap();
        fs::write(dir.join("helper.exe"), b"x").unwrap();
        let z = root.join("Zomboid");
        fs::create_dir_all(z.join("mods")).unwrap();
        let cat = build_catalog(&root.join("workshop").to_string_lossy(), &z.to_string_lossy(), Some(42_022));
        let mut report = empty_report();
        add_security_issues(&mut report, &cat, &ids(&["Tool"]), &z);
        let _ = fs::remove_dir_all(&root);
        let program = report.issues.iter().find(|i| i.code == "security_executable").expect("a program finding");
        assert!(program.fixes.is_empty(), "{:?}", program.fixes);
        assert!(program.message.contains("only if you trust its author"), "{}", program.message);
        assert_quiet_rows(&report.issues);
    }
}

#[cfg(test)]
mod user_rule_tests {
    use super::*;

    #[test]
    fn a_fichas_issue_is_a_finding_only_when_the_studio_saw_it_itself() {
        let mut catalog = ModCatalog { game_version: Some("42.22".into()), mods: Vec::new(), ..Default::default() };
        catalog.mods.push(CatalogMod {
            id: "M".into(), name: "M".into(), source: ModSource::Local, root_dir: String::new(), mod_info_path: None, version_folders: Vec::new(),
            has_common: false, has_root_mod_info: true, loadability: Loadability::Loadable, shadowed_by: None, origin: None, workshop_state: None,
            in_development: false, info: GameModInfo::default(),
        });
        let index = crate::rules::index::parse(
            r#"{"version":1,"mods":{"M":{"id":"M","ficha":{"schema":1,"issues":[
                {"title":"seen often","prov":{"by":"seen_in_sessions","count":9,"build":"42.22"}},
                {"title":"seen twice","prov":{"by":"seen_in_sessions","count":2}},
                {"title":"players say","prov":{"by":"reported_by_users","count":12,"source":"https://steamcommunity.com/sharedfiles/filedetails/comments/1"}}],
                "signals":[{"kind":"build_broken","build":"42.13","reporters":4,"prov":{"by":"reported_by_users","source":"https://steamcommunity.com/sharedfiles/filedetails/comments/1"}}]}}}}"#,
        )
        .unwrap();
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 1, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_index_issues(&mut report, &catalog, &["M".to_string()], &index, &|_| false, std::path::Path::new("/nowhere"), None);
        let titles: Vec<&str> = report.issues.iter().filter(|i| i.code == "community_known_issue").filter_map(|i| i.params.get("title").map(String::as_str)).collect();
        assert_eq!(titles, vec!["seen often"]);
    }

    #[test]
    fn a_package_built_for_another_list_is_an_info_and_a_matching_one_is_nothing() {
        let packaged = vec!["A".to_string(), "B".to_string(), "Z_PZModStudio_Bridge".to_string()];
        let active = vec!["A".to_string(), "C".to_string(), "Z_PZModStudio_MergedPatch".to_string()];
        let issue = package_list_issue("Z_PZModStudio_MergedPatch", &packaged, &active).unwrap();
        assert_eq!(issue.code, "package_built_for_other_list");
        assert!(issue.message.contains("1 mod is on in this profile that it never saw (C)"), "{}", issue.message);
        assert!(issue.message.contains("1 mod it merged is off here"), "{}", issue.message);
        assert!(package_list_issue("P", &["A".to_string()], &["A".to_string(), "Z_PZModStudio_MergedPatch".to_string()]).is_none());
        let on: Vec<String> = ["PZModStudio_Profiler", "A", "Z_StudioLink", "Z_ClaudeAgent"].iter().map(|s| s.to_string()).collect();
        assert!(package_list_issue("P", &["A".to_string()], &on).is_none());
    }

    #[test]
    fn a_mod_the_game_now_does_is_said_unneeded_only_from_that_build() {
        let u = crate::rules::index::Unneeded { since: "42.22".into(), by: None, note: Some("ladders".into()) };
        let none = |_: &str| false;
        let name = |s: &str| s.to_string();
        assert!(unneeded_issue("L", "Ladders", &u, Some(42_021), &none, &name, &[]).is_none(), "42.21 still needs it");
        let i = unneeded_issue("L", "Ladders", &u, Some(42_022), &none, &name, &[]).expect("from 42.22");
        assert_eq!((i.code.as_str(), i.state), ("community_unneeded", IssueState::Recommended));
        assert!(matches!(i.fixes.as_slice(), [SuggestedFix::DisableMod { .. }]));
        let by = crate::rules::index::Unneeded { since: "42.0".into(), by: Some("Viewpoint".into()), note: None };
        assert!(unneeded_issue("Fix", "Fix", &by, Some(42_022), &none, &name, &[]).is_none());
        assert!(unneeded_issue("Fix", "Fix", &by, Some(42_022), &|m: &str| m == "Viewpoint", &name, &[]).is_some());
        let req = unneeded_issue("L", "Ladders", &u, Some(42_022), &none, &name, &["Tower".to_string()]).unwrap();
        assert!(req.fixes.is_empty() && req.message.contains("Tower require it"));
    }

    #[test]
    fn a_missing_mod_is_renamed_only_on_evidence_of_the_same_item() {
        let mut catalog = ModCatalog { game_version: None, mods: Vec::new(), ..Default::default() };
        catalog.mods.push(CatalogMod {
            id: "FletcherViewpointUnofficial".into(), name: "Fletcher Viewpoint (Unofficial)".into(), source: ModSource::Workshop { workshop_id: "3840834637".into() },
            root_dir: "W/3840834637/mods/FletcherViewpointUnofficial".into(), mod_info_path: None, version_folders: Vec::new(), has_common: false, has_root_mod_info: true,
            loadability: Loadability::Loadable, shadowed_by: None, origin: None, workshop_state: None, in_development: false, info: GameModInfo::default(),
        });
        let missing = |c: &ModCatalog| health_report(c, &["FletcherViewpoint".to_string()]).issues.into_iter().find(|i| i.code == "missing_mod").unwrap();
        let hint = missing(&catalog);
        assert_eq!(hint.params.get("variant").map(String::as_str), Some("gone_near"));
        assert!(!hint.fixes.iter().any(|f| matches!(f, SuggestedFix::ReplaceInList { .. })), "no Replace on a similar id alone");
        catalog.known_workshop.insert("FletcherViewpoint".into(), "3840834637".into());
        let same = missing(&catalog);
        assert_eq!(same.params.get("variant").map(String::as_str), Some("renamed"));
        assert!(matches!(&same.fixes[0], SuggestedFix::ReplaceInList { mod_id, .. } if mod_id == "FletcherViewpointUnofficial"));
    }

    #[test]
    fn a_broken_rule_is_a_warning_with_the_move_that_mends_it() {
        let mut catalog = ModCatalog { game_version: None, mods: Vec::new(), ..Default::default() };
        for id in ["Overhaul", "Library"] {
            catalog.mods.push(CatalogMod {
                id: id.to_string(), name: id.to_string(), source: ModSource::Local, root_dir: String::new(),
                mod_info_path: None, version_folders: Vec::new(), has_common: false, has_root_mod_info: true,
                loadability: Loadability::Loadable, shadowed_by: None, origin: None, workshop_state: None, in_development: false,
                info: GameModInfo::default(),
            });
        }
        let rules = vec![crate::rules::UserRule { mod_id: "Overhaul".into(), after: "Library".into(), note: Some("recipes vanish".into()) }];
        let active = vec!["Overhaul".to_string(), "Library".to_string()];
        let mut report = HealthReport { game_version: None, install: None, community: None, active_count: 2, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_user_rule_issues(&mut report, &catalog, &active, &rules);
        assert_eq!(report.warnings, 1);
        let issue = &report.issues[0];
        assert_eq!(issue.code, "user_rule_order");
        assert!(issue.message.contains("recipes vanish"), "{}", issue.message);
        assert!(matches!(&issue.fixes[0], SuggestedFix::MoveBefore { mod_id, before } if mod_id == "Library" && before == "Overhaul"));

        let mut ok = HealthReport { game_version: None, install: None, community: None, active_count: 2, errors: 0, warnings: 0, issues: vec![], incomplete: vec![], judged: None };
        add_user_rule_issues(&mut ok, &catalog, &["Library".to_string(), "Overhaul".to_string()], &rules);
        assert!(ok.issues.is_empty());
        add_user_rule_issues(&mut ok, &catalog, &["Overhaul".to_string()], &rules);
        assert!(ok.issues.is_empty());
    }

    #[test]
    fn a_require_the_author_fixed_in_an_update_is_not_reported() {
        let root = std::env::temp_dir().join(format!("pzms-mended-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let file = "media/lua/client/RSE/Markers.lua";
        for (folder, req) in [("42.15", "ISUI/ISWorldMap"), ("42.21", "ISUI/Maps/ISWorldMap")] {
            let path = root.join(folder).join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, format!("require \"{}\"\n", req)).unwrap();
        }
        let m = CatalogMod {
            id: "RSE".into(), name: "RSE".into(), source: ModSource::Local, root_dir: root.to_string_lossy().into(),
            mod_info_path: None, version_folders: Vec::new(), has_common: false, has_root_mod_info: false,
            loadability: Loadability::Loadable, shadowed_by: None, origin: None, workshop_state: None, in_development: false,
            info: GameModInfo::default(),
        };
        assert!(require_already_mended(&m, file, "ISUI/ISWorldMap", Some(42_021)), "42.21 reads the mended folder");
        assert!(!require_already_mended(&m, file, "ISUI/ISWorldMap", Some(42_015)), "42.15 still reads the old require");
        assert!(!require_already_mended(&m, "media/lua/client/RSE/Gone.lua", "ISUI/ISWorldMap", Some(42_021)), "no file: no proof");
        let _ = fs::remove_dir_all(&root);
    }
}

#[cfg(test)]
mod game_install_tests {
    use super::game_install_from_manifest;

    #[test]
    fn the_branch_is_read_from_the_manifest_and_stable_when_none_is_named() {
        let stable = "\"AppState\"\n{\n\t\"appid\"\t\t\"108600\"\n\t\"buildid\"\t\t\"25485521\"\n\t\"LastUpdated\"\t\t\"1790603391\"\n}\n";
        let got = game_install_from_manifest(stable);
        assert_eq!(got.branch, "stable");
        assert_eq!(got.build_id.as_deref(), Some("25485521"));
        assert_eq!(got.last_updated.as_deref(), Some("2026-09-28"));

        let beta = "\"AppState\"\n{\n\t\"buildid\"\t\t\"1\"\n\t\"UserConfig\"\n\t{\n\t\t\"BetaKey\"\t\t\"unstable\"\n\t}\n}\n";
        assert_eq!(game_install_from_manifest(beta).branch, "unstable");
    }
}
