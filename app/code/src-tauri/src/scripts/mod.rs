//! What the game's script files define, and who defines the same thing twice.
//!
//! Two mods shipping the same file at the same path is a conflict the Studio has always found,
//! because the game reads only one of the two copies. The quieter conflict is two mods defining
//! the same **thing** in differently named files: `item Base.Axe` in one mod's `items.txt` and
//! again in another's `myitems.txt`. No file collides, nothing is reported anywhere, and the game
//! simply keeps whichever definition was read last. That is how a patch mod is meant to work, and
//! also how two mods silently undo each other.
//!
//! So the scripts are parsed for what they declare. The parser walks braces rather than lines,
//! which is what the game's own parser does: a block's header may sit on the line above its brace,
//! blocks nest (a `craftRecipe` has `inputs` and `outputs`, a `vehicle` has `part`s), and comments
//! can appear anywhere. Nothing is rewritten here; this only reads.

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::Path;

use walkdir::WalkDir;

/// One thing a script file declares: `module Base { item Axe { ... } }`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScriptDef {
    /// The module it is declared in, which is part of its full name (`Base.Axe`). Empty when the
    /// file declares blocks without a module around them.
    pub module: String,
    /// `item`, `recipe`, `craftRecipe`, `fluid`, `vehicle`, `model`, `sound`, anything.
    pub kind: String,
    pub name: String,
    /// The block's body exactly as the author wrote it, between its braces.
    pub body: String,
}

/// The `Key = value` lines a block sets directly, with whatever is inside nested blocks left
/// out: those belong to the nested block, not to this one.
pub fn top_level_props(body: &str) -> BTreeMap<String, String> {
    let mut props = BTreeMap::new();
    let mut depth = 0usize;
    let mut statement = String::new();
    let take = |statement: &str, props: &mut BTreeMap<String, String>| {
        if let Some((key, value)) = statement.split_once('=') {
            let key = key.trim();
            let value = value.trim();
            if !key.is_empty() && !key.contains(char::is_whitespace) {
                props.insert(key.to_string(), value.to_string());
            }
        }
    };
    for c in body.chars() {
        match c {
            '{' => {
                depth += 1;
                statement.clear();
            }
            '}' => {
                depth = depth.saturating_sub(1);
                statement.clear();
            }
            // A property ends at its comma. A semicolon does not end anything: it separates the
            // values inside one, as in `XPBoosts = Nimble=2;Sneak=2;Lockpicking=1`, and treating
            // it as an ending cut every such value down to its first entry — which made two mods
            // granting different XP look like they agreed.
            ',' if depth == 0 => {
                take(&statement, &mut props);
                statement.clear();
            }
            _ if depth == 0 => statement.push(c),
            _ => {}
        }
    }
    take(&statement, &mut props);
    props
}

impl ScriptDef {
    /// How the game would name it: `item Base.Axe`.
    pub fn full_name(&self) -> String {
        if self.module.is_empty() {
            format!("{} {}", self.kind, self.name)
        } else {
            format!("{} {}.{}", self.kind, self.module, self.name)
        }
    }
}

