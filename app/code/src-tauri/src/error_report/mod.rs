//! Everything someone needs to fix one error, in a single file you can hand to an AI agent.
//!
//! A player who hits a Lua error can read the mod's name in the Monitor, but fixing it means
//! knowing which game build they are on, what that mod ships, which other mod replaces the same
//! file, and what the failing file contains. All of that is already in the Studio; this gathers
//! it into one Markdown file, written for whoever reads it next — a person or an agent.

use crate::vfs::StudioPaths;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// What the Monitor knows about the error, handed back for the report.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ErrorReportRequest {
    /// The log line as the game wrote it.
    pub raw_error: String,
    /// The Studio's one-line reading of it.
    pub title: String,
    pub explanation: String,
    /// The mod the game blamed, when it named one.
    pub mod_name: Option<String>,
    /// The file named on the line, e.g. `NC_Main.lua`.
    pub source_file: Option<String>,
    /// Surrounding log lines the Monitor already had, oldest first.
    pub log_context: Vec<String>,
    /// The card's kind and values (`TranslatedErrorPayload::code` / `params`), for a card whose
    /// report is its own (`option_text`).
    pub code: Option<String>,
    pub params: std::collections::BTreeMap<String, String>,
}

/// What the Studio's own lines on a stack are, for a report not to pass them off as a cause. The
/// profiler wraps every event handler to clock it (its `fn` at PZModStudio_Profiler.lua is that
/// wrapper, calling the handler), so it is at the bottom of the stack of any error in a handler.
pub fn studio_frame_notes<'a>(lines: impl Iterator<Item = &'a str>) -> Vec<&'static str> {
    let mut notes = Vec::new();
    let mut after_lua = false;
    for line in lines {
        let t = line.trim();
        let first = !after_lua;
        after_lua = t.starts_with("Lua(");
        // The first Lua line of a stack is where it failed: the Studio's code there is the one to look at.
        if !t.starts_with("Lua(") || first {
            continue;
        }
        let profiler = t.contains("(MOD:PZ Mod Studio - Mod Profiler)") || t.contains("(MOD:PZ Mod Studio Profiler)") || t.contains("PZModStudio_Profiler.lua");
        if profiler && !notes.contains(&PROFILER_NOTE) {
            notes.push(PROFILER_NOTE);
        } else if !profiler && t.contains("PZModStudio_") && !notes.contains(&LINK_NOTE) {
            notes.push(LINK_NOTE);
        }
    }
    notes
}

const PROFILER_NOTE: &str = "`PZModStudio_Profiler.lua` (PZ Mod Studio - Mod Profiler) is PZ Mod Studio's measuring wrapper: it wraps every event handler to time it, so it is at the bottom of the stack of any error in a handler. It only calls the handler; it is not the cause.";
const LINK_NOTE: &str = "Other `PZModStudio_*.lua` lines are PZ Mod Studio's own code (its Link mod). Below the first Lua line of a stack they are callers, not where it failed: the step that failed is the first Lua line.";

/// The report of the `option_text` card, for the author of the mod whose option labels have a bare
/// `%`: every sentence from what the log and the mod's files show.
fn option_text_report(paths: &StudioPaths, req: &ErrorReportRequest) -> String {
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let p = |k: &str| req.params.get(k).cloned().unwrap_or_default();
    let labels: Vec<crate::sandbox::option_text::OptionLabel> = serde_json::from_str(&p("labelsJson")).unwrap_or_default();
    let blocks: Vec<serde_json::Value> = serde_json::from_str(&p("logJson")).unwrap_or_default();
    let named = !p("named").is_empty();
    let mut mods: Vec<(String, String)> = Vec::new();
    for l in &labels {
        if !mods.iter().any(|(id, _)| *id == l.mod_id) {
            mods.push((l.mod_id.clone(), l.mod_name.clone()));
        }
    }
    let mut out = String::new();
    out.push_str("# Project Zomboid: mod option labels with a % the game cannot format\n\n");
    out.push_str("Written by PZ Mod Studio from the player's own install and log.\n\n");
    out.push_str(&format!("- Game build: {}\n", game_build(paths).unwrap_or_else(|| "unknown".to_string())));
    let slot = p("slot");
    let slot = if slot.is_empty() { String::new() } else { format!(", where the game writes {}", slot) };
    out.push_str(&format!("- Errors: {} at `{}`{} ({})\n", p("count"), p("where"), slot, p("seen")));
    if named {
        out.push_str("- Matched: the labels below give exactly these errors, one for each label each time the page is built.\n");
    } else if labels.is_empty() {
        out.push_str("- Not matched: no label of the mods switched on gives these errors (a label made in code cannot be read without running it). No mod is named.\n");
    } else {
        out.push_str("- Not matched: the labels below fail the same way, but they do not give these errors one for one. No mod is named.\n");
    }
    out.push('\n');
    out.push_str("## What happens\n\n");
    out.push_str(
        "The game's Options > Mods page (`MainOptions:addModOptionsPanel`) writes every mod option label with \
         `getText(label)`. `Translator.getText` formats the text with Java's `String.format`, where `%` starts a \
         placeholder: a label given as plain text with a bare `%` fails there. The game's warning about it \
         (`DebugLogStream.printException`) formats a message holding the same label and fails too, and that failure \
         reaches Lua as an error in the game's own file, with no mod on the stack. The game logs it and goes on.\n\n",
    );
    for (id, name) in &mods {
        out.push_str(&format!("## {}{}\n\n", if named { "" } else { "Labels found in " }, name));
        out.push_str(&format!("- Mod id: `{}`\n", id));
        if let Some(m) = catalog.mods.iter().find(|m| m.id == *id) {
            if let Some(v) = &m.info.mod_version {
                out.push_str(&format!("- Mod version: {}\n", v));
            }
            if let crate::catalog::ModSource::Workshop { workshop_id } = &m.source {
                out.push_str(&format!("- Steam Workshop item {} (https://steamcommunity.com/sharedfiles/filedetails/?id={})\n", workshop_id, workshop_id));
            }
        }
        out.push('\n');
        for l in labels.iter().filter(|l| l.mod_id == *id) {
            out.push_str(&format!("- `{}:{}`: \"{}\" gives `{}`\n  ```lua\n  {}\n  ```\n", l.file, l.line, l.text, l.fail.said(), l.source));
        }
        out.push('\n');
    }
    out.push_str("## The fix\n\n");
    match labels.first() {
        Some(l) => out.push_str(&format!(
            "Write `%%` for each percent sign in those labels: `\"{}\"` shows as \"{}\". ",
            crate::sandbox::option_text::escaped(&l.text),
            l.text
        )),
        None => out.push_str("Write `%%` for each percent sign in the label. "),
    }
    out.push_str(
        "A translation key works too (`getText` then formats the translation, and the warning names the key, which has no `%`), \
         but a bare `%` in the translation text still makes the game warn: write `%%` there as well.\n\n",
    );
    out.push_str("## The log\n\n");
    for b in &blocks {
        out.push_str(&format!("{} time(s) `{}`; the first, as the game wrote it:\n\n```\n", b["count"], b["said"].as_str().unwrap_or("")));
        for line in b["lines"].as_array().into_iter().flatten().filter_map(|v| v.as_str()) {
            out.push_str(line.trim_end());
            out.push('\n');
        }
        out.push_str("```\n\n");
    }
    let all: Vec<String> = blocks.iter().flat_map(|b| b["lines"].as_array().cloned().unwrap_or_default()).filter_map(|v| v.as_str().map(str::to_string)).collect();
    for note in studio_frame_notes(all.iter().map(String::as_str)) {
        out.push_str(&format!("{}\n\n", note));
    }
    out.push_str("---\n\nWritten by PZ Mod Studio.\n");
    out
}

