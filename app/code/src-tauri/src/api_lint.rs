//! Names a mod's Lua calls that the installed build does not have, before the game is launched.
//!
//! The facts are the game's own: `projectzomboid.jar` holds every Java class with its methods
//! (the classes `LuaManager$Exposer` hands to Lua, and the rest, since objects of any class come
//! back from them), `LuaManager$GlobalObject`'s methods are the global functions (`getPlayer`,
//! `getCore`...), the game's `media/lua` files define the Lua globals and methods of the vanilla
//! UI and systems, and the events are the `On...` names the Java triggers plus what
//! `LuaEventManager.AddEvent` adds. Read once per build and kept in
//! `PZModStudio_Cache/api/<jar>.json`.
//!
//! The check is by name only, on the text of each Lua file with comments and strings blanked:
//! a global call `foo(` whose name no one defines (not the game, not the mod, not another
//! active mod, not Lua itself, not a local or parameter of the mod), a method call `:foo(`
//! whose name no Java class and no Lua file defines, an `Events.X.Add` whose X nothing triggers
//! or adds. Kahlua accepts a nil global until it is called, so every row here is a call that
//! would fail at that line. What the check cannot see: a name built at run time (`_G[n]`,
//! `obj[n]()`), and whether a method exists on *that* object (a name that some class has
//! passes). A mod written for Build 41 against the 132 Lua files and the events Build 42
//! dropped is the first case this is for.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::io::Read;
use std::path::{Path, PathBuf};

/// What the installed build has, by name.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GameApi {
    /// The jar's size and date: the cache is for this one.
    pub jar_key: String,
    pub classes: BTreeSet<String>,
    /// Every method name of every class in the jar, plus the Java collection basics.
    pub methods: BTreeSet<String>,
    /// Global functions and tables: `LuaManager$GlobalObject`'s methods, the exposed classes'
    /// simple names, the game Lua's top-level definitions, Lua's own.
    pub globals: BTreeSet<String>,
    pub events: BTreeSet<String>,
    /// The methods each game Lua file calls (path under media/lua, lowercase). A mod's copy of a
    /// game file at the same path calls them too; when the build no longer has one, that is the
    /// game's own leftover, not the mod's doing.
    #[serde(default)]
    pub lua_calls: BTreeMap<String, BTreeSet<String>>,
    pub class_files: usize,
    pub lua_files: usize,
}

/// One class as the jar has it.
struct ClassInfo {
    name: String,
    /// Method names: the Java ones and, where Kahlua's `@LuaMethod(name = "x")` renames one for
    /// Lua, that name too (`openURl` is `openUrl` to Lua).
    methods: Vec<String>,
    /// The `@LuaMethod(name = "x", global = true)` names: Kahlua makes them global functions.
    lua_globals: Vec<String>,
    /// Every Utf8 constant: string literals among them.
    strings: Vec<String>,
}

/// The constant pool, as far as annotations need it: Utf8 strings and Integer constants (an
/// annotation's `boolean` element points at an Integer).
struct Pool {
    utf8: Vec<Option<String>>,
    ints: Vec<Option<i32>>,
}

impl Pool {
    fn str(&self, idx: usize) -> Option<String> {
        self.utf8.get(idx).cloned().flatten()
    }
}

/// One annotation element's value, as far as the check cares.
enum Elem {
    Str(String),
    Int(i32),
    Other,
}

/// Reads one `element_value` of an annotation.
fn element_value(bytes: &[u8], i: &mut usize, pool: &Pool) -> Option<Elem> {
    let tag = *bytes.get(*i)?;
    *i += 1;
    match tag {
        b's' => {
            let idx = u16_at(bytes, *i)?;
            *i += 2;
            Some(pool.str(idx).map(Elem::Str).unwrap_or(Elem::Other))
        }
        b'B' | b'C' | b'I' | b'S' | b'Z' => {
            let idx = u16_at(bytes, *i)?;
            *i += 2;
            Some(pool.ints.get(idx).cloned().flatten().map(Elem::Int).unwrap_or(Elem::Other))
        }
        b'D' | b'F' | b'J' | b'c' => {
            *i += 2;
            Some(Elem::Other)
        }
        b'e' => {
            *i += 4;
            Some(Elem::Other)
        }
        b'@' => {
            annotation(bytes, i, pool)?;
            Some(Elem::Other)
        }
        b'[' => {
            let n = u16_at(bytes, *i)?;
            *i += 2;
            for _ in 0..n {
                element_value(bytes, i, pool)?;
            }
            Some(Elem::Other)
        }
        _ => None,
    }
}

/// Reads one annotation; returns the `name` element of a `LuaMethod` annotation when it has one,
/// with its `global` element (false when absent, Kahlua's default).
fn annotation(bytes: &[u8], i: &mut usize, pool: &Pool) -> Option<Option<(String, bool)>> {
    let type_idx = u16_at(bytes, *i)?;
    let pairs = u16_at(bytes, *i + 2)?;
    *i += 4;
    let is_lua = pool.str(type_idx).map(|t| t.ends_with("/LuaMethod;")).unwrap_or(false);
    let mut name = None;
    let mut global = false;
    for _ in 0..pairs {
        let name_idx = u16_at(bytes, *i)?;
        *i += 2;
        let value = element_value(bytes, i, pool)?;
        if !is_lua {
            continue;
        }
        match (pool.str(name_idx).as_deref(), value) {
            (Some("name"), Elem::Str(s)) => name = Some(s),
            (Some("global"), Elem::Int(v)) => global = v != 0,
            _ => {}
        }
    }
    Some(name.map(|n| (n, global)))
}

/// The Lua names (and whether each is global) a method's `RuntimeVisibleAnnotations`
/// attribute gives it.
fn lua_names(attr: &[u8], pool: &Pool) -> Vec<(String, bool)> {
    let mut out = Vec::new();
    let Some(n) = u16_at(attr, 0) else { return out };
    let mut i = 2;
    for _ in 0..n {
        match annotation(attr, &mut i, pool) {
            Some(Some(found)) => out.push(found),
            Some(None) => {}
            None => break,
        }
    }
    out
}

fn u16_at(b: &[u8], i: usize) -> Option<usize> {
    Some(u16::from_be_bytes([*b.get(i)?, *b.get(i + 1)?]) as usize)
}

/// The class file's name, method names and constants.
fn parse_class(bytes: &[u8]) -> Option<ClassInfo> {
    if bytes.len() < 10 || bytes[..4] != [0xCA, 0xFE, 0xBA, 0xBE] {
        return None;
    }
    let count = u16_at(bytes, 8)?;
    let mut pool = Pool { utf8: vec![None; count], ints: vec![None; count] };
    let mut classes: Vec<(usize, usize)> = Vec::new(); // (slot, name index)
    let mut i = 10;
    let mut slot = 1;
    while slot < count {
        let tag = *bytes.get(i)?;
        i += 1;
        let size = match tag {
            1 => {
                let len = u16_at(bytes, i)?;
                let s = bytes.get(i + 2..i + 2 + len)?;
                pool.utf8[slot] = Some(String::from_utf8_lossy(s).to_string());
                2 + len
            }
            3 => {
                pool.ints[slot] = Some(i32::from_be_bytes([*bytes.get(i)?, *bytes.get(i + 1)?, *bytes.get(i + 2)?, *bytes.get(i + 3)?]));
                4
            }
            4 => 4,
            5 | 6 => {
                slot += 1;
                8
            }
            7 => {
                classes.push((slot, u16_at(bytes, i)?));
                2
            }
            8 | 16 | 19 | 20 => 2,
            9 | 10 | 11 | 12 | 17 | 18 => 4,
            15 => 3,
            _ => return None,
        };
        i += size;
        slot += 1;
    }
    let _access = u16_at(bytes, i)?;
    let this = u16_at(bytes, i + 2)?;
    let name = classes.iter().find(|(s, _)| *s == this).and_then(|(_, n)| pool.str(*n))?;
    let ifaces = u16_at(bytes, i + 6)?;
    i += 8 + 2 * ifaces;
    // fields, then methods: access, name, descriptor, attributes
    let mut methods = Vec::new();
    let mut lua_globals = Vec::new();
    for pass in 0..2 {
        let n = u16_at(bytes, i)?;
        i += 2;
        for _ in 0..n {
            let name_idx = u16_at(bytes, i + 2)?;
            let attrs = u16_at(bytes, i + 6)?;
            i += 8;
            for _ in 0..attrs {
                let attr_name = u16_at(bytes, i)?;
                let len = u32::from_be_bytes([*bytes.get(i + 2)?, *bytes.get(i + 3)?, *bytes.get(i + 4)?, *bytes.get(i + 5)?]) as usize;
                if pass == 1 && pool.str(attr_name).as_deref() == Some("RuntimeVisibleAnnotations") {
                    if let Some(attr) = bytes.get(i + 6..i + 6 + len) {
                        for (lua, global) in lua_names(attr, &pool) {
                            if global {
                                lua_globals.push(lua.clone());
                            }
                            methods.push(lua);
                        }
                    }
                }
                i += 6 + len;
            }
            if pass == 1 {
                if let Some(m) = pool.str(name_idx) {
                    if !m.starts_with('<') {
                        methods.push(m);
                    }
                }
            }
        }
    }
    Some(ClassInfo { name, methods, lua_globals, strings: pool.utf8.into_iter().flatten().collect() })
}

/// What Lua itself gives every script (Kahlua's stdlib and the game's `stdlib.lua`).
const LUA_BUILTINS: &[&str] = &[
    "assert", "collectgarbage", "dofile", "error", "getmetatable", "ipairs", "load", "loadstring", "next", "pairs", "pcall", "print",
    "rawequal", "rawget", "rawset", "rawlen", "require", "select", "setmetatable", "tonumber", "tostring", "type", "unpack", "xpcall",
    "string", "table", "math", "os", "io", "coroutine", "debug", "_G", "_VERSION", "newproxy", "setfenv", "getfenv", "module",
    "luanet", "java", "kahlua", "Events", "LuaEventManager", "triggerEvent", "ZombRand", "ZombRandFloat", "ZombRandBetween",
    // Kahlua's RandomLib registers this global by name (no Java method or annotation carries it).
    "newrandom",
];

/// Methods Kahlua's stdlib gives Lua values, registered by name in `StringLib` / `RandomLib`
/// (no Java method carries them): `("A"):byte()`, `s:gsub(...)`, `rnd:random(1, 6)`. Checked
/// live in 42.22.2: `("A"):byte()` is 65, `newrandom()` a `java.util.Random`.
const KAHLUA_METHODS: &[&str] = &[
    "byte", "char", "find", "format", "gmatch", "gsub", "len", "lower", "match", "rep", "reverse", "sub", "upper", "random", "seed",
];

/// Methods of the Java standard library that game objects return (lists, maps, strings, enums).
const JAVA_BASICS: &[&str] = &[
    "size", "get", "add", "remove", "contains", "isEmpty", "iterator", "hasNext", "next", "toString", "equals", "hashCode", "getClass",
    "getName", "getSimpleName", "clear", "put", "keySet", "values", "containsKey", "containsValue", "entrySet", "getKey", "getValue",
    "length", "charAt", "substring", "indexOf", "lastIndexOf", "split", "trim", "toLowerCase", "toUpperCase", "startsWith", "endsWith",
    "replace", "replaceAll", "matches", "intValue", "floatValue", "doubleValue", "longValue", "booleanValue", "compareTo", "ordinal",
    "name", "valueOf", "stream", "forEach", "isPresent", "orElse", "addAll", "removeAll", "indexOfKey", "set", "insert", "push", "pop",
    "peek", "toArray", "sort", "reverse", "first", "last", "clone", "compare", "max", "min", "abs", "floor", "ceil", "round", "format",
    "getBytes", "contentEquals", "equalsIgnoreCase", "concat", "isBlank", "strip", "join", "chars", "nextInt", "nextFloat", "nextBoolean",
    "getX", "getY", "getZ", "setX", "setY", "setZ", "x", "y", "z", "width", "height", "getWidth", "getHeight", "getTime", "getSeconds",
];

const KEYWORDS: &[&str] = &[
    "and", "break", "do", "else", "elseif", "end", "false", "for", "function", "goto", "if", "in", "local", "nil", "not", "or", "repeat",
    "return", "then", "true", "until", "while",
];

/// Bumped when what the game API holds changes (v2: Kahlua's own `newrandom` and string/random
/// methods; v4: the methods each game Lua file calls; v5: a file that is not valid UTF-8 is read,
/// not skipped), so an API kept by an older Studio is read again instead of reused.
const GAME_API_VERSION: u32 = 5;

/// The game API cache key: the jar's size and date, and the version of what is kept.
fn game_api_key(jar: &Path) -> Option<String> {
    jar_key(jar).map(|k| format!("{}-a{}", k, GAME_API_VERSION))
}

fn jar_key(jar: &Path) -> Option<String> {
    let meta = std::fs::metadata(jar).ok()?;
    let mtime = meta.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
    Some(format!("{}-{}", meta.len(), mtime))
}