/// Removes `/* ... */` and `// ...` comments, keeping the rest of the text as it was.
fn without_comments(text: &str) -> String {
    let bytes: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == '/' && i + 1 < bytes.len() && bytes[i + 1] == '*' {
            i += 2;
            while i + 1 < bytes.len() && !(bytes[i] == '*' && bytes[i + 1] == '/') {
                // Newlines are kept so a header never swallows the line after a comment.
                if bytes[i] == '\n' {
                    out.push('\n');
                }
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            continue;
        }
        if bytes[i] == '/' && i + 1 < bytes.len() && bytes[i + 1] == '/' {
            while i < bytes.len() && bytes[i] != '\n' {
                i += 1;
            }
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    out
}

fn collapse(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Everything a script file declares, in the order it declares it.
pub fn parse_script_defs(text: &str) -> Vec<ScriptDef> {
    let clean = without_comments(text);
    let chars: Vec<char> = clean.chars().collect();

    let mut defs = Vec::new();
    // Each open block: its header, and where its body starts.
    let mut stack: Vec<(String, usize)> = Vec::new();
    let mut header = String::new();
    let mut module = String::new();

    let mut i = 0;
    while i < chars.len() {
        match chars[i] {
            '{' => {
                let head = collapse(&header);
                header.clear();
                if stack.is_empty() && head.split_whitespace().next() == Some("module") {
                    module = head.split_whitespace().nth(1).unwrap_or_default().to_string();
                }
                stack.push((head, i + 1));
            }
            '}' => {
                if let Some((head, body_from)) = stack.pop() {
                    // A definition is a block one level inside a module, or a top-level block in a
                    // file with no module around it. Deeper blocks are parts of the definition.
                    let is_definition = match stack.len() {
                        0 => head.split_whitespace().next() != Some("module"),
                        1 => stack[0].0.split_whitespace().next() == Some("module"),
                        _ => false,
                    };
                    if is_definition {
                        let mut words = head.split_whitespace();
                        let kind = words.next().unwrap_or_default().to_string();
                        let name = words.collect::<Vec<_>>().join(" ");
                        // `imports { Base }` and other nameless blocks declare nothing.
                        if !kind.is_empty() && !name.is_empty() {
                            defs.push(ScriptDef {
                                module: if stack.is_empty() { String::new() } else { module.clone() },
                                kind,
                                name,
                                body: chars[body_from..i].iter().collect::<String>(),
                            });
                        }
                    }
                }
                header.clear();
            }
            // A property ends at its comma; what comes after it is the next header.
            ',' | ';' => header.clear(),
            c => header.push(c),
        }
        i += 1;
    }
    defs
}

/// One property two mods set differently on the same thing.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClashingProperty {
    pub key: String,
    /// What each mod sets it to, in the same order as `mods`; `None` where a mod does not set it.
    pub values: Vec<Option<String>>,
}

/// The same thing declared by more than one active mod, and what they really disagree about.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScriptDefConflict {
    /// `item Base.Axe`, as the game would name it.
    pub definition: String,
    pub kind: String,
    /// The mods declaring it, in load order: for a clashing property, the last one decides.
    pub mod_ids: Vec<String>,
    pub mods: Vec<String>,
    /// The file each mod declares it in, in the same order.
    pub files: Vec<String>,
    /// Those files on disk, for telling whether a mod changed after a merge was made.
    pub absolute_files: Vec<String>,
    /// The module and bare name, which a merged block has to be written under.
    pub module: String,
    pub name: String,
    /// Each mod's own block, as its author wrote it, in the same order.
    pub bodies: Vec<String>,
    /// Properties more than one of them sets, to different values. Everything else they set is
    /// theirs alone and survives whatever the order.
    pub clashing: Vec<ClashingProperty>,
}

/// A value made of `;`-separated entries, as the game writes lists
/// (`GrantedRecipes = A;B;C`, `XPBoosts = Nimble=2;Sneak=2`).
fn entries(value: &str) -> Vec<&str> {
    value.split(';').map(str::trim).filter(|e| !e.is_empty()).collect()
}

/// What an entry is about, so `Nimble=2` and `Nimble=3` are known to be the same setting, and
/// `base:hemp growing season` the same recipe as `Hemp Growing Season`.
fn entry_key(entry: &str) -> String {
    let before_equals = entry.split('=').next().unwrap_or(entry).trim();
    before_equals
        .trim_start_matches("base:")
        .trim_start_matches("Base:")
        .to_lowercase()
}

/// Both mods' values for one property, kept together where that means something.
///
/// A list can hold everything both mods put in it: two mods adding recipes to the same profession
/// both get their recipes. A single value cannot — an item has one model, and keeping two would
/// mean nothing — and neither can a list whose same entry is set to two different numbers. Those
/// come back as `None`, for a person to decide.
pub fn union_of(values: &[Option<String>]) -> Option<String> {
    let present: Vec<&String> = values.iter().flatten().collect();
    if present.is_empty() {
        return None;
    }
    if present.iter().all(|v| *v == present[0]) {
        return Some(present[0].clone());
    }
    // A single value (no `;` anywhere) is a slot, not a list.
    if present.iter().all(|v| !v.contains(';')) && present.iter().any(|v| !v.contains('=')) {
        return None;
    }

    let mut merged: Vec<String> = Vec::new();
    let mut seen: Vec<(String, String)> = Vec::new(); // (what it is about, how it is set)
    for value in &present {
        for entry in entries(value) {
            let key = entry_key(entry);
            match seen.iter().find(|(k, _)| *k == key) {
                Some((_, already)) if already == entry => {}
                // The same setting given two different values -- `Nimble=2` against `Nimble=3` --
                // is a slot again: nobody can have both.
                Some((_, already)) if already.contains('=') && entry.contains('=') => return None,
                // The same thing written two ways, like `Hemp Growing Season` and
                // `base:hemp growing season`: keep the first and do not list it twice.
                Some(_) => {}
                None => {
                    seen.push((key, entry.to_string()));
                    merged.push(entry.to_string());
                }
            }
        }
    }
    Some(merged.join(";"))
}

/// The block the Studio adds to a package to settle a conflict.
///
/// It is the whole declaration, not only the properties the mods disagree about. Writing only
/// those was enough for an `item`, where the game applies each declaration to the item it already
/// has -- and fatal for a `character_profession_definition`, where it builds the profession from
/// the declaration it is reading: a block with two properties and no description crashed the game
/// on startup with "Script load errors", because the description it then asked for was null. The
/// game decides which kinds work which way, so the safe block is the complete one, which is
/// right under both.
///
/// It starts from the declaration of the mod that loads last -- its text, its nested blocks, its
/// formatting -- then settles the clashing properties in place and adds what earlier mods set and
/// it does not, so nothing either mod contributed is lost.
pub fn merged_block(conflict: &ScriptDefConflict) -> String {
    let indent = if conflict.module.is_empty() { "" } else { "    " };
    let field = format!("{}    ", indent);

    // How each clashing property should read, and the other values worth keeping in sight.
    let resolved: Vec<(String, String, Vec<String>)> = conflict
        .clashing
        .iter()
        .map(|property| {
            let last = property.values.iter().flatten().next_back().cloned().unwrap_or_default();
            match union_of(&property.values) {
                Some(merged) => (property.key.clone(), merged, Vec::new()),
                None => {
                    let others: Vec<String> = property
                        .values
                        .iter()
                        .enumerate()
                        .filter_map(|(i, v)| {
                            let v = v.as_ref()?;
                            (*v != last).then(|| {
                                format!(
                                    "{} wants: {} = {},",
                                    conflict.mods.get(i).cloned().unwrap_or_default(),
                                    property.key,
                                    v
                                )
                            })
                        })
                        .collect();
                    (property.key.clone(), last, others)
                }
            }
        })
        .collect();

    // The last mod's own body, with those properties rewritten where they appear.
    let last_body = conflict.bodies.last().cloned().unwrap_or_default();
    let mut body = String::new();
    let mut written: Vec<String> = Vec::new();
    let mut depth = 0usize;
    let mut statement = String::new();
    let flush = |statement: &str,
                 body: &mut String,
                 written: &mut Vec<String>,
                 ended: bool| {
        let key = statement.split('=').next().unwrap_or("").trim().to_string();
        if let Some((_, value, others)) = resolved.iter().find(|(k, _, _)| *k == key) {
            for other in others {
                body.push_str(&format!("\n{}/* {} */", field, other));
            }
            body.push_str(&format!("\n{}{} = {}", field, key, value));
            if ended {
                body.push(',');
            }
            written.push(key);
        } else {
            // Everything the last mod sets is already here: remember it, or it would be added a
            // second time below as if only an earlier mod had set it.
            if !key.is_empty() && statement.contains('=') {
                written.push(key);
            }
            body.push_str(statement);
            if ended {
                body.push(',');
            }
        }
    };
    for c in last_body.chars() {
        match c {
            '{' => {
                depth += 1;
                body.push_str(&statement);
                statement.clear();
                body.push('{');
            }
            '}' => {
                depth = depth.saturating_sub(1);
                body.push_str(&statement);
                statement.clear();
                body.push('}');
            }
            ',' if depth == 0 => {
                flush(&statement, &mut body, &mut written, true);
                statement.clear();
            }
            _ if depth == 0 => statement.push(c),
            other => {
                body.push(other);
            }
        }
    }
    flush(&statement, &mut body, &mut written, false);

    // Anything an earlier mod set that the last one never mentions, so a merge keeps it even
    // where the game rebuilds the thing from this declaration alone.
    let mut extra = String::new();
    for (key, value, others) in &resolved {
        if written.iter().any(|k| k == key) {
            continue;
        }
        for other in others {
            extra.push_str(&format!("{}/* {} */\n", field, other));
        }
        extra.push_str(&format!("{}{} = {},\n", field, key, value));
    }
    for (i, raw) in conflict.bodies.iter().enumerate() {
        if i + 1 == conflict.bodies.len() {
            continue;
        }
        for (key, value) in top_level_props(raw) {
            if written.iter().any(|k| *k == key) || resolved.iter().any(|(k, _, _)| *k == key) {
                continue;
            }
            written.push(key.clone());
            extra.push_str(&format!(
                "{}{} = {}, /* from {} */\n",
                field,
                key,
                value,
                conflict.mods.get(i).cloned().unwrap_or_default()
            ));
        }
    }

    let mut out = format!(
        "/* {} is declared by {}.\n   This is the whole declaration, settled: it loads last, so \
the game reads this one.\n   Built from {}'s, with what the others set added or merged in. */\n",
        conflict.definition,
        conflict.mods.join(" and "),
        conflict.mods.last().cloned().unwrap_or_default(),
    );
    if !conflict.module.is_empty() {
        out.push_str(&format!("module {}\n{{\n", conflict.module));
    }
    out.push_str(&format!("{}{} {}\n{}{{", indent, conflict.kind, conflict.name, indent));
    out.push_str(body.trim_end());
    if !extra.is_empty() {
        out.push('\n');
        out.push_str(extra.trim_end());
    }
    out.push_str(&format!("\n{}}}\n", indent));
    if !conflict.module.is_empty() {
        out.push_str("}\n");
    }
    out
}

/// A file name for the package that is unmistakably about this definition and safe as a path.
pub fn merged_file_path(conflict: &ScriptDefConflict) -> String {
    let safe: String = conflict
        .definition
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '_' { c } else { '_' })
        .collect();
    format!("media/scripts/PZModStudio_{}.txt", safe)
}

