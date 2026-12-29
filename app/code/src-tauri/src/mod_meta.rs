//! The player's own notes on mods and their own groups of mods, kept by the app in
//! `<Zomboid>/PZModStudio_ModMeta.json`. The Link reads them in the game from
//! `<Zomboid>/Lua/PZModStudio_LinkMeta.txt` (`note=<id>\t<text>`, `group=<name>\t<id;id;...>`),
//! written whenever they change: in the game they are shown, and a group can be turned on or
//! off; making and editing them is the app's.
//!
//! A note is about a mod and is the same in every profile. A group belongs to the profile it was
//! made in: what is read and changed here is always the active profile's groups, and the Link's
//! copy holds only those.
//!
//! Every profile has the Studio's own group ("PZ Mod Studio": the Link, the Agent, the Mod
//! Profiler, the Bridge when installed) with the Studio's notes on it and on each of its mods.
//! That group and those notes are the Studio's: never renamed, deleted, noted, or emptied by hand.
//!
//! Mods and groups can be hidden from the Mod List (each profile its own): they stay on and work,
//! only their rows are out of sight until the list shows hidden ones again.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

pub const META_FILE: &str = "PZModStudio_ModMeta.json";
pub const LINK_META_FILE: &str = "PZModStudio_LinkMeta.txt";
/// Where the groups' pictures were kept before the Studio's media folder (`<media>/pictures/groups`).
pub const GROUP_IMAGES_DIR: &str = crate::media::LEGACY_GROUP_DIR;
/// The biggest picture a group takes.
pub const GROUP_IMAGE_MAX_BYTES: u64 = 5 * 1024 * 1024;
/// The accent colours a group may have (the app's palette names).
pub const GROUP_COLORS: &[&str] = &["emerald", "sky", "violet", "amber", "rose", "slate"];

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct ModGroup {
    #[serde(default)]
    pub shared: bool,
    pub name: String,
    pub mods: Vec<String>,
    /// The player's note on the group.
    #[serde(default)]
    pub note: String,
    /// The profile it belongs to; none for a group made before groups had one, or with no
    /// profile at all.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile: Option<String>,
    /// The Studio's note on the group (the Doctor's), kept apart from the player's `note`.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub studio_note: String,
    /// The Studio made it (the player asked the Doctor to).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub by_studio: bool,
    /// Its rows are out of sight in the Mod List (the mods stay on and work).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub hidden: bool,
    /// The Studio's own group: its name, mods and notes are the Studio's; only hiding it is the
    /// player's.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub locked: bool,
    /// The player's picture for it: a file name in the media folder's `pictures/groups`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    /// Its accent colour: one of [`GROUP_COLORS`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct ModMeta {
    /// Mod id -> the player's note. The Studio never writes or removes one of these.
    #[serde(default)]
    pub notes: BTreeMap<String, String>,
    /// Mod id -> the Studio's note (written by the Doctor or the app, shown apart and marked as
    /// the Studio's). The Studio may change or remove only these.
    #[serde(default)]
    pub studio_notes: BTreeMap<String, String>,
    #[serde(default)]
    pub groups: Vec<ModGroup>,
    /// Profile id ("" for none) -> the mods hidden from its Mod List. On disk only.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub hidden: BTreeMap<String, Vec<String>>,
    /// The active profile's hidden mods (what [`read`] gives; never read from disk).
    #[serde(default, skip_deserializing, skip_serializing_if = "Vec::is_empty")]
    pub hidden_mods: Vec<String>,
}

/// Why a change to the Studio's own group or notes is refused.
pub const STUDIO_OWN: &str = "The PZ Mod Studio group and the Studio's notes on its own mods are the Studio's: they are not changed by hand (hiding them is fine).";

fn hidden_key(active: Option<&str>) -> String {
    active.unwrap_or("").to_string()
}

/// The Studio's tools in this Zomboid folder: the Link always (it may run from the Workshop), the
/// others when their folder is in `mods`.
fn tools_present(user_zomboid_dir: &Path) -> Vec<String> {
    crate::studio_mods::TOOLS
        .iter()
        .filter(|id| **id == crate::studio_mods::LINK || user_zomboid_dir.join("mods").join(id).is_dir())
        .map(|id| id.to_string())
        .collect()
}

/// The packages in `mods` (each gets the Studio's note).
fn packages_present(user_zomboid_dir: &Path) -> Vec<String> {
    std::fs::read_dir(user_zomboid_dir.join("mods"))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .filter(|id| crate::studio_mods::is_package(id))
        .collect()
}

/// The active profile has the Studio's group with `tools` in it and the Studio's notes on it and
/// on each of `tools` and `packages`. A group of that name the player made becomes it (their note
/// on it stays). True when something changed (to be saved).
fn ensure_studio_group(meta: &mut ModMeta, active: Option<&str>, tools: &[String], packages: &[String]) -> bool {
    let Some(active) = active else { return false };
    let before = meta.clone();
    let at = meta
        .groups
        .iter()
        .position(|g| g.profile.as_deref() == Some(active) && g.locked)
        .or_else(|| meta.groups.iter().position(|g| g.profile.as_deref() == Some(active) && g.name.eq_ignore_ascii_case(crate::studio_mods::GROUP)));
    let old = at.map(|i| meta.groups.remove(i)).unwrap_or_default();
    meta.groups.push(ModGroup {
        name: crate::studio_mods::GROUP.to_string(),
        mods: tools.to_vec(), shared: false,
        note: old.note,
        profile: Some(active.to_string()),
        studio_note: crate::studio_mods::GROUP_NOTE.to_string(),
        by_studio: true,
        hidden: old.hidden,
        locked: true,
        image: None,
        color: None,
    });
    meta.groups.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    for id in tools.iter().chain(packages) {
        if let Some(note) = crate::studio_mods::note(id) {
            meta.studio_notes.insert(id.clone(), note.to_string());
        }
    }
    *meta != before
}

fn path(user_zomboid_dir: &Path) -> PathBuf {
    user_zomboid_dir.studio(META_FILE)
}

/// Everything on disk, every profile's groups. A file that is there but cannot be read (held by
/// another program) or does not parse is an error, never "no notes": writing after that would
/// replace the player's notes with nothing. A file that does not parse is kept beside it first.
fn read_all(user_zomboid_dir: &Path) -> Result<ModMeta, String> {
    crate::load_order::ini_parser::read_json_for_write(&path(user_zomboid_dir))
}