/// Blank comments and string literals (same length, line breaks kept) so names inside them
/// are not read as calls.
pub fn blank_comments_and_strings(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    let blank = |out: &mut String, c: char| out.push(if c == '\n' { '\n' } else { ' ' });
    while i < chars.len() {
        let c = chars[i];
        // --[==[ ... ]==] and -- to the end of the line
        if c == '-' && chars.get(i + 1) == Some(&'-') {
            let mut j = i + 2;
            let mut level = None;
            if chars.get(j) == Some(&'[') {
                let mut k = j + 1;
                let mut eq = 0;
                while chars.get(k) == Some(&'=') {
                    eq += 1;
                    k += 1;
                }
                if chars.get(k) == Some(&'[') {
                    level = Some(eq);
                    j = k + 1;
                }
            }
            match level {
                Some(eq) => {
                    let close: String = format!("]{}]", "=".repeat(eq));
                    let close: Vec<char> = close.chars().collect();
                    let mut k = j;
                    while k < chars.len() && chars[k..].starts_with(&close) == false {
                        k += 1;
                    }
                    let end = (k + close.len()).min(chars.len());
                    for &ch in &chars[i..end] {
                        blank(&mut out, ch);
                    }
                    i = end;
                }
                None => {
                    while i < chars.len() && chars[i] != '\n' {
                        out.push(' ');
                        i += 1;
                    }
                }
            }
            continue;
        }
        if c == '"' || c == '\'' {
            out.push(c);
            i += 1;
            while i < chars.len() && chars[i] != c {
                if chars[i] == '\\' && i + 1 < chars.len() {
                    blank(&mut out, chars[i]);
                    i += 1;
                }
                if chars[i] == '\n' {
                    break;
                }
                blank(&mut out, chars[i]);
                i += 1;
            }
            if i < chars.len() {
                out.push(chars[i]);
                i += 1;
            }
            continue;
        }
        if c == '[' && (chars.get(i + 1) == Some(&'[') || (chars.get(i + 1) == Some(&'=') )) {
            let mut k = i + 1;
            let mut eq = 0;
            while chars.get(k) == Some(&'=') {
                eq += 1;
                k += 1;
            }
            if chars.get(k) == Some(&'[') {
                let close: Vec<char> = format!("]{}]", "=".repeat(eq)).chars().collect();
                let mut m = k + 1;
                while m < chars.len() && !chars[m..].starts_with(&close) {
                    m += 1;
                }
                let end = (m + close.len()).min(chars.len());
                for &ch in &chars[i..end] {
                    blank(&mut out, ch);
                }
                i = end;
                continue;
            }
        }
        out.push(c);
        i += 1;
    }
    out
}

fn is_ident_start(c: char) -> bool {
    c.is_ascii_alphabetic() || c == '_'
}

fn is_ident(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
}

/// What one Lua file defines and declares, by name.
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Defs {
    /// Global functions and tables: `function Foo(`, `Foo = `, `function Foo.bar` (Foo).
    pub globals: BTreeSet<String>,
    /// Methods and fields: `function X:foo`, `function X.foo`, `.foo =`, `foo = function`.
    pub methods: BTreeSet<String>,
    /// Locals and parameters: `local x`, `function(a, b)`, `for k, v in`.
    pub locals: BTreeSet<String>,
    /// `LuaEventManager.AddEvent("X")`.
    pub events: BTreeSet<String>,
    /// Names set to whether another mod is on (`local fh = getActivatedMods():contains("X")`,
    /// `M.HAS_X = getActivatedMods():contains("X")`): code that runs only when they are true calls
    /// that mod's names, which exist then.
    #[serde(default)]
    pub mod_flags: BTreeSet<String>,
    /// Names set from a test of the game's version (`Compat.B41 = v:getMajor() < 42`): a test of
    /// one is a version test.
    #[serde(default)]
    pub version_flags: BTreeSet<String>,
}

impl Defs {
    pub fn absorb(&mut self, other: &Defs) {
        self.globals.extend(other.globals.iter().cloned());
        self.methods.extend(other.methods.iter().cloned());
        self.locals.extend(other.locals.iter().cloned());
        self.events.extend(other.events.iter().cloned());
        self.mod_flags.extend(other.mod_flags.iter().cloned());
        self.version_flags.extend(other.version_flags.iter().cloned());
    }
}

/// The identifier at `i` (`chars[i]` starts it) and where it ends.
fn ident_at(chars: &[char], i: usize) -> (String, usize) {
    let mut j = i;
    while j < chars.len() && is_ident(chars[j]) {
        j += 1;
    }
    (chars[i..j].iter().collect(), j)
}

fn skip_ws(chars: &[char], mut i: usize) -> usize {
    while i < chars.len() && chars[i].is_whitespace() {
        i += 1;
    }
    i
}

/// The previous word before `i`, skipping spaces (for "function foo(" and "local foo").
fn word_before(chars: &[char], i: usize) -> Option<String> {
    let mut j = i;
    while j > 0 && chars[j - 1].is_whitespace() {
        j -= 1;
    }
    if j == 0 || !is_ident(chars[j - 1]) {
        return None;
    }
    let mut k = j;
    while k > 0 && is_ident(chars[k - 1]) {
        k -= 1;
    }
    Some(chars[k..j].iter().collect())
}

/// The string literals of a text that read as an event's name ("OnFletcherKill").
fn on_strings(raw: &str) -> Vec<String> {
    let mut out = Vec::new();
    for q in ['"', '\''] {
        for piece in raw.split(q).skip(1).step_by(2) {
            let rest = piece.strip_prefix("On").unwrap_or("");
            if rest.starts_with(|c: char| c.is_ascii_uppercase()) && piece.chars().all(is_ident) {
                out.push(piece.to_string());
            }
        }
    }
    out
}

/// Whether a test reads the game's version (`getMajor`, `GameVersionNewerThan`, `isB41`).
fn reads_version(test: &str) -> bool {
    let lower = test.to_lowercase();
    ["gameversion", "getversion", "versionnumber", "getmajor", "isb41", "isb42", "build41", "build42"].iter().any(|w| lower.contains(w))
}

/// Names set to the answer of a version test, in a text with comments and strings blanked:
/// `Compat.B41 = version ~= nil and version:getMajor() < 42` gives `B41`. The value must compare
/// (or be a call that answers yes or no, `isB41()`): `local v = getCore():getGameVersion()` is the
/// version itself, not a test.
fn version_flags_in(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for line in text.lines() {
        if !reads_version(line) {
            continue;
        }
        let bytes = line.as_bytes();
        let Some(eq) = (0..bytes.len()).find(|&i| bytes[i] == b'=' && bytes.get(i + 1) != Some(&b'=') && (i == 0 || !matches!(bytes[i - 1], b'=' | b'~' | b'<' | b'>'))) else { continue };
        let (target, value) = (line[..eq].trim(), &line[eq + 1..]);
        let target = target.strip_prefix("local ").unwrap_or(target).trim();
        if target.is_empty() || !target.chars().all(|c| is_ident(c) || c == '.') || target.contains(',') {
            continue;
        }
        let lower = value.to_lowercase();
        let compares = ["<", ">", "==", "~="].iter().any(|o| value.contains(o)) || ["isb41", "isb42", "newerthan", "olderthan"].iter().any(|w| lower.contains(w));
        if !compares {
            continue;
        }
        let name = target.rsplit('.').next().unwrap_or(target);
        if !name.is_empty() && !KEYWORDS.contains(&name) {
            out.push(name.to_string());
        }
    }
    out
}

/// The string a name is set to in the text (`name = "X"`, `local name = 'X'`), first found.
fn string_assigned_to(raw: &str, name: &str) -> Option<String> {
    let mut rest = raw;
    while let Some(p) = rest.find(name) {
        let before_ok = rest[..p].chars().last().is_none_or(|c| !is_ident(c) && c != '.');
        let after = &rest[p + name.len()..];
        rest = after;
        if !before_ok || after.chars().next().is_some_and(is_ident) {
            continue;
        }
        let Some(value) = after.trim_start().strip_prefix('=') else { continue };
        if value.starts_with('=') {
            continue;
        }
        let value = value.trim_start();
        if let Some(q) = value.strip_prefix('"').or_else(|| value.strip_prefix('\'')) {
            let s: String = q.chars().take_while(|c| is_ident(*c)).collect();
            if !s.is_empty() {
                return Some(s);
            }
        }
    }
    None
}

/// Definitions in a (raw) Lua text; the events are read from the raw text, strings included.
pub fn definitions(raw: &str) -> Defs {
    let mut d = Defs::default();
    // AddEvent("X") and triggerEvent("X") before the strings go: both make X an event.
    for word in ["AddEvent", "triggerEvent"] {
        let mut rest = raw;
        while let Some(p) = rest.find(word) {
            rest = &rest[p + word.len()..];
            let after = rest.trim_start().strip_prefix('(').unwrap_or("").trim_start();
            if let Some(q) = after.strip_prefix('"').or_else(|| after.strip_prefix('\'')) {
                let name: String = q.chars().take_while(|c| is_ident(*c)).collect();
                if !name.is_empty() {
                    d.events.insert(name);
                }
            } else {
                // `AddEvent(minuteEventName)` with `local minuteEventName = "OnX"` in the file.
                let var: String = after.chars().take_while(|c| is_ident(*c)).collect();
                if !var.is_empty() {
                    if let Some(name) = string_assigned_to(raw, &var) {
                        d.events.insert(name);
                    } else {
                        // `for _, e in ipairs({ "OnA", "OnB" }) do AddEvent(e) end`: the names
                        // are the file's "On..." strings.
                        d.events.extend(on_strings(raw));
                    }
                }
            }
        }
    }
    let text = blank_comments_and_strings(raw);
    d.version_flags.extend(version_flags_in(&text));
    // `name = getActivatedMods():contains(...)` (a field too): a flag for another mod being on.
    for (at, _) in text.match_indices("getActivatedMods") {
        let call: String = text[at..].chars().take(48).filter(|c| !c.is_whitespace()).collect();
        if !call.starts_with("getActivatedMods():contains(") {
            continue;
        }
        let line_start = text[..at].rfind('\n').map(|p| p + 1).unwrap_or(0);
        let before = &text[line_start..at];
        let Some(eq) = before.rfind('=') else { continue };
        if before[..eq].ends_with(['=', '~', '<', '>']) || before[eq + 1..].contains('(') {
            continue;
        }
        let name: String = before[..eq].trim_end().chars().rev().take_while(|c| is_ident(*c)).collect::<Vec<_>>().into_iter().rev().collect();
        if !name.is_empty() && !KEYWORDS.contains(&name.as_str()) {
            d.mod_flags.insert(name);
        }
    }
    for (at, _) in text.match_indices("pcall") {
        let call: String = text[at..].chars().take(24).filter(|c| !c.is_whitespace()).collect();
        if !call.starts_with("pcall(require") {
            continue;
        }
        let line_start = text[..at].rfind('\n').map(|p| p + 1).unwrap_or(0);
        let Some((left, _)) = text[line_start..at].split_once('=') else { continue };
        for name in left.trim().trim_start_matches("local ").split(',') {
            let name = name.trim();
            if !name.is_empty() && name.chars().all(is_ident) && !KEYWORDS.contains(&name) {
                d.mod_flags.insert(name.to_string());
            }
        }
    }
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if !is_ident_start(c) || (i > 0 && is_ident(chars[i - 1])) {
            i += 1;
            continue;
        }
        let (word, end) = ident_at(&chars, i);
        match word.as_str() {
            "local" => {
                // local function name / local a, b = ...
                let mut j = skip_ws(&chars, end);
                if chars[j..].starts_with(&['f', 'u', 'n', 'c', 't', 'i', 'o', 'n']) {
                    j = skip_ws(&chars, j + 8);
                    if j < chars.len() && is_ident_start(chars[j]) {
                        let (n, _) = ident_at(&chars, j);
                        d.locals.insert(n);
                    }
                } else {
                    loop {
                        if j >= chars.len() || !is_ident_start(chars[j]) {
                            break;
                        }
                        let (n, e) = ident_at(&chars, j);
                        d.locals.insert(n);
                        j = skip_ws(&chars, e);
                        if chars.get(j) == Some(&',') {
                            j = skip_ws(&chars, j + 1);
                        } else {
                            break;
                        }
                    }
                }
                i = end;
            }
            "function" => {
                // function Name(, function Name.sub(, function Name:sub(, function(params)
                let mut j = skip_ws(&chars, end);
                let mut first: Option<String> = None;
                let mut last: Option<String> = None;
                let mut dotted = false;
                while j < chars.len() && is_ident_start(chars[j]) {
                    let (n, e) = ident_at(&chars, j);
                    if first.is_none() {
                        first = Some(n.clone());
                    }
                    last = Some(n);
                    j = e;
                    if chars.get(j) == Some(&'.') || chars.get(j) == Some(&':') {
                        dotted = true;
                        j += 1;
                    } else {
                        break;
                    }
                }
                let is_local = word_before(&chars, i).as_deref() == Some("local");
                if let (Some(f), Some(l)) = (first, last) {
                    if dotted {
                        d.methods.insert(l);
                        if !is_local {
                            d.globals.insert(f);
                        }
                    } else if !is_local {
                        d.globals.insert(f);
                    }
                }
                // params
                j = skip_ws(&chars, j);
                if chars.get(j) == Some(&'(') {
                    let mut k = j + 1;
                    while k < chars.len() && chars[k] != ')' {
                        if is_ident_start(chars[k]) && (k == 0 || !is_ident(chars[k - 1])) {
                            let (n, e) = ident_at(&chars, k);
                            d.locals.insert(n);
                            k = e;
                        } else {
                            k += 1;
                        }
                    }
                }
                i = end;
            }
            "for" => {
                let mut j = skip_ws(&chars, end);
                while j < chars.len() && is_ident_start(chars[j]) {
                    let (n, e) = ident_at(&chars, j);
                    if n == "in" {
                        break;
                    }
                    d.locals.insert(n);
                    j = skip_ws(&chars, e);
                    if chars.get(j) == Some(&',') {
                        j = skip_ws(&chars, j + 1);
                    } else {
                        break;
                    }
                }
                i = end;
            }
            _ => {
                // Name = ..., Name.sub = ..., Name:sub = (rare), .sub = function
                let j = skip_ws(&chars, end);
                let prev = if i > 0 { chars[i - 1] } else { ' ' };
                if chars.get(j) == Some(&'=') && chars.get(j + 1) != Some(&'=') {
                    if prev == '.' || prev == ':' {
                        d.methods.insert(word.clone());
                    } else if !KEYWORDS.contains(&word.as_str()) {
                        // `foo = function` inside a table, or a global assignment at the start of
                        // a statement; both make `foo` callable.
                        let line_start = chars[..i].iter().rposition(|&c| c == '\n').map(|p| p + 1).unwrap_or(0);
                        let before: String = chars[line_start..i].iter().collect();
                        let before = before.trim();
                        let in_table = before.ends_with('{') || before.ends_with(',') || before.is_empty();
                        let k = skip_ws(&chars, j + 1);
                        let is_function = chars[k..].starts_with(&['f', 'u', 'n', 'c', 't', 'i', 'o', 'n']);
                        if is_function || before.ends_with('{') || before.ends_with(',') {
                            d.methods.insert(word.clone());
                        }
                        if in_table && !before.ends_with('{') && !before.ends_with(',') && word_before(&chars, i).as_deref() != Some("local") {
                            d.globals.insert(word.clone());
                        }
                    }
                }
                i = end;
            }
        }
    }
    d
}