/// The same conflicts in the shape the Mod Merger resolves everything else: a path to write,
/// what each mod says, and what the Studio proposes. A definition conflict is not a file
/// conflict -- the two mods' files sit at different paths and never collide -- but it is the same
/// question, so it belongs in the same place instead of a second merging tool.
pub fn as_merger_conflicts(
    conflicts: &[ScriptDefConflict],
    drafts: &std::collections::HashMap<String, (String, String)>,
) -> Vec<crate::vfs::VfsConflictRaw> {
    conflicts
        .iter()
        .map(|c| {
            let rel_path = merged_file_path(c);
            let proposal = merged_block(c);
            let competing: Vec<crate::vfs::CompetingModFileRaw> = c
                .bodies
                .iter()
                .enumerate()
                .map(|(i, body)| crate::vfs::CompetingModFileRaw {
                    mod_id: c.mod_ids.get(i).cloned().unwrap_or_default(),
                    mod_name: c.mods.get(i).cloned().unwrap_or_default(),
                    absolute_path: c.files.get(i).cloned().unwrap_or_default(),
                    content: if c.module.is_empty() {
                        format!("{} {}\n{{{}}}\n", c.kind, c.name, body)
                    } else {
                        format!(
                            "module {}\n{{\n    {} {}\n    {{{}}}\n}}\n",
                            c.module, c.kind, c.name, body
                        )
                    },
                })
                .collect();
            let undecided = c.clashing.iter().filter(|p| union_of(&p.values).is_none()).count();
            let strategy = if c.clashing.is_empty() && is_added_up(&c.kind) {
                format!(
                    "{} write the same block of {} differently. Blocks with different names add up; \
                     this one is the choice to make.",
                    c.mods.join(" and "),
                    c.definition
                )
            } else if c.clashing.is_empty() {
                format!(
                    "{} declare {} with different contents, and what differs is inside nested \
                     blocks. Decide by hand what the package should say.",
                    c.mods.join(" and "),
                    c.definition
                )
            } else if undecided == 0 {
                format!(
                    "Everything {} set differently on {} is a list, so the proposal keeps all of \
                     it: nothing either mod added is lost.",
                    c.mods.join(" and "),
                    c.definition
                )
            } else {
                format!(
                    "{} of the properties {} set differently on {} can only hold one value. The \
                     proposal keeps what the game uses today and leaves the other in a comment, \
                     to swap in a word.",
                    undecided,
                    c.mods.join(" and "),
                    c.definition
                )
            };
            let (merged_output, status) = match drafts.get(&rel_path) {
                Some((saved, saved_status)) => (saved.clone(), Some(saved_status.clone())),
                None => (proposal.clone(), None),
            };
            let lines = proposal.lines().count().max(1);
            crate::vfs::VfsConflictRaw {
                id: format!("definition_{}", rel_path),
                relative_path: rel_path,
                file_type: "SCRIPT_DEFINITION".to_string(),
                start_line: 1,
                end_line: lines,
                conflict_line: 1,
                total_file_lines: lines,
                // The base game has no file here: the package adds one.
                base_content: "-- vanilla file not present for this path".to_string(),
                competing_files: competing,
                merged_output,
                auto_ast_output: proposal,
                is_identical_noise: false,
                status,
                mod_changes: Vec::new(),
                collisions: Vec::new(),
                strategy,
                // A list merges by itself; a single value is a decision.
                auto_mergeable: !c.clashing.is_empty() && undecided == 0,
                on_purpose: false,
            }
        })
        .collect()
}

/// Script files the game merges rather than overrides, where declaring the same name twice is
/// how they are meant to work.
fn is_additive(rel_path: &str) -> bool {
    crate::vfs::is_loaded_from_every_mod(rel_path)
}

/// Things declared by two or more active mods with different bodies, in load order. Identical
/// declarations are left out: there is nothing to decide about them.
/// One declaration in one of a mod's script files, as read from disk.
#[derive(Serialize, Deserialize)]
struct ModDeclaration {
    name: String,
    body: String,
    props: BTreeMap<String, String>,
}

#[derive(Serialize, Deserialize)]
struct ModScript {
    rel: String,
    abs: String,
    defs: Vec<ModDeclaration>,
}

type DeclarationKey = (String, u64, Option<u64>, Option<u32>);
/// A Workshop mod's declarations, by its folder, install time, size and the game build: read
/// once, then again only when Steam updates the mod. Every check used to read and parse every
/// script file of every mod again (12,000 files for a 390-mod list), from disk when Windows had
/// dropped them from its cache. Mods in Zomboid/mods (the player's, copies) are always read.
static DECLARATIONS: std::sync::Mutex<Option<HashMap<DeclarationKey, std::sync::Arc<Vec<ModScript>>>>> = std::sync::Mutex::new(None);

fn mod_declarations(m: &crate::catalog::CatalogMod, game: Option<u32>) -> std::sync::Arc<Vec<ModScript>> {
    let key = m.workshop_state.as_ref().and_then(|s| s.installed_time.map(|t| (m.root_dir.clone(), t, s.size, game)));
    if let Some(key) = &key {
        if let Some(found) = DECLARATIONS.lock().unwrap_or_else(|p| p.into_inner()).as_ref().and_then(|c| c.get(key)) {
            return found.clone();
        }
    }
    // Kept on disk from an earlier start (mod_cache), until Steam updates the mod.
    let disk_key = crate::mod_cache::workshop_key(m, &format!("scripts-v2 {:?}", game));
    if let Some(found) = disk_key.as_deref().and_then(|k| crate::mod_cache::load::<Vec<ModScript>>("scripts", k)) {
        let found = std::sync::Arc::new(found);
        if let Some(key) = key {
            DECLARATIONS.lock().unwrap_or_else(|p| p.into_inner()).get_or_insert_with(HashMap::new).insert(key, found.clone());
        }
        return found;
    }
    // The version folder's copy of a file replaces the mod's own `common/` copy, like the game.
    let mut files: std::collections::BTreeMap<String, std::path::PathBuf> = Default::default();
    for layer in crate::load_order::mod_info::media_layers_for_build(Path::new(&m.root_dir), game) {
        let scripts = layer.join("media").join("scripts");
        for e in WalkDir::new(&scripts).into_iter().filter_map(|e| e.ok()) {
            if !e.file_type().is_file() || !e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("txt")) {
                continue;
            }
            let Ok(rel) = e.path().strip_prefix(layer.join("media")) else { continue };
            if !rel.to_string_lossy().contains("tempNotWorking") {
                files.insert(format!("media/{}", rel.to_string_lossy().replace('\\', "/").to_lowercase()), e.path().to_path_buf());
            }
        }
    }
    let mut out = Vec::new();
    for (rel, abs) in files {
        if is_additive(&rel) {
            continue;
        }
        let text = std::fs::read_to_string(&abs).unwrap_or_default();
        let defs = parse_script_defs(&text).into_iter().map(|def| {
            let props = top_level_props(&def.body);
            ModDeclaration { name: def.full_name(), body: def.body, props }
        }).collect();
        out.push(ModScript { rel, defs, abs: abs.to_string_lossy().to_string() });
    }
    if let Some(k) = disk_key.as_deref() {
        crate::mod_cache::save("scripts", k, &out);
    }
    let out = std::sync::Arc::new(out);
    if let Some(key) = key {
        DECLARATIONS.lock().unwrap_or_else(|p| p.into_inner()).get_or_insert_with(HashMap::new).insert(key, out.clone());
    }
    out
}