/// One copy a day of the notes file before it changes, the last 14 kept.
fn keep_daily_copy(user_zomboid_dir: &Path) {
    let file = path(user_zomboid_dir);
    if !file.is_file() {
        return;
    }
    let dir = user_zomboid_dir.studio("PZModStudio_Backups/mod_meta");
    let copy = dir.join(format!("{}.{}.json", META_FILE.trim_end_matches(".json"), chrono::Local::now().format("%Y%m%d")));
    if copy.exists() || std::fs::create_dir_all(&dir).is_err() || std::fs::copy(&file, &copy).is_err() {
        return;
    }
    let mut all: Vec<_> = std::fs::read_dir(&dir).into_iter().flatten().flatten().map(|e| e.path()).collect();
    all.sort();
    for old in all.iter().take(all.len().saturating_sub(14)) {
        let _ = std::fs::remove_file(old);
    }
}

fn active_profile(user_zomboid_dir: &Path) -> Option<String> {
    crate::instance_manager::active_profile(&user_zomboid_dir.to_string_lossy()).map(|(id, _)| id)
}

/// Each profile's id and mods, on or off.
fn profiles(user_zomboid_dir: &Path) -> Vec<(String, Vec<String>)> {
    crate::instance_manager::list_instances(user_zomboid_dir.to_string_lossy().to_string())
        .unwrap_or_default()
        .into_iter()
        .map(|p| {
            let members = p.member_ids();
            (p.id, members)
        })
        .collect()
}

/// Groups made before they belonged to a profile go to every profile holding one of their mods,
/// or to the active one when none does. True when something moved (to be saved).
fn adopt_shared_groups(meta: &mut ModMeta, active: Option<&str>, profiles: &[(String, Vec<String>)]) -> bool {
    let Some(active) = active else { return false };
    if !meta.groups.iter().any(|g| g.profile.is_none()) {
        return false;
    }
    let mut out: Vec<ModGroup> = Vec::new();
    for g in std::mem::take(&mut meta.groups) {
        if g.profile.is_some() {
            out.push(g);
            continue;
        }
        let mut owners: Vec<&str> = profiles.iter().filter(|(_, members)| g.mods.iter().any(|id| members.contains(id))).map(|(id, _)| id.as_str()).collect();
        if owners.is_empty() {
            owners.push(active);
        }
        for owner in owners {
            if !out.iter().any(|x| x.profile.as_deref() == Some(owner) && x.name.eq_ignore_ascii_case(&g.name)) {
                out.push(ModGroup { profile: Some(owner.to_string()), ..g.clone() });
            }
        }
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    meta.groups = out;
    true
}

/// What the active profile sees: every note, its own groups.
pub(crate) fn scoped(meta: &ModMeta, active: Option<&str>) -> ModMeta {
    ModMeta {
        notes: meta.notes.clone(),
        studio_notes: meta.studio_notes.clone(),
        groups: meta.groups.iter().filter(|g| g.profile.as_deref() == active).cloned().collect(),
        hidden: BTreeMap::new(),
        hidden_mods: meta.hidden.get(&hidden_key(active)).cloned().unwrap_or_default(),
    }
}

/// Everything on disk with the old shared groups given out, and the active profile's id.
fn load(user_zomboid_dir: &Path) -> Result<(ModMeta, Option<String>), String> {
    let active = active_profile(user_zomboid_dir);
    let mut all = read_all(user_zomboid_dir)?;
    let adopted = adopt_shared_groups(&mut all, active.as_deref(), &profiles(user_zomboid_dir));
    let studio = ensure_studio_group(&mut all, active.as_deref(), &tools_present(user_zomboid_dir), &packages_present(user_zomboid_dir));
    if adopted || studio {
        let _ = save(user_zomboid_dir, &all, active.as_deref());
    }
    Ok((all, active))
}

fn load_held(user_zomboid_dir: &Path) -> Result<(crate::file_lock::Held, ModMeta, Option<String>), String> {
    let held = crate::file_lock::hold_store(user_zomboid_dir, "mod_meta.lock")?;
    let (all, active) = load(user_zomboid_dir)?;
    Ok((held, all, active))
}

/// The notes and the active profile's groups; empty while the file cannot be read (nothing is
/// written then).
pub fn read(user_zomboid_dir: &Path) -> ModMeta {
    try_read(user_zomboid_dir).unwrap_or_default()
}

/// [`read`], or why the file cannot be read now.
pub fn try_read(user_zomboid_dir: &Path) -> Result<ModMeta, String> {
    let (_held, all, active) = load_held(user_zomboid_dir)?;
    Ok(scoped(&all, active.as_deref()))
}

/// One line per note and per group; tabs and line breaks in a note become spaces (one line each).
pub fn link_text(meta: &ModMeta) -> String {
    let clean = |s: &str| s.replace(['\t', '\r', '\n'], " ").trim().to_string();
    let mut out = String::new();
    for (id, note) in &meta.notes {
        if !note.trim().is_empty() {
            out.push_str(&format!("note={}\t{}\n", id, clean(note)));
        }
    }
    for g in &meta.groups {
        out.push_str(&format!("group={}\t{}\n", clean(&g.name), g.mods.join(";")));
        if !g.note.trim().is_empty() {
            out.push_str(&format!("groupnote={}\t{}\n", clean(&g.name), clean(&g.note)));
        }
    }
    out
}

/// Saves everything, and writes the Link's copy of what the active profile sees (only when the
/// game's Lua folder is there).
fn save(user_zomboid_dir: &Path, all: &ModMeta, active: Option<&str>) -> Result<(), String> {
    let text = serde_json::to_string_pretty(all).map_err(|e| e.to_string())?;
    keep_daily_copy(user_zomboid_dir);
    let file = path(user_zomboid_dir);
    if file.parent() != Some(user_zomboid_dir) {
        if let Some(parent) = file.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    crate::load_order::ini_parser::atomic_write(file, text).map_err(|e| e.to_string())?;
    write_link_copy(user_zomboid_dir, &scoped(all, active));
    Ok(())
}

/// Every group's picture (of every profile) with its group's name. An error when the notes file
/// cannot be read (then nothing may count as unused).
pub fn group_images(user_zomboid_dir: &Path) -> Result<Vec<(String, String)>, String> {
    Ok(read_all(user_zomboid_dir)?.groups.into_iter().filter_map(|g| g.image.map(|i| (i, g.name))).collect())
}

/// Points every group naming a picture in `renames` at its new name (a move into the media folder).
pub fn rename_group_images(user_zomboid_dir: &Path, renames: &BTreeMap<String, String>) -> Result<(), String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let mut changed = false;
    for g in &mut all.groups {
        if let Some(to) = g.image.as_ref().and_then(|i| renames.get(i)) {
            g.image = Some(to.clone());
            changed = true;
        }
    }
    if changed {
        save(user_zomboid_dir, &all, active.as_deref())?;
    }
    Ok(())
}

/// The media folder, with this Zomboid folder's group pictures moved into it.
fn media_root(user_zomboid_dir: &Path) -> Result<PathBuf, String> {
    let root = crate::media::root()?;
    let _ = crate::media::migrate_groups(&root, user_zomboid_dir);
    Ok(root)
}

/// Gives a group of the active profile the picture at `source` (PNG, JPG, WebP or GIF, up to
/// 5 MB), copied into the media folder's `pictures/groups` (the file picked is only read). The
/// one it had before stays there for reuse until removed in Settings.
pub fn set_group_image(user_zomboid_dir: &Path, name: &str, source: &Path) -> Result<ModMeta, String> {
    if crate::images::media_type(source).is_none() {
        return Err("Not a picture: a group takes a PNG, JPG, WebP or GIF.".into());
    }
    let size = std::fs::metadata(source).map_err(|e| format!("Could not read {}: {}", source.display(), e))?.len();
    if size > GROUP_IMAGE_MAX_BYTES {
        return Err(format!("The picture is {}; a group takes up to {}.", crate::disk_usage::size_text(size), crate::disk_usage::size_text(GROUP_IMAGE_MAX_BYTES)));
    }
    // First: moving this folder's old pictures in may rewrite the notes file.
    let root = media_root(user_zomboid_dir)?;
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name.trim())) else { return Err(format!("There is no group called {}.", name)) };
    if g.locked {
        return Err(STUDIO_OWN.to_string());
    }
    let file = crate::media::copy_in(&root, "groups", source)?;
    crate::media::note_zomboid_dir(&root, user_zomboid_dir)?;
    g.image = Some(file);
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// Takes a group's picture away (its file stays in the media folder for reuse).
pub fn clear_group_image(user_zomboid_dir: &Path, name: &str) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name.trim())) else { return Err(format!("There is no group called {}.", name)) };
    if g.locked {
        return Err(STUDIO_OWN.to_string());
    }
    g.image = None;
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// A group's accent colour (one of [`GROUP_COLORS`]), or none.
pub fn set_group_color(user_zomboid_dir: &Path, name: &str, color: Option<&str>) -> Result<ModMeta, String> {
    let color = color.map(str::trim).filter(|c| !c.is_empty());
    if let Some(c) = color {
        if !GROUP_COLORS.contains(&c) {
            return Err(format!("{} is not one of the group colours ({}).", c, GROUP_COLORS.join(", ")));
        }
    }
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name.trim())) else { return Err(format!("There is no group called {}.", name)) };
    if g.locked {
        return Err(STUDIO_OWN.to_string());
    }
    g.color = color.map(String::from);
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// A group's picture as a `data:` URL the webview can show (only from the media folder's
/// `pictures/groups`, or the old pictures folder while a picture could not be moved from it).
pub fn group_image_data_url(user_zomboid_dir: &Path, file: &str) -> Result<String, String> {
    if !crate::media::valid_name(file) || crate::images::media_type(Path::new(file)).is_none() {
        return Err("Not a group picture.".to_string());
    }
    let root = media_root(user_zomboid_dir)?;
    let path = crate::media::kind_dir(&root, "groups")?.join(file);
    let path = if path.is_file() { path } else { user_zomboid_dir.join(GROUP_IMAGES_DIR).join(file) };
    crate::media::data_url_of(&path).map_err(|e| format!("The picture could not be read: {}", e))
}