/// Biggest file worth pasting whole; beyond that the report says where it is instead.
const MAX_INLINE_BYTES: u64 = 120 * 1024;

/// version.txt's line ("42.21.0 <rev>") while the installed jar is that build; the jar's build
/// when Steam updated the game since it last ran (version.txt is written at start-up).
fn game_build(paths: &StudioPaths) -> Option<String> {
    use crate::load_order::mod_info::{installed_jar_game_version, version_dir_int};
    let jar = installed_jar_game_version();
    if let Ok(dir) = crate::zomboid_folder::resolve(&paths.user_zomboid_dir) {
        if let Ok(text) = std::fs::read_to_string(dir.join("version.txt")) {
            let first = text.lines().next().unwrap_or("").trim().to_string();
            if !first.is_empty() {
                let last_run = first.split_whitespace().next().and_then(version_dir_int);
                return match jar {
                    Some(v) if Some(v) != last_run => Some(format!(
                        "{} (installed; the last session ran {})",
                        crate::catalog::modinfo::format_game_version(v),
                        first
                    )),
                    _ => Some(first),
                };
            }
        }
    }
    jar.map(crate::catalog::modinfo::format_game_version)
}

/// Every file called `file_name` the game loads from a mod on this build, by its path under
/// `media/`: the same path in `common/` and in the version folder is one file (the version
/// folder's wins, as in the game); two paths with that name are two files (B42 loads both
/// `client/X.lua` and `server/X.lua`), and a log line names only the file, never its folder.
/// Sorted by path.
fn find_loaded_files(root: &Path, game: Option<u32>, file_name: &str) -> Vec<PathBuf> {
    let Some(wanted) = file_name.rsplit(['/', '\\']).next().map(str::to_lowercase).filter(|w| !w.is_empty()) else {
        return Vec::new();
    };
    let mut found: std::collections::BTreeMap<String, PathBuf> = std::collections::BTreeMap::new();
    for layer in crate::load_order::mod_info::media_layers_for_build(root, game) {
        let media = layer.join("media");
        for entry in walkdir::WalkDir::new(&media).max_depth(12).into_iter().filter_map(Result::ok) {
            if entry.file_type().is_file() && entry.file_name().to_string_lossy().to_lowercase() == wanted {
                let rel = entry.path().strip_prefix(&media).unwrap_or(entry.path()).to_string_lossy().replace('\\', "/").to_lowercase();
                found.insert(rel, entry.into_path());
            }
        }
    }
    found.into_values().collect()
}

/// The line the error gives in `file_name`, from the line or the lines around it:
/// `(Main.lua:54)` / `Main.lua:54` or Kahlua's `file: Main.lua line # 54`.
fn error_line_in(req: &ErrorReportRequest, file_name: &str) -> Option<usize> {
    let name = file_name.rsplit(['/', '\\']).next()?.to_lowercase();
    let digits = |rest: &str| -> Option<usize> {
        let n: String = rest.trim_start().chars().take_while(|c| c.is_ascii_digit()).collect();
        n.parse().ok().filter(|n| *n > 0)
    };
    for line in std::iter::once(req.raw_error.as_str()).chain(req.log_context.iter().map(String::as_str)) {
        let lower = line.to_lowercase();
        let mut from = 0;
        while let Some(at) = lower[from..].find(&name) {
            let rest = &lower[from + at + name.len()..];
            if let Some(n) = rest.strip_prefix(':').and_then(digits) {
                return Some(n);
            }
            if let Some(n) = rest.trim_start().strip_prefix("line #").and_then(digits) {
                return Some(n);
            }
            from += at + name.len();
        }
    }
    None
}

/// Whether `file` has a line `line`.
fn has_line(file: &Path, line: usize) -> bool {
    std::fs::read(file).map(|b| String::from_utf8_lossy(&b).lines().count() >= line).unwrap_or(false)
}

/// Whether a mod ships `media/<rel>` in the folders the game loads on this build.
fn ships_path(root: &Path, game: Option<u32>, relative: &str) -> bool {
    let rel = relative.replace('\\', "/");
    let Some(rel) = rel.strip_prefix("media/") else { return false };
    crate::load_order::mod_info::media_layers_for_build(root, game).iter().any(|l| l.join("media").join(rel).is_file())
}

/// What ties the mod to the error, said plainly: the game wrote it on the line, it was only in the
/// stack frame above, or the Studio found it (owner of a text key, of a replaced file).
fn naming_evidence(req: &ErrorReportRequest, m: &crate::catalog::CatalogMod) -> &'static str {
    let line = req.raw_error.to_lowercase();
    if req.params.get("variant").is_some_and(|v| v == "above") {
        "the game named it in the stack frame just above this line, not on the line itself; whether it is the cause, the lines around it say"
    } else if formatting_key(&req.raw_error).is_some() {
        "the Studio found the text's key in its translation files; the line names only the key"
    } else if line.contains(&format!("(mod:{})", m.name.to_lowercase())) || line.contains(&m.name.to_lowercase()) || line.contains(&m.id.to_lowercase()) {
        "the game named it on this line"
    } else {
        "the Studio tied it to this line from the lines around it (the line itself does not name it)"
    }
}

/// `media/...` path of a file inside a mod, which is how the game refers to it.
fn media_path(file: &Path) -> Option<String> {
    let text = file.to_string_lossy().replace('\\', "/");
    let at = text.to_lowercase().find("/media/")?;
    Some(text[at + 1..].to_string())
}