type Declaration = (usize, String, String, String, String, BTreeMap<String, String>, String);

const ADDED_UP_KINDS: [&str; 1] = ["xuiSkin"];

pub fn is_added_up(kind: &str) -> bool {
    ADDED_UP_KINDS.iter().any(|k| k.eq_ignore_ascii_case(kind))
}

pub fn nested_blocks(body: &str) -> Vec<(String, String, String)> {
    let mut blocks = Vec::new();
    let mut depth = 0usize;
    let mut statement = String::new();
    let mut open: Option<(String, String)> = None;
    let mut inner = String::new();
    for c in body.chars() {
        match c {
            '{' => {
                if depth == 0 {
                    let head = collapse(&statement);
                    let mut words = head.split_whitespace();
                    let kind = words.next().unwrap_or_default().to_lowercase();
                    let id = words.collect::<Vec<_>>().join(" ");
                    open = Some((kind, id));
                    inner.clear();
                } else {
                    inner.push(c);
                }
                statement.clear();
                depth += 1;
            }
            '}' => {
                depth = depth.saturating_sub(1);
                if depth == 0 {
                    if let Some((kind, id)) = open.take() {
                        blocks.push((kind, id, collapse(&inner)));
                    }
                } else {
                    inner.push(c);
                }
                statement.clear();
            }
            ',' if depth == 0 => statement.clear(),
            _ if depth == 0 => statement.push(c),
            _ => inner.push(c),
        }
    }
    blocks
}

fn added_up_disagreeing(bodies: &[String]) -> BTreeSet<usize> {
    let mut said: HashMap<(bool, String, String), BTreeMap<String, Vec<usize>>> = HashMap::new();
    for (i, body) in bodies.iter().enumerate() {
        for (key, value) in top_level_props(body) {
            said.entry((false, key, String::new())).or_default().entry(value).or_default().push(i);
        }
        let mut own: HashMap<(String, String), String> = HashMap::new();
        for (kind, id, text) in nested_blocks(body) {
            let entry = own.entry((kind, id)).or_default();
            if !entry.is_empty() {
                entry.push(' ');
            }
            entry.push_str(&text);
        }
        for ((kind, id), text) in own {
            said.entry((true, kind, id)).or_default().entry(text).or_default().push(i);
        }
    }
    said.into_values().filter(|texts| texts.len() > 1).flat_map(|texts| texts.into_values().flatten()).collect()
}

fn joined_per_mod(owners: Vec<Declaration>) -> Vec<(Declaration, Vec<String>)> {
    let mut joined: Vec<(Declaration, Vec<String>)> = Vec::new();
    for o in owners {
        match joined.iter().position(|(j, _)| j.1 == o.1) {
            Some(i) => {
                let (j, extra) = &mut joined[i];
                j.0 = j.0.max(o.0);
                j.3 = format!("{} + {}", j.3, o.3);
                j.4 = format!("{}\n{}", j.4, o.4);
                j.5 = top_level_props(&j.4);
                extra.push(o.6);
            }
            None => joined.push((o, Vec::new())),
        }
    }
    joined
}

fn judge(definition: String, owners: Vec<Declaration>) -> Option<ScriptDefConflict> {
    let added_up = definition.split_whitespace().next().is_some_and(is_added_up);
    let mut owners = owners;
    let mut extra_files = Vec::new();
    if added_up {
        let joined = joined_per_mod(owners);
        let bodies: Vec<String> = joined.iter().map(|(o, _)| o.4.clone()).collect();
        let disagreeing = added_up_disagreeing(&bodies);
        owners = Vec::new();
        for (i, (o, extra)) in joined.into_iter().enumerate() {
            if disagreeing.contains(&i) {
                owners.push(o);
                extra_files.extend(extra);
            }
        }
    } else {
        let mut seen = std::collections::HashSet::new();
        owners.reverse();
        owners.retain(|o| seen.insert(o.1.clone()));
        owners.reverse();
    }
    if owners.len() < 2 {
        return None;
    }
    owners.sort_by_key(|o| o.0);

    let mut clashing: Vec<ClashingProperty> = Vec::new();
    let mut keys: Vec<&String> = owners.iter().flat_map(|o| o.5.keys()).collect();
    keys.sort();
    keys.dedup();
    for key in keys {
        let values: Vec<Option<String>> = owners.iter().map(|o| o.5.get(key).cloned()).collect();
        let set: Vec<&String> = values.iter().flatten().collect();
        if set.len() > 1 && set.iter().any(|v| *v != set[0]) {
            clashing.push(ClashingProperty { key: key.clone(), values });
        }
    }

    if !added_up {
        let comparable = owners.iter().any(|o| !o.5.is_empty());
        if clashing.is_empty() {
            let first_body = collapse(&owners[0].4);
            if comparable || owners.iter().all(|o| collapse(&o.4) == first_body) {
                return None;
            }
        }
    }

    let mut words = definition.split_whitespace();
    let kind = words.next().unwrap_or_default().to_string();
    let rest = words.collect::<Vec<_>>().join(" ");
    let (module, name) = match rest.split_once('.') {
        Some((module, name)) => (module.to_string(), name.to_string()),
        None => (String::new(), rest.clone()),
    };
    Some(ScriptDefConflict {
        kind,
        module,
        name,
        bodies: owners.iter().map(|o| o.4.clone()).collect(),
        definition,
        mod_ids: owners.iter().map(|o| o.1.clone()).collect(),
        mods: owners.iter().map(|o| o.2.clone()).collect(),
        files: owners.iter().map(|o| o.3.clone()).collect(),
        absolute_files: owners.iter().map(|o| o.6.clone()).chain(extra_files).collect(),
        clashing,
    })
}

pub fn script_definition_conflicts(
    catalog: &crate::catalog::ModCatalog,
    active: &[String],
) -> Vec<ScriptDefConflict> {
    script_definition_conflicts_from(catalog, active, &crate::vfs::trusted_install_dir())
}

fn vanilla_paths(install: &str) -> std::collections::HashSet<String> {
    if install.is_empty() {
        return Default::default();
    }
    let base = Path::new(install);
    WalkDir::new(base.join("media").join("scripts")).into_iter()
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_file() && e.path().extension().is_some_and(|ext| ext.eq_ignore_ascii_case("txt")))
        .filter_map(|e| e.path().strip_prefix(base).ok().map(|s| s.to_string_lossy().replace('\\', "/")))
        .filter(|s| !s.contains("tempNotWorking"))
        .map(|s| s.to_lowercase())
        .collect()
}