/// A call the check looks at.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Call {
    /// `global`, `method` or `event`.
    pub kind: String,
    pub name: String,
    pub line: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rejected_storage: Option<String>,
    /// The file also names it without calling it (`if foo then`, `type(foo) == "function"`,
    /// `foo and foo()`, `if obj.foo then obj:foo()`): the author knows it may be missing.
    #[serde(default)]
    pub guarded: bool,
    /// What must be true for the call to run, from the `if`s around it (the branch it is in) and
    /// an `x and` before it: `g:name` (a global), `m:name` (the last part of `a.b.name`) for
    /// conditions that only test names exist; `version` when one compares the game's version;
    /// `activated` when one asks `getActivatedMods()`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub when: Vec<String>,
    /// The names an `if` before this `else` tested (`if obj.newWay then ... else obj:oldWay()`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub unless: Vec<String>,
}

/// An open block while reading calls: an `if` (with the test of the branch being read and the
/// tests of the branches before it) or any other (`function`, `do`, `repeat`).
struct Block {
    is_if: bool,
    test: String,
    before: Vec<String>,
    func: Option<(String, usize)>,
}

/// The tokens of one `if` test (see `Call::when`): `version` / `activated` always; and, for a
/// test that is a chain of `and`s (no `or`), each part that only checks a name exists (`a.b`, not
/// `not a`, a comparison or a call): all of them must be there for the branch to run.
fn test_tokens(test: &str) -> Vec<String> {
    let mut out = Vec::new();
    if reads_version(test) {
        out.push("version".to_string());
    }
    if asks_mod_on(test) {
        out.push("activated".to_string());
    }
    out.extend(name_tests(test).into_iter().flatten());
    out
}

fn asks_mod_on(test: &str) -> bool {
    test.contains("getActivatedMods") || test.contains("isModActive")
}

fn early_return_tokens(test: &str) -> Vec<String> {
    let t = test.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut out = Vec::new();
    if asks_mod_on(&t) {
        out.push("activated".to_string());
    }
    let absent = |p: &str| p.starts_with("not ") || p.ends_with("== nil") || crate::lua_gates::type_test(p).is_some_and(|(_, ne)| ne);
    if absent(&t) || t.split(" or ").all(|p| absent(p.trim())) {
        out.push("optional".to_string());
    }
    out
}

/// The parts of an `and` chain that only test a name (`g:name`, `m:last` for `a.b.last`), each
/// None when it does something else; empty for a test with `or`.
fn name_tests(test: &str) -> Vec<Option<String>> {
    let padded = format!(" {} ", test.split_whitespace().collect::<Vec<_>>().join(" "));
    if padded.contains(" or ") {
        return Vec::new();
    }
    padded
        .split(" and ")
        .map(|part| {
            if let Some((name, false)) = crate::lua_gates::type_test(part) {
                return Some(match name.rsplit_once('.') {
                    Some((_, last)) => format!("m:{}", last),
                    None => format!("g:{}", name),
                });
            }
            let part = part.trim().trim_start_matches('(').trim_end_matches(')').trim();
            let is_path = !part.is_empty() && part.chars().all(|c| is_ident(c) || c == '.') && part.split('.').all(|w| !w.is_empty() && !KEYWORDS.contains(&w) && !w.starts_with(|c: char| c.is_ascii_digit()));
            is_path.then(|| match part.rsplit_once('.') {
                Some((_, last)) => format!("m:{}", last),
                None => format!("g:{}", part),
            })
        })
        .collect()
}

/// An `else` branch's view of the test before it: `version`, or the names when the whole test is
/// name checks (`if w.newWay then ... else`), as one entry: the branch is dead when all exist.
fn else_tokens(test: &str) -> Vec<String> {
    let mut out: Vec<String> = test_tokens(test).into_iter().filter(|t| t == "version").collect();
    let parts = name_tests(test);
    if !parts.is_empty() && parts.iter().all(|p| p.is_some()) {
        out.push(parts.into_iter().flatten().collect::<Vec<_>>().join(" "));
    }
    out
}

/// The test an `x and` before position `i` on its line puts on the call (`fh and fhKey()`).
fn inline_test(chars: &[char], i: usize) -> Option<String> {
    let line_start = chars[..i].iter().rposition(|&c| c == '\n').map(|p| p + 1).unwrap_or(0);
    let before: String = chars[line_start..i].iter().collect();
    let at = before.rfind(" and ")?;
    let mut test = before[..at].trim();
    for lead in ["if ", "elseif ", "while ", "return "] {
        if let Some(rest) = test.strip_prefix(lead) {
            test = rest.trim();
        }
    }
    if let Some(eq) = test.rfind('=') {
        if !test[..eq].ends_with(['=', '~', '<', '>']) && !test[eq + 1..].starts_with('=') {
            test = test[eq + 1..].trim();
        }
    }
    // `local x = (flag and f())`: the bracket opens the test.
    let test = test.trim_start_matches('(').trim();
    (!test.is_empty()).then(|| test.to_string())
}

/// Where a call cannot fail the script: from the `function` given to `pcall(`/`xpcall(` to the
/// `)` that closes it (`pcall(function() return obj:gone() end)`). A missing name in there is an
/// error the mod catches, not one the game reports. The arguments before the function are
/// evaluated first, outside the protection, so they are not in it.
fn protected_spans(chars: &[char]) -> Vec<(usize, usize)> {
    let mut spans = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        if !is_ident_start(chars[i]) || (i > 0 && (is_ident(chars[i - 1]) || chars[i - 1] == '.' || chars[i - 1] == ':')) {
            i += 1;
            continue;
        }
        let (word, end) = ident_at(chars, i);
        let open = skip_ws(chars, end);
        if (word == "pcall" || word == "xpcall") && chars.get(open) == Some(&'(') {
            let mut depth = 0usize;
            let mut start: Option<usize> = None;
            let mut k = open;
            while k < chars.len() {
                match chars[k] {
                    '(' => depth += 1,
                    ')' => {
                        depth -= 1;
                        if depth == 0 {
                            break;
                        }
                    }
                    'f' if start.is_none() && depth == 1 && (k == 0 || !is_ident(chars[k - 1])) && chars[k..].starts_with(&['f', 'u', 'n', 'c', 't', 'i', 'o', 'n']) && !chars.get(k + 8).copied().is_some_and(is_ident) => {
                        start = Some(k);
                    }
                    _ => {}
                }
                k += 1;
            }
            if let Some(s) = start {
                spans.push((s, k));
            }
        }
        i = end;
    }
    spans
}

/// The calls in a (raw) Lua text: global `foo(`, method `:foo(`, `Events.X.Add`.
pub fn calls(raw: &str) -> Vec<Call> {
    calls_for_build(raw, None)
}

fn rejected_storage_name(name: &str) -> bool {
    if name.is_empty() || name.contains("..") || Path::new(name).is_absolute() {
        return true;
    }
    name.split(['/', '\\']).any(|part| {
        let part = part.to_ascii_lowercase();
        let base = part.split('.').next().unwrap_or("");
        matches!(base, "con" | "prn" | "aux" | "nul")
            || matches!(base.as_bytes(), [b'c', b'o', b'm', b'1'..=b'9'] | [b'l', b'p', b't', b'1'..=b'9'])
            || part.rsplit_once('.').is_some_and(|(_, ext)| matches!(ext,
                "app" | "bat" | "cmd" | "com" | "command" | "dll" | "dylib" | "exe" | "jar" | "js" | "jse" |
                "lnk" | "msi" | "pif" | "ps1" | "reg" | "scr" | "sh" | "so" | "vbe" | "vbs" | "wsf" | "wsh"))
    })
}

fn rejected_storage_call(raw: &[char], code: &[char], word: &str, start: usize, open: usize) -> Option<String> {
    if !matches!(word, "getFileWriter" | "getFileReader" | "getFileInput" | "getFileOutput" | "cacheFileExists" | "listFilesInZomboidLuaDirectory" | "getModStorage")
        || code.get(open) != Some(&'(')
        || matches!(code[..start].iter().rev().find(|c| !c.is_whitespace()), Some('.' | ':')) {
        return None;
    }
    let mut arg = skip_ws(code, open + 1);
    let mut call = word.to_owned();
    if word == "getModStorage" {
        if code.get(arg) != Some(&')') { return None; }
        let colon = skip_ws(code, arg + 1);
        if code.get(colon) != Some(&':') { return None; }
        let (method, end) = ident_at(code, skip_ws(code, colon + 1));
        if !matches!(method.as_str(), "reader" | "writer" | "appender" | "dataInput" | "dataOutput" | "exists" | "delete" | "list") { return None; }
        let method_open = skip_ws(code, end);
        if code.get(method_open) != Some(&'(') { return None; }
        call = format!("getModStorage():{method}");
        arg = skip_ws(code, method_open + 1);
    }
    let quote = *code.get(arg)?;
    if !matches!(quote, '"' | '\'') { return None; }
    let close = arg + 1 + code[arg + 1..].iter().position(|&c| c == quote)?;
    if !matches!(code.get(skip_ws(code, close + 1)), Some(',' | ')')) { return None; }
    let literal: String = raw.get(arg + 1..close)?.iter().collect();
    if literal.contains(['\r', '\n']) || literal.replace("\\\\", "").contains('\\') { return None; }
    rejected_storage_name(&literal.replace("\\\\", "\\")).then_some(call)
}