/// The text key in `... ERROR: Formatting "Sandbox_NeatLockpicking_X"` (a bare `%`) or
/// `... ERROR: Missing arguments for "UI_trait_X"` (a `%` that looks like a placeholder).
pub fn formatting_key(line: &str) -> Option<String> {
    let rest = line.split("Formatting \"").nth(1).or_else(|| line.split("Missing arguments for \"").nth(1))?;
    let key = rest.split('"').next()?.trim();
    (!key.is_empty() && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.')).then(|| key.to_string())
}

/// Every key of the active mods' translation files (English and the game's language) and the
/// display name of the mod that ships it, the last-loading one winning as in the game; kept until
/// the mod list file changes.
static TRANSLATION_OWNERS: std::sync::Mutex<Option<(Option<std::time::SystemTime>, std::collections::HashMap<String, String>)>> = std::sync::Mutex::new(None);

/// The mod whose translation file holds `key`: a Translator warning names only the text, so
/// this is how the Monitor's card and the per-mod counts get to the mod behind it.
pub fn translation_owner(key: &str) -> Option<String> {
    // Tests see no installed mods, except the ones run against this PC (PZMS_ZOMBOID_DIR).
    if cfg!(test) && std::env::var("PZMS_ZOMBOID_DIR").is_err() {
        return None;
    }
    let paths = crate::vfs::studio_paths();
    let stamp = std::fs::metadata(&paths.mod_list_ini_path).and_then(|m| m.modified()).ok();
    let mut cache = TRANSLATION_OWNERS.lock().ok()?;
    if cache.as_ref().map(|(s, _)| *s != stamp).unwrap_or(true) {
        *cache = Some((stamp, translation_index(&paths)));
    }
    cache.as_ref()?.1.get(key).cloned()
}

fn translation_index(paths: &StudioPaths) -> std::collections::HashMap<String, String> {
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active: Vec<String> = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
        .map(|d| d.active_mods)
        .unwrap_or_default();
    let language = game_language(&paths.user_zomboid_dir).to_lowercase();
    let game = catalog.game_version_int();
    // The keys of the Translate files (English and the game's language) under these folders.
    let keys_under = |layers: Vec<std::path::PathBuf>| -> Vec<String> {
        let mut keys = Vec::new();
        for layer in layers {
            let dir = layer.join("media").join("lua").join("shared").join("Translate");
            for e in walkdir::WalkDir::new(&dir).into_iter().filter_map(|e| e.ok()) {
                let lower = e.path().to_string_lossy().replace('\\', "/").to_lowercase();
                let ours = lower.contains("/translate/en/") || lower.contains(&format!("/translate/{}/", language));
                if !e.file_type().is_file() || !ours || !(lower.ends_with(".txt") || lower.ends_with(".json")) {
                    continue;
                }
                let Ok(bytes) = std::fs::read(e.path()) else { continue };
                for line in String::from_utf8_lossy(&bytes).lines() {
                    // `Key = "text",` in a .txt, `"Key": "text",` in a .json.
                    let t = line.trim_start().trim_start_matches('"');
                    let key: String = t.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '.').collect();
                    let after = t[key.len()..].trim_start().trim_start_matches('"').trim_start();
                    if !key.is_empty() && (after.starts_with('=') || after.starts_with(':')) {
                        keys.push(key);
                    }
                }
            }
        }
        keys
    };
    let mut owners = std::collections::HashMap::new();
    let mut on: std::collections::HashSet<String> = std::collections::HashSet::new();
    for entry in &active {
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        on.insert(m.id.clone());
        for key in keys_under(crate::load_order::mod_info::media_layers_for_build(Path::new(&m.root_dir), game)) {
            owners.insert(key, m.name.clone());
        }
    }
    // A key no active mod ships: the one installed mod that does (a log of a session played with
    // another list: the brain reads every session the game kept), unless the game has it too or
    // more than one mod ships it. Measured on 66 session logs (2026-11-18): 56 of 84 text cards
    // named nobody, every one of them a key of exactly one installed mod.
    let game_keys: std::collections::HashSet<String> = keys_under(vec![std::path::PathBuf::from(&paths.pz_install_dir)]).into_iter().collect();
    let mut elsewhere: std::collections::HashMap<String, Vec<String>> = std::collections::HashMap::new();
    for m in catalog.mods.iter().filter(|m| m.shadowed_by.is_none() && !on.contains(&m.id)) {
        for key in keys_under(crate::load_order::mod_info::media_layers_for_build(Path::new(&m.root_dir), game)) {
            if owners.contains_key(&key) || game_keys.contains(&key) {
                continue;
            }
            let names = elsewhere.entry(key).or_default();
            if !names.contains(&m.name) {
                names.push(m.name.clone());
            }
        }
    }
    for (key, names) in elsewhere {
        if let [only] = names.as_slice() {
            owners.insert(key, only.clone());
        }
    }
    owners
}

/// Where a translation key is defined: which mod, which file, the line.
#[derive(Debug, Clone, PartialEq)]
struct KeyHit {
    key: String,
    mod_id: String,
    mod_name: String,
    file: String,
    line: String,
}

/// The game's language (`language=` in Zomboid/options.ini), "EN" when it says nothing.
fn game_language(user_zomboid_dir: &str) -> String {
    crate::zomboid_folder::resolve(user_zomboid_dir)
        .ok()
        .and_then(|d| std::fs::read_to_string(d.join("options.ini")).ok())
        .and_then(|t| t.lines().find_map(|l| l.strip_prefix("language=").map(|v| v.trim().to_uppercase())))
        .filter(|l| !l.is_empty())
        .unwrap_or_else(|| "EN".to_string())
}

/// Looks for each key in the translation files of the active mods (`media/lua/shared/Translate`
/// of the folders the build loads, .txt and .json), last-loading mod first as the game reads them,
/// and within a mod the player's language first, then English, then the rest.
fn find_translation_keys(catalog: &crate::catalog::ModCatalog, active: &[String], keys: &[String], language: &str) -> Vec<KeyHit> {
    let mut hits: Vec<KeyHit> = Vec::new();
    let game = catalog.game_version_int();
    let rank = |lower: &str| {
        if lower.contains(&format!("/translate/{}/", language.to_lowercase())) {
            0
        } else if lower.contains("/translate/en/") {
            1
        } else {
            2
        }
    };
    for entry in active.iter().rev() {
        if hits.len() == keys.len() {
            break;
        }
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        let mut files: Vec<(usize, PathBuf)> = Vec::new();
        for layer in crate::load_order::mod_info::media_layers_for_build(Path::new(&m.root_dir), game) {
            let dir = layer.join("media").join("lua").join("shared").join("Translate");
            for e in walkdir::WalkDir::new(&dir).into_iter().filter_map(|e| e.ok()) {
                let lower = e.path().to_string_lossy().replace('\\', "/").to_lowercase();
                if e.file_type().is_file() && (lower.ends_with(".txt") || lower.ends_with(".json")) {
                    files.push((rank(&lower), e.path().to_path_buf()));
                }
            }
        }
        files.sort_by_key(|(r, _)| *r);
        for (_, path) in &files {
            let path = path.as_path();
            let Ok(text) = std::fs::read_to_string(path) else { continue };
            for key in keys {
                if hits.iter().any(|h| &h.key == key) {
                    continue;
                }
                let quoted = format!("\"{}\"", key);
                if let Some(line) = text.lines().find(|l| {
                    let t = l.trim_start();
                    (t.starts_with(key.as_str()) && t[key.len()..].trim_start().starts_with('=')) || t.starts_with(&quoted)
                }) {
                    hits.push(KeyHit {
                        key: key.clone(),
                        mod_id: m.id.clone(),
                        mod_name: m.name.clone(),
                        file: media_path(path).unwrap_or_else(|| path.to_string_lossy().to_string()),
                        line: line.to_string(),
                    });
                }
            }
        }
    }
    hits
}

/// One Markdown file: what broke, on what, in which mod, with the code.
/// One error the game attributed to a mod in a log: where it was first seen, its line, the mod
/// and how many times the same error came (the game writes it again every frame; the frame stamps
/// `f:N` and `st:N` are not part of what it says).
#[derive(Debug, Clone, PartialEq)]
pub struct AttributedError {
    pub at: usize,
    pub line: String,
    pub mod_name: String,
    pub times: usize,
}