pub fn script_definition_conflicts_from(
    catalog: &crate::catalog::ModCatalog,
    active: &[String],
    install: &str,
) -> Vec<ScriptDefConflict> {
    let game = catalog.game_version_int();
    let mut sources = Vec::new();
    let mut seen_mods = std::collections::HashSet::new();

    // In the game's load order: each mod after what it requires, a requirement that is off loaded too.
    for entry in &crate::catalog::game_load_order(catalog, active) {
        if entry.starts_with("Z_PZModStudio_") || entry == "PZModStudioCarrier" {
            continue;
        }
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        if m.loadability != crate::catalog::Loadability::Loadable || !seen_mods.insert(m.id.clone()) {
            continue;
        }

        sources.push((m.id.as_str(), m.name.as_str(), mod_declarations(m, game)));
    }
    if sources.len() < 2 {
        return Vec::new();
    }
    ordered_conflicts(&sources, &vanilla_paths(install))
}

fn ordered_conflicts(sources: &[(&str, &str, std::sync::Arc<Vec<ModScript>>)], vanilla: &std::collections::HashSet<String>) -> Vec<ScriptDefConflict> {
    let mut files = HashMap::new();
    for &(id, name, ref scripts) in sources {
        for script in scripts.iter() {
            files.insert(script.rel.as_str(), (id, name, script));
        }
    }
    let mut files: Vec<_> = files.into_values().collect();
    files.sort_by_cached_key(|(_, _, script)| {
        let path = &script.rel;
        let template = path.rsplit('/').next().is_some_and(|s| s.starts_with("template_"));
        (!vanilla.contains(path), !template, path.encode_utf16().collect::<Vec<_>>())
    });
    let mut by_def: HashMap<&str, Vec<_>> = HashMap::new();
    for (position, (id, name, script)) in files.into_iter().enumerate() {
        for d in &script.defs {
            by_def.entry(&d.name).or_default().push((position, id, name, script, d));
        }
    }

    let mut out: Vec<ScriptDefConflict> = by_def.into_iter().filter_map(|(definition, owners)| {
        if owners.iter().all(|o| o.1 == owners[0].1) {
            return None;
        }
        judge(definition.to_owned(), owners.into_iter().map(|(position, id, name, script, d)| {
            (position, id.to_owned(), name.to_owned(), script.rel.clone(), d.body.clone(), d.props.clone(), script.abs.clone())
        }).collect())
    }).collect();
    // Stable and readable: by what is declared.
    out.sort_by(|a, b| a.definition.cmp(&b.definition));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mod_script(rel: &str, weight: &str) -> ModScript {
        let body = format!(" Weight = {weight}, ");
        ModScript {
            rel: rel.to_owned(),
            abs: format!("/mods/{rel}"),
            defs: vec![ModDeclaration { name: "item Base.Axe".to_owned(), props: top_level_props(&body), body }],
        }
    }

    #[test]
    fn paths_decide_the_winner_after_resolving_the_active_copy() {
        let a = ("A", "A", std::sync::Arc::new(vec![mod_script("media/scripts/z.txt", "1")]));
        let b = ("B", "B", std::sync::Arc::new(vec![mod_script("media/scripts/a.txt", "2")]));
        let sources = [a.clone(), b.clone()];
        let game_files = ["media/scripts/z.txt".to_owned()].into_iter().collect();
        assert_eq!(ordered_conflicts(&sources, &Default::default())[0].mod_ids, ["B", "A"]);
        assert_eq!(ordered_conflicts(&sources, &game_files)[0].mod_ids, ["A", "B"]);
        let c = ("C", "C", std::sync::Arc::new(vec![mod_script("media/scripts/z.txt", "3")]));
        let d = ("D", "D", std::sync::Arc::new(vec![mod_script("media/scripts/zz/template_z.txt", "4")]));
        let results = ordered_conflicts(&[a, b, c, d], &Default::default());
        assert_eq!(results[0].mod_ids, ["D", "B", "C"]);
    }

    #[test]
    fn an_empty_file_can_shadow_declarations_from_another_mod() {
        let a = ("A", "A", std::sync::Arc::new(vec![mod_script("media/scripts/z.txt", "1")]));
        let b = ("B", "B", std::sync::Arc::new(vec![mod_script("media/scripts/a.txt", "2")]));
        let mut blank = mod_script("media/scripts/z.txt", "3");
        blank.defs.clear();
        let c = ("C", "C", std::sync::Arc::new(vec![blank]));
        assert!(ordered_conflicts(&[a, b, c], &Default::default()).is_empty());
    }

    #[test]
    fn a_nested_block_does_not_end_the_definition_around_it() {
        let text = r#"
module Base
{
    craftRecipe MakeAxe
    {
        inputs
        {
            item 1 [Base.AxeHandle],
            item 1 tags[Welder] mode:keep,
        }
        outputs
        {
            item 1 Base.Axe,
        }
        time = 100,
    }

    item Axe
    {
        DisplayName = Axe,
        Weight = 3,
    }
}
"#;
        let defs = parse_script_defs(text);
        let names: Vec<String> = defs.iter().map(|d| d.full_name()).collect();
        assert_eq!(names, vec!["craftRecipe Base.MakeAxe", "item Base.Axe"]);
        // The whole recipe came back, inputs and outputs included.
        assert!(defs[0].body.contains("Base.AxeHandle") && defs[0].body.contains("time = 100"));
    }

    #[test]
    fn comments_and_braces_on_their_own_line_are_read_the_way_the_game_reads_them() {
        let text = r#"
/* a header comment { with a brace in it } */
module Vehicles {
    // the car
    vehicle Van
    {
        mechanicType = 2,
        part Engine
        {
            category = engine,
        }
    }
}
"#;
        let defs = parse_script_defs(text);
        assert_eq!(defs.len(), 1);
        assert_eq!(defs[0].full_name(), "vehicle Vehicles.Van");
        assert!(defs[0].body.contains("part Engine"));
    }

    #[test]
    fn a_template_keeps_its_whole_header_so_two_templates_are_told_apart() {
        let text = "module Base { template item Clothing { Type = Clothing, } }";
        let defs = parse_script_defs(text);
        assert_eq!(defs[0].kind, "template");
        assert_eq!(defs[0].name, "item Clothing");
        assert_eq!(defs[0].full_name(), "template Base.item Clothing");
    }

    #[test]
    fn nameless_blocks_declare_nothing() {
        let text = "module Base { imports { Base } item Axe { Weight = 3, } }";
        let defs = parse_script_defs(text);
        assert_eq!(defs.len(), 1);
        assert_eq!(defs[0].name, "Axe");
    }

    #[test]
    fn a_file_without_a_module_still_declares_its_blocks() {
        let text = "item Axe { Weight = 3, }\nitem Saw { Weight = 1, }";
        let defs = parse_script_defs(text);
        assert_eq!(defs.len(), 2);
        assert_eq!(defs[0].module, "");
        assert_eq!(defs[0].full_name(), "item Axe");
    }

    #[test]
    fn whitespace_does_not_make_two_mods_disagree() {
        let a = parse_script_defs("module Base { item Axe { Weight = 3, } }");
        let b = parse_script_defs("module Base\n{\n\titem Axe\n\t{\n\t\tWeight = 3,\n\t}\n}");
        // Each keeps its author's own text,
        assert_ne!(a[0].body, b[0].body);
        // but neither what they set nor the comparison sees a difference.
        assert_eq!(top_level_props(&a[0].body), top_level_props(&b[0].body));
        assert_eq!(collapse(&a[0].body), collapse(&b[0].body));
    }

    /// Reads every script of the installed game and reports what it found.
    /// PZMS_PZ_DIR=... cargo test every_vanilla_script -- --ignored --nocapture
    #[test]
    #[ignore]
    fn every_vanilla_script_parses() {
        let Ok(pz) = std::env::var("PZMS_PZ_DIR") else { return };
        let scripts = Path::new(&pz).join("media").join("scripts");
        let mut files = 0;
        let mut defs = 0;
        let mut kinds: std::collections::BTreeMap<String, usize> = Default::default();
        let mut empty_files: Vec<String> = Vec::new();
        for e in WalkDir::new(&scripts).into_iter().filter_map(|e| e.ok()) {
            if !e.file_type().is_file() || !e.path().extension().is_some_and(|x| x == "txt") {
                continue;
            }
            let Ok(text) = std::fs::read_to_string(e.path()) else { continue };
            if text.trim().is_empty() {
                continue;
            }
            files += 1;
            let found = parse_script_defs(&text);
            if found.is_empty() {
                empty_files.push(e.path().display().to_string());
            }
            defs += found.len();
            for d in found {
                *kinds.entry(d.kind).or_default() += 1;
            }
        }
        println!("{} files, {} definitions", files, defs);
        for (kind, n) in &kinds {
            println!("  {:>6}  {}", n, kind);
        }
        println!("files with nothing in them: {}", empty_files.len());
        for f in empty_files.iter().take(20) {
            println!("  {}", f);
        }
        assert!(defs > 1000, "the game ships far more than this");
    }
}

