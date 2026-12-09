//! A mod option label with a bare `%`, behind the game's errors in `MainOptions.lua`.
//!
//! The game's Options > Mods page (`MainOptions:addModOptionsPanel`) writes every label of the
//! mods' options (`PZAPI.ModOptions`) with `getText(label)`. `Translator.getText` formats the text
//! with Java's `String.format`, where `%` starts a placeholder; a label given as plain text with a
//! bare `%` ("Look panel size (%)") fails there, and the game's warning about it
//! (`DebugLogStream.printException`) formats a message holding that same label with one argument
//! (a `LogSeverity`) and fails too. That second failure reaches Lua: the log shows an ERROR in the
//! game's own file (`Lua(Vanilla).addModOptionsPanel(MainOptions.lua:3020)`) with no mod on the
//! stack. A label given as a translation key never gets that far (the message holds the key, which
//! has no `%`): it is a WARN line, the `translator_text` card.
//!
//! What reads the mods: their Lua, statically. Each literal label of a `PZAPI.ModOptions` page whose
//! `%` gives the same failure as the log's, at the place of `MainOptions.lua` the log names (a
//! slider's label, a tick box's tooltip...). The game writes every label of every page each time it
//! builds the page, so the errors and the labels match one for one: a mod is named only when they
//! do (the same failures, the same counts, or the same counts times the passes).

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

/// How Java's formatting failed, as the exception line says it.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum FormatFail {
    /// `UnknownFormatConversionException: Conversion = ')'`
    Unknown(String),
    /// `IllegalFormatConversionException: o != zombie.debug.LogSeverity`
    Illegal(char),
    /// `MissingFormatArgumentException: Format specifier '%s'`
    Missing(String),
    /// `FormatFlagsConversionMismatchException: Conversion = s, Flags = +`
    Flags(char),
    /// Another `java.util` format exception (its class): never predicted, so never matched.
    Other(String),
}

impl FormatFail {
    /// The failure an exception line under the ERROR reports, or None when it is not a format error.
    pub fn from_exception_line(line: &str) -> Option<FormatFail> {
        let t = line.trim();
        let (class, rest) = t.split_once(": ").unwrap_or((t, ""));
        let class = class.rsplit('.').next().unwrap_or(class);
        if !(t.starts_with("java.util.") && class.contains("Format") && class.ends_with("Exception")) {
            return None;
        }
        Some(match class {
            "UnknownFormatConversionException" => {
                let c = rest.strip_prefix("Conversion = '")?.split("' ").next()?.trim_end_matches('\'');
                FormatFail::Unknown(c.to_string())
            }
            "IllegalFormatConversionException" => {
                let (c, _) = rest.split_once(" != ")?;
                FormatFail::Illegal(c.trim().chars().next()?)
            }
            "MissingFormatArgumentException" => {
                let s = rest.strip_prefix("Format specifier '")?;
                FormatFail::Missing(s[..s.rfind('\'')?].to_string())
            }
            "FormatFlagsConversionMismatchException" => FormatFail::Flags(rest.strip_prefix("Conversion = ")?.chars().next()?),
            other => FormatFail::Other(other.to_string()),
        })
    }

    /// The words of the exception for this failure, as Java writes them.
    pub fn said(&self) -> String {
        match self {
            FormatFail::Unknown(c) => format!("Conversion = '{}'", c),
            FormatFail::Illegal(c) => format!("{} != zombie.debug.LogSeverity", c),
            FormatFail::Missing(s) => format!("Format specifier '{}'", s),
            FormatFail::Flags(c) => format!("Conversion = {}, Flags = ...", c),
            FormatFail::Other(class) => class.clone(),
        }
    }
}

/// One `%` specifier of a text, read as Java's `Formatter` reads it.
#[derive(Debug, Clone)]
struct Spec {
    text: String,
    flags: String,
    /// Explicit argument (`%2$s` -> Some(Some(1))), `<` (Some(None)), or the next one (None).
    index: Option<Option<usize>>,
    conv: char,
}

impl Spec {
    fn takes_arg(&self) -> bool {
        self.conv != '%' && self.conv != 'n'
    }
}

const GENERAL: &str = "bBhHsS";
const CONVERSIONS: &str = "bBhHsScCdoxXeEfgGaA%n";