/// The errors and warnings of a log the game attributed to a mod (on the line or in its
/// "overrides" lines at startup), once per mod and wording, in log order.
pub fn attributed_errors(lines: &[&str]) -> Vec<AttributedError> {
    let mut blame = crate::sandbox::ModBlame::default();
    let mut out: Vec<AttributedError> = Vec::new();
    let mut seen: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    for (i, line) in lines.iter().enumerate() {
        blame.observe(line);
        if !(line.starts_with("ERROR") || line.starts_with("WARN")) {
            continue;
        }
        if let Some(name) = blame.of(line) {
            let key = format!("{}|{}", name, crate::sandbox::without_frame_stamp(line).chars().take(80).collect::<String>());
            match seen.get(&key) {
                Some(&at) => out[at].times += 1,
                None => {
                    seen.insert(key, out.len());
                    out.push(AttributedError { at: i, line: (*line).to_string(), mod_name: name, times: 1 });
                }
            }
        }
    }
    out
}

pub fn build(paths: &StudioPaths, req: &ErrorReportRequest) -> Result<String, String> {
    if req.code.as_deref() == Some("option_text") {
        return Ok(option_text_report(paths, req));
    }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active: Vec<String> = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
        .map(|d| d.active_mods)
        .unwrap_or_default();

    let game = catalog.game_version_int();
    let is_on = |m: &crate::catalog::CatalogMod| active.iter().any(|a| catalog.resolve(a.trim()).is_some_and(|x| x.id == m.id));
    // The copy the game loads (not one another copy hides), switched on when one is; a name two
    // mods share names neither.
    let (blamed, ambiguous) = match req.mod_name.as_deref() {
        None => (None, Vec::new()),
        Some(name) => {
            let named: Vec<&crate::catalog::CatalogMod> = catalog
                .mods
                .iter()
                .filter(|m| m.shadowed_by.is_none() && (m.name.eq_ignore_ascii_case(name) || m.id.eq_ignore_ascii_case(name)))
                .collect();
            let pool: Vec<&crate::catalog::CatalogMod> = if named.iter().any(|m| is_on(m)) { named.into_iter().filter(|m| is_on(m)).collect() } else { named };
            let mut ids: Vec<String> = pool.iter().map(|m| m.id.clone()).collect();
            ids.dedup();
            if ids.len() == 1 { (pool.first().copied(), Vec::new()) } else { (None, ids) }
        }
    };

    let mut out = String::new();
    out.push_str("# Project Zomboid mod error\n\n");
    out.push_str(
        "This file was written by PZ Mod Studio so the error below can be fixed without the \
         machine it happened on. Everything here was read from the player's own install.\n\n",
    );

    // ---------------------------------------------------------------- what to do with it
    out.push_str("## What is being asked\n\n");
    out.push_str(
        "Work out why this error happens and propose a fix. A fix is either a corrected copy of \
         the file shown below, or a short patch the player can apply; say which lines change and \
         why. If the cause is that the mod was written for Build 41 and this is Build 42, say \
         which call changed and what replaces it. If it cannot be fixed from the outside — the \
         mod needs its author — say that plainly instead of guessing.\n\n",
    );

    // ---------------------------------------------------------------- the error
    out.push_str("## The error\n\n");
    out.push_str(&format!("{}\n\n", req.title));
    if !req.explanation.is_empty() && req.explanation != req.title {
        out.push_str(&format!("{}\n\n", req.explanation));
    }
    out.push_str("As the game wrote it:\n\n```\n");
    out.push_str(req.raw_error.trim());
    out.push_str("\n```\n\n");

    if !req.log_context.is_empty() {
        out.push_str("Lines around it in `console.txt`:\n\n```\n");
        for line in &req.log_context {
            out.push_str(line.trim_end());
            out.push('\n');
        }
        out.push_str("```\n\n");
    }
    // The Studio's own lines on a stack, said for what they are.
    for note in studio_frame_notes(std::iter::once(req.raw_error.as_str()).chain(req.log_context.iter().map(String::as_str))) {
        out.push_str(&format!("{}\n\n", note));
    }

    // ---------------------------------------------------------------- the setup
    out.push_str("## The setup\n\n");
    out.push_str(&format!(
        "- Game build: {}\n",
        game_build(paths).unwrap_or_else(|| "unknown".to_string())
    ));
    out.push_str(&format!("- Mods switched on now (the list today, which may differ from the session's): {}\n", active.len()));
    out.push_str(&format!("- Mods installed: {}\n\n", catalog.mods.len()));

    // ---------------------------------------------------------------- the mod
    match blamed {
        None if !ambiguous.is_empty() => {
            out.push_str(&format!(
                "## The mod\n\nThe log names **{}**, a name more than one installed mod has ({}); the report does not pick one.\n\n",
                req.mod_name.as_deref().unwrap_or(""),
                ambiguous.iter().map(|i| format!("`{}`", i)).collect::<Vec<_>>().join(", ")
            ));
        }
        None => {
            if let Some(name) = &req.mod_name {
                out.push_str(&format!(
                    "## The mod\n\nThe game blamed **{}**, which is not in the Studio's catalogue \
                     any more (it may have been removed since).\n\n",
                    name
                ));
            } else {
                out.push_str("## The mod\n\nThe game did not name a mod on this line.\n\n");
            }
        }
        Some(m) => {
            out.push_str(&format!("## The mod: {}\n\n", m.name));
            out.push_str(&format!("- How it was named: {}\n", naming_evidence(req, m)));
            out.push_str(&format!("- Mod id: `{}`\n", m.id));
            if let Some(v) = &m.info.mod_version {
                out.push_str(&format!("- Mod version: {}\n", v));
            }
            if let Some(a) = &m.info.author {
                out.push_str(&format!("- Author: {}\n", a));
            }
            match &m.source {
                crate::catalog::ModSource::Workshop { workshop_id } => {
                    out.push_str(&format!(
                        "- From the Steam Workshop, item {} (https://steamcommunity.com/sharedfiles/filedetails/?id={})\n",
                        workshop_id, workshop_id
                    ));
                }
                _ => out.push_str("- Installed locally, not from the Workshop\n"),
            }
            out.push_str(&format!("- Folder: `{}`\n", m.root_dir));
            if !m.version_folders.is_empty() {
                out.push_str(&format!(
                    "- Build folders it ships: {}{}\n",
                    m.version_folders.join(", "),
                    if m.has_common { " (plus common/)" } else { "" }
                ));
            }
            if let (Some(min), Some(max)) = (m.info.version_min, m.info.version_max) {
                out.push_str(&format!("- Declares it runs on builds {} to {}\n", min, max));
            }
            if !m.info.require.is_empty() {
                out.push_str(&format!("- Requires: {}\n", m.info.require.join(", ")));
            }
            out.push('\n');
        }
    }

    // ---------------------------------------------------------------- the file
    let candidates: Vec<PathBuf> = blamed
        .zip(req.source_file.as_ref())
        .map(|(m, file)| find_loaded_files(Path::new(&m.root_dir), game, file))
        .unwrap_or_default();
    let shown_path = |file: &Path| media_path(file).unwrap_or_else(|| file.to_string_lossy().to_string());
    // The log gives the file's name only. With two loaded files of that name, the one that has
    // the error's line is the file when it is the only one; otherwise all of them are shown.
    let mut files: Vec<PathBuf> = candidates.clone();
    if candidates.len() > 1 {
        let file_name = req.source_file.as_deref().unwrap_or_default();
        let line = error_line_in(req, file_name);
        let listed: Vec<String> = candidates.iter().map(|f| format!("`{}`", shown_path(f))).collect();
        let covering: Vec<PathBuf> = line.map(|n| candidates.iter().filter(|f| has_line(f, n)).cloned().collect()).unwrap_or_default();
        if covering.len() == 1 {
            out.push_str(&format!(
                "The mod has {} files called `{}` that the game loads: {}. The log gives only the file's name, not its folder; \
                 the one below is shown because it is the only one with a line {}.\n\n",
                candidates.len(),
                file_name,
                listed.join(", "),
                line.unwrap_or_default()
            ));
            files = covering;
        } else {
            out.push_str(&format!(
                "## The files\n\nThe mod has {} files called `{}` that the game loads: {}. The log gives only the file's \
                 name, not its folder, so which of them failed is not known{}. Each one follows.\n\n",
                candidates.len(),
                file_name,
                listed.join(", "),
                match line {
                    Some(n) => format!(" (line {} is in {} of them)", n, covering.len()),
                    None => String::new(),
                }
            ));
        }
    }

    for file in &files {
        let relative = shown_path(file);
        let heading = if files.len() > 1 { "###" } else { "##" };
        out.push_str(&format!("{} The file: `{}`\n\n", heading, relative));

        // Another mod replacing the same file (the same path under media/, not only the same
        // name) is the usual cause of "it worked on its own".
        let same_path: Vec<&str> = catalog
            .mods
            .iter()
            .filter(|other| {
                other.shadowed_by.is_none()
                    && other.id != blamed.map(|b| b.id.clone()).unwrap_or_default()
                    && is_on(other)
                    && ships_path(Path::new(&other.root_dir), game, &relative)
            })
            .map(|m| m.name.as_str())
            .collect();
        if !same_path.is_empty() {
            out.push_str(&format!(
                "Other mods that are switched on ship a file at the same path ({}): {}. Only one copy \
                 of a given path is read by the game.\n\n",
                relative,
                same_path.join(", ")
            ));
        }

        let size = std::fs::metadata(file).map(|m| m.len()).unwrap_or(0);
        if size > MAX_INLINE_BYTES {
            out.push_str(&format!(
                "The file is {}, too big to include here. It is at `{}`.\n\n",
                crate::disk_usage::size_text(size),
                file.display()
            ));
        } else {
            match std::fs::read_to_string(file) {
                Ok(text) => {
                    out.push_str("```lua\n");
                    out.push_str(text.trim_end());
                    out.push_str("\n```\n\n");
                }
                Err(e) => out.push_str(&format!("The file could not be read: {}\n\n", e)),
            }
        }
    }
    if files.is_empty() {
        if let Some(file) = req.source_file.as_ref().filter(|f| !f.ends_with(".java")) {
            // A .java name is the game's own class the stack went through, never a mod's file.
            out.push_str(&format!(
                "## The file\n\nThe error names `{}`, which was not found inside the mod's folder.\n\n",
                file
            ));
        }
    }

    // ---------------------------------------------------------------- translation texts
    // `Formatting "Sandbox_X_Y"` names the text, not the mod: the mod is whoever ships that key.
    let mut keys: Vec<String> = Vec::new();
    for line in std::iter::once(req.raw_error.as_str()).chain(req.log_context.iter().map(String::as_str)) {
        if let Some(key) = formatting_key(line) {
            if !keys.contains(&key) {
                keys.push(key);
            }
        }
    }
    if !keys.is_empty() {
        let found = find_translation_keys(&catalog, &active, &keys, &game_language(&paths.user_zomboid_dir));
        out.push_str("## The texts\n\n");
        out.push_str(
            "The game formats every translated text with Java's String.format, where `%` starts a \
             placeholder. A text with a bare `%` (\"50%\", \"(%)\") makes that throw; the game catches \
             it, logs this warning and shows the text unformatted, so nothing else breaks. The fix \
             is in the mod's translation file: write `%%` for a literal percent sign.\n\n",
        );
        for key in &keys {
            match found.iter().find(|f| &f.key == key) {
                Some(f) => out.push_str(&format!(
                    "- `{}`: **{}** (`{}`), `{}`:\n  ```\n  {}\n  ```\n",
                    key, f.mod_name, f.mod_id, f.file, f.line.trim()
                )),
                None => out.push_str(&format!("- `{}`: not found in the translation files of the mods switched on\n", key)),
            }
        }
        out.push('\n');
    }

    out.push_str("---\n\nWritten by PZ Mod Studio.\n");
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_error_the_game_writes_every_frame_is_listed_once_with_its_count() {
        let lines = [
            "ERROR: General      f:101> Lua((MOD:Fancy Handwork)).FHhandleKeybinds> Exception thrown",
            "ERROR: General      f:102> Lua((MOD:Fancy Handwork)).FHhandleKeybinds> Exception thrown",
            "ERROR: General      f:2103, st:1,234> Lua((MOD:Fancy Handwork)).FHhandleKeybinds> Exception thrown",
            "ERROR: General      f:2104> Lua((MOD:Other Mod)).doIt> Exception thrown",
        ];
        let found = attributed_errors(&lines);
        assert_eq!(found.len(), 2, "{:?}", found);
        assert_eq!((found[0].mod_name.as_str(), found[0].times, found[0].at), ("Fancy Handwork", 3, 0));
        assert_eq!((found[1].mod_name.as_str(), found[1].times), ("Other Mod", 1));
    }

    fn paths(root: &Path) -> StudioPaths {
        StudioPaths {
            pz_install_dir: String::new(),
            workshop_dir: root.join("workshop").to_string_lossy().to_string(),
            user_zomboid_dir: root.to_string_lossy().to_string(),
            mod_list_ini_path: root.join("mods").join("default.txt").to_string_lossy().to_string(),
            carrier_workshop_id: None,
            is_valid: true,
        }
    }


    /// The Monitor's cards for many session logs, one JSON line per card with the log line that
    /// made it, to check by hand which mod each card names.
    /// PZMS_LOG_LIST=<file with one log path per line> PZMS_CARDS_OUT=<jsonl>
    /// cargo test --lib live_cards_of_many_logs -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_cards_of_many_logs() {
        use std::io::{BufRead, Write};
        let (Ok(list), Ok(out)) = (std::env::var("PZMS_LOG_LIST"), std::env::var("PZMS_CARDS_OUT")) else {
            println!("PZMS_LOG_LIST / PZMS_CARDS_OUT not set");
            return;
        };
        let mut w = std::fs::File::create(&out).unwrap();
        let mut total = 0;
        for log in std::fs::read_to_string(&list).unwrap().lines().filter(|l| !l.trim().is_empty()) {
            let Ok(file) = std::fs::File::open(log.trim()) else { continue };
            let mut reader = std::io::BufReader::new(file);
            let mut maker = crate::sandbox::CardMaker::new();
            let mut buf: Vec<u8> = Vec::new();
            let mut idx = 0usize;
            let emit = |card: crate::sandbox::TranslatedErrorPayload, idx: usize, w: &mut std::fs::File| {
                let v = serde_json::json!({ "log": log.trim(), "at": idx, "mod": card.mod_name, "code": card.code, "title": card.title, "raw": card.raw_error, "called_from": card.called_from, "id": card.id });
                writeln!(w, "{}", v).unwrap();
            };
            while reader.read_until(b'\n', &mut buf).unwrap_or(0) > 0 {
                let line = String::from_utf8_lossy(&buf).trim_end().to_string();
                buf.clear();
                for card in maker.line(&line) {
                    emit(card, idx, &mut w);
                    total += 1;
                }
                idx += 1;
            }
            if let Some(card) = maker.flush() {
                emit(card, idx, &mut w);
                total += 1;
            }
        }
        println!("{} cards", total);
    }

    /// Writes a report from a real install and a real console.txt, and prints it.
    /// PZMS_PZ_DIR=... PZMS_WORKSHOP_DIR=... PZMS_ZOMBOID_DIR=... PZMS_CONSOLE=...
    /// cargo test report_from_a_real_error -- --ignored --nocapture
    #[test]
    #[ignore]
    fn report_from_a_real_error() {
        let (Ok(pz), Ok(workshop), Ok(zomboid), Ok(console)) = (
            std::env::var("PZMS_PZ_DIR"),
            std::env::var("PZMS_WORKSHOP_DIR"),
            std::env::var("PZMS_ZOMBOID_DIR"),
            std::env::var("PZMS_CONSOLE"),
        ) else {
            return;
        };
        let paths = StudioPaths {
            pz_install_dir: pz,
            workshop_dir: workshop,
            mod_list_ini_path: format!("{}/mods/default.txt", zomboid),
            user_zomboid_dir: zomboid,
            carrier_workshop_id: None,
            is_valid: true,
        };
        let text = std::fs::read_to_string(&console).expect("console.txt");
        let lines: Vec<&str> = text.lines().collect();
        let mut blame = crate::sandbox::ModBlame::default();
        let mut found = None;
        for (i, line) in lines.iter().enumerate() {
            blame.observe(line);
            if found.is_none() && (line.starts_with("WARN") || line.starts_with("ERROR")) {
                if let Some(name) = blame.of(line) {
                    found = Some((i, line.to_string(), name));
                }
            }
        }
        let Some((at, line, mod_name)) = found else {
            println!("no attributed error in that log");
            return;
        };
        let from = at.saturating_sub(10);
        let to = (at + 6).min(lines.len());
        let req = ErrorReportRequest {
            raw_error: line.clone(),
            title: format!("{} reported a problem", mod_name),
            explanation: line.split_once('>').map(|(_, r)| r.trim().to_string()).unwrap_or_default(),
            mod_name: Some(mod_name),
            source_file: line
                .split(")).")
                .nth(1)
                .and_then(|r| r.split('>').next())
                .map(|f| f.trim().to_string()),
            log_context: lines[from..to].iter().map(|l| l.to_string()).collect(),
            ..Default::default()
        };
        let report = build(&paths, &req).unwrap();
        println!("----- {} characters -----\n{}", report.len(), report);
        assert!(report.contains("## What is being asked"));
    }

    #[test]
    fn a_report_carries_the_error_the_mod_and_the_code() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-report-{}", std::process::id()));
        let mod_dir = root.join("mods").join("NaturesCall");
        let lua_dir = mod_dir.join("42").join("media").join("lua").join("client");
        std::fs::create_dir_all(&lua_dir).unwrap();
        std::fs::write(
            mod_dir.join("mod.info"),
            "name=Nature's Call\r\nid=NaturesCall\r\nmodversion=2.1\r\nauthor=Someone\r\n",
        )
        .unwrap();
        std::fs::write(lua_dir.join("NC_Main.lua"), "require(\"TimedActions/ISMoveablesAction\")\n").unwrap();
        std::fs::write(root.join("mods").join("default.txt"), "mods=NaturesCall\n").unwrap();
        std::fs::write(root.join("version.txt"), "42.20.4\n").unwrap();

        let req = ErrorReportRequest {
            raw_error: "WARN : Lua f:0 at Lua((MOD:Nature's Call)).NC_Main.lua> require(\"TimedActions/ISMoveablesAction\") failed".into(),
            title: "Nature's Call reported a problem".into(),
            explanation: "require(\"TimedActions/ISMoveablesAction\") failed".into(),
            mod_name: Some("Nature's Call".into()),
            source_file: Some("NC_Main.lua".into()),
            log_context: vec!["LOG : General f:0> loading".into()],
            ..Default::default()
        };
        let report = build(&paths(&root), &req).unwrap();

        assert!(report.contains("## What is being asked"), "an agent is told what to do");
        assert!(report.contains("42.20.4"), "the game build is there");
        assert!(report.contains("Nature's Call"), "the mod is named");
        assert!(report.contains("`NaturesCall`"), "the mod id is there");
        assert!(report.contains("Mod version: 2.1"));
        assert!(report.contains("require(\"TimedActions/ISMoveablesAction\")"), "the code is included");
        assert!(report.contains("media/lua/client/NC_Main.lua"), "the path the game uses");
        assert!(report.contains("LOG : General f:0> loading"), "log context is kept");

        let _ = std::fs::remove_dir_all(&root);
    }

    /// A mod with two copies (the Workshop one the game loads, a copy in Zomboid/mods it hides):
    /// the report shows the loaded copy's file and does not take the name as shared.
    #[test]
    fn a_report_names_the_copy_the_game_loads_not_the_one_it_hides() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-report-shadow-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let put = |rel: &str, text: &str| {
            let p = root.join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, text).unwrap();
        };
        put("workshop/1/mods/Alpha/42/mod.info", "name=Alpha\r\nid=Alpha\r\n");
        put("workshop/1/mods/Alpha/42/media/lua/client/Main.lua", "-- workshop copy");
        put("mods/Alpha/42/mod.info", "name=Alpha\r\nid=Alpha\r\n");
        put("mods/Alpha/42/media/lua/client/Main.lua", "-- hidden copy");
        std::fs::write(root.join("mods").join("default.txt"), "VERSION = 1,\n\nmods\n{\n    mod = Alpha,\n}\n").unwrap();
        std::fs::write(root.join("version.txt"), "42.20.4\n").unwrap();
        let req = ErrorReportRequest {
            raw_error: "ERROR: General f:0> Lua((MOD:Alpha)).tick(Main.lua:3)> Exception thrown".into(),
            title: "t".into(),
            mod_name: Some("Alpha".into()),
            source_file: Some("Main.lua".into()),
            ..Default::default()
        };
        let report = build(&paths(&root), &req).unwrap();
        let _ = std::fs::remove_dir_all(&root);
        assert!(report.contains("-- workshop copy") && !report.contains("-- hidden copy"), "{}", report);
        assert!(!report.contains("more than one installed mod"), "{}", report);
    }

    /// A mod with two loaded files of one name (FWO ships client/ and server/ FWOScript.lua, and
    /// B42 loads both): the log names only the file, so the report never takes the first one met.
    /// The one with the error's line is the file when it is the only one; otherwise all are shown.
    #[test]
    fn a_report_with_two_files_of_one_name_does_not_pick_the_first() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-report-twins-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let put = |rel: &str, text: &str| {
            let p = root.join("mods").join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, text).unwrap();
        };
        put("FWO/42/mod.info", "name=FWO
id=FWO
");
        put("FWO/42/media/lua/client/FWOScript.lua", "-- client copy
local a = 1
");
        let server: String = std::iter::once("-- server copy".to_string()).chain((2..=150).map(|i| format!("local x{} = {}", i, i))).collect::<Vec<_>>().join("
");
        put("FWO/42/media/lua/server/FWOScript.lua", &server);
        // The same path in common/ is the same file, not a third one.
        put("FWO/common/media/lua/server/FWOScript.lua", "-- common copy");
        std::fs::write(root.join("mods").join("default.txt"), "VERSION = 1,

mods
{
    mod = FWO,
}
").unwrap();
        std::fs::write(root.join("version.txt"), "42.20.4
").unwrap();
        let req = |raw: &str| ErrorReportRequest {
            raw_error: raw.into(),
            title: "t".into(),
            mod_name: Some("FWO".into()),
            source_file: Some("FWOScript.lua".into()),
            ..Default::default()
        };

        // Line 120 is only in the server file: that one, said so.
        let r = build(&paths(&root), &req("ERROR: General f:0> Lua((MOD:FWO)).OnTick(FWOScript.lua:120)> Exception thrown")).unwrap();
        assert!(r.contains("## The file: `media/lua/server/FWOScript.lua`") && r.contains("-- server copy"), "{}", r);
        assert!(!r.contains("-- client copy") && !r.contains("-- common copy"), "{}", r);
        assert!(r.contains("2 files called `FWOScript.lua`") && r.contains("the only one with a line 120"), "{}", r);

        // Kahlua's own wording gives the line too.
        let r = build(&paths(&root), &req("function: tick -- file: FWOScript.lua line # 120 | MOD: FWO")).unwrap();
        assert!(r.contains("the only one with a line 120") && !r.contains("-- client copy"), "{}", r);

        // Line 2 is in both: both shown, and the report says it cannot tell.
        let r = build(&paths(&root), &req("ERROR: General f:0> Lua((MOD:FWO)).OnTick(FWOScript.lua:2)> Exception thrown")).unwrap();
        assert!(r.contains("## The files") && r.contains("which of them failed is not known (line 2 is in 2 of them)"), "{}", r);
        assert!(r.contains("### The file: `media/lua/client/FWOScript.lua`") && r.contains("### The file: `media/lua/server/FWOScript.lua`"), "{}", r);
        assert!(r.contains("-- client copy") && r.contains("-- server copy"), "{}", r);

        // No line at all: both, without a guess.
        let r = build(&paths(&root), &req("ERROR: General f:0> Lua((MOD:FWO)) FWOScript.lua> Exception thrown")).unwrap();
        assert!(r.contains("which of them failed is not known.") && r.contains("-- client copy") && r.contains("-- server copy"), "{}", r);
        let _ = std::fs::remove_dir_all(&root);
    }

    /// The copy the game loads on the build (42.13 over 42.0 and the B41 media/), "same path" only
    /// for the same path, how the mod was named, and a name two mods share names neither.
    #[test]
    fn a_report_uses_the_loaded_copy_says_its_evidence_and_compares_full_paths() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-report-layers-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let put = |rel: &str, text: &str| {
            let p = root.join("mods").join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, text).unwrap();
        };
        let info = |id: &str, name: &str| format!("name={}\r\nid={}\r\n", name, id);
        for dir in ["Alpha", "Alpha/42.0", "Alpha/42.13"] {
            put(&format!("{}/mod.info", dir), &info("Alpha", "Alpha"));
        }
        put("Alpha/media/lua/client/Main.lua", "-- b41 copy");
        put("Alpha/42.0/media/lua/client/Main.lua", "-- 42.0 copy");
        put("Alpha/42.13/media/lua/client/Main.lua", "-- 42.13 copy");
        put("Beta/42/mod.info", &info("Beta", "Beta"));
        put("Beta/42/media/lua/server/Main.lua", "-- server");
        put("Gamma/42/mod.info", &info("Gamma", "Gamma"));
        put("Gamma/42/media/lua/client/Main.lua", "-- gamma");
        put("Dup1/42/mod.info", &info("Dup1", "Dup"));
        put("Dup2/42/mod.info", &info("Dup2", "Dup"));
        std::fs::write(root.join("mods").join("default.txt"), "VERSION = 1,\n\nmods\n{\n    mod = Alpha,\n    mod = Beta,\n    mod = Gamma,\n    mod = Dup1,\n    mod = Dup2,\n}\n").unwrap();
        std::fs::write(root.join("version.txt"), "42.20.4\n").unwrap();
        let req = ErrorReportRequest {
            raw_error: "ERROR: General f:0> Lua((MOD:Alpha)).tick(Main.lua:3)> Exception thrown".into(),
            title: "t".into(),
            mod_name: Some("Alpha".into()),
            source_file: Some("Main.lua".into()),
            ..Default::default()
        };
        let report = build(&paths(&root), &req).unwrap();
        assert!(report.contains("-- 42.13 copy") && !report.contains("-- 42.0 copy") && !report.contains("-- b41 copy"), "{}", report);
        assert!(report.contains("How it was named: the game named it on this line"), "{}", report);
        assert!(report.contains("same path (media/lua/client/Main.lua): Gamma."), "{}", report);
        assert!(!report.contains("Beta."), "another path is not the same path");
        let mut above = req.clone();
        above.params.insert("variant".into(), "above".into());
        above.raw_error = "ERROR: General f:0> Lua(Vanilla).tick> Exception thrown".into();
        assert!(build(&paths(&root), &above).unwrap().contains("in the stack frame just above this line"));
        let dup = ErrorReportRequest { raw_error: "x".into(), mod_name: Some("Dup".into()), ..Default::default() };
        let r = build(&paths(&root), &dup).unwrap();
        assert!(r.contains("a name more than one installed mod has (`Dup1`, `Dup2`)") && !r.contains("## The mod: Dup"), "{}", r);
        let _ = std::fs::remove_dir_all(&root);
    }

    /// The report of the option label card made from the player's log of 2026-12-08: the build,
    /// the exact lines, each label with its file and line, the fix, and the profiler said for what
    /// it is.
    #[test]
    fn the_option_label_report_quotes_what_an_author_needs() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-report-options-{}", std::process::id()));
        let mod_dir = root.join("mods").join("ViewpointInteractionOverhaul");
        std::fs::create_dir_all(&mod_dir).unwrap();
        std::fs::write(mod_dir.join("mod.info"), "name=Viewpoint Interaction Overhaul\r\nid=ViewpointInteractionOverhaul\r\nmodversion=0.4.2\r\n").unwrap();
        std::fs::write(root.join("mods").join("default.txt"), "mods=ViewpointInteractionOverhaul\n").unwrap();
        std::fs::write(root.join("version.txt"), "42.22.1 abcdef\n").unwrap();

        let mut maker = crate::sandbox::CardMaker::new();
        maker.option_index = Some(std::sync::Arc::new(crate::sandbox::option_text::tests::vio_index()));
        let mut cards = Vec::new();
        for line in include_str!("../sandbox/testdata/option_text_console_2026-12-08.txt").lines() {
            cards.extend(maker.line(line));
        }
        cards.extend(maker.flush());
        let card = cards.last().unwrap();
        let req = ErrorReportRequest {
            raw_error: card.raw_error.clone(),
            title: card.title.clone(),
            explanation: card.explanation.clone(),
            mod_name: card.mod_name.clone(),
            source_file: card.source_file.clone(),
            code: Some(card.code.clone()),
            params: card.params.clone(),
            ..Default::default()
        };
        let report = build(&paths(&root), &req).unwrap();
        println!("{}", report);
        assert!(report.contains("- Game build: 42.22.1 abcdef"));
        assert!(report.contains("- Errors: 11 at `MainOptions.lua:3020`, where the game writes a slider's label (9 x Conversion = ')', 2 x o != zombie.debug.LogSeverity)"));
        assert!(report.contains("- Matched: the labels below give exactly these errors"));
        assert!(report.contains("## Viewpoint Interaction Overhaul\n\n- Mod id: `ViewpointInteractionOverhaul`\n- Mod version: 0.4.2"));
        assert!(report.contains("- `42/media/lua/client/VIO_Options.lua:194`: \"Look panel size (%)\" gives `Conversion = ')'`"));
        assert!(report.contains("- `42/media/lua/client/VIO_Options.lua:198`: \"Look panel widest (% of the screen)\" gives `o != zombie.debug.LogSeverity`"));
        assert_eq!(report.matches("/VIO_Options.lua:").count(), 11);
        assert!(report.contains("Write `%%` for each percent sign in those labels: `\"Look panel size (%%)\"` shows as \"Look panel size (%)\"."));
        // The exact lines of the log, and the Studio's profiler said for what it is.
        assert!(report.contains("ERROR: General      f:0> Lua(Vanilla).addModOptionsPanel> Exception thrown\n\tjava.util.UnknownFormatConversionException: Conversion = ')' at Formatter.parse(null:-1).\n\tStack trace:"));
        assert!(report.contains("9 time(s) `Conversion = ')'`"));
        assert!(report.contains("2 time(s) `o != zombie.debug.LogSeverity`"));
        assert!(report.contains("It only calls the handler; it is not the cause."));
        // Nothing from the generic report: no agent prompt, no translation keys.
        assert!(!report.contains("## What is being asked"));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_report_says_the_studios_profiler_is_not_the_cause() {
        let _home = crate::zomboid_folder::empty_test_home();
        let lines = [
            "\tLua((MOD:Better Cars)).onUpdate(BC_Main.lua:40)",
            "\tLua((MOD:PZ Mod Studio Profiler)).fn(PZModStudio_Profiler.lua:96)",
        ];
        assert_eq!(studio_frame_notes(lines.iter().copied()), vec![PROFILER_NOTE]);
        // By its name today too ("PZ Mod Studio - Mod Profiler"), whatever the file.
        assert_eq!(studio_frame_notes(["\tLua((MOD:A)).f(a.lua:1)", "\tLua((MOD:PZ Mod Studio - Mod Profiler)).fn(x.lua:96)"].iter().copied()), vec![PROFILER_NOTE]);
        // Where it failed (the first Lua line of a stack), the Studio's code is not cleared.
        assert!(studio_frame_notes(["STACK TRACE", "\tLua((MOD:PZ Mod Studio Profiler)).fn(PZModStudio_Profiler.lua:96)"].iter().copied()).is_empty());
        assert!(studio_frame_notes(["ERROR: General f:0> PZModStudio_Profiler.lua said"].iter().copied()).is_empty());
        let root = std::env::temp_dir().join(format!("pzms-report-profiler-{}", std::process::id()));
        std::fs::create_dir_all(root.join("mods")).unwrap();
        let req = ErrorReportRequest { raw_error: "ERROR: General f:0> Exception thrown".into(), title: "x".into(), log_context: lines.iter().map(|l| l.to_string()).collect(), ..Default::default() };
        assert!(build(&paths(&root), &req).unwrap().contains("is PZ Mod Studio's measuring wrapper"));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn it_still_writes_a_report_when_the_mod_is_gone() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-report-none-{}", std::process::id()));
        std::fs::create_dir_all(root.join("mods")).unwrap();
        let req = ErrorReportRequest {
            raw_error: "ERROR: General f:0> something broke".into(),
            title: "Something broke".into(),
            mod_name: Some("A Mod That Left".into()),
            ..Default::default()
        };
        let report = build(&paths(&root), &req).unwrap();
        assert!(report.contains("not in the Studio's catalogue"));
        assert!(report.contains("something broke"));
        let _ = std::fs::remove_dir_all(&root);
    }

    /// The Translator `%` report on this machine: which mods ship the keys. PZMS_ZOMBOID_DIR.
    #[test]
    #[ignore]
    fn the_real_translator_report_names_the_mods() {
        if std::env::var("PZMS_ZOMBOID_DIR").is_err() { return; }
        let paths = crate::vfs::auto_detect_paths();
        let req = ErrorReportRequest {
            title: "Translator Format Exception (% character)".into(),
            explanation: String::new(),
            raw_error: "WARN : General      f:0> Translator.reportMissingArgumentsFromPastAbuse> Exception thrown java.util.UnknownFormatConversionException: Conversion = ')' at Formatter.parse(null:-1). Message: ERROR: Formatting \"Sandbox_NeatLockpicking_ReinforcedYellowHitValue\"".into(),
            log_context: vec![
                "WARN : General      f:0> Translator.reportMissingArgumentsFromPastAbuse> Exception thrown java.util.UnknownFormatConversionException: Conversion = '.' at Formatter.parse(null:-1). Message: ERROR: Formatting \"Sandbox_InteractiveTailoring_BonusXP_tooltip\"".into(),
                "WARN : General      f:0> Translator.reportMissingArgumentsFromPastAbuse> Exception thrown java.util.UnknownFormatConversionException: Conversion = ')' at Formatter.parse(null:-1). Message: ERROR: Formatting \"Sandbox_ReactiveSE_EventChance\"".into(),
            ],
            mod_name: None,
            source_file: Some("zombie/core/Translator.java".into()),
            ..Default::default()
        };
        let text = build(&paths, &req).unwrap();
        let at = text.find("## The texts").expect("a texts section");
        println!("{}", &text[at..]);
        assert!(!text.contains("Translator.java"));
    }}