#[cfg(test)]
mod live_tests {
    use super::*;

    /// What a real mod list declares twice, and how long it takes to find out.
    /// PZMS_PZ_DIR=... PZMS_WORKSHOP_DIR=... PZMS_ZOMBOID_DIR=...
    /// cargo test --release the_same_thing_defined_twice -- --ignored --nocapture
    #[test]
    #[ignore]
    fn the_same_thing_defined_twice() {
        let (Ok(pz), Ok(workshop), Ok(zomboid)) = (
            std::env::var("PZMS_PZ_DIR"),
            std::env::var("PZMS_WORKSHOP_DIR"),
            std::env::var("PZMS_ZOMBOID_DIR"),
        ) else {
            return;
        };
        let paths = crate::vfs::StudioPaths {
            pz_install_dir: pz,
            workshop_dir: workshop.clone(),
            mod_list_ini_path: format!("{}/mods/default.txt", zomboid),
            user_zomboid_dir: zomboid.clone(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
            .map(|d| d.active_mods)
            .unwrap_or_default();
        let started = std::time::Instant::now();
        let catalog = crate::catalog::build_catalog(&workshop, &zomboid, None);
        let built = started.elapsed();
        let scanning = std::time::Instant::now();
        let conflicts = script_definition_conflicts(&catalog, &active);
        println!(
            "{} active mods: catalog in {:?}, scripts in {:?}, {} definitions declared twice",
            active.len(),
            built,
            scanning.elapsed(),
            conflicts.len()
        );
        for c in conflicts.iter().take(25) {
            println!("  {} <- {}", c.definition, c.mods.join(" , "));
        }
    }
}

#[cfg(test)]
mod property_tests {
    use super::*;

    #[test]
    fn a_semicolon_separates_values_inside_a_property_and_does_not_end_it() {
        let props = top_level_props(
            "CharacterProfession = base:burglar, XPBoosts = Nimble=2;Sneak=2;Lockpicking=1, Cost = -6,",
        );
        assert_eq!(props.get("XPBoosts").map(String::as_str), Some("Nimble=2;Sneak=2;Lockpicking=1"));
        assert_eq!(props.get("Cost").map(String::as_str), Some("-6"));
        // Two professions granting different XP must not look the same.
        let other = top_level_props("XPBoosts = Nimble=2;Sneak=2,");
        assert_ne!(props.get("XPBoosts"), other.get("XPBoosts"));
    }

    #[test]
    fn what_a_nested_block_sets_belongs_to_the_nested_block() {
        let props = top_level_props(
            "mechanicType = 2, part Engine { category = engine, Weight = 9, } DisplayName = Van,",
        );
        assert_eq!(props.len(), 2, "{:?}", props);
        assert!(props.contains_key("mechanicType") && props.contains_key("DisplayName"));
        assert!(!props.contains_key("category"));
    }
}

#[cfg(test)]
mod merge_tests {
    use super::*;

    /// Two whole declarations, as two mods would write them.
    fn with_bodies(kind: &str, first: &str, second: &str, clashing: Vec<ClashingProperty>) -> ScriptDefConflict {
        ScriptDefConflict {
            definition: format!("{} Base.Thing", kind),
            kind: kind.to_string(),
            module: "Base".into(),
            name: "Thing".into(),
            mod_ids: vec!["A".into(), "B".into()],
            mods: vec!["Mod A".into(), "Mod B".into()],
            files: vec!["a.txt".into(), "b.txt".into()],
            absolute_files: vec!["a.txt".into(), "b.txt".into()],
            bodies: vec![first.to_string(), second.to_string()],
            clashing,
        }
    }

    #[test]
    fn the_merged_block_is_a_whole_declaration_the_game_can_build_from() {
        // What crashed the game: a profession written with only the two properties in dispute.
        // The last mod's own declaration is the starting point, so the description is still there.
        let first = "
        UIName = UI_prof_Burglar,
        UIDescription = UI_profdesc_burglar,
        Cost = -6,
        XPBoosts = Nimble=2;Lockpicking=1,
    ";
        let second = "
        UIName = UI_prof_Burglar,
        UIDescription = UI_profdesc_burglar,
        Cost = -6,
        XPBoosts = Nimble=2;Sneak=2,
    ";
        let c = with_bodies(
            "character_profession_definition",
            first,
            second,
            vec![ClashingProperty {
                key: "XPBoosts".into(),
                values: vec![Some("Nimble=2;Lockpicking=1".into()), Some("Nimble=2;Sneak=2".into())],
            }],
        );
        let block = merged_block(&c);
        assert!(block.contains("UIDescription = UI_profdesc_burglar,"), "{}", block);
        assert!(block.contains("Cost = -6,"), "{}", block);
        // And the property they disagree about holds both.
        // Both mods' boosts, in the order they were met.
        assert!(block.contains("XPBoosts = Nimble=2;Lockpicking=1;Sneak=2,"), "{}", block);
        // And nothing is written twice.
        assert_eq!(block.matches("Cost =").count(), 1, "{}", block);
        assert_eq!(block.matches("UIDescription =").count(), 1, "{}", block);
        // Written once, not twice.
        assert_eq!(block.matches("XPBoosts =").count(), 1, "{}", block);
    }

    #[test]
    fn what_only_the_earlier_mod_sets_is_carried_over() {
        let first = "
        StaticModel = FR_Tire,
        Weight = 15,
    ";
        let second = "
        StaticModel = Wheel_Hand,
        primaryAnimMask = holdingbagright,
    ";
        let c = with_bodies(
            "item",
            first,
            second,
            vec![ClashingProperty {
                key: "StaticModel".into(),
                values: vec![Some("FR_Tire".into()), Some("Wheel_Hand".into())],
            }],
        );
        let block = merged_block(&c);
        // The last mod's own line, kept.
        assert!(block.contains("primaryAnimMask = holdingbagright,"), "{}", block);
        // The earlier mod's weight, which the last one never mentions, carried over and credited.
        assert!(block.contains("Weight = 15, /* from Mod A */"), "{}", block);
        // The one value that cannot hold both: today's active, the other in sight.
        assert!(block.contains("StaticModel = Wheel_Hand"), "{}", block);
        assert!(block.contains("/* Mod A wants: StaticModel = FR_Tire, */"), "{}", block);
    }

    #[test]
    fn a_nested_block_inside_the_declaration_survives() {
        let first = "
        mechanicType = 1,
    ";
        let second = "
        mechanicType = 2,
        part Engine
        {
            category = engine,
        }
    ";
        let c = with_bodies(
            "vehicle",
            first,
            second,
            vec![ClashingProperty {
                key: "mechanicType".into(),
                values: vec![Some("1".into()), Some("2".into())],
            }],
        );
        let block = merged_block(&c);
        assert!(block.contains("part Engine"), "{}", block);
        assert!(block.contains("category = engine,"), "{}", block);
    }

    fn conflict(key: &str, a: &str, b: &str) -> ScriptDefConflict {
        ScriptDefConflict {
            definition: "item Base.Thing".into(),
            kind: "item".into(),
            module: "Base".into(),
            name: "Thing".into(),
            mod_ids: vec!["A".into(), "B".into()],
            mods: vec!["Mod A".into(), "Mod B".into()],
            files: vec!["a.txt".into(), "b.txt".into()],
            absolute_files: vec!["a.txt".into(), "b.txt".into()],
            bodies: vec![String::new(), String::new()],
            clashing: vec![ClashingProperty {
                key: key.into(),
                values: vec![Some(a.into()), Some(b.into())],
            }],
        }
    }

    #[test]
    fn two_mods_adding_to_the_same_list_both_get_what_they_added() {
        let merged = union_of(&[
            Some("MakeShiv;CopyBuildingKey;Hemp Growing Season".into()),
            Some("MakeShiv;base:hemp growing season;MakeBlankID".into()),
        ])
        .expect("lists merge");
        // Each recipe once, in the order they were met, and the two spellings of the same recipe
        // are not both kept.
        assert_eq!(merged, "MakeShiv;CopyBuildingKey;Hemp Growing Season;MakeBlankID");
    }

    #[test]
    fn one_slot_cannot_hold_two_values() {
        assert!(union_of(&[Some("FR_Equipped_TireSmall".into()), Some("Wheel_Hand".into())]).is_none());
        // The same skill set to different numbers is the same slot inside a list.
        assert!(union_of(&[Some("Nimble=2;Sneak=2".into()), Some("Nimble=3".into())]).is_none());
        // Different skills are not.
        assert_eq!(
            union_of(&[Some("Nimble=2;Sneak=2".into()), Some("Nimble=2;Lockpicking=1".into())]).as_deref(),
            Some("Nimble=2;Sneak=2;Lockpicking=1")
        );
    }

    #[test]
    fn a_choice_keeps_what_the_game_does_today_and_names_the_other_option() {
        let block = merged_block(&conflict("StaticModel", "FR_Equipped_TireSmall", "Wheel_Hand"));
        // What the game does today (the last mod's value) is what is active.
        assert!(block.contains("StaticModel = Wheel_Hand,"), "{}", block);
        // The other is there to switch to, in a comment, with whose it is.
        assert!(block.contains("/* Mod A wants: StaticModel = FR_Equipped_TireSmall, */"), "{}", block);
    }

    #[test]
    fn the_file_it_goes_in_is_named_after_the_definition_and_is_a_safe_path() {
        let mut c = conflict("X", "1", "2");
        c.definition = "character_profession_definition Base.base:burglar".into();
        assert_eq!(
            merged_file_path(&c),
            "media/scripts/PZModStudio_character_profession_definition_Base.base_burglar.txt"
        );
    }
}

#[cfg(test)]
mod live_merger_tests {
    /// What the Mod Merger would now list for the real mod list, definitions included.
    /// PZMS_PZ_DIR=... PZMS_WORKSHOP_DIR=... PZMS_ZOMBOID_DIR=...
    /// cargo test --release the_real_merger_list -- --ignored --nocapture
    #[test]
    #[ignore]
    fn the_real_merger_list() {
        let (Ok(pz), Ok(workshop), Ok(zomboid)) = (
            std::env::var("PZMS_PZ_DIR"),
            std::env::var("PZMS_WORKSHOP_DIR"),
            std::env::var("PZMS_ZOMBOID_DIR"),
        ) else {
            return;
        };
        let paths = crate::vfs::StudioPaths {
            pz_install_dir: pz,
            workshop_dir: workshop.clone(),
            mod_list_ini_path: format!("{}/mods/default.txt", zomboid),
            user_zomboid_dir: zomboid.clone(),
            carrier_workshop_id: None,
            is_valid: true,
        };
        let catalog = crate::catalog::build_catalog(&workshop, &zomboid, None);
        let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path)
            .map(|d| d.active_mods)
            .unwrap_or_default();
        let all = crate::vfs::scan_conflicts_for_package(&paths, &catalog, &active, None);
        let defs: Vec<_> = all.iter().filter(|c| c.file_type == "SCRIPT_DEFINITION").collect();
        println!("{} conflicts in the Merger, {} of them definitions", all.len(), defs.len());
        for c in defs.iter().take(3) {
            println!("\n=== {} (auto: {})", c.relative_path, c.auto_mergeable);
            println!("    {}", c.strategy);
            println!("--- what the Studio proposes ---\n{}", c.merged_output);
        }
    }
}

#[cfg(test)]
mod verdict_tests {
    use super::*;