/// The specifiers of `s`, or the failure Java's `Formatter.parse` (and the checks it makes on
/// each specifier) throws.
fn specifiers(s: &str) -> Result<Vec<Spec>, FormatFail> {
    let chars: Vec<char> = s.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] != '%' {
            i += 1;
            continue;
        }
        let start = i;
        let mut j = i + 1;
        // An argument index: digits and `$`.
        let mut index = None;
        let mut k = j;
        while k < chars.len() && chars[k].is_ascii_digit() {
            k += 1;
        }
        if k > j && chars.get(k) == Some(&'$') {
            let n: usize = chars[j..k].iter().collect::<String>().parse().unwrap_or(1);
            index = Some(Some(n.saturating_sub(1)));
            j = k + 1;
        }
        let mut flags = String::new();
        while j < chars.len() && "-#+ 0,(<".contains(chars[j]) {
            if chars[j] == '<' {
                index = Some(None);
            }
            flags.push(chars[j]);
            j += 1;
        }
        let w0 = j;
        while j < chars.len() && chars[j].is_ascii_digit() {
            j += 1;
        }
        let width = j > w0;
        if chars.get(j) == Some(&'.') {
            if chars.get(j + 1).is_some_and(|c| c.is_ascii_digit()) {
                j += 1;
                while j < chars.len() && chars[j].is_ascii_digit() {
                    j += 1;
                }
            } else {
                return Err(FormatFail::Unknown(".".to_string()));
            }
        }
        let Some(&conv) = chars.get(j) else {
            return Err(FormatFail::Unknown("%".to_string()));
        };
        if conv == 't' || conv == 'T' {
            if chars.get(j + 1).is_none() {
                return Err(FormatFail::Unknown(conv.to_string()));
            }
            j += 1;
        } else if !CONVERSIONS.contains(conv) {
            return Err(FormatFail::Unknown(conv.to_string()));
        }
        // The checks Java makes on a specifier as it reads it.
        let has = |f: char| flags.contains(f);
        if GENERAL.contains(conv) && flags.chars().any(|f| "+ 0,(".contains(f)) {
            return Err(FormatFail::Flags(conv));
        }
        if "cC".contains(conv) && flags.chars().any(|f| "#+ 0,(".contains(f)) {
            return Err(FormatFail::Flags(conv));
        }
        if conv == 'd' && has('#') {
            return Err(FormatFail::Flags(conv));
        }
        if "oxX".contains(conv) && has(',') {
            return Err(FormatFail::Flags(conv));
        }
        if (has('-') || has('0')) && !width && conv != '%' && conv != 'n' {
            return Err(FormatFail::Other("MissingFormatWidthException".to_string()));
        }
        out.push(Spec { text: chars[start..=j].iter().collect(), flags, index, conv });
        i = j + 1;
    }
    Ok(out)
}

/// The error a label written with `getText(label)` makes the game throw into Lua, or None when it
/// throws none (no `%`, only `%%`, or the game's warning about it goes through).
///
/// `getText` formats the label with no argument; when that fails, the game's warning formats
/// `ERROR: Formatting "<label>"` (or `Missing arguments for`) with one argument, a `LogSeverity`.
/// Only a failure of that second one reaches Lua.
pub fn predicted_failure(label: &str) -> Option<FormatFail> {
    if !label.contains('%') {
        return None;
    }
    let specs = match specifiers(label) {
        // The same text fails the same way in the warning's message.
        Err(fail) => return Some(fail),
        Ok(specs) => specs,
    };
    if !specs.iter().any(Spec::takes_arg) {
        return None;
    }
    // The warning's message, with its one argument.
    let mut next = 0usize;
    let mut last: Option<usize> = None;
    for spec in specs.iter().filter(|s| s.takes_arg()) {
        let at = match spec.index {
            Some(Some(n)) => n,
            Some(None) => last.unwrap_or(0),
            None => {
                let n = next;
                next += 1;
                n
            }
        };
        last = Some(at);
        if at >= 1 {
            return Some(FormatFail::Missing(spec.text.clone()));
        }
        if GENERAL.contains(spec.conv) {
            if spec.flags.contains('#') && "sS".contains(spec.conv) {
                return Some(FormatFail::Flags(spec.conv));
            }
            continue;
        }
        return Some(FormatFail::Illegal(spec.conv));
    }
    None
}

/// The label with each bare `%` written `%%` (a `%%` already there kept): what shows the same text.
pub fn escaped(label: &str) -> String {
    let mut out = String::with_capacity(label.len() + 4);
    let mut chars = label.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '%' {
            if chars.peek() == Some(&'%') {
                chars.next();
            }
            out.push_str("%%");
        } else {
            out.push(c);
        }
    }
    out
}

// ------------------------------------------------------------------ where in MainOptions.lua

/// Which label of the mods' options a line of the game's `MainOptions.lua` writes.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Slot {
    /// `slider`, `tickbox`, ... (`option.type`), or `page` for the page's own title.
    pub kind: String,
    /// `name` or `tooltip`.
    pub attr: String,
}