fn calls_for_build(raw: &str, game_version: Option<u32>) -> Vec<Call> {
    let original = (game_version == Some(42_023) && (raw.contains("getFile") || raw.contains("getModStorage") || raw.contains("cacheFileExists")
        || raw.contains("listFilesInZomboidLuaDirectory"))).then(|| raw.chars().collect::<Vec<_>>());
    let text = blank_comments_and_strings(raw);
    let chars: Vec<char> = text.chars().collect();
    let protected = protected_spans(&chars);
    let in_pcall = |at: usize| protected.iter().any(|(s, e)| *s <= at && at <= *e);
    let mut out = Vec::new();
    let mut bare: BTreeSet<(&str, String)> = BTreeSet::new();
    let mut line = 1u32;
    let mut i = 0;
    // The blocks open here, and where the test of the `if`/`elseif` being read began.
    let mut blocks: Vec<Block> = Vec::new();
    let mut test_from: Option<usize> = None;
    let mut loop_do = 0usize;
    let mut file_when: Vec<String> = Vec::new();
    let mut spans: Vec<(String, usize, usize)> = Vec::new();
    // The tests a call at `at` runs under.
    let tests_at = |blocks: &[Block], at: usize, file_when: &[String]| -> (Vec<String>, Vec<String>) {
        let mut when: Vec<String> = file_when.to_vec();
        let mut unless: Vec<String> = Vec::new();
        for b in blocks.iter().filter(|b| b.is_if) {
            when.extend(test_tokens(&b.test));
            for t in &b.before {
                unless.extend(else_tokens(t));
            }
        }
        if let Some(t) = inline_test(&chars, at) {
            when.extend(test_tokens(&t));
        }
        when.sort();
        when.dedup();
        unless.sort();
        unless.dedup();
        (when, unless)
    };
    while i < chars.len() {
        let c = chars[i];
        if c == '\n' {
            line += 1;
            i += 1;
            continue;
        }
        if !is_ident_start(c) || (i > 0 && is_ident(chars[i - 1])) {
            i += 1;
            continue;
        }
        let (word, end) = ident_at(&chars, i);
        let prev = if i > 0 { chars[i - 1] } else { ' ' };
        if prev != '.' && prev != ':' {
            let block = |is_if: bool| Block { is_if, test: String::new(), before: Vec::new(), func: None };
            match word.as_str() {
                "if" => {
                    blocks.push(block(true));
                    test_from = Some(end);
                }
                "elseif" | "else" => {
                    if let Some(b) = blocks.last_mut().filter(|b| b.is_if) {
                        let t = std::mem::take(&mut b.test);
                        b.before.push(t);
                    }
                    if word == "elseif" {
                        test_from = Some(end);
                    }
                }
                "then" => {
                    if let (Some(from), Some(b)) = (test_from.take(), blocks.last_mut()) {
                        b.test = chars[from..i].iter().collect();
                    }
                }
                "while" | "for" => {
                    blocks.push(block(false));
                    loop_do += 1;
                }
                "do" => {
                    if loop_do > 0 {
                        loop_do -= 1;
                    } else {
                        blocks.push(block(false));
                    }
                }
                "function" => {
                    let j = skip_ws(&chars, end);
                    let (name, e) = if j < chars.len() && is_ident_start(chars[j]) { ident_at(&chars, j) } else { (String::new(), j) };
                    let plain = !name.is_empty() && chars.get(e) != Some(&'.') && chars.get(e) != Some(&':');
                    blocks.push(Block { func: plain.then(|| (name, out.len())), ..block(false) });
                }
                "repeat" => blocks.push(block(false)),
                "end" | "until" => {
                    if let Some(Block { func: Some((name, from)), .. }) = blocks.pop() {
                        spans.push((name, from, out.len()));
                    }
                }
                "return" if blocks.len() == 1 && blocks[0].is_if && blocks[0].before.is_empty() => {
                    file_when.extend(early_return_tokens(&blocks[0].test));
                }
                _ => {}
            }
        }
        if word == "Events" && chars.get(end) == Some(&'.') && prev != '.' {
            let (ev, e2) = ident_at(&chars, end + 1);
            // `Events.X.Add(f)` is a call; `Events.X` or `Events.X.Add` not called is a mention,
            // which is how a mod asks first: `if Events.X and Events.X.Add then ... end`.
            let mut called = false;
            if !ev.is_empty() && chars.get(e2) == Some(&'.') {
                let (op, e3) = ident_at(&chars, e2 + 1);
                if (op == "Add" || op == "Remove") && chars.get(skip_ws(&chars, e3)) == Some(&'(') {
                    let (when, unless) = tests_at(&blocks, i, &file_when);
                    out.push(Call { kind: "event".into(), name: ev.clone(), line, guarded: false, when, unless, rejected_storage: None });
                    called = true;
                }
            }
            if !called && !ev.is_empty() {
                bare.insert(("event", ev));
            }
            i = end;
            continue;
        }
        let j = skip_ws(&chars, end);
        let called = chars.get(j) == Some(&'(') || chars.get(j) == Some(&'{') || chars.get(j) == Some(&'"');
        if called && !KEYWORDS.contains(&word.as_str()) {
            let guarded = in_pcall(i);
            if prev == ':' {
                let (when, unless) = tests_at(&blocks, i, &file_when);
                out.push(Call { kind: "method".into(), name: word, line, guarded, when, unless, rejected_storage: None });
            } else if prev != '.' && word_before(&chars, i).as_deref() != Some("function") {
                let (when, unless) = tests_at(&blocks, i, &file_when);
                let rejected_storage = original.as_deref().and_then(|raw| rejected_storage_call(raw, &chars, &word, i, j));
                out.push(Call { kind: "global".into(), name: word, line, guarded, when, unless, rejected_storage });
            }
        } else if !called && !KEYWORDS.contains(&word.as_str()) && word_before(&chars, i).as_deref() != Some("function") && word_before(&chars, i).as_deref() != Some("local") {
            // A bare mention: `if foo then`, `type(foo)`, `foo and foo()`, `obj.foo` before
            // `obj:foo()`, `obj.foo == nil or obj:foo()` (a comparison, not an assignment).
            let next = chars.get(j).copied().unwrap_or(' ');
            let compared = next == '=' && chars.get(j + 1) == Some(&'=');
            if (next != '=' || compared) && next != '.' && next != ':' {
                bare.insert((if prev == '.' { "method" } else { "global" }, word));
            }
        }
        i = end;
    }
    for c in &mut out {
        if bare.contains(&(c.kind.as_str(), c.name.clone())) {
            c.guarded = true;
        }
    }
    for (name, from, to) in spans {
        if bare.contains(&("global", name.clone())) {
            continue;
        }
        let sites: Vec<&Call> = out.iter().enumerate().filter(|(k, c)| (*k < from || *k >= to) && c.kind == "global" && c.name == name).map(|(_, c)| c).collect();
        let Some(first) = sites.first() else { continue };
        let shared: Vec<String> = first.when.iter().filter(|t| sites.iter().all(|c| c.when.contains(t))).cloned().collect();
        if shared.is_empty() {
            continue;
        }
        for c in &mut out[from..to] {
            c.when.extend(shared.iter().cloned());
            c.when.sort();
            c.when.dedup();
        }
    }
    out
}

fn lua_files(root: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for entry in walkdir::WalkDir::new(root).follow_links(false).into_iter().flatten() {
        let p = entry.path();
        if p.is_file() && p.extension().map(|e| e.eq_ignore_ascii_case("lua")).unwrap_or(false) {
            out.push(p.to_path_buf());
        }
    }
    out.sort();
    out
}

fn api_cache_dir(user_zomboid_dir: &Path) -> PathBuf {
    user_zomboid_dir.studio("PZModStudio_Cache/api")
}

/// What every build has before its jar is read: Lua's and Kahlua's own names and the Java
/// basics game objects return.
fn base_api(jar_key: String) -> GameApi {
    let mut api = GameApi { jar_key, ..Default::default() };
    api.globals.extend(LUA_BUILTINS.iter().map(|b| b.to_string()));
    api.methods.extend(JAVA_BASICS.iter().chain(KAHLUA_METHODS).map(|m| m.to_string()));
    api
}

/// The installed build's API, read from its jar and Lua once and kept.
pub fn game_api(pz_install_dir: &Path, user_zomboid_dir: &Path) -> Result<GameApi, String> {
    let jar = pz_install_dir.join("projectzomboid.jar");
    let key = game_api_key(&jar).ok_or_else(|| format!("{} is not there: no game to read the API from.", jar.display()))?;
    let cache = api_cache_dir(user_zomboid_dir).join(format!("{}.json", key));
    if let Some(api) = std::fs::read_to_string(&cache).ok().and_then(|t| serde_json::from_str::<GameApi>(&t).ok()) {
        if api.jar_key == key {
            return Ok(api);
        }
    }
    let mut api = base_api(key);
    // The jar.
    let bytes = std::fs::read(&jar).map_err(|e| format!("Could not read {}: {}", jar.display(), e))?;
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).map_err(|e| format!("{} is not a jar: {}", jar.display(), e))?;
    let mut exposed: Vec<String> = Vec::new();
    for idx in 0..zip.len() {
        let Ok(mut file) = zip.by_index(idx) else { continue };
        if !file.name().ends_with(".class") {
            continue;
        }
        let mut buf = Vec::with_capacity(file.size() as usize);
        if file.read_to_end(&mut buf).is_err() {
            continue;
        }
        let Some(class) = parse_class(&buf) else { continue };
        api.class_files += 1;
        let simple = class.name.rsplit('/').next().unwrap_or(&class.name).to_string();
        api.classes.insert(simple.clone());
        if class.name == "zombie/Lua/LuaManager$GlobalObject" {
            api.globals.extend(class.methods.iter().cloned());
        }
        if class.name == "zombie/Lua/LuaManager$Exposer" {
            exposed.extend(class.strings.iter().filter(|s| s.starts_with("zombie/") || s.starts_with("se/") || s.starts_with("java/")).cloned());
        }
        api.globals.extend(class.lua_globals.iter().cloned());
        api.methods.extend(class.methods.into_iter());
        // The event names: the engine triggers them by string, and LuaEventManager holds the
        // list it registers (`OnTick`, `EveryTenMinutes`, `LoadGridsquare`...); elsewhere only
        // the `On...` shape is taken, so a method name does not pass for an event.
        let all_events = class.name == "zombie/Lua/LuaEventManager";
        for s in class.strings {
            let shape = s.len() > 3 && s.chars().all(is_ident) && s.chars().next().map(|c| c.is_ascii_uppercase()).unwrap_or(false) && s.chars().any(|c| c.is_ascii_lowercase());
            if shape && (all_events || (s.starts_with("On") && s.as_bytes()[2].is_ascii_uppercase())) {
                api.events.insert(s);
            }
        }
    }
    // Exposed classes are reachable as globals by their simple name (`IsoPlayer`, `ItemPicker`).
    for c in exposed {
        let simple = c.rsplit('/').next().unwrap_or(&c);
        let simple = simple.rsplit('$').next().unwrap_or(simple);
        api.globals.insert(simple.to_string());
    }
    // The game's Lua, and stdlib.lua.
    let mut files = lua_files(&pz_install_dir.join("media").join("lua"));
    let stdlib = pz_install_dir.join("stdlib.lua");
    if stdlib.is_file() {
        files.push(stdlib);
    }
    let lua_root = pz_install_dir.join("media").join("lua");
    for f in files {
        let Ok(text) = crate::sandbox::read_log_text(&f) else { continue };
        api.lua_files += 1;
        let rel = f.strip_prefix(&lua_root).map(|r| r.to_string_lossy().replace('\\', "/").to_lowercase()).unwrap_or_default();
        let d = definitions(&text);
        api.globals.extend(d.globals);
        api.methods.extend(d.methods);
        api.events.extend(d.events);
        // Events the game's own Lua listens to exist.
        for c in calls(&text) {
            if c.kind == "event" {
                api.events.insert(c.name);
            } else if c.kind == "method" && !rel.is_empty() {
                api.lua_calls.entry(rel.clone()).or_default().insert(c.name);
            }
        }
    }
    if let Some(parent) = cache.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(text) = serde_json::to_string(&api) {
        let _ = std::fs::write(&cache, text);
    }
    Ok(api)
}

/// One mod's Lua, read: what it defines and what it calls, per file. Cached by the folder's
/// fingerprint.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ModLua {
    pub fingerprint: String,
    pub defs: Defs,
    /// Relative path -> calls.
    pub calls: BTreeMap<String, Vec<Call>>,
}

/// The mod's Lua files the installed build reads: its layers for that build, else the root. A
/// path both `common/` and the version folder have is read from the version folder only, as the
/// game does: the `common/` copy never runs, so what it calls is not checked.
pub(crate) fn mod_lua_files(root: &Path, game_version: Option<u32>) -> Vec<PathBuf> {
    let layers = crate::load_order::mod_info::media_layers_for_build(root, game_version);
    // Layers come common first, then the version folder: the later one replaces a path.
    let mut by_path: BTreeMap<String, PathBuf> = BTreeMap::new();
    for layer in &layers {
        let lua = layer.join("media").join("lua");
        for f in lua_files(&lua) {
            let rel = f.strip_prefix(&lua).unwrap_or(&f).to_string_lossy().replace('\\', "/").to_lowercase();
            by_path.insert(rel, f);
        }
    }
    let mut out: Vec<PathBuf> = by_path.into_values().collect();
    if out.is_empty() {
        out = lua_files(&root.join("media").join("lua"));
    }
    out.sort();
    out
}

/// What one jar a mod ships gives Lua: Kahlua `@LuaMethod(global = true)` names are global
/// functions, every other method name (renamed by `@LuaMethod(name = ...)` or not) is a method,
/// as with the game's jar. Kept per jar (size and date) in `PZModStudio_Cache/api/jars/`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct JarNames {
    pub jar_key: String,
    pub globals: BTreeSet<String>,
    pub methods: BTreeSet<String>,
    pub class_files: usize,
}

/// Reads the classes of one jar (a zip) for the names they give Lua.
pub fn jar_names_uncached(jar: &Path) -> Result<JarNames, String> {
    let bytes = std::fs::read(jar).map_err(|e| format!("Could not read {}: {}", jar.display(), e))?;
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).map_err(|e| format!("{} is not a jar: {}", jar.display(), e))?;
    let mut out = JarNames { jar_key: jar_key(jar).unwrap_or_default(), ..Default::default() };
    for idx in 0..zip.len() {
        let Ok(mut file) = zip.by_index(idx) else { continue };
        if !file.name().ends_with(".class") {
            continue;
        }
        let mut buf = Vec::with_capacity(file.size() as usize);
        if file.read_to_end(&mut buf).is_err() {
            continue;
        }
        let Some(class) = parse_class(&buf) else { continue };
        out.class_files += 1;
        out.globals.extend(class.lua_globals);
        out.methods.extend(class.methods);
    }
    Ok(out)
}

/// One jar's names, from the cache when the jar's size and date are the same.
fn jar_names(user_zomboid_dir: &Path, jar: &Path) -> Option<JarNames> {
    let key = jar_key(jar)?;
    let file = jar.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let cache = api_cache_dir(user_zomboid_dir).join("jars").join(format!("{}-{}.json", crate::security::safe_name(&file), key));
    if let Some(j) = std::fs::read_to_string(&cache).ok().and_then(|t| serde_json::from_str::<JarNames>(&t).ok()) {
        if j.jar_key == key {
            return Some(j);
        }
    }
    let j = jar_names_uncached(jar).ok()?;
    if let Some(parent) = cache.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(text) = serde_json::to_string(&j) {
        let _ = std::fs::write(&cache, text);
    }
    Some(j)
}

/// Every jar in the mod's folder (any version layer, `media/java` or elsewhere; the one
/// `javaJarFile=` names among them), hidden folders (`.git`, `.claude`) left out.
fn mod_jars(root: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = walkdir::WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !e.file_name().to_string_lossy().starts_with('.'))
        .flatten()
        .filter(|e| e.file_type().is_file() && e.path().extension().map(|x| x.eq_ignore_ascii_case("jar")).unwrap_or(false))
        .map(|e| e.path().to_path_buf())
        .collect();
    out.sort();
    out
}

/// The function a line starts defining (`function A.b(`, `local function f(`, `A.b = function(`):
/// the last part of its name.
fn function_defined_on(line: &str) -> Option<String> {
    let t = line.trim_start();
    let t = t.strip_prefix("local ").map(str::trim_start).unwrap_or(t);
    let path = if let Some(rest) = t.strip_prefix("function ") {
        rest.split('(').next()?.trim()
    } else {
        let (lhs, rhs) = t.split_once('=')?;
        if !rhs.trim_start().starts_with("function") || rhs.starts_with('=') {
            return None;
        }
        lhs.trim()
    };
    let last = path.rsplit(['.', ':']).next()?.trim();
    (!last.is_empty() && last.chars().all(is_ident) && !KEYWORDS.contains(&last)).then(|| last.to_string())
}