pub fn write_link_copy(user_zomboid_dir: &Path, meta: &ModMeta) {
    let lua = user_zomboid_dir.join("Lua");
    if !lua.is_dir() {
        return;
    }
    let file = lua.join(LINK_META_FILE);
    let text = link_text(meta);
    if std::fs::read_to_string(&file).is_ok_and(|now| now == text) {
        return;
    }
    let _ = crate::load_order::ini_parser::atomic_write(file, text);
}

/// Takes the mods in `gone` (lowercase ids) out of every profile's groups; a group left with no
/// mod goes unless it carries the player's note, picture or colour. The mods' notes stay: they
/// are the player's. Backed up in `backups` when changed.
pub fn take_out_of_groups(user_zomboid_dir: &Path, gone: &std::collections::HashSet<String>, backups: &Path) -> bool {
    let file = path(user_zomboid_dir);
    if !file.is_file() {
        return false;
    }
    let Ok(_held) = crate::file_lock::hold_store(user_zomboid_dir, "mod_meta.lock") else { return false };
    let Ok(mut all) = read_all(user_zomboid_dir) else { return false };
    let before = all.groups.clone();
    let hidden_before = all.hidden.clone();
    let out = |m: &String| gone.contains(&m.trim_start_matches('\\').to_lowercase());
    for g in all.groups.iter_mut() {
        g.mods.retain(|m| !out(m));
    }
    all.groups.retain(|g| !g.mods.is_empty() || (!g.locked && has_players_marks(g)) || before.iter().any(|b| b.name == g.name && b.profile == g.profile && b.mods.is_empty()));
    for ids in all.hidden.values_mut() {
        ids.retain(|m| !out(m));
    }
    all.hidden.retain(|_, ids| !ids.is_empty());
    if all.groups == before && all.hidden == hidden_before {
        return false;
    }
    let Ok(text) = serde_json::to_string_pretty(&all) else { return false };
    if crate::load_order::ini_parser::write_file_with_backup(&file, &text, backups).is_err() {
        return false;
    }
    let active = active_profile(user_zomboid_dir);
    write_link_copy(user_zomboid_dir, &scoped(&all, active.as_deref()));
    true
}

/// The Link's copy for the profile active now (called when another one is activated).
pub fn refresh_link_copy(user_zomboid_dir: &Path) {
    if let Ok((_held, all, active)) = load_held(user_zomboid_dir) {
        write_link_copy(user_zomboid_dir, &scoped(&all, active.as_deref()));
    }
}