impl Slot {
    /// The `PZAPI.ModOptions` call that gives this label, and which argument it is (0-based).
    pub fn call(&self) -> Option<(&'static str, usize)> {
        let name = self.attr == "name";
        Some(match (self.kind.as_str(), name) {
            ("page", true) => ("create", 1),
            ("title", true) => ("addTitle", 0),
            ("tickbox", true) => ("addTickBox", 1),
            ("tickbox", false) => ("addTickBox", 3),
            ("multipletickbox", true) => ("addMultipleTickBox", 1),
            ("multipletickbox", false) => ("addMultipleTickBox", 2),
            ("textentry", true) => ("addTextEntry", 1),
            ("textentry", false) => ("addTextEntry", 3),
            ("combobox", true) => ("addComboBox", 1),
            ("combobox", false) => ("addComboBox", 2),
            ("colorpicker", true) => ("addColorPicker", 1),
            ("colorpicker", false) => ("addColorPicker", 6),
            ("button", true) => ("addButton", 1),
            ("button", false) => ("addButton", 2),
            ("keybind", true) => ("addKeyBind", 1),
            ("keybind", false) => ("addKeyBind", 3),
            ("slider", true) => ("addSlider", 1),
            ("slider", false) => ("addSlider", 6),
            _ => return None,
        })
    }

    /// The label as a person says it: "a slider's label", "a tick box's tooltip".
    pub fn said(&self) -> String {
        let kind = match self.kind.as_str() {
            "page" => return "an options page's title".to_string(),
            "tickbox" => "tick box",
            "multipletickbox" => "multiple tick box",
            "textentry" => "text entry",
            "combobox" => "combo box",
            "colorpicker" => "colour picker",
            "keybind" => "key binding",
            other => other,
        };
        let a = if kind.starts_with(['a', 'e', 'i', 'o', 'u']) { "an" } else { "a" };
        format!("{} {}'s {}", a, kind, if self.attr == "name" { "label" } else { "tooltip" })
    }
}

/// Every label slot of the API, for when the game's file cannot say which one a line is.
const ALL_CALLS: &[(&str, &[usize])] = &[
    ("create", &[1]),
    ("addTitle", &[0]),
    ("addTickBox", &[1, 3]),
    ("addMultipleTickBox", &[1, 2]),
    ("addTextEntry", &[1, 3]),
    ("addComboBox", &[1, 2]),
    ("addColorPicker", &[1, 6]),
    ("addButton", &[1, 2]),
    ("addKeyBind", &[1, 3]),
    ("addSlider", &[1, 6]),
];

/// The label the line `line` (1-based) of the game's `MainOptions.lua` writes: `getText(option.name)`
/// in the `option.type == "slider"` branch is a slider's label.
pub fn slot_at(main_options: &str, line: usize) -> Option<Slot> {
    let lines: Vec<&str> = main_options.lines().collect();
    let text = lines.get(line.checked_sub(1)?)?;
    let attr = if text.contains("getText(options.name)") {
        return Some(Slot { kind: "page".to_string(), attr: "name".to_string() });
    } else if text.contains("getText(option.name)") {
        "name"
    } else if text.contains("getText(option.tooltip)") {
        "tooltip"
    } else {
        return None;
    };
    for above in lines[..line].iter().rev() {
        if let Some(rest) = above.split("option.type == \"").nth(1) {
            let kind = rest.split('"').next()?;
            return Some(Slot { kind: kind.to_string(), attr: attr.to_string() });
        }
        if above.trim_start().starts_with("function ") {
            break;
        }
    }
    None
}

// ------------------------------------------------------------------ the mods' labels

/// One literal label of a mod's options page whose `%` makes the game throw.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct OptionLabel {
    pub mod_id: String,
    pub mod_name: String,
    /// The file, from the mod's folder (`42/media/lua/client/VIO_Options.lua`).
    pub file: String,
    pub line: usize,
    /// `addSlider`, argument `arg` (0-based).
    pub call: String,
    pub arg: usize,
    /// The label as the game gets it.
    pub text: String,
    /// The line of the file it is on, as written.
    pub source: String,
    pub fail: FormatFail,
}