/// A line that sets one name (`x = ...`, `local x = ...`, `T.x = ...`, `T['k'] = ...`, strings
/// already blanked): the name set (`x`; a table indexed by a key is the table) and the value.
fn single_assignment(line: &str) -> Option<(String, &str)> {
    let t = line.trim_start();
    let t = t.strip_prefix("local ").map(str::trim_start).unwrap_or(t);
    let eq = t.find('=')?;
    let (lhs, rhs) = (&t[..eq], &t[eq + 1..]);
    if rhs.starts_with('=') || lhs.ends_with(['~', '<', '>', '=']) || lhs.contains([',', '(']) {
        return None;
    }
    let mut lhs = lhs.trim_end();
    while lhs.ends_with(']') {
        lhs = lhs[..lhs.rfind('[')?].trim_end();
    }
    if !lhs.chars().all(|c| is_ident(c) || c == '.' || c == ':') {
        return None;
    }
    let name = lhs.rsplit(['.', ':']).next()?;
    (!name.is_empty() && !KEYWORDS.contains(&name) && !name.starts_with(|c: char| c.is_ascii_digit())).then(|| (name.to_string(), rhs))
}

/// Flags for another mod being on that the mod sets through its own check rather than straight
/// from `getActivatedMods():contains(...)`: a function of the mod that asks `getActivatedMods()`
/// (its body taken up to the first `end` at the start of a line, or the next function), a name
/// set from a call to one, and a name set from a value that holds such a flag (one table of
/// cached answers read into a local: `T['x'] = T['x'] or M.hasMod('x')`, then
/// `local on = T and T['x']`). `texts` are the mod's files with comments and strings blanked;
/// `known` the flags already found. Returns the new ones.
fn derived_mod_flags(texts: &[String], known: &BTreeSet<String>) -> BTreeSet<String> {
    let mut checks: BTreeSet<String> = BTreeSet::new();
    for text in texts {
        let mut current: Option<String> = None;
        for line in text.lines() {
            if let Some(name) = function_defined_on(line) {
                current = Some(name);
            }
            if line.contains("getActivatedMods") {
                if let Some(name) = &current {
                    checks.insert(name.clone());
                }
            }
            if line.starts_with("end") && !line[3..].starts_with(is_ident) {
                current = None;
            }
        }
    }
    let mut flags = known.clone();
    let mut found: BTreeSet<String> = BTreeSet::new();
    // Whether a value says only whether a mod is on: made of flags, calls to a check (whatever
    // their arguments), the name being set and `and` / `or` / `not`, with at least one flag or
    // check. Anything else in it (another name, a table) makes it a value of its own, not a flag.
    let only_flags = |value: &str, name: &str, flags: &BTreeSet<String>| -> bool {
        let chars: Vec<char> = value.chars().collect();
        let mut i = 0;
        let mut any = false;
        while i < chars.len() {
            let c = chars[i];
            if c == '{' {
                return false;
            }
            if !is_ident_start(c) || (i > 0 && is_ident(chars[i - 1])) {
                i += 1;
                continue;
            }
            let (word, end) = ident_at(&chars, i);
            let next = skip_ws(&chars, end);
            i = end;
            // `T = T or check()`: the name keeps its own answer.
            if KEYWORDS.contains(&word.as_str()) || word == name {
                continue;
            }
            match chars.get(next) {
                // `Utils.hasMod`: the path to what is read or called.
                Some('.') | Some(':') => continue,
                Some('(') if checks.contains(&word) => {
                    any = true;
                    let mut depth = 0usize;
                    let mut k = next;
                    while k < chars.len() {
                        match chars[k] {
                            '(' => depth += 1,
                            ')' => {
                                depth -= 1;
                                if depth == 0 {
                                    break;
                                }
                            }
                            _ => {}
                        }
                        k += 1;
                    }
                    i = k + 1;
                }
                Some('(') => return false,
                _ if flags.contains(&word) => any = true,
                _ => return false,
            }
        }
        any
    };
    // A few rounds: a cached answer, then the local read from it.
    for _ in 0..3 {
        let mut grew = false;
        for text in texts {
            for line in text.lines() {
                let Some((name, value)) = single_assignment(line) else { continue };
                if flags.contains(&name) || value.trim_start().starts_with("function") {
                    continue;
                }
                if only_flags(value, &name, &flags) {
                    flags.insert(name.clone());
                    found.insert(name);
                    grew = true;
                }
            }
        }
        if !grew {
            break;
        }
    }
    found
}

/// Bumped when what `read_mod` keeps changes, so older caches are read again (v4: calls inside
/// `pcall(function() ... end)` and `x.f == nil` checks are guarded; a `common/` copy the version
/// folder replaces is not read; v6: the tests a call runs under, and the mod's flags for other
/// mods being on; v7: flags set through the mod's own check of whether a mod is on; v8: names
/// set from a version test, events added in a loop; v9: a file that is not valid UTF-8, a Latin-1
/// comment say, is read rather than skipped; v10: file-level early returns, `isModActive` and
/// `pcall(require, ...)` results as gates; v11: `type()` tests, functions only called under a test).
const MOD_CACHE_VERSION: u32 = 12;

pub fn read_mod(user_zomboid_dir: &Path, mod_id: &str, root: &Path, game_version: Option<u32>) -> ModLua {
    let (fp, _) = crate::security::fingerprint(root);
    let fp = format!("{}-{}-v{}", fp, game_version.unwrap_or(0), MOD_CACHE_VERSION);
    let cache = api_cache_dir(user_zomboid_dir).join("mods").join(format!("{}.json", crate::security::safe_name(mod_id)));
    if let Some(m) = std::fs::read_to_string(&cache).ok().and_then(|t| serde_json::from_str::<ModLua>(&t).ok()) {
        if m.fingerprint == fp {
            return m;
        }
    }
    let mut m = ModLua { fingerprint: fp, ..Default::default() };
    let mut blanked: Vec<String> = Vec::new();
    for f in mod_lua_files(root, game_version) {
        let Ok(text) = crate::sandbox::read_log_text(&f) else { continue };
        let rel = f.strip_prefix(root).unwrap_or(&f).to_string_lossy().replace('\\', "/");
        m.defs.absorb(&definitions(&text));
        let c = calls_for_build(&text, game_version);
        if !c.is_empty() {
            m.calls.insert(rel, c);
        }
        blanked.push(blank_comments_and_strings(&text));
    }
    if blanked.iter().any(|t| t.contains("getActivatedMods")) {
        let derived = derived_mod_flags(&blanked, &m.defs.mod_flags);
        m.defs.mod_flags.extend(derived);
    }
    // The names the mod's own Java gives Lua (ZombieBuddy jars and the like).
    for jar in mod_jars(root) {
        if let Some(j) = jar_names(user_zomboid_dir, &jar) {
            m.defs.globals.extend(j.globals);
            m.defs.methods.extend(j.methods);
        }
    }
    if let Some(parent) = cache.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(text) = serde_json::to_string(&m) {
        let _ = std::fs::write(&cache, text);
    }
    m
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiFinding {
    /// `global`, `method` or `event`.
    pub kind: String,
    pub name: String,
    pub file: String,
    pub line: u32,
    /// A known name one or two letters away, when there is one.
    pub suggestion: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModApiReport {
    pub mod_id: String,
    pub files_checked: usize,
    pub calls_checked: usize,
    pub findings: Vec<ApiFinding>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub storage: Vec<ApiFinding>,
    /// The mod ships Java (a jar or class files). The `@LuaMethod` names of its jars count as
    /// defined; what its Java gives Lua another way (loose class files, names set at run time)
    /// is not seen here.
    #[serde(default)]
    pub has_java: bool,
    /// The jar the names were read from (size and date), for the record.
    #[serde(default)]
    pub api_key: String,
}

fn ships_java(root: &Path) -> bool {
    walkdir::WalkDir::new(root)
        .into_iter()
        .flatten()
        .any(|e| e.path().extension().map(|x| x.eq_ignore_ascii_case("jar") || x.eq_ignore_ascii_case("class")).unwrap_or(false))
}

fn edit_distance(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for i in 1..=a.len() {
        let mut cur = vec![i; b.len() + 1];
        for j in 1..=b.len() {
            let cost = if a[i - 1].eq_ignore_ascii_case(&b[j - 1]) { 0 } else { 1 };
            cur[j] = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + cost);
        }
        prev = cur;
    }
    prev[b.len()]
}

fn nearest(name: &str, known: &BTreeSet<String>) -> Option<String> {
    if name.len() < 5 {
        return None;
    }
    let lower = name.to_lowercase();
    if let Some(k) = known.iter().find(|k| k.to_lowercase() == lower && *k != name) {
        return Some(k.clone());
    }
    let mut best: Option<(usize, &String)> = None;
    for k in known {
        if k.len().abs_diff(name.len()) > 2 || !k.chars().next().map(|c| c.eq_ignore_ascii_case(&name.chars().next().unwrap_or(' '))).unwrap_or(false) {
            continue;
        }
        let d = edit_distance(name, k);
        if d <= 2 && best.map(|(bd, _)| d < bd).unwrap_or(true) {
            best = Some((d, k));
        }
    }
    best.map(|(_, k)| k.clone())
}

/// The calls of `this` that nothing defines: not the game, not the mod, not `others` (the other
/// active mods' definitions), not a local of the mod.
pub fn check(api: &GameApi, this: &ModLua, others: &Defs) -> ModApiReport {
    let mut report = ModApiReport { mod_id: String::new(), files_checked: this.calls.len(), calls_checked: 0, findings: Vec::new(), storage: Vec::new(), has_java: false, api_key: api.jar_key.clone() };
    let known_global = |n: &str| api.globals.contains(n) || this.defs.globals.contains(n) || this.defs.locals.contains(n) || others.globals.contains(n) || this.defs.methods.contains(n);
    let known_method = |n: &str| api.methods.contains(n) || this.defs.methods.contains(n) || others.methods.contains(n) || this.defs.locals.contains(n) || this.defs.globals.contains(n);
    let known_event = |n: &str| api.events.contains(n) || this.defs.events.contains(n) || others.events.contains(n);
    // Whether the tests around a call let it run on this build with these mods (measured on two
    // players' collections, 2026-11-18, each a call that never runs):
    // - a test of the game's version (`if GameVersionNewerThan(42, 13) then ... else old() end`):
    //   the author wrote each branch for its own builds;
    // - a test whether another mod is on (`fh and fhKey()`, `fh` set from
    //   `getActivatedMods():contains("X")`): it runs when that mod is on, and then it has the name;
    // - a test of a name nothing has (`if luajava then`, `if data.getPresetsCount then`): never true;
    // - the `else` of a test of a name the game has (`if w.removeBrokenGlass then ... else
    //   w:setShattered() end`): the old way, for builds without it.
    let flag = |t: &str| t.split_once(':').is_some_and(|(_, n)| this.defs.mod_flags.contains(n) || others.mod_flags.contains(n));
    let missing = |t: &str| match t.split_once(':') {
        Some(("g", n)) => !known_global(n),
        Some(("m", n)) => !known_method(n),
        _ => false,
    };
    let in_game = |t: &str| match t.split_once(':') {
        Some(("g", n)) => api.globals.contains(n),
        Some(("m", n)) => api.methods.contains(n),
        _ => false,
    };
    // A name set from a version test (`if Compat.B41 then`) is a version test.
    let vflag = |t: &str| t.split_once(':').is_some_and(|(_, n)| this.defs.version_flags.contains(n));
    let tested_away = |c: &Call| {
        c.when.iter().any(|t| t == "version" || t == "activated" || t == "optional" || flag(t) || vflag(t) || missing(t))
            || c.unless.iter().any(|t| t == "version" || t.split(' ').all(|n| in_game(n)) || t.split(' ').all(|n| vflag(n)))
    };
    let mut seen: BTreeSet<(String, String)> = BTreeSet::new();
    for (file, calls) in &this.calls {
        // A copy of a game file (same path under media/lua): what the game's own file calls too.
        let game_file_calls = file.to_lowercase().split_once("media/lua/").and_then(|(_, rel)| api.lua_calls.get(rel));
        for c in calls {
            report.calls_checked += 1;
            if let Some(call) = &c.rejected_storage {
                if api.globals.contains("getModStorage") && api.globals.contains(&c.name)
                    && !this.defs.globals.contains(&c.name) && !this.defs.locals.contains(&c.name)
                    && !others.globals.contains(&c.name) && !c.guarded && !tested_away(c) {
                    report.storage.push(ApiFinding { kind: "storage".into(), name: call.clone(), file: file.clone(), line: c.line, suggestion: None });
                }
            }
            let known = match c.kind.as_str() {
                "global" => known_global(&c.name),
                // A copy of a game file making a call the game's own file makes: the game's leftover.
                "method" => known_method(&c.name) || game_file_calls.is_some_and(|g| g.contains(&c.name)),
                _ => known_event(&c.name),
            };
            if known || c.guarded || tested_away(c) || !seen.insert((file.clone(), format!("{}:{}", c.kind, c.name))) {
                continue;
            }
            let pool = match c.kind.as_str() {
                "global" => &api.globals,
                "method" => &api.methods,
                _ => &api.events,
            };
            report.findings.push(ApiFinding { kind: c.kind.clone(), name: c.name.clone(), file: file.clone(), line: c.line, suggestion: nearest(&c.name, pool) });
        }
    }
    report.findings.sort_by(|a, b| a.kind.cmp(&b.kind).then(a.name.cmp(&b.name)).then(a.file.cmp(&b.file)).then(a.line.cmp(&b.line)));
    report
}

/// One mod against the installed build, with the other active mods' definitions counted as
/// known (a mod may call what another gives it).
pub fn check_mod(paths: &crate::vfs::StudioPaths, catalog: &crate::catalog::ModCatalog, mod_id: &str, root: &Path, active: &[String]) -> Result<ModApiReport, String> {
    let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    crate::jobs::note_for("api_check", "reading_game");
    let api = game_api(Path::new(&paths.pz_install_dir), &z)?;
    crate::jobs::note_for("api_check", "checking");
    let game = catalog.game_version_int();
    let this = read_mod(&z, mod_id, root, game);
    let mut others = Defs::default();
    for entry in &crate::catalog::game_load_order(catalog, active) {
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        if m.id == mod_id {
            continue;
        }
        others.absorb(&read_mod(&z, &m.id, Path::new(&m.root_dir), game).defs);
    }
    let mut report = check(&api, &this, &others);
    report.mod_id = mod_id.to_string();
    report.has_java = ships_java(root);
    Ok(report)
}

/// Several mods at once (the active list by default), each against the build with the others'
/// definitions known.
pub fn check_mods(paths: &crate::vfs::StudioPaths, catalog: &crate::catalog::ModCatalog, ids: &[String], active: &[String]) -> Result<Vec<ModApiReport>, String> {
    let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir)?;
    let api = game_api(Path::new(&paths.pz_install_dir), &z)?;
    let game = catalog.game_version_int();
    let loaded = crate::catalog::game_load_order(catalog, active);
    let found: Vec<_> = loaded.iter().chain(ids.iter()).filter_map(|e| catalog.resolve(e.trim())).collect();
    crate::jobs::totals(0, (found.len() + ids.len()) as u64);
    let pool: Vec<(String, String, ModLua)> = found
        .into_iter()
        .map(|m| {
            crate::jobs::tick(0, 1);
            (m.id.clone(), m.root_dir.clone(), read_mod(&z, &m.id, Path::new(&m.root_dir), game))
        })
        .collect();
    let mut out = Vec::new();
    for id in ids {
        crate::jobs::tick(0, 1);
        if crate::jobs::stop_asked() {
            return Err("cancelled".into());
        }
        let Some(m) = catalog.resolve(id.trim()) else { continue };
        let Some((_, root, this)) = pool.iter().find(|(pid, _, _)| *pid == m.id) else { continue };
        let mut others = Defs::default();
        for (pid, _, o) in &pool {
            if *pid != m.id {
                others.absorb(&o.defs);
            }
        }
        let mut report = check(&api, this, &others);
        report.mod_id = m.id.clone();
        report.has_java = ships_java(Path::new(root));
        out.push(report);
    }
    Ok(out)
}