    fn declared(position: usize, mod_id: &str, file: &str, body: &str) -> Declaration {
        (
            position,
            mod_id.to_string(),
            format!("Mod {}", mod_id),
            format!("media/scripts/{}", file),
            body.to_string(),
            top_level_props(body),
            format!("/mods/{}/media/scripts/{}", mod_id, file),
        )
    }

    fn verdict(definition: &str, owners: Vec<Declaration>) -> Option<ScriptDefConflict> {
        judge(definition.to_string(), owners)
    }

    const SKIN: &str = "xuiSkin Base.default";

    #[test]
    fn three_mods_adding_different_entities_to_one_skin_do_not_conflict() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " entity Alpha_Bench { LuaWindowClass = ISEntityUI, DisplayName = Bench, } "),
            declared(1, "B", "b_skin.txt", " entity Beta_Stove { LuaWindowClass = ISEntityUI, DisplayName = Stove, } "),
            declared(2, "C", "c_skin.txt", " entity Gamma_Loom { DisplayName = Loom, Icon = Loom, } "),
        ];
        assert!(verdict(SKIN, owners).is_none());
    }

    #[test]
    fn the_same_entity_written_differently_still_needs_a_choice() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " entity Shared_Bench { DisplayName = Bench, } entity Alpha_Only { Icon = A, } "),
            declared(1, "B", "b_skin.txt", " entity Shared_Bench { DisplayName = Workbench, } "),
        ];
        let c = verdict(SKIN, owners).expect("the same entity differs");
        assert_eq!(c.mod_ids, vec!["A", "B"]);
        assert!(c.clashing.is_empty());
        let raw = as_merger_conflicts(&[c], &HashMap::new()).remove(0);
        assert!(!raw.auto_mergeable);
    }

    #[test]
    fn a_mod_adding_only_its_own_entity_is_not_part_of_the_choice() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " entity Shared_Bench { DisplayName = Bench, } "),
            declared(1, "C", "c_skin.txt", " entity Gamma_Loom { DisplayName = Loom, } "),
            declared(2, "B", "b_one.txt", " entity Beta_Stove { DisplayName = Stove, } "),
            declared(2, "B", "b_two.txt", " entity Shared_Bench { DisplayName = Workbench, } "),
            declared(3, "D", "d_skin.txt", " entity Shared_Bench { DisplayName = Bench, } "),
        ];
        let c = verdict(SKIN, owners).expect("A, B and D disagree about the bench");
        assert_eq!(c.mod_ids, vec!["A", "B", "D"]);
        assert_eq!(c.absolute_files.len(), 4);
        assert_eq!(c.absolute_files[3], "/mods/B/media/scripts/b_two.txt");
    }

    #[test]
    fn the_same_entity_written_the_same_way_is_nothing_to_decide() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " entity Shared_Bench { DisplayName = Bench, } "),
            declared(1, "B", "b_skin.txt", "\n    entity   Shared_Bench\n    {\n        DisplayName = Bench,\n    }\n"),
        ];
        assert!(verdict(SKIN, owners).is_none());
    }

    #[test]
    fn the_entity_id_is_exact_and_the_block_type_is_not() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " Entity Bench { DisplayName = One, } "),
            declared(1, "B", "b_skin.txt", " entity bench { DisplayName = Two, } "),
        ];
        assert!(verdict(SKIN, owners).is_none());
        let owners = vec![
            declared(0, "A", "a_skin.txt", " Entity Bench { DisplayName = One, } "),
            declared(1, "B", "b_skin.txt", " entity Bench { DisplayName = Two, } "),
        ];
        assert!(verdict(SKIN, owners).is_some());
    }

    #[test]
    fn the_default_entity_without_an_id_is_one_key() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " entity { DisplayName = One, } "),
            declared(1, "B", "b_skin.txt", " entity { DisplayName = Two, } "),
        ];
        assert!(verdict(SKIN, owners).is_some());
    }

    #[test]
    fn a_skin_property_set_two_ways_is_a_conflict() {
        let owners = vec![
            declared(0, "A", "a_skin.txt", " Shade = dark, entity Alpha { Icon = A, } "),
            declared(1, "B", "b_skin.txt", " Shade = light, entity Beta { Icon = B, } "),
        ];
        let c = verdict(SKIN, owners).expect("a property clashes");
        assert_eq!(c.clashing.len(), 1);
    }

    #[test]
    fn every_file_of_a_mod_counts_toward_its_skin() {
        let owners = vec![
            declared(0, "A", "a_one.txt", " entity Alpha { Icon = A, } "),
            declared(0, "A", "a_two.txt", " entity Shared { DisplayName = Mine, } "),
            declared(1, "B", "b_skin.txt", " entity Shared { DisplayName = Theirs, } "),
        ];
        let c = verdict(SKIN, owners).expect("the second file of A collides with B");
        assert_eq!(c.mod_ids, vec!["A", "B"]);
        assert_eq!(c.bodies.len(), 2);
        assert!(c.bodies[0].contains("Alpha") && c.bodies[0].contains("Mine"));
        assert_eq!(c.files[0], "media/scripts/a_one.txt + media/scripts/a_two.txt");
        assert_eq!(c.absolute_files.len(), 3);
        assert_eq!(c.absolute_files[1], "/mods/B/media/scripts/b_skin.txt");

        let owners = vec![
            declared(0, "A", "a_one.txt", " entity Alpha { Icon = A, } "),
            declared(0, "A", "a_two.txt", " entity Shared { DisplayName = Same, } "),
            declared(1, "B", "b_skin.txt", " entity Shared { DisplayName = Same, } "),
        ];
        assert!(verdict(SKIN, owners).is_none());
    }

    #[test]
    fn other_kinds_keep_the_verdict_they_had() {
        let clash = vec![
            declared(0, "A", "a.txt", " Weight = 3, DisplayName = Axe, "),
            declared(1, "B", "b.txt", " Weight = 4, "),
        ];
        let c = verdict("item Base.Axe", clash).expect("a clashing property");
        assert_eq!(c.clashing.len(), 1);
        assert_eq!(c.clashing[0].key, "Weight");

        let nested_only = vec![
            declared(0, "A", "a.txt", " part Engine { category = engine, } "),
            declared(1, "B", "b.txt", " part Wheel { category = wheel, } "),
        ];
        let c = verdict("vehicle Base.Van", nested_only).expect("text differs, nested only");
        assert!(c.clashing.is_empty());
        assert!(!as_merger_conflicts(&[c], &HashMap::new()).remove(0).auto_mergeable);

        let props_agree_nested_differ = vec![
            declared(0, "A", "a.txt", " mechanicType = 2, part Engine { category = engine, } "),
            declared(1, "B", "b.txt", " mechanicType = 2, part Wheel { category = wheel, } "),
        ];
        assert!(verdict("vehicle Base.Van", props_agree_nested_differ).is_none());

        let last_file_wins = vec![
            declared(0, "A", "a_one.txt", " Weight = 3, "),
            declared(0, "A", "a_two.txt", " Weight = 9, "),
            declared(1, "B", "b.txt", " Weight = 3, "),
        ];
        assert_eq!(verdict("item Base.Axe", last_file_wins).unwrap().clashing[0].values, [Some("9".to_owned()), Some("3".to_owned())]);

        let order = vec![
            declared(5, "B", "b.txt", " Weight = 4, "),
            declared(2, "A", "a.txt", " Weight = 3, "),
        ];
        let c = verdict("item Base.Axe", order).expect("a clash");
        assert_eq!(c.mod_ids, vec!["A", "B"]);
        assert_eq!(c.files, vec!["media/scripts/a.txt", "media/scripts/b.txt"]);
    }

    #[test]
    fn nested_blocks_are_read_one_level_deep() {
        let blocks = nested_blocks(" Shade = dark, entity Alpha { DisplayName = A, components { CraftBench { x = 1, } } } colors { Red = 1, } ");
        let keys: Vec<(&str, &str)> = blocks.iter().map(|(k, i, _)| (k.as_str(), i.as_str())).collect();
        assert_eq!(keys, vec![("entity", "Alpha"), ("colors", "")]);
        assert!(blocks[0].2.contains("CraftBench { x = 1, }"));
    }
}