/// A Lua string literal starting at `i` (a quote or a long bracket): its value and where it ends.
fn string_literal(chars: &[char], i: usize) -> Option<(String, usize)> {
    let c = *chars.get(i)?;
    if c == '"' || c == '\'' {
        let mut out = String::new();
        let mut j = i + 1;
        while j < chars.len() && chars[j] != c {
            if chars[j] == '\n' {
                return None;
            }
            if chars[j] == '\\' {
                j += 1;
                let e = *chars.get(j)?;
                match e {
                    'n' => out.push('\n'),
                    't' => out.push('\t'),
                    'r' => out.push('\r'),
                    'a' | 'b' | 'f' | 'v' => {}
                    '0'..='9' => {
                        let mut k = j;
                        let mut n = 0u32;
                        while k < chars.len() && k < j + 3 && chars[k].is_ascii_digit() {
                            n = n * 10 + chars[k].to_digit(10).unwrap_or(0);
                            k += 1;
                        }
                        out.push(char::from_u32(n).unwrap_or('?'));
                        j = k;
                        continue;
                    }
                    other => out.push(other),
                }
                j += 1;
                continue;
            }
            out.push(chars[j]);
            j += 1;
        }
        return (j < chars.len()).then(|| (out, j + 1));
    }
    if c == '[' {
        let mut k = i + 1;
        let mut eq = 0;
        while chars.get(k) == Some(&'=') {
            eq += 1;
            k += 1;
        }
        if chars.get(k) != Some(&'[') {
            return None;
        }
        let close: Vec<char> = format!("]{}]", "=".repeat(eq)).chars().collect();
        let mut m = k + 1;
        // A newline right after the opening bracket is not part of the string.
        if chars.get(m) == Some(&'\n') {
            m += 1;
        }
        let from = m;
        while m < chars.len() && !chars[m..].starts_with(&close) {
            m += 1;
        }
        if m >= chars.len() {
            return None;
        }
        return Some((chars[from..m].iter().collect(), m + close.len()));
    }
    None
}

/// The value of an argument made only of string literals (`"a" .. "b"`, comments between), and
/// the position of its first literal; None for anything else (a call, a variable).
fn literal_value(chars: &[char], from: usize, to: usize) -> Option<(String, usize)> {
    let mut i = from;
    let mut out = String::new();
    let mut first = None;
    let skip = |mut i: usize| {
        loop {
            while i < to && chars[i].is_whitespace() {
                i += 1;
            }
            if i + 1 < to && chars[i] == '-' && chars[i + 1] == '-' {
                while i < to && chars[i] != '\n' {
                    i += 1;
                }
                continue;
            }
            return i;
        }
    };
    loop {
        i = skip(i);
        let (value, end) = string_literal(chars, i)?;
        if end > to {
            return None;
        }
        first.get_or_insert(i);
        out.push_str(&value);
        i = skip(end);
        if i >= to {
            return Some((out, first?));
        }
        if i + 1 < to && chars[i] == '.' && chars[i + 1] == '.' {
            i += 2;
            continue;
        }
        return None;
    }
}

/// Every literal label given to a `PZAPI.ModOptions` call in one Lua file: (call, argument, line,
/// label, the line as written). Only labels with a `%`.
pub fn labels_in_lua(raw: &str) -> Vec<(String, usize, usize, String, String)> {
    let mut out = Vec::new();
    if !raw.contains('%') {
        return out;
    }
    let chars: Vec<char> = raw.chars().collect();
    let blank: Vec<char> = crate::api_lint::blank_comments_and_strings(raw).chars().collect();
    if blank.len() != chars.len() {
        return out;
    }
    let raw_lines: Vec<&str> = raw.lines().collect();
    let line_of = |at: usize| chars[..at].iter().filter(|&&c| c == '\n').count() + 1;
    let mut i = 0;
    while i < blank.len() {
        if blank[i] != ':' {
            i += 1;
            continue;
        }
        let mut j = i + 1;
        while j < blank.len() && (blank[j].is_ascii_alphanumeric() || blank[j] == '_') {
            j += 1;
        }
        let name: String = blank[i + 1..j].iter().collect();
        let Some((call, args)) = ALL_CALLS.iter().find(|(c, _)| *c == name) else {
            i = j.max(i + 1);
            continue;
        };
        // `create` only as `ModOptions:create(`: every UI class has a create.
        if *call == "create" {
            let before: String = blank[i.saturating_sub(10)..i].iter().collect();
            if !before.ends_with("ModOptions") {
                i = j;
                continue;
            }
        }
        let mut k = j;
        while k < blank.len() && blank[k].is_whitespace() {
            k += 1;
        }
        if blank.get(k) != Some(&'(') {
            i = j;
            continue;
        }
        // The arguments, split at the commas outside any bracket (strings are blank).
        let mut spans = Vec::new();
        let mut depth = 0i32;
        let mut start = k + 1;
        let mut m = k + 1;
        while m < blank.len() {
            match blank[m] {
                '(' | '{' | '[' => depth += 1,
                ')' | '}' | ']' if depth > 0 => depth -= 1,
                ')' => {
                    spans.push((start, m));
                    break;
                }
                ',' if depth == 0 => {
                    spans.push((start, m));
                    start = m + 1;
                }
                _ => {}
            }
            m += 1;
        }
        for &arg in args.iter() {
            let Some(&(a, b)) = spans.get(arg) else { continue };
            if let Some((text, at)) = literal_value(&chars, a, b) {
                if text.contains('%') {
                    let line = line_of(at);
                    let source = raw_lines.get(line - 1).map(|l| l.trim().to_string()).unwrap_or_default();
                    out.push((call.to_string(), arg, line, text, source));
                }
            }
        }
        i = m.max(j);
    }
    out
}