/// How long Mod Health waits for the active list's reading on one refresh. With every mod's
/// reading kept from before, eighty mods take about half a second (the files are only counted, to
/// see that none changed) and about a second and a half with none kept; a list that takes longer
/// than this, or a build whose jar was never read, is read behind and shown on the next refresh.
pub const HEALTH_BUDGET: std::time::Duration = std::time::Duration::from_millis(2500);

/// One reading behind at a time.
static WARMED: std::sync::Mutex<Option<(PathBuf, PathBuf, Vec<(String, PathBuf)>, Option<u32>)>> = std::sync::Mutex::new(None);
static WARMING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// The build's names when they were read before; reading the jar for the first time takes
/// seconds and is not done on a refresh.
fn game_api_if_cached(pz_install_dir: &Path, cache_root: &Path) -> Option<GameApi> {
    let key = game_api_key(&pz_install_dir.join("projectzomboid.jar"))?;
    let cache = api_cache_dir(cache_root).join(format!("{}.json", key));
    std::fs::read_to_string(&cache).ok().and_then(|t| serde_json::from_str::<GameApi>(&t).ok()).filter(|api| api.jar_key == key)
}

/// Reads the build and every active mod behind, so the next refresh finds all of it kept.
fn warm_behind(pz_install_dir: PathBuf, cache_root: PathBuf, mods: Vec<(String, PathBuf)>, game: Option<u32>) {
    use std::sync::atomic::Ordering;
    if WARMING.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::spawn(move || {
        if game_api(&pz_install_dir, &cache_root).is_ok() {
            for (id, root) in &mods {
                read_mod(&cache_root, id, root, game);
            }
            if let Ok(mut last) = WARMED.lock() {
                *last = Some((pz_install_dir, cache_root, mods, game));
            }
        }
        WARMING.store(false, Ordering::SeqCst);
    });
}

/// The active mods against the installed build, for Mod Health: every mod with the others'
/// definitions known, as `check_mods`. A finding in one mod is only true when every other mod on
/// was read too (one of them may define the name), so it is all of the list or nothing: `None`
/// when there is no game to read, or when the reading did not fit in `budget`. Then what is left
/// is read behind, and the next refresh has it. `cache_root` is the Zomboid folder the readings
/// are kept in.
pub fn reports_within(pz_install_dir: &Path, cache_root: &Path, catalog: &crate::catalog::ModCatalog, active: &[String], budget: std::time::Duration) -> Option<Vec<ModApiReport>> {
    let started = std::time::Instant::now();
    jar_key(&pz_install_dir.join("projectzomboid.jar"))?;
    let game = catalog.game_version_int();
    let mut mods: Vec<(String, PathBuf)> = Vec::new();
    // What the game loads: not a mod it leaves out (another build's, a requirement missing), and a
    // requirement that is off, which it loads anyway (its names count, its calls are checked).
    for entry in &crate::catalog::game_load_order(catalog, active) {
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        if !mods.iter().any(|(id, _)| *id == m.id) {
            mods.push((m.id.clone(), PathBuf::from(&m.root_dir)));
        }
    }
    let Some(api) = game_api_if_cached(pz_install_dir, cache_root) else {
        warm_behind(pz_install_dir.to_path_buf(), cache_root.to_path_buf(), mods, game);
        return None;
    };
    let warmed = WARMED.lock().ok().is_some_and(|last| last.as_ref().is_some_and(|(p,z,m,g)|
        p == pz_install_dir && z == cache_root && m == &mods && *g == game));
    let budget = if warmed { budget.max(std::time::Duration::from_secs(30)) } else { budget };
    let mut pool: Vec<(&String, &PathBuf, ModLua)> = Vec::new();
    for (id, root) in &mods {
        if started.elapsed() > budget {
            warm_behind(pz_install_dir.to_path_buf(), cache_root.to_path_buf(), mods.clone(), game);
            return None;
        }
        pool.push((id, root, read_mod(cache_root, id, root, game)));
    }
    // Every mod's definitions, once. `check` already counts a mod's own definitions as known,
    // kind by kind, so the whole list's stand in for "the others'" with the same answer and
    // without building eighty near-copies of the same sets.
    let mut all = Defs::default();
    for (_, _, o) in &pool {
        all.absorb(&o.defs);
    }
    let mut out = Vec::new();
    for (id, root, this) in &pool {
        let mut report = check(&api, this, &all);
        report.mod_id = (*id).clone();
        // Only where it changes what is said: the walk is not free.
        report.has_java = !report.findings.is_empty() && ships_java(root);
        out.push(report);
    }
    Some(out)
}