pub fn set_note(user_zomboid_dir: &Path, mod_id: &str, note: &str) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    if note.trim().is_empty() {
        all.notes.remove(mod_id);
    } else {
        all.notes.insert(mod_id.to_string(), note.trim().to_string());
    }
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// The Studio's note on a mod: written, changed, or (empty) removed. The player's note on the same
/// mod is never touched.
pub fn set_studio_note(user_zomboid_dir: &Path, mod_id: &str, note: &str) -> Result<ModMeta, String> {
    if crate::studio_mods::note(mod_id).is_some() {
        return Err(STUDIO_OWN.to_string());
    }
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    if note.trim().is_empty() {
        all.studio_notes.remove(mod_id);
    } else {
        all.studio_notes.insert(mod_id.to_string(), note.trim().to_string());
    }
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// The Studio's note on a group of the active profile (the player's note on it is never touched).
pub fn set_group_studio_note(user_zomboid_dir: &Path, name: &str, note: &str) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name)) else { return Err(format!("There is no group called {}.", name)) };
    if g.locked {
        return Err(STUDIO_OWN.to_string());
    }
    g.studio_note = note.trim().to_string();
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// A group the Studio keeps when it takes its last mod out: the player's own (not made by the
/// Studio), or one with the player's note, picture or colour. The Studio's own group is never kept
/// empty (it is made again with what it holds).
fn kept_when_empty(g: &ModGroup) -> bool {
    !g.locked && (!g.by_studio || has_players_marks(g))
}

/// The group carries something of the player's: a note, a picture or a colour.
fn has_players_marks(g: &ModGroup) -> bool {
    !g.note.trim().is_empty() || g.image.is_some() || g.color.is_some()
}

/// [`set_in_group`] for the Studio (the Doctor, an agent): a group it makes is marked as made by
/// the Studio, and taking the last mod out of a group keeps the group when it is the player's (or
/// has the player's note, picture or colour).
pub fn set_in_group_by_studio(user_zomboid_dir: &Path, group: &str, mod_ids: &[String], inside: bool) -> Result<ModMeta, String> {
    let existed = read(user_zomboid_dir).groups.iter().any(|g| g.name.eq_ignore_ascii_case(group.trim()));
    if !inside && !existed {
        return Err(format!("There is no group called {}.", group.trim()));
    }
    let meta = change_group(user_zomboid_dir, group, mod_ids, inside, true)?;
    if existed || !inside {
        return Ok(meta);
    }
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    if let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(group.trim())) {
        g.by_studio = true;
    }
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// Puts a mod in a group of the active profile or takes it out; a group named for the first time
/// is made, one the player leaves empty goes away.
pub fn set_in_group(user_zomboid_dir: &Path, group: &str, mod_ids: &[String], inside: bool) -> Result<ModMeta, String> {
    change_group(user_zomboid_dir, group, mod_ids, inside, false)
}

fn change_group(user_zomboid_dir: &Path, group: &str, mod_ids: &[String], inside: bool, by_studio: bool) -> Result<ModMeta, String> {
    let name = group.trim();
    if name.is_empty() {
        return Err("A group needs a name.".to_string());
    }
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let mine = |g: &ModGroup| g.profile == active;
    let at = match all.groups.iter().position(|g| mine(g) && g.name.eq_ignore_ascii_case(name)) {
        Some(i) if all.groups[i].locked => return Err(STUDIO_OWN.to_string()),
        Some(i) => i,
        None if name.eq_ignore_ascii_case(crate::studio_mods::GROUP) => return Err(STUDIO_OWN.to_string()),
        None => {
            all.groups.push(ModGroup { name: name.to_string(), mods: Vec::new(), note: String::new(), profile: active.clone(), ..Default::default() });
            all.groups.len() - 1
        }
    };
    for id in mod_ids {
        let mods = &mut all.groups[at].mods;
        if inside {
            if !mods.contains(id) {
                mods.push(id.clone());
            }
        } else {
            mods.retain(|m| m != id);
        }
    }
    all.groups.retain(|g| !g.mods.is_empty() || (by_studio && kept_when_empty(g)));
    all.groups.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

#[tauri::command]
pub fn set_group_shared_cmd(paths: crate::vfs::StudioPaths, target: String, group: String, shared: bool) -> Result<ModMeta,String> {
    let dir = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    let (_held, mut all, active) = load_held(&dir)?;
    if active.as_ref() != Some(&target) { return Err("profile".into()); }
    let g = all.groups.iter_mut().find(|g| g.profile == active && g.name == group && !g.locked).ok_or("changed")?;
    if shared && (g.mods.is_empty() || g.mods.iter().any(|id| crate::studio_mods::is_studio_mod(id))) { return Err("protected".into()); }
    g.shared = shared;
    save(&dir,&all,Some(&target))?;
    Ok(scoped(&all,Some(&target)))
}

#[tauri::command]
pub fn other_groups_cmd(paths: crate::vfs::StudioPaths, target: String) -> Result<Vec<ModGroup>, String> {
    let dir = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    let (_held, all, active) = load_held(&dir)?;
    if active.as_ref() != Some(&target) { return Err("profile".into()); }
    let sources = profiles(&dir);
    Ok(all.groups.into_iter().filter(|g| g.shared && sources.iter().any(|(id,_)| Some(id) == g.profile.as_ref()) && g.profile != active && !g.locked && !g.mods.is_empty()).collect())
}

fn copy_group(all: &mut ModMeta, target: &str, source: &str, group: &str, ids: &[String], name: &str) -> Result<(), String> {
    let name = name.trim();
    if source == target || name.is_empty() || name.chars().any(char::is_control) || name.eq_ignore_ascii_case(crate::studio_mods::GROUP)
        || all.groups.iter().any(|g| g.profile.as_deref() == Some(target) && g.name.eq_ignore_ascii_case(name)) {
        return Err("name".into());
    }
    let original = all.groups.iter().find(|g| g.profile.as_deref() == Some(source) && g.name == group && g.shared && !g.locked && g.mods == ids).ok_or("changed")?;
    if ids.is_empty() || ids.iter().any(|id| crate::studio_mods::is_studio_mod(id)) { return Err("protected".into()); }
    let copy = ModGroup { name: name.into(), profile: Some(target.into()), mods: ids.to_vec(), note: original.note.clone(), color: original.color.clone(), image: original.image.clone(), ..Default::default() };
    all.groups.push(copy);
    all.groups.sort_by_key(|g| g.name.to_lowercase());
    Ok(())
}

#[tauri::command]
pub fn copy_group_cmd(paths: crate::vfs::StudioPaths, target: String, source: String, group: String, ids: Vec<String>, name: String) -> Result<ModMeta,String> {
    let dir = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    let (_held, mut all, active) = load_held(&dir)?;
    if active.as_ref() != Some(&target) { return Err("profile".into()); }
    if !profiles(&dir).iter().any(|(id,_)| id == &source) { return Err("profile".into()); }
    copy_group(&mut all,&target,&source,&group,&ids,&name)?;
    save(&dir,&all,Some(&target))?;
    Ok(scoped(&all,Some(&target)))
}

pub fn rename_group(user_zomboid_dir: &Path, from: &str, to: &str) -> Result<ModMeta, String> {
    let to = to.trim();
    if to.is_empty() {
        return Err("A group needs a name.".to_string());
    }
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let from = from.trim();
    if !all.groups.iter().any(|g| g.profile == active && g.name.eq_ignore_ascii_case(from)) {
        return Err(format!("There is no group called {}.", from));
    }
    if to.eq_ignore_ascii_case(crate::studio_mods::GROUP) || all.groups.iter().any(|g| g.profile == active && g.name.eq_ignore_ascii_case(from) && g.locked) {
        return Err(STUDIO_OWN.to_string());
    }
    if all.groups.iter().any(|g| g.profile == active && g.name.eq_ignore_ascii_case(to) && !g.name.eq_ignore_ascii_case(from)) {
        return Err(format!("There is already a group called {}.", to));
    }
    for g in all.groups.iter_mut() {
        if g.profile == active && g.name.eq_ignore_ascii_case(from) {
            g.name = to.to_string();
        }
    }
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

pub fn set_group_note(user_zomboid_dir: &Path, name: &str, note: &str) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name.trim())) else { return Err(format!("There is no group called {}.", name)) };
    if g.locked {
        return Err(STUDIO_OWN.to_string());
    }
    g.note = note.trim().to_string();
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