/// The labels of one mod that make the game throw, from its Lua files (those that use
/// `ModOptions`): `files` are (path from the mod's folder, text).
pub fn mod_labels(mod_id: &str, mod_name: &str, files: &[(String, String)]) -> Vec<OptionLabel> {
    let mut out = Vec::new();
    for (file, raw) in files {
        if !raw.contains("ModOptions") {
            continue;
        }
        for (call, arg, line, text, source) in labels_in_lua(raw) {
            if let Some(fail) = predicted_failure(&text) {
                out.push(OptionLabel { mod_id: mod_id.to_string(), mod_name: mod_name.to_string(), file: file.clone(), line, call, arg, text, source, fail });
            }
        }
    }
    out
}

/// What the Studio read of the mods on: their labels that make the game throw, and the game's own
/// `MainOptions.lua` (to tell which label a line of it writes).
#[derive(Debug, Clone, Default)]
pub struct OptionIndex {
    pub labels: Vec<OptionLabel>,
    pub main_options: Option<String>,
}

/// One error the log showed: the line of `MainOptions.lua` and how the formatting failed.
#[derive(Debug, Clone, PartialEq)]
pub struct Seen {
    pub main_line: Option<usize>,
    pub fail: FormatFail,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Verdict {
    /// The errors are these labels, one for one (`passes` times: the page built that many times).
    Named { labels: Vec<OptionLabel>, passes: usize },
    /// The labels found do not account for the errors one for one: those that fail the same way.
    Unnamed { candidates: Vec<OptionLabel> },
}

/// Which mods' labels the errors are. Each error is counted at its label slot (from the game's
/// `MainOptions.lua`; every slot when it cannot say) and failure; the labels of the mods on, at the
/// same slots, must give the same counts (times the passes) for every failure.
pub fn verdict(seen: &[Seen], index: &OptionIndex) -> Verdict {
    let slot_of = |line: Option<usize>| -> Option<Slot> { index.main_options.as_deref().zip(line).and_then(|(m, l)| slot_at(m, l)) };
    // The calls a label must be given to: those of the slots seen, or all of them.
    let mut calls: Vec<(String, usize)> = Vec::new();
    let mut every = false;
    for s in seen {
        match slot_of(s.main_line).and_then(|slot| slot.call().map(|(c, a)| (c.to_string(), a))) {
            Some(c) => {
                if !calls.contains(&c) {
                    calls.push(c)
                }
            }
            None => every = true,
        }
    }
    let in_slot = |l: &OptionLabel| every || calls.iter().any(|(c, a)| *c == l.call && *a == l.arg);
    let key = |call: Option<(String, usize)>, fail: &FormatFail| (if every { None } else { call }, fail.clone());
    let mut seen_n: BTreeMap<(Option<(String, usize)>, FormatFail), usize> = BTreeMap::new();
    for s in seen {
        let call = slot_of(s.main_line).and_then(|slot| slot.call().map(|(c, a)| (c.to_string(), a)));
        *seen_n.entry(key(call, &s.fail)).or_default() += 1;
    }
    let labels: Vec<OptionLabel> = index.labels.iter().filter(|l| in_slot(l)).cloned().collect();
    let mut want_n: BTreeMap<(Option<(String, usize)>, FormatFail), usize> = BTreeMap::new();
    for l in &labels {
        *want_n.entry(key(Some((l.call.clone(), l.arg)), &l.fail)).or_default() += 1;
    }
    let candidates = || labels.iter().filter(|l| seen.iter().any(|s| s.fail == l.fail)).cloned().collect::<Vec<_>>();
    if seen.is_empty() || want_n.is_empty() {
        return Verdict::Unnamed { candidates: candidates() };
    }
    let first = want_n.iter().next().map(|(k, n)| seen_n.get(k).copied().unwrap_or(0) / n).unwrap_or(0);
    let fits = first >= 1
        && want_n.keys().all(|k| seen_n.contains_key(k))
        && seen_n.keys().all(|k| want_n.contains_key(k))
        && want_n.iter().all(|(k, n)| seen_n.get(k).copied().unwrap_or(0) == n * first);
    if fits {
        Verdict::Named { labels, passes: first }
    } else {
        Verdict::Unnamed { candidates: candidates() }
    }
}

// ------------------------------------------------------------------ the mods on this PC

/// The index of the mods switched on (the main menu loads `default.txt`'s list), kept until that
/// list or the game's file changes.
static INDEX: std::sync::Mutex<Option<(String, std::sync::Arc<OptionIndex>)>> = std::sync::Mutex::new(None);

/// The labels of the mods on and the game's `MainOptions.lua`, or None in tests (unless run
/// against this PC with PZMS_ZOMBOID_DIR).
pub fn active_index() -> Option<std::sync::Arc<OptionIndex>> {
    if cfg!(test) && std::env::var("PZMS_ZOMBOID_DIR").is_err() {
        return None;
    }
    let paths = crate::vfs::studio_paths();
    let main_path = Path::new(&paths.pz_install_dir).join("media").join("lua").join("client").join("OptionScreens").join("MainOptions.lua");
    let stamp = |p: &Path| std::fs::metadata(p).and_then(|m| m.modified()).ok().map(|t| format!("{:?}", t)).unwrap_or_default();
    let key = format!("{}|{}|{}", paths.mod_list_ini_path, stamp(Path::new(&paths.mod_list_ini_path)), stamp(&main_path));
    let mut cache = INDEX.lock().ok()?;
    if let Some((k, index)) = cache.as_ref() {
        if *k == key {
            return Some(index.clone());
        }
    }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active: Vec<String> = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    let game = catalog.game_version_int();
    let mut labels = Vec::new();
    for entry in &active {
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        let root = Path::new(&m.root_dir);
        let files: Vec<(String, String)> = crate::api_lint::mod_lua_files(root, game)
            .into_iter()
            .filter_map(|f| {
                let raw = std::fs::read_to_string(&f).ok()?;
                let rel = f.strip_prefix(root).unwrap_or(&f).to_string_lossy().replace('\\', "/");
                Some((rel, raw))
            })
            .collect();
        labels.extend(mod_labels(&m.id, &m.name, &files));
    }
    let index = std::sync::Arc::new(OptionIndex { labels, main_options: std::fs::read_to_string(&main_path).ok() });
    *cache = Some((key, index.clone()));
    Some(index)
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// The lines of Viewpoint Interaction Overhaul's 42/media/lua/client/VIO_Options.lua that give
    /// its labels a %, at their own line numbers, with the page and two labels without one.
    pub fn vio_fixture() -> String {
        let mut lines = vec![String::new(); 450];
        let mut put = |n: usize, s: &str| lines[n - 1] = s.to_string();
        put(1, "-- The mod's settings, on the game's Mod Options page (Options > Mods).");
        put(32, "    local page = PZAPI.ModOptions:create(\"ViewpointInteractionOverhaul\", \"Viewpoint Interaction Overhaul\")");
        put(35, "    page:addTitle(\"General\")");
        put(36, "    o.icons = page:addTickBox(\"icons\", \"Icons beside actions\", true,");
        put(37, "        \"A small icon beside each action in the key helper.\")");
        put(193, "    -- (the id \"panelSize\" replaces \"panelScale\": its 100% is the old 90%)");
        put(194, "    o.panelScale = page:addSlider(\"panelSize\", \"Look panel size (%)\", 70, 160, 5, 100,");
        put(195, "        \"How big the look panel is.\")");
        put(198, "    o.panelWidth = page:addSlider(\"panelWide\", \"Look panel widest (% of the screen)\", 8, 40, 1, 15,");
        put(199, "        \"How wide the panel may grow.\")");
        put(200, "    o.panelHeight = page:addSlider(\"panelTall\", \"Look panel tallest (% of the screen)\", 15, 80, 1, 30,");
        put(201, "        \"How tall the panel may grow.\")");
        put(231, "    o.animSpeed = page:addSlider(\"animSpeed\", \"Animation speed (%)\", 50, 150, 5, 100,");
        put(232, "        \"How fast the panels move.\")");
        put(291, "    o.panelOpacityMode = page:addComboBox(\"panelOpacityMode\", \"Look panel background\",");
        put(292, "        \"How solid the look panel's background is. Theme default: the theme's own (Retro's screen is \"");
        put(293, "        .. \"solid, the others 75%). Custom: the slider below, for every theme.\")");
        put(296, "    o.panelOpacity = page:addSlider(\"panelOpacity\", \"Look panel background: custom (%)\", 30, 100, 5, 75,");
        put(297, "        \"Used when the background is Custom.\")");
        put(300, "    o.settingsSize = page:addSlider(\"settingsSize\", \"Settings window size (%)\", 70, 160, 5, 100,");
        put(301, "        \"How big the settings window is.\")");
        put(302, "    o.settingsOpacityMode = page:addComboBox(\"settingsOpacityMode\", \"Settings window background\",");
        put(303, "        \"How solid the settings window's background is. Default: 75%. Custom: the slider below.\")");
        put(306, "    o.settingsOpacity = page:addSlider(\"settingsOpacity\", \"Settings window background: custom (%)\", 30, 100, 5, 75,");
        put(307, "        \"Used when the background is Custom.\")");
        put(338, "    o.promptSize = page:addSlider(\"promptSize\", \"Key helper size (%)\", 50, 200, 25, 100,");
        put(339, "        \"How big the key helper is.\")");
        put(341, "    o.itemSize = page:addSlider(\"itemSize\", \"Item picture size (%)\", 100, 150, 10, 100,");
        put(342, "        \"How big the item pictures are.\")");
        put(413, "    o.crosshairOpacity = page:addSlider(\"crosshairOpacity\", \"Opacity (%)\", 10, 100, 5, 80,");
        put(414, "        \"How solid the crosshair is.\")");
        put(442, "    o.crosshairDotOpacity = page:addSlider(\"crosshairDotOpacity\", \"Dot: opacity (%)\", 10, 100, 5, 100,");
        put(443, "        \"How solid the dot is.\")");
        put(450, "    local name = string.match(first, \"([^+%s]+)%s*$\")");
        lines.join("\n")
    }

    /// The game's MainOptions.lua (42.22) around the lines the errors name: 2801 (a page's title),
    /// the tick box branch, 3019-3020 (a slider's label).
    pub fn main_options_fixture() -> String {
        let mut lines = vec![String::new(); 3030];
        let mut put = |n: usize, s: &str| lines[n - 1] = s.to_string();
        put(2790, "function MainOptions:addModOptionsPanel()");
        put(2801, "\t\tself:addHorizontalLine(y, getText(options.name))");
        put(2809, "\t\t\telseif option.type == \"tickbox\" then");
        put(2810, "\t\t\t\tlocal tickbox = self:addYesNo(splitpoint, y, BUTTON_HGT, BUTTON_HGT, getText(option.name))");
        put(2812, "\t\t\t\t\ttickbox.tooltip = getText(option.tooltip)");
        put(2910, "\t\t\telseif option.type == \"combobox\" then");
        put(2911, "\t\t\t\tlocal combo = self:addCombo(splitpoint, y, comboWidth, 20, getText(option.name), option.values, option.selected)");
        put(3019, "\t\t\telseif option.type == \"slider\" then");
        put(3020, "\t\t\t\tlocal slider = self:addSlider(splitpoint, y, comboWidth*3, getText(option.name), option.min, option.max, option.step, option.value)");
        lines.join("\n")
    }

    pub fn vio_index() -> OptionIndex {
        OptionIndex {
            labels: mod_labels("ViewpointInteractionOverhaul", "Viewpoint Interaction Overhaul", &[("42/media/lua/client/VIO_Options.lua".to_string(), vio_fixture())]),
            main_options: Some(main_options_fixture()),
        }
    }

    #[test]
    fn reads_the_failure_from_the_exception_line() {
        assert_eq!(
            FormatFail::from_exception_line("\tjava.util.UnknownFormatConversionException: Conversion = ')' at Formatter.parse(null:-1)."),
            Some(FormatFail::Unknown(")".to_string()))
        );
        assert_eq!(
            FormatFail::from_exception_line("\tjava.util.IllegalFormatConversionException: o != zombie.debug.LogSeverity at Formatter$FormatSpecifier.failConversion(null:-1)."),
            Some(FormatFail::Illegal('o'))
        );
        assert_eq!(FormatFail::from_exception_line("java.util.MissingFormatArgumentException: Format specifier '%s' at Formatter.format(null:-1)."), Some(FormatFail::Missing("%s".to_string())));
        assert_eq!(FormatFail::from_exception_line("java.lang.RuntimeException: attempted index: x of non-table: null"), None);
    }

    #[test]
    fn predicts_what_java_throws_for_a_label() {
        assert_eq!(predicted_failure("Look panel size (%)"), Some(FormatFail::Unknown(")".to_string())));
        // "% o": a space flag and the octal conversion, given the warning's LogSeverity.
        assert_eq!(predicted_failure("Look panel widest (% of the screen)"), Some(FormatFail::Illegal('o')));
        assert_eq!(predicted_failure("Volume (%%)"), None);
        assert_eq!(predicted_failure("Volume"), None);
        // %s takes the warning's one argument: only the WARN line, nothing reaches Lua.
        assert_eq!(predicted_failure("Name: %s"), None);
        assert_eq!(predicted_failure("%s and %s"), Some(FormatFail::Missing("%s".to_string())));
        assert_eq!(predicted_failure("50% done"), Some(FormatFail::Illegal('d')));
        assert_eq!(predicted_failure("75%. Custom"), Some(FormatFail::Unknown(".".to_string())));
        assert_eq!(predicted_failure("100%"), Some(FormatFail::Unknown("%".to_string())));
        assert_eq!(escaped("Look panel widest (% of the screen), 100%% sure"), "Look panel widest (%% of the screen), 100%% sure");
        assert_eq!(predicted_failure(&escaped("Look panel size (%)")), None);
    }

    #[test]
    fn tells_which_label_a_line_of_main_options_writes() {
        let main = main_options_fixture();
        assert_eq!(slot_at(&main, 3020), Some(Slot { kind: "slider".into(), attr: "name".into() }));
        assert_eq!(slot_at(&main, 3020).unwrap().call(), Some(("addSlider", 1)));
        assert_eq!(slot_at(&main, 2812), Some(Slot { kind: "tickbox".into(), attr: "tooltip".into() }));
        assert_eq!(slot_at(&main, 2801).unwrap().call(), Some(("create", 1)));
        assert_eq!(slot_at(&main, 3019), None);
        assert_eq!(slot_at(&main, 3020).unwrap().said(), "a slider's label");
    }

    #[test]
    fn finds_the_labels_of_viewpoint_interaction_overhaul() {
        let labels = vio_index().labels;
        let sliders: Vec<(usize, &str)> = labels.iter().filter(|l| l.call == "addSlider" && l.arg == 1).map(|l| (l.line, l.text.as_str())).collect();
        assert_eq!(
            sliders.iter().map(|(n, _)| *n).collect::<Vec<_>>(),
            vec![194, 198, 200, 231, 296, 300, 306, 338, 341, 413, 442]
        );
        assert_eq!(sliders[0].1, "Look panel size (%)");
        // The combo boxes' tooltips have a % too (line 293's concatenation, line 303), at another slot.
        let tips: Vec<usize> = labels.iter().filter(|l| l.call == "addComboBox").map(|l| l.line).collect();
        assert_eq!(tips, vec![292, 303]);
        // A % in a comment or in a pattern given to string.match is no label.
        assert!(labels.iter().all(|l| l.line != 193 && l.line != 450));
        assert_eq!(labels[0].source, "o.panelScale = page:addSlider(\"panelSize\", \"Look panel size (%)\", 70, 160, 5, 100,");
    }

    fn seen(n_paren: usize, n_o: usize) -> Vec<Seen> {
        let mut out = vec![Seen { main_line: Some(3020), fail: FormatFail::Unknown(")".into()) }; n_paren];
        out.extend(vec![Seen { main_line: Some(3020), fail: FormatFail::Illegal('o') }; n_o]);
        out
    }

    #[test]
    fn names_the_mod_when_the_errors_and_labels_match_one_for_one() {
        // The player's log of 2026-12-08: 9 x ')' and 2 x 'o' at MainOptions.lua:3020.
        match verdict(&seen(9, 2), &vio_index()) {
            Verdict::Named { labels, passes } => {
                assert_eq!(passes, 1);
                assert_eq!(labels.len(), 11);
                assert!(labels.iter().all(|l| l.mod_name == "Viewpoint Interaction Overhaul"));
            }
            other => panic!("{:?}", other),
        }
        // The page built twice (back to the menu after a game): twice as many.
        assert!(matches!(verdict(&seen(18, 4), &vio_index()), Verdict::Named { passes: 2, .. }));
    }

    #[test]
    fn names_no_mod_when_the_counts_do_not_fit() {
        // Only part of them, or one more than its labels give: another label the Studio cannot see.
        match verdict(&seen(9, 1), &vio_index()) {
            Verdict::Unnamed { candidates } => assert_eq!(candidates.len(), 11),
            other => panic!("{:?}", other),
        }
        assert!(matches!(verdict(&seen(10, 2), &vio_index()), Verdict::Unnamed { .. }));
        // No mod has such a label.
        let empty = OptionIndex { labels: vec![], main_options: Some(main_options_fixture()) };
        assert_eq!(verdict(&seen(9, 2), &empty), Verdict::Unnamed { candidates: vec![] });
    }

    #[test]
    fn two_mods_whose_labels_make_the_errors_together_are_both_named() {
        let mut index = vio_index();
        let other = "local page = PZAPI.ModOptions:create(\"Other\", \"Other\")\npage:addSlider(\"x\", \"Zoom (%)\", 1, 2, 1, 1)\n";
        index.labels.extend(mod_labels("Other", "Other Mod", &[("media/lua/client/O.lua".to_string(), other.to_string())]));
        match verdict(&seen(10, 2), &index) {
            Verdict::Named { labels, .. } => assert_eq!(labels.iter().filter(|l| l.mod_name == "Other Mod").count(), 1),
            other => panic!("{:?}", other),
        }
        // With 9 + 2 the two mods together give one too many: neither is named for sure.
        assert!(matches!(verdict(&seen(9, 2), &index), Verdict::Unnamed { .. }));
    }
}

#[cfg(test)]
mod live {
    /// How long reading the mods on this PC takes, and what it finds.
    /// PZMS_ZOMBOID_DIR=<Zomboid folder> cargo test --lib option_text::live -- --ignored --nocapture
    #[test]
    #[ignore]
    fn index_of_this_pc() {
        let t = std::time::Instant::now();
        let Some(index) = super::active_index() else { return };
        println!("{} labels in {:?}", index.labels.len(), t.elapsed());
        for l in &index.labels {
            println!("{} {}:{} {} {:?}", l.mod_name, l.file, l.line, l.text, l.fail);
        }
    }
}