/// `reports_within` for the Studio's saved folders.
pub fn reports_for_health(paths: &crate::vfs::StudioPaths, catalog: &crate::catalog::ModCatalog, active: &[String], budget: std::time::Duration) -> Option<Vec<ModApiReport>> {
    let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).ok()?;
    reports_within(Path::new(&paths.pz_install_dir), &z, catalog, active, budget)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mod_storage_rejects_only_literal_paths_on_the_verified_build() {
        let raw = r#"-- getFileReader("nul.txt", false)
local note = "getFileWriter('tool.exe')"
local text = 'á' getFileWriter("data/CON.txt", true, false)
getModStorage():reader('../data')
getModStorage():appender('module.DLL/x.txt')
getFileReader('logs/COM9', false)
getFileReader("notes/ok.txt", false)
getFileReader("bad.exe" .. suffix, false)
getModStorage():list(folder)
other:getFileReader("bad.exe")
getFileInput("log..log")
getFileReader("COM10.txt", false)
getFileOutput('file.js.txt')
getModStorage():writer("")
getModStorage():reader("logs\\NUL.txt")
pcall(function() getFileReader("bad.exe", false) end)"#;
        let mut api = GameApi::default();
        for name in ["getModStorage", "getFileReader", "getFileWriter", "getFileInput", "getFileOutput"] {
            api.globals.insert(name.into());
        }
        let scan = |version, api: &GameApi, defs: Defs| {
            let mut this = ModLua::default();
            this.calls.insert("example.lua".into(), calls_for_build(raw, version));
            check(api, &this, &defs).storage.into_iter().map(|f| f.line).collect::<Vec<_>>()
        };
        assert_eq!(scan(Some(42_023), &api, Defs::default()), [3, 4, 5, 6, 11, 14, 15]);
        let mut shadow = Defs::default();
        shadow.globals.insert("getModStorage".into());
        assert_eq!(scan(Some(42_023), &api, shadow), [3, 6, 11]);
        for version in [None, Some(42_022), Some(42_024)] {
            assert!(scan(version, &api, Defs::default()).is_empty());
        }
        assert!(scan(Some(42_023), &GameApi::default(), Defs::default()).is_empty());
    }

    /// Measured on a 340-mod list (2026-11-18): 20 of 88 findings were calls inside
    /// `pcall(function() ... end)`, which the mod catches (Computer Mod's `stats:getBoredom()`,
    /// THE's `r:thePoll(id)`), and one was asked first with `== nil or`.
    #[test]
    fn a_call_the_mod_catches_or_asks_for_first_is_guarded() {
        let text = "local ok, v = pcall(function() return stats:getBoredom() end)\n\
                    pcall(function()\n  return owner:havePlayer(p)\nend)\n\
                    pcall(sendIt, player, item:gone())\n\
                    if shadow.canAttach == nil or shadow:canAttach(part) then end\n\
                    bodyDamage:getUnhappynessLevel()";
        let found: Vec<(String, bool)> = calls(text).into_iter().filter(|c| c.kind == "method").map(|c| (c.name, c.guarded)).collect();
        assert_eq!(
            found,
            vec![
                ("getBoredom".to_string(), true),
                ("havePlayer".to_string(), true),
                // an argument of pcall is evaluated before it, unprotected
                ("gone".to_string(), false),
                ("canAttach".to_string(), true),
                ("getUnhappynessLevel".to_string(), false),
            ]
        );
    }

    /// The game reads a path from the version folder when it has one and `common/` only when it
    /// does not: a `common/` copy the version folder replaces never runs (Moodle Framework's
    /// `common/.../MF_ISMoodle.lua` beside its `42.20/` one).
    #[test]
    fn a_common_file_the_version_folder_replaces_is_not_read() {
        let root = std::env::temp_dir().join(format!("pzms-apilint-layers-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        for (dir, text) in [("common", "old()"), ("42.20", "new()")] {
            let d = root.join(dir).join("media").join("lua").join("client");
            std::fs::create_dir_all(&d).unwrap();
            std::fs::write(d.join("MF_ISMoodle.lua"), text).unwrap();
        }
        let only_common = root.join("common").join("media").join("lua").join("client");
        std::fs::write(only_common.join("Other.lua"), "x()").unwrap();
        let files = mod_lua_files(&root, Some(42_022));
        let texts: Vec<String> = files.iter().map(|f| std::fs::read_to_string(f).unwrap()).collect();
        let _ = std::fs::remove_dir_all(&root);
        assert_eq!(files.len(), 2, "{:?}", files);
        assert!(texts.contains(&"new()".to_string()) && texts.contains(&"x()".to_string()) && !texts.contains(&"old()".to_string()), "{:?}", texts);
    }

    #[test]
    fn an_event_asked_for_first_or_added_by_name_is_not_missing() {
        // Realistic Temperature: an event 42.22 does not have, asked for before it is used...
        let asked = "if Events.OnObjectAboutToBeDeleted and Events.OnObjectAboutToBeDeleted.Add then\n    Events.OnObjectAboutToBeDeleted.Add(onObjectRemoved)\nend\nEvents.OnGone.Add(f)";
        let found: Vec<(String, bool)> = calls(asked).into_iter().filter(|c| c.kind == "event").map(|c| (c.name, c.guarded)).collect();
        assert_eq!(found, vec![("OnObjectAboutToBeDeleted".to_string(), true), ("OnGone".to_string(), false)]);
        // ...and its own event, added under a name kept in a variable.
        let config = "local minuteEventName = \"OnRealisticColdMinuteUpdate\"\nif LuaEventManager and LuaEventManager.AddEvent then\n    LuaEventManager.AddEvent(minuteEventName)\nend";
        assert!(definitions(config).events.contains("OnRealisticColdMinuteUpdate"));
    }

    /// GoProne 42/media/lua/shared/GoProne/Compat.lua and Fletcher Shots.lua / LooseEnds.lua as
    /// published: B41 calls behind a version test kept in a field, events added in a loop.
    #[test]
    fn a_version_test_kept_in_a_name_and_events_added_in_a_loop_are_known() {
        let mut api = GameApi::default();
        api.globals.extend(["getCore", "ipairs"].map(String::from));
        api.methods.extend(["getGameVersion", "getMajor", "setX", "setY", "setLastX", "Add"].map(String::from));
        let compat = "local Compat = {}
local version = getCore and getCore():getGameVersion()
Compat.B41 = version ~= nil and version:getMajor() < 42
function Compat.setPos(player, x, y)
    player:setX(x)
    if Compat.B41 then
        player:setLx(x)
        player:setNy(y)
    else
        player:setLastX(x)
    end
    player:setGone(x)
end";
        let shots = "if LuaEventManager and not F.eventsAdded then
    for _, e in ipairs({ \"OnFletcherShot\", \"OnFletcherKill\", \"OnFletcherTrapSet\" }) do LuaEventManager.AddEvent(e) end
end";
        let loose = "Events.OnFletcherKill.Add(function() end)\nEvents.OnFletcherTrapSet.Add(function() end)\nEvents.OnNoSuchThing.Add(function() end)";
        let mut defs = definitions(compat);
        defs.absorb(&definitions(shots));
        assert!(defs.version_flags.contains("B41") && !defs.version_flags.contains("version"), "{:?}", defs.version_flags);
        let this = ModLua {
            fingerprint: String::new(),
            defs,
            calls: [("Compat.lua".to_string(), calls(compat)), ("LooseEnds.lua".to_string(), calls(loose))].into_iter().collect(),
        };
        let names: Vec<String> = check(&api, &this, &Defs::default()).findings.iter().map(|f| f.name.clone()).collect();
        assert_eq!(names, vec!["OnNoSuchThing".to_string(), "setGone".to_string()], "only what the build lacks on its own branch");
    }

    /// The Studio's shim gives back names a build renamed (`PropertyContainer:Is`, `:Val`). A mod
    /// that calls them is reported on its own and not beside a mod that carries the shim.
    #[test]
    fn a_name_the_shim_gives_back_is_not_reported_beside_the_shim() {
        let api = GameApi::default();
        let text = "local props = sq:getProperties()\nif props:Is(\"Facing\") then local f = props:Val(\"Facing\") end";
        let mut defs = definitions(text);
        defs.locals.insert("sq".into());
        let this = ModLua { fingerprint: String::new(), defs, calls: [("media/lua/server/Spawn.lua".to_string(), calls(text))].into_iter().collect() };
        let names = |r: &ModApiReport| r.findings.iter().map(|f| f.name.clone()).collect::<Vec<_>>();
        let alone = check(&api, &this, &Defs::default());
        assert!(names(&alone).contains(&"Is".to_string()) && names(&alone).contains(&"Val".to_string()), "{:?}", names(&alone));
        // The shim's own text, as the bridge mod and every package carry it.
        let shim = definitions(crate::patch_generator::MASTER_POLYFILL_LUA);
        assert!(shim.methods.contains("Is") && shim.methods.contains("Val"), "the shim defines both");
        let beside = check(&api, &this, &shim);
        assert!(!names(&beside).contains(&"Is".to_string()) && !names(&beside).contains(&"Val".to_string()), "{:?}", names(&beside));
    }

    /// Cost of the Mod Health pass on this PC's active list, with nothing kept and with all of it
    /// kept; the readings go to a folder of the test's own.
    /// `cargo test --release --lib -- --ignored live_health_pass_cost --nocapture`
    #[test]
    #[ignore]
    fn live_health_pass_cost() {
        let paths = crate::vfs::studio_paths();
        let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
        let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
        let cache = std::env::temp_dir().join(format!("pzms-apilint-cost-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&cache);
        let pz = Path::new(&paths.pz_install_dir);
        let long = std::time::Duration::from_secs(600);
        let t = std::time::Instant::now();
        game_api(pz, &cache).unwrap();
        println!("the build's names, first reading: {:?}", t.elapsed());
        let t = std::time::Instant::now();
        let cold = reports_within(pz, &cache, &catalog, &active, long).unwrap();
        println!("{} active mods, nothing kept: {:?}", cold.len(), t.elapsed());
        for round in 0..3 {
            let t = std::time::Instant::now();
            let warm = reports_within(pz, &cache, &catalog, &active, long).unwrap();
            println!("all kept, round {}: {:?} ({} mods)", round, t.elapsed(), warm.len());
        }
        let stats = crate::sandbox::error_stats_from_console(&paths.user_zomboid_dir);
        let mut report = crate::catalog::health_report(&catalog, &active);
        crate::catalog::add_api_issues(&mut report, &catalog, &cold, &stats);
        crate::catalog::mark_own_mods(&mut report, &catalog);
        for i in report.issues.iter().filter(|i| i.code == "api_missing") {
            println!("[{:?}/{:?}{}] {}", i.severity, i.state, if i.own_mod { " own" } else { "" }, i.message);
        }
        for r in cold.iter().filter(|r| !r.findings.is_empty()) {
            println!("{} (java: {}):", r.mod_id, r.has_java);
            for f in &r.findings {
                println!("    {} {} {}:{}", f.kind, f.name, f.file, f.line);
            }
        }
        let _ = std::fs::remove_dir_all(&cache);
    }

    #[test]
    fn comments_and_strings_are_blanked_with_lines_kept() {
        let t = "a = \"x(\" -- call(\nb = [[\nfoo(\n]] c()\n--[[ bar( ]] d()";
        let b = blank_comments_and_strings(t);
        assert_eq!(b.lines().count(), t.lines().count());
        assert!(!b.contains("call(") && !b.contains("foo(") && !b.contains("bar("));
        assert!(b.contains("c()") && b.contains("d()"));
    }

    #[test]
    fn definitions_and_calls_are_read_by_shape() {
        let t = r#"
local util = require "x"
local function helper(a, b) return a end
function MyMod.setup(opts)
    local p = getPlayer()
    p:Say("hi")
    p:getInventory():AddItem("Base.Axe")
    Events.OnGameStart.Add(MyMod.setup)
    Events.OnMyThing.Remove(helper)
    for k, v in pairs(opts) do helper(k, v) end
    obj.handler = function(self) self:run() end
    LuaEventManager.AddEvent("OnMyThing")
end
MyGlobal = 1
"#;
        let d = definitions(t);
        assert!(d.globals.contains("MyMod") && d.globals.contains("MyGlobal"));
        assert!(d.methods.contains("setup") && d.methods.contains("handler"));
        assert!(d.locals.contains("util") && d.locals.contains("helper") && d.locals.contains("opts") && d.locals.contains("k"));
        assert!(d.events.contains("OnMyThing"));
        let c = calls(t);
        let names: Vec<(String, String)> = c.iter().map(|c| (c.kind.clone(), c.name.clone())).collect();
        assert!(names.contains(&("global".into(), "getPlayer".into())));
        assert!(names.contains(&("method".into(), "Say".into())));
        assert!(names.contains(&("method".into(), "AddItem".into())));
        assert!(names.contains(&("event".into(), "OnGameStart".into())));
        assert!(names.contains(&("event".into(), "OnMyThing".into())));
        assert!(names.contains(&("global".into(), "helper".into())));
        assert!(!names.iter().any(|(_, n)| n == "setup"), "a definition is not a call");
        assert!(!names.iter().any(|(_, n)| n == "require" && false));
        assert_eq!(c.iter().find(|c| c.name == "Say").unwrap().line, 6);
    }

    #[test]
    fn kahluas_own_string_and_random_names_are_known() {
        // Mod Health flagged `:byte(` in 16 mods and `newrandom` in 6; both work in 42.22.2.
        let api = base_api(String::new());
        let text = "local r = newrandom()
local n = r:random(1, 6)
local b = s:byte(1)
local t = s:gsub(\"a\", \"b\"):upper()
p:HasTrait(\"x\")";
        let this = ModLua { fingerprint: String::new(), defs: definitions(text), calls: [("a.lua".to_string(), calls(text))].into_iter().collect() };
        let names: Vec<String> = check(&api, &this, &Defs::default()).findings.iter().map(|f| f.name.clone()).collect();
        assert_eq!(names, vec!["HasTrait".to_string()], "only the name the build lacks is reported");
    }

    /// Measured on two players' collections (2026-11-18): calls that never run on 42.22 were
    /// reported as missing from the build. Each shape is one found there, beside a real one that
    /// must stay.
    #[test]
    fn a_call_its_tests_keep_from_running_is_not_reported() {
        let mut api = GameApi::default();
        api.globals.extend(["getActivatedMods", "getCore"].map(String::from));
        api.methods.extend(["removeBrokenGlass", "getStats", "get", "contains", "getSecondaryHandItem"].map(String::from));
        // The game's own ISInventoryPaneContextMenu still calls recipe:isOnlyOne().
        api.lua_calls.entry("client/isui/isinventorypanecontextmenu.lua".into()).or_default().insert("isOnlyOne".into());
        let main = "local fancyHandwork = getActivatedMods():contains(\"FancyHandwork\")
if fancyHandwork and isFHModKeyDown() then end
if AMMO.ON and ammoMakerAdd(1) then end
if BAM.GameVersionNewerThanOrEqual(42, 13, 0) then
    e = s:getStats():get(1)
else
    e = s:getStats():getEndurance()
end
if luajava then
    local t = luajava.bindClass(\"java.awt.Toolkit\")
    t:getDefaultToolkit()
end
if data and data.getPresetsCount then
    local pf = data:getPresetChannel(1)
end
if self.window.removeBrokenGlass then
    self.window:removeBrokenGlass()
else
    self.window:setShattered(false)
end
if recipe:isOnlyOne() then end
if not stationName and data.getPresetsCount then
    local pn = data:getPresetLabel(2)
end
local _fh = (fancyHandwork and isFHModKeyHeld())
if self.window.removeBrokenGlass and self.window.notAThing then x = 1 else self.window:setBroken() end
if fancyHandwork then x = 1 else stillGone() end
player:getplayerObjNum()";
        // Another file of the mod sets the flag on a table.
        let support = "AMMO = {}\nAMMO.ON = getActivatedMods():contains(\"ammomaker\")\n";
        let mut defs = definitions(main);
        defs.absorb(&definitions(support));
        assert!(defs.mod_flags.contains("fancyHandwork") && defs.mod_flags.contains("ON"), "{:?}", defs.mod_flags);
        // The mod's copy of the game's file; its own file calling the same is the mod's call.
        let copy = "42/media/lua/client/ISUI/ISInventoryPaneContextMenu.lua".to_string();
        let own = "42/media/lua/client/Mine.lua".to_string();
        let this = ModLua { fingerprint: String::new(), defs, calls: [(copy, calls(main)), (own, calls("item:isOnlyOne()"))].into_iter().collect() };
        let names: Vec<String> = check(&api, &this, &Defs::default()).findings.iter().map(|f| f.name.clone()).collect();
        // The else of a mod-is-on test runs without that mod: its call is still checked.
        // The else of a test the game does not fully pass (notAThing) can run: checked.
        assert_eq!(names, ["stillGone", "getplayerObjNum", "isOnlyOne", "setBroken"].map(String::from).to_vec());
    }

    #[test]
    fn type_tests_and_helpers_called_under_a_test_are_gates() {
        let main = "if type(GetCluster) ~= \"function\" then return end\nSendCluster(GetCluster())\n";
        let hook = "local function hook(w)\n  w:showPreview()\nend\nlocal function loose(p)\n  p:reallyGone()\nend\nif AdminWindow then\n  hook(AdminWindow)\nend\nloose(x)\nif type(Other.make) == \"function\" then Other.make() end\nif type(Pick) == \"function\" then Pick() else noPick() end\n";
        let mut defs = definitions(main);
        defs.absorb(&definitions(hook));
        let mut api = GameApi::default();
        api.globals.insert("type".to_string());
        let this = ModLua { fingerprint: String::new(), defs, calls: [("a.lua".to_string(), calls(main)), ("b.lua".to_string(), calls(hook))].into_iter().collect() };
        let names: Vec<String> = check(&api, &this, &Defs::default()).findings.iter().map(|f| f.name.clone()).collect();
        assert_eq!(names, ["noPick", "reallyGone"].map(String::from).to_vec());
    }

    #[test]
    fn a_flag_set_through_the_mods_own_check_keeps_its_calls_from_being_reported() {
        // One file has the check (it asks getActivatedMods), another caches its answer in a
        // table and reads it into a local that guards the calls to the other mod.
        let helper = "Utils = Utils or {}\nCache = Cache or {}\nUtils.hasMod = function(name)\n\tlocal all = getActivatedMods()\n\treturn all:contains(name)\nend\n\nlocal unrelated = getPlayer()\n";
        let user = "Cache['mf'] = Cache['mf'] or (not Cache['mf_cached'] and Utils.hasMod('mf'))\nlocal mfOn = Cache and Cache['mf']\nlocal size = 3\nfunction draw()\n\tif enabled and mfOn then\n\t\tlocal _, all = MF.ISMoodle:getMoodleData()\n\tend\n\tif size then other:notThere() end\nend\n";
        let texts: Vec<String> = [helper, user].iter().map(|t| blank_comments_and_strings(t)).collect();
        let flags = derived_mod_flags(&texts, &BTreeSet::new());
        assert!(flags.contains("Cache") && flags.contains("mfOn"), "{:?}", flags);
        assert!(!flags.contains("size") && !flags.contains("unrelated") && !flags.contains("hasMod"), "{:?}", flags);

        let mut api = GameApi::default();
        api.globals.extend(["getActivatedMods", "getPlayer"].map(String::from));
        let mut defs = definitions(helper);
        defs.absorb(&definitions(user));
        defs.mod_flags.extend(flags);
        let this = ModLua { fingerprint: String::new(), defs, calls: [("a.lua".to_string(), calls(user))].into_iter().collect() };
        let names: Vec<String> = check(&api, &this, &Defs::default()).findings.iter().map(|f| f.name.clone()).collect();
        assert_eq!(names, vec!["notThere".to_string()], "the call guarded by the flag is left out, the other is not");
    }

    #[test]
    fn only_what_nothing_defines_is_reported_with_a_near_name() {
        let mut api = GameApi::default();
        api.globals.extend(["getPlayer", "getCore"].map(String::from));
        api.methods.extend(["getInventory", "AddItem", "Say"].map(String::from));
        api.events.insert("OnGameStart".into());
        let text = "local p = getPlayer()\np:getInvenotry():AddItem(\"x\")\ngetPlayr():Say(\"a\")\nEvents.OnGameStart.Add(f)\nEvents.OnGone.Add(f)\nmine()\nfunction mine() end\nother()";
        let text = &format!("{}\nif getCacheDir then getCacheDir() end\nif obj.getFoo then obj:getFoo() end", text);
        let this = ModLua { fingerprint: String::new(), defs: definitions(text), calls: [("a.lua".to_string(), calls(text))].into_iter().collect() };
        let mut others = Defs::default();
        others.globals.insert("other".into());
        let r = check(&api, &this, &others);
        let got: Vec<(String, String, Option<String>)> = r.findings.iter().map(|f| (f.kind.clone(), f.name.clone(), f.suggestion.clone())).collect();
        assert_eq!(
            got,
            vec![
                ("event".into(), "OnGone".into(), None),
                ("global".into(), "getPlayr".into(), Some("getPlayer".into())),
                ("method".into(), "getInvenotry".into(), Some("getInventory".into())),
            ]
        );
    }

    #[test]
    fn a_class_file_gives_its_name_and_methods() {
        // The smallest class: `class A { void m() {} }`, assembled by hand.
        let mut b: Vec<u8> = vec![0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 52];
        b.extend([0, 6]); // 5 constants
        b.extend([7, 0, 2]); // #1 Class -> #2
        b.extend([1, 0, 1, b'A']); // #2 Utf8 "A"
        b.extend([1, 0, 1, b'm']); // #3 Utf8 "m"
        b.extend([1, 0, 3, b'(', b')', b'V']); // #4 Utf8 "()V"
        b.extend([1, 0, 4, b'C', b'o', b'd', b'e']); // #5 Utf8 "Code"
        b.extend([0, 1, 0, 1, 0, 0, 0, 0]); // access, this=#1, super=0, interfaces=0
        b.extend([0, 0]); // fields
        b.extend([0, 1, 0, 1, 0, 3, 0, 4, 0, 0]); // 1 method: access, name=#3, desc=#4, 0 attrs
        b.extend([0, 0]); // attributes
        let c = parse_class(&b).unwrap();
        assert_eq!(c.name, "A");
        assert_eq!(c.methods, vec!["m".to_string()]);
    }

    /// `class KL { @LuaMethod(name = "KnoxTestGlobal", global = true) void m() {}
    /// @LuaMethod(name = "renamedN") void n() {} }`, assembled by hand.
    fn lua_method_class() -> Vec<u8> {
        fn utf8(b: &mut Vec<u8>, s: &str) {
            b.push(1);
            b.extend((s.len() as u16).to_be_bytes());
            b.extend(s.as_bytes());
        }
        let mut b: Vec<u8> = vec![0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 52];
        b.extend([0, 13]); // 12 constants
        b.extend([7, 0, 2]); // #1 Class -> #2
        utf8(&mut b, "KL"); // #2
        utf8(&mut b, "m"); // #3
        utf8(&mut b, "()V"); // #4
        utf8(&mut b, "RuntimeVisibleAnnotations"); // #5
        utf8(&mut b, "Lse/krka/kahlua/integration/annotations/LuaMethod;"); // #6
        utf8(&mut b, "name"); // #7
        utf8(&mut b, "KnoxTestGlobal"); // #8
        utf8(&mut b, "global"); // #9
        b.extend([3, 0, 0, 0, 1]); // #10 Integer 1
        utf8(&mut b, "n"); // #11
        utf8(&mut b, "renamedN"); // #12
        b.extend([0, 1, 0, 1, 0, 0, 0, 0]); // access, this=#1, super=0, interfaces=0
        b.extend([0, 0]); // fields
        b.extend([0, 2]); // 2 methods
        // m: one annotation with name = #8, global = #10
        b.extend([0, 1, 0, 3, 0, 4, 0, 1, 0, 5, 0, 0, 0, 16]);
        b.extend([0, 1, 0, 6, 0, 2, 0, 7, b's', 0, 8, 0, 9, b'Z', 0, 10]);
        // n: one annotation with name = #12 only
        b.extend([0, 1, 0, 11, 0, 4, 0, 1, 0, 5, 0, 0, 0, 11]);
        b.extend([0, 1, 0, 6, 0, 1, 0, 7, b's', 0, 12]);
        b.extend([0, 0]); // attributes
        b
    }

    #[test]
    fn a_lua_method_annotation_gives_its_name_and_whether_it_is_global() {
        let c = parse_class(&lua_method_class()).unwrap();
        assert_eq!(c.name, "KL");
        assert_eq!(c.lua_globals, vec!["KnoxTestGlobal".to_string()]);
        for n in ["m", "n", "KnoxTestGlobal", "renamedN"] {
            assert!(c.methods.iter().any(|m| m == n), "{} missing from {:?}", n, c.methods);
        }
    }

    #[test]
    fn a_mods_own_jar_defines_its_lua_method_names() {
        use std::io::Write;
        let base = std::env::temp_dir().join(format!("pzms-apilint-jar-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let root = base.join("mods").join("JarMod");
        let java = root.join("42").join("media").join("java");
        let lua = root.join("42").join("media").join("lua").join("client");
        std::fs::create_dir_all(&java).unwrap();
        std::fs::create_dir_all(&lua).unwrap();
        // A jar in a hidden folder is not the mod's.
        std::fs::create_dir_all(root.join(".git")).unwrap();
        let mut zip = zip::ZipWriter::new(std::fs::File::create(java.join("JarMod.jar")).unwrap());
        zip.start_file("kl/KL.class", zip::write::SimpleFileOptions::default()).unwrap();
        zip.write_all(&lua_method_class()).unwrap();
        zip.finish().unwrap();
        std::fs::write(root.join(".git").join("Old.jar"), b"not a zip").unwrap();
        std::fs::write(lua.join("a.lua"), "KnoxTestGlobal()
local o = getThing()
o:renamedN()
NoSuchThing()
").unwrap();
        assert_eq!(mod_jars(&root), vec![java.join("JarMod.jar")]);
        let user = base.join("Zomboid");
        let this = read_mod(&user, "JarMod", &root, Some(42_000_000));
        assert!(this.defs.globals.contains("KnoxTestGlobal"));
        assert!(this.defs.methods.contains("renamedN"));
        assert!(!this.defs.globals.contains("renamedN"), "a non-global LuaMethod is not a global");
        let mut api = GameApi::default();
        api.globals.insert("getThing".into());
        let r = check(&api, &this, &Defs::default());
        let got: Vec<String> = r.findings.iter().map(|f| f.name.clone()).collect();
        assert_eq!(got, vec!["NoSuchThing".to_string()]);
        let jar_cache = user.join("PZModStudio_Cache").join("api").join("jars");
        assert!(std::fs::read_dir(&jar_cache).map(|d| d.count()).unwrap_or(0) == 1, "the jar's names are cached");
        let _ = std::fs::remove_dir_all(&base);
    }

    /// Live: `PZMS_MOD_JAR=<a mod's .jar> cargo test --lib -- --ignored live_mod_jar --nocapture`.
    /// Reads that jar's Lua globals; skipped when the variable is not set.
    #[test]
    #[ignore]
    fn live_mod_jar() {
        let Ok(jar) = std::env::var("PZMS_MOD_JAR") else { return };
        let j = jar_names_uncached(Path::new(&jar)).unwrap();
        println!("{} classes, {} globals: {:?}", j.class_files, j.globals.len(), j.globals);
        assert!(j.class_files > 0);
    }

    /// Live: `cargo test --lib -- --ignored live_api_index --nocapture`. Reads the installed game.
    #[test]
    #[ignore]
    fn live_api_index() {
        let paths = crate::vfs::studio_paths();
        let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).unwrap();
        let started = std::time::Instant::now();
        let api = game_api(Path::new(&paths.pz_install_dir), &z).unwrap();
        println!(
            "{} classes ({} files), {} methods, {} globals, {} events, {} lua files in {:?}",
            api.classes.len(), api.class_files, api.methods.len(), api.globals.len(), api.events.len(), api.lua_files, started.elapsed()
        );
        for n in ["getPlayer", "getCore", "IsoPlayer", "ISPanel", "triggerEvent", "getSpecificPlayer", "ISTimedActionQueue"] {
            println!("global {} {}", n, api.globals.contains(n));
        }
        for n in ["getInventory", "AddItem", "getModData", "transmitModData", "getCategories"] {
            println!("method {} {}", n, api.methods.contains(n));
        }
        for n in ["OnGameStart", "OnTick", "OnFillWorldObjectContextMenu", "OnPlayerUpdate", "OnZombieUpdate", "OnCreatePlayer"] {
            println!("event {} {}", n, api.events.contains(n));
        }
    }

    /// Live probe of the jar: `cargo test --lib -- --ignored live_api_probe --nocapture`.
    #[test]
    #[ignore]
    fn live_api_probe() {
        let paths = crate::vfs::studio_paths();
        let jar = Path::new(&paths.pz_install_dir).join("projectzomboid.jar");
        let bytes = std::fs::read(&jar).unwrap();
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).unwrap();
        let mut failed = 0;
        let mut failed_names: Vec<String> = Vec::new();
        for idx in 0..zip.len() {
            let mut file = zip.by_index(idx).unwrap();
            let name = file.name().to_string();
            if !name.ends_with(".class") {
                continue;
            }
            let mut buf = Vec::new();
            file.read_to_end(&mut buf).unwrap();
            match parse_class(&buf) {
                None => {
                    failed += 1;
                    if failed_names.len() < 8 {
                        failed_names.push(name.clone());
                    }
                }
                Some(c) => {
                    if name == "zombie/Lua/LuaManager$GlobalObject.class" {
                        println!("GlobalObject: {} methods; openUrl {} getCacheDir {} getAverageFPS {}", c.methods.len(), c.methods.iter().any(|m| m == "openUrl"), c.methods.iter().any(|m| m == "getCacheDir"), c.methods.iter().any(|m| m == "getAverageFPS"));
                        println!("  like Url/Cache/FPS: {:?}", c.methods.iter().filter(|m| m.contains("Url") || m.contains("URL") || m.contains("Cache") || m.contains("FPS")).collect::<Vec<_>>());
                    }
                    if name == "zombie/core/properties/PropertyContainer.class" {
                        println!("PropertyContainer: {:?}", c.methods);
                    }
                    for m in ["openurl", "cachedir", "averagefps", "zomboiddir", "getprofession", "dirtyness", "hastrait", "boredomlevel"] {
                        for x in c.methods.iter().filter(|x| x.to_lowercase().contains(m)) {
                            println!("method {} ({}) in {}", x, m, name);
                        }
                    }
                    for s in ["LoadChunk", "ReuseGridsquare", "OnGameEnd", "OnDestroyIsoCode", "OnLoadGridsquare"] {
                        if c.strings.iter().any(|x| x == s) {
                            println!("string {} in {}", s, name);
                        }
                    }
                    if name == "zombie/Lua/LuaManager$Exposer.class" {
                        let classes: Vec<&String> = c.strings.iter().filter(|s| s.contains('/') && !s.contains('(') && !s.starts_with('L') && !s.starts_with('[')).collect();
                        println!("Exposer: {} class-like strings; first 40: {:?}", classes.len(), classes.iter().take(40).collect::<Vec<_>>());
                        println!("Exposer methods: {:?}", c.methods);
                    }
                    if c.strings.iter().any(|s| s == "EveryTenMinutes") {
                        println!("EveryTenMinutes in {} ({} strings): {:?}", name, c.strings.len(), c.strings.iter().filter(|s| s.chars().next().map(|ch| ch.is_ascii_uppercase()).unwrap_or(false) && s.chars().all(is_ident)).take(60).collect::<Vec<_>>());
                    }
                }
            }
        }
        println!("failed to parse: {} {:?}", failed, failed_names);
    }

    /// Live: `cargo test --lib -- --ignored live_api_check --nocapture`: every active mod against the
    /// installed build, the findings counted per mod (the noise to look at).
    #[test]
    #[ignore]
    fn live_api_check() {
        let paths = crate::vfs::studio_paths();
        let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
        let z = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).unwrap();
        let active = crate::load_order::ini_parser::parse_default_txt(&z.join("mods").join("default.txt"));
        let started = std::time::Instant::now();
        let api = game_api(Path::new(&paths.pz_install_dir), &z).unwrap();
        let game = catalog.game_version_int();
        let mods: Vec<(String, ModLua)> = active.iter().filter_map(|e| catalog.resolve(e.trim())).map(|m| (m.id.clone(), read_mod(&z, &m.id, Path::new(&m.root_dir), game))).collect();
        println!("{} mods read in {:?}", mods.len(), started.elapsed());
        let mut total = 0;
        for (id, this) in &mods {
            let mut others = Defs::default();
            for (oid, o) in &mods {
                if oid != id {
                    others.absorb(&o.defs);
                }
            }
            let r = check(&api, this, &others);
            if r.findings.is_empty() {
                continue;
            }
            total += r.findings.len();
            let show: Vec<String> = r.findings.iter().take(6).map(|f| format!("{}:{}{}@{}:{}", f.kind, f.name, f.suggestion.as_ref().map(|s| format!("->{}", s)).unwrap_or_default(), f.file.rsplit('/').next().unwrap_or(""), f.line)).collect();
            println!("{:40} {:3} {}", id, r.findings.len(), show.join("  "));
        }
        println!("total {} findings in {:?}", total, started.elapsed());
    }
}