pub fn delete_group(user_zomboid_dir: &Path, name: &str) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let name = name.trim();
    let Some(g) = all.groups.iter().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name)) else { return Err(format!("There is no group called {}.", name)) };
    if g.locked {
        return Err(STUDIO_OWN.to_string());
    }
    all.groups.retain(|g| !(g.profile == active && g.name.eq_ignore_ascii_case(name)));
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// Hides mods from the active profile's Mod List, or shows them again. They stay on and work.
pub fn set_mods_hidden(user_zomboid_dir: &Path, mod_ids: &[String], hidden: bool) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let key = hidden_key(active.as_deref());
    let list = all.hidden.entry(key.clone()).or_default();
    for id in mod_ids {
        let id = id.trim().trim_start_matches('\\');
        if id.is_empty() {
            continue;
        }
        if hidden {
            if !list.iter().any(|m| m == id) {
                list.push(id.to_string());
            }
        } else {
            list.retain(|m| m != id);
        }
    }
    if list.is_empty() {
        all.hidden.remove(&key);
    }
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

/// Hides a group of the active profile from the Mod List (its mods with it), or shows it again.
/// The Studio's own group can be hidden too.
pub fn set_group_hidden(user_zomboid_dir: &Path, name: &str, hidden: bool) -> Result<ModMeta, String> {
    let (_held, mut all, active) = load_held(user_zomboid_dir)?;
    let Some(g) = all.groups.iter_mut().find(|g| g.profile == active && g.name.eq_ignore_ascii_case(name.trim())) else { return Err(format!("There is no group called {}.", name)) };
    g.hidden = hidden;
    save(user_zomboid_dir, &all, active.as_deref())?;
    Ok(scoped(&all, active.as_deref()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir() -> PathBuf {
        let d = std::env::temp_dir().join(format!("pzms-meta-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(d.join("Lua")).unwrap();
        d
    }

    #[test]
    fn notes_written_at_once_are_all_kept() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = dir();
        let z = d.clone();
        crate::file_lock::race::in_threads(4, 20, move |w, i| {
            set_note(&z, &format!("Mod{}_{}", w, i), "note").unwrap();
        });
        assert_eq!(read_all(&d).unwrap().notes.len(), 80);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn notes_and_groups_are_kept_and_written_for_the_link() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = dir();
        set_note(&d, "A", "breaks with B\tsometimes\nreally").unwrap();
        set_in_group(&d, "Weapons", &["A".into(), "B".into()], true).unwrap();
        set_in_group(&d, "weapons", &["C".into()], true).unwrap();
        let meta = set_in_group(&d, "UI", &["D".into()], true).unwrap();
        assert_eq!(meta.groups.iter().map(|g| g.name.as_str()).collect::<Vec<_>>(), vec!["UI", "Weapons"]);
        assert_eq!(meta.groups[1].mods, vec!["A", "B", "C"], "names match without case");
        let link = std::fs::read_to_string(d.join("Lua").join(LINK_META_FILE)).unwrap();
        assert!(link.contains("note=A\tbreaks with B sometimes really\n"));
        assert!(link.contains("group=Weapons\tA;B;C\n"));
        let meta = set_in_group(&d, "UI", &["D".into()], false).unwrap();
        assert_eq!(meta.groups.len(), 1, "an empty group goes away");
        let meta = set_note(&d, "A", "  ").unwrap();
        assert!(meta.notes.is_empty(), "an empty note is taken away");
        assert!(rename_group(&d, "Weapons", "").is_err());
        assert_eq!(rename_group(&d, "Weapons", "Guns").unwrap().groups[0].name, "Guns");
        set_group_note(&d, "Guns", "load\tlast").unwrap();
        assert!(std::fs::read_to_string(d.join("Lua").join(LINK_META_FILE)).unwrap().contains("groupnote=Guns\tload last\n"));
        assert!(set_group_note(&d, "Nope", "x").is_err());
        assert!(delete_group(&d, "Guns").unwrap().groups.is_empty());
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn the_studio_s_notes_never_touch_the_player_s() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = dir();
        std::fs::create_dir_all(&d).unwrap();
        set_note(&d, "A", "mine").unwrap();
        let meta = set_studio_note(&d, "A", "the Studio's").unwrap();
        assert_eq!((meta.notes["A"].as_str(), meta.studio_notes["A"].as_str()), ("mine", "the Studio's"));
        let meta = set_studio_note(&d, "A", "").unwrap();
        assert_eq!(meta.notes["A"], "mine", "removing the Studio's note leaves the player's");
        assert!(meta.studio_notes.is_empty());
        let meta = set_in_group_by_studio(&d, "Made", &["A".to_string()], true).unwrap();
        assert!(meta.groups.iter().any(|g| g.name == "Made" && g.by_studio));
        set_in_group(&d, "Theirs", &["A".to_string()], true).unwrap();
        set_group_note(&d, "Theirs", "player's").unwrap();
        let meta = set_group_studio_note(&d, "Theirs", "studio").unwrap();
        let g = meta.groups.iter().find(|g| g.name == "Theirs").unwrap();
        assert_eq!((g.note.as_str(), g.studio_note.as_str(), g.by_studio), ("player's", "studio", false));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn groups_belong_to_a_profile() {
        let group = |name: &str, mods: &[&str], profile: Option<&str>| ModGroup {
            name: name.into(),
            mods: mods.iter().map(|m| m.to_string()).collect(),
            note: String::new(),
            profile: profile.map(String::from),
            ..Default::default()
        };
        let mut meta = ModMeta {
            groups: vec![group("Cars", &["A"], None), group("Lost", &["Z"], None), group("Mine", &["B"], Some("p2"))],
            ..Default::default()
        };
        let profiles = vec![("p1".to_string(), vec!["A".to_string()]), ("p2".to_string(), vec!["A".to_string(), "B".to_string()])];
        assert!(!adopt_shared_groups(&mut meta.clone(), None, &profiles), "with no profile active nothing moves");
        assert!(adopt_shared_groups(&mut meta, Some("p1"), &profiles));
        let names = |p: &str| scoped(&meta, Some(p)).groups.into_iter().map(|g| g.name).collect::<Vec<_>>();
        assert_eq!(names("p1"), vec!["Cars", "Lost"], "an old group goes where its mods are, else to the active profile");
        assert_eq!(names("p2"), vec!["Cars", "Mine"]);
        assert!(!adopt_shared_groups(&mut meta, Some("p1"), &profiles), "given out once");
    }

    #[test]
    fn a_file_that_does_not_read_is_never_written_over() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = dir();
        let bad = "{ \"notes\": { \"A\": \"my precious note\", } ";
        std::fs::write(path(&d), bad).unwrap();
        assert!(set_note(&d, "B", "new").is_err());
        assert!(set_in_group(&d, "G", &["B".into()], true).is_err());
        assert!(!take_out_of_groups(&d, &["a".to_string()].into_iter().collect(), &d.join("bak")));
        assert_eq!(std::fs::read_to_string(path(&d)).unwrap(), bad, "left as it was");
        assert_eq!(std::fs::read_to_string(path(&d).with_extension("unreadable.json")).unwrap(), bad);
        assert!(try_read(&d).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[cfg(windows)]
    #[test]
    fn a_held_file_is_never_written_over() {
        let _home = crate::zomboid_folder::empty_test_home();
        use std::os::windows::fs::OpenOptionsExt;
        let d = dir();
        set_note(&d, "A", "mine").unwrap();
        let before = std::fs::read_to_string(path(&d)).unwrap();
        let held = std::fs::OpenOptions::new().read(true).share_mode(0).open(path(&d)).unwrap();
        assert!(set_note(&d, "B", "new").is_err());
        drop(held);
        assert_eq!(std::fs::read_to_string(path(&d)).unwrap(), before);
        assert_eq!(set_note(&d, "B", "new").unwrap().notes.len(), 2);
        let _ = std::fs::remove_dir_all(&d);
    }

    /// A Zomboid folder with profile `p` active and the Agent installed.
    fn with_profile(p: &str) -> PathBuf {
        let d = dir();
        let inst = d.join("PZModStudio_Instances");
        std::fs::create_dir_all(&inst).unwrap();
        std::fs::write(inst.join(format!("{}.json", p)), format!(r#"{{"id":"{0}","name":"{0}","created_at":"","is_active":true,"active_mod_ids":[],"load_order":[]}}"#, p)).unwrap();
        std::fs::create_dir_all(d.join("mods").join(crate::studio_mods::AGENT)).unwrap();
        std::fs::create_dir_all(d.join("mods").join("Z_PZModStudio_MergedPatch")).unwrap();
        d
    }

    #[test]
    fn every_profile_has_the_studio_s_group_and_it_is_the_studio_s() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = with_profile("p1");
        let meta = read(&d);
        let g = meta.groups.iter().find(|g| g.name == crate::studio_mods::GROUP).expect("made");
        assert!(g.locked && g.by_studio && !g.studio_note.is_empty());
        assert_eq!(g.mods, vec!["Z_StudioLink", "Z_ClaudeAgent"], "the Link and what is installed");
        for id in ["Z_StudioLink", "Z_ClaudeAgent", "Z_PZModStudio_MergedPatch"] {
            assert!(meta.studio_notes.contains_key(id), "{}", id);
        }
        let group = crate::studio_mods::GROUP;
        assert!(rename_group(&d, group, "Mine").is_err());
        assert!(delete_group(&d, group).is_err());
        assert!(set_group_note(&d, group, "x").is_err());
        assert!(set_group_studio_note(&d, group, "x").is_err());
        assert!(set_in_group(&d, group, &["Z_ClaudeAgent".into()], false).is_err(), "no mod moves out");
        assert!(set_in_group(&d, "pz mod studio", &["Other".into()], true).is_err(), "nor in");
        assert!(set_studio_note(&d, "Z_ClaudeAgent", "mine now").is_err());
        assert!(set_studio_note(&d, "Z_PZModStudio_MergedPatch", "").is_err());
        set_in_group(&d, "Testing", &["Z_ClaudeAgent".into()], true).unwrap();
        assert!(rename_group(&d, "Testing", "PZ Mod Studio").is_err(), "its name is taken");
        // Hiding is the player's.
        let meta = set_group_hidden(&d, group, true).unwrap();
        assert!(meta.groups.iter().any(|g| g.name == group && g.hidden && g.locked));
        let meta = read(&d);
        assert!(meta.groups.iter().any(|g| g.name == group && g.hidden), "kept hidden when made again");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn hidden_mods_are_each_profile_s_own() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = with_profile("p1");
        let meta = set_mods_hidden(&d, &["A".into(), "\\B".into(), "A".into()], true).unwrap();
        assert_eq!(meta.hidden_mods, vec!["A", "B"]);
        assert!(meta.hidden.is_empty(), "the other profiles' are not handed out");
        let on_disk = std::fs::read_to_string(path(&d)).unwrap();
        assert!(on_disk.contains("\"p1\"") && !on_disk.contains("hidden_mods"), "{}", on_disk);
        // Another profile active: nothing hidden there.
        std::fs::remove_file(d.join("PZModStudio_Instances").join("p1.json")).unwrap();
        std::fs::write(d.join("PZModStudio_Instances").join("p2.json"), r#"{"id":"p2","name":"p2","created_at":"","is_active":true,"active_mod_ids":[],"load_order":[]}"#).unwrap();
        assert!(read(&d).hidden_mods.is_empty());
        std::fs::remove_file(d.join("PZModStudio_Instances").join("p2.json")).unwrap();
        std::fs::write(d.join("PZModStudio_Instances").join("p1.json"), r#"{"id":"p1","name":"p1","created_at":"","is_active":true,"active_mod_ids":[],"load_order":[]}"#).unwrap();
        assert_eq!(read(&d).hidden_mods, vec!["A", "B"]);
        let meta = set_mods_hidden(&d, &["A".into()], false).unwrap();
        assert_eq!(meta.hidden_mods, vec!["B"]);
        let gone: std::collections::HashSet<String> = ["b".to_string()].into_iter().collect();
        assert!(take_out_of_groups(&d, &gone, &d.join("bak")));
        assert!(read(&d).hidden_mods.is_empty(), "a mod gone leaves the hidden list");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn copied_groups_are_private_to_the_target_and_recheck_the_source() {
        let ids = vec![String::from("Viewpoint")];
        let mut all = ModMeta::default();
        all.groups.push(ModGroup { profile: Some("a".into()), name:"Fix".into(), mods:ids.clone(), note:"test".into(), ..Default::default() });
        assert!(copy_group(&mut all,"b","a","Fix",&[],"Fix").is_err());
        assert!(copy_group(&mut all,"b","a","Fix",&ids,"Fix").is_err());
        all.groups[0].shared = true;
        copy_group(&mut all,"b","a","Fix",&ids,"Fix").unwrap();
        assert!(!all.groups[1].shared);
        all.groups[0].shared = false;
        assert!(copy_group(&mut all,"b","a","Fix",&ids,"Other").is_err());
        all.groups[0].shared = true;
        assert!(copy_group(&mut all,"b","a","Fix",&ids,"fix").is_err());
        all.groups[1].mods.clear();
        assert_eq!(all.groups[0].mods,ids);
        assert_eq!(all.groups[1].note,"test");
    }

    #[test]
    fn mods_gone_leave_the_groups_and_the_notes_stay() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = dir();
        set_note(&d, "Gone", "my note").unwrap();
        set_in_group(&d, "Cars", &["A".into(), "Gone".into()], true).unwrap();
        set_in_group(&d, "Only", &["gone".into()], true).unwrap();
        let gone: std::collections::HashSet<String> = ["gone".to_string()].into_iter().collect();
        assert!(take_out_of_groups(&d, &gone, &d.join("bak")));
        let meta = read(&d);
        assert_eq!(meta.groups.len(), 1, "a group left empty goes");
        assert_eq!(meta.groups[0].mods, vec!["A"]);
        assert_eq!(meta.notes["Gone"], "my note");
        assert!(!take_out_of_groups(&d, &gone, &d.join("bak")), "nothing more to take out");
        set_in_group(&d, "Noted", &["gone2".into()], true).unwrap();
        set_group_note(&d, "noted", "keep these").unwrap();
        let gone: std::collections::HashSet<String> = ["gone2".to_string()].into_iter().collect();
        assert!(take_out_of_groups(&d, &gone, &d.join("bak")));
        let g = read(&d).groups.into_iter().find(|g| g.name == "Noted").expect("a group with the player's note stays");
        assert!(g.mods.is_empty());
        assert_eq!(g.note, "keep these");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn the_studio_never_drops_the_player_s_group_and_names_match_in_any_case() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = dir();
        set_in_group(&d, "My fixes", &["A".into()], true).unwrap();
        set_group_note(&d, "my fixes", "keep these").unwrap();
        set_in_group_by_studio(&d, "Doctor's", &["B".into()], true).unwrap();
        // The Studio takes the last mod out: the player's group and its note stay, its own goes.
        set_in_group_by_studio(&d, "MY FIXES", &["A".into()], false).unwrap();
        set_in_group_by_studio(&d, "doctor's", &["B".into()], false).unwrap();
        let meta = read(&d);
        assert_eq!(meta.groups.len(), 1);
        assert_eq!((meta.groups[0].name.as_str(), meta.groups[0].note.as_str()), ("My fixes", "keep these"));
        assert!(set_in_group_by_studio(&d, "Nobody", &["A".into()], false).is_err(), "taking out of a group that is not there says so");
        // Rename and delete find the group whatever the case, and say so when there is none.
        rename_group(&d, "my FIXES", "Fixes").unwrap();
        assert_eq!(read(&d).groups[0].name, "Fixes");
        assert!(rename_group(&d, "weapons", "Arms").is_err());
        assert!(delete_group(&d, "weapons").is_err());
        assert!(set_group_note(&d, "weapons", "x").is_err());
        delete_group(&d, "fixes").unwrap();
        assert!(read(&d).groups.is_empty());
        // The player emptying a group of their own still takes it away.
        set_in_group(&d, "Mine", &["A".into()], true).unwrap();
        set_in_group(&d, "Mine", &["A".into()], false).unwrap();
        assert!(read(&d).groups.is_empty());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_group_s_picture_is_copied_into_the_media_folder_and_checked() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = with_profile("p1");
        let src = d.join("pick");
        std::fs::create_dir_all(&src).unwrap();
        let png = src.join("Cover Art.PNG");
        std::fs::write(&png, [0x89, b'P', b'N', b'G', 1]).unwrap();
        set_in_group(&d, "My Cars!", &["A".into()], true).unwrap();
        let meta = set_group_image(&d, "my cars!", &png).unwrap();
        let file = meta.groups.iter().find(|g| g.name == "My Cars!").and_then(|g| g.image.clone()).expect("kept");
        assert!(file.ends_with(".png") && file.len() == 20, "named by its content: {}", file);
        let groups = crate::media::kind_dir(&crate::media::root().unwrap(), "groups").unwrap();
        let kept = groups.join(&file);
        assert!(kept.is_file(), "copied into the media folder");
        assert!(png.is_file(), "the picked file stays where it was");
        assert!(!d.join(GROUP_IMAGES_DIR).exists(), "nothing in the Zomboid folder");
        assert!(group_image_data_url(&d, &file).unwrap().starts_with("data:image/png;base64,"));
        assert!(group_image_data_url(&d, "../PZModStudio_ModMeta.json").is_err(), "never out of the folder");
        // Not a picture, too big.
        let txt = src.join("notes.txt");
        std::fs::write(&txt, "x").unwrap();
        assert!(set_group_image(&d, "My Cars!", &txt).is_err());
        let big = src.join("big.jpg");
        std::fs::write(&big, vec![0u8; (GROUP_IMAGE_MAX_BYTES + 1) as usize]).unwrap();
        assert!(set_group_image(&d, "My Cars!", &big).unwrap_err().contains("up to 5.0 MB"));
        // Replaced, removed, deleted: the copies stay for reuse, in use by nothing.
        let webp = src.join("b.webp");
        std::fs::write(&webp, b"RIFF\0\0\0\0WEBPVP8 ").unwrap();
        let meta = set_group_image(&d, "My Cars!", &webp).unwrap();
        let file2 = meta.groups.iter().find(|g| g.name == "My Cars!").and_then(|g| g.image.clone()).unwrap();
        assert!(file2.ends_with(".webp") && kept.exists());
        let meta = clear_group_image(&d, "My Cars!").unwrap();
        assert!(meta.groups.iter().all(|g| g.image.is_none()));
        let root = crate::media::root().unwrap();
        let listed = crate::media::list(&root, "groups").unwrap();
        assert_eq!(listed.len(), 2);
        assert!(listed.iter().all(|f| f.used_by.is_empty() && f.studio_made));
        // A renamed group keeps its picture; in use, it is not tidied.
        let meta = set_group_image(&d, "My Cars!", &png).unwrap();
        let file3 = meta.groups.iter().find(|g| g.name == "My Cars!").and_then(|g| g.image.clone()).unwrap();
        assert_eq!(file3, file, "the same picture again is the same file");
        let meta = rename_group(&d, "My Cars!", "Cars").unwrap();
        assert_eq!(meta.groups.iter().find(|g| g.name == "Cars").and_then(|g| g.image.clone()), Some(file3.clone()));
        assert_eq!(crate::media::unused(&root), vec![format!("pictures/groups/{}", file2)]);
        let _ = std::fs::remove_dir_all(&d);
        let _ = std::fs::remove_dir_all(crate::media::test_home());
    }

    #[test]
    fn old_group_pictures_move_into_the_media_folder_and_the_groups_follow() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = with_profile("p1");
        set_in_group(&d, "Cars", &["A".into()], true).unwrap();
        set_in_group(&d, "Guns", &["B".into()], true).unwrap();
        let old = d.join(GROUP_IMAGES_DIR);
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("cars-aaaaaa.png"), [0x89, b'P', b'N', b'G', 1]).unwrap();
        std::fs::write(old.join("guns-bbbbbb.png"), [0x89, b'P', b'N', b'G', 2]).unwrap();
        std::fs::write(old.join("mine.png"), [0x89, b'P', b'N', b'G', 3]).unwrap();
        let (mut all, active) = load(&d).unwrap();
        for g in &mut all.groups {
            g.image = match g.name.as_str() {
                "Cars" => Some("cars-aaaaaa.png".into()),
                "Guns" => Some("guns-bbbbbb.png".into()),
                _ => None,
            };
        }
        save(&d, &all, active.as_deref()).unwrap();
        // Another Zomboid folder's picture already has the name "guns-bbbbbb.png" with other bytes.
        let root = crate::media::root().unwrap();
        let groups = crate::media::kind_dir(&root, "groups").unwrap();
        std::fs::write(groups.join("guns-bbbbbb.png"), [0x89, b'P', b'N', b'G', 9]).unwrap();

        let out = crate::media::migrate_groups(&root, &d).unwrap();
        assert_eq!(out.moved, 2, "{:?}", out);
        assert_eq!(out.renamed.len(), 1);
        let meta = read(&d);
        let cars = meta.groups.iter().find(|g| g.name == "Cars").and_then(|g| g.image.clone()).unwrap();
        let guns = meta.groups.iter().find(|g| g.name == "Guns").and_then(|g| g.image.clone()).unwrap();
        assert_eq!(cars, "cars-aaaaaa.png", "the name kept");
        assert_eq!(guns, out.renamed[0].1, "the group points at the new name");
        assert_eq!(std::fs::read(groups.join(&guns)).unwrap(), [0x89, b'P', b'N', b'G', 2]);
        assert_eq!(std::fs::read(groups.join("guns-bbbbbb.png")).unwrap(), [0x89, b'P', b'N', b'G', 9], "the other untouched");
        assert!(old.join("mine.png").is_file(), "a file no group names stays where it is");
        assert!(!old.join("cars-aaaaaa.png").exists());
        assert!(group_image_data_url(&d, &cars).is_ok());
        // Once is enough: again changes nothing.
        let again = crate::media::migrate_groups(&root, &d).unwrap();
        assert_eq!(again, crate::media::Migrated::default());
        let _ = std::fs::remove_dir_all(&d);
        let _ = std::fs::remove_dir_all(crate::media::test_home());
    }

    #[test]
    fn a_group_s_colour_is_one_of_the_palette() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = with_profile("p1");
        set_in_group(&d, "UI", &["A".into()], true).unwrap();
        let meta = set_group_color(&d, "UI", Some("sky")).unwrap();
        assert_eq!(meta.groups.iter().find(|g| g.name == "UI").unwrap().color.as_deref(), Some("sky"));
        assert!(set_group_color(&d, "UI", Some("#ff0000")).is_err());
        let meta = set_group_color(&d, "UI", Some("")).unwrap();
        assert!(meta.groups.iter().find(|g| g.name == "UI").unwrap().color.is_none());
        let on_disk = std::fs::read_to_string(path(&d)).unwrap();
        assert!(!on_disk.contains("\"color\"") && !on_disk.contains("\"image\""), "nothing written when none: {}", on_disk);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn the_studio_s_group_takes_no_picture_or_colour() {
        let _home = crate::zomboid_folder::empty_test_home();
        let d = with_profile("p1");
        let png = d.join("a.png");
        std::fs::write(&png, b"png").unwrap();
        let group = crate::studio_mods::GROUP;
        read(&d);
        assert_eq!(set_group_image(&d, group, &png).unwrap_err(), STUDIO_OWN);
        assert_eq!(clear_group_image(&d, group).unwrap_err(), STUDIO_OWN);
        assert_eq!(set_group_color(&d, group, Some("sky")).unwrap_err(), STUDIO_OWN);
        assert!(!d.join(GROUP_IMAGES_DIR).exists(), "nothing copied");
        let _ = std::fs::remove_dir_all(&d);
        let _ = std::fs::remove_dir_all(crate::media::test_home());
    }
}
