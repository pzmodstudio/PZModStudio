//! What a mod could do beyond modding: programs it ships, Java it carries (Build 42 runs it with
//! the player's rights, through ZombieBuddy), and Lua that reaches outside the game. Heuristics,
//! said as such: a warning names the file and the thing found, never a verdict. The rules are
//! written from what the game's Lua can and cannot call.
//!
//! Each mod's scan is kept under `PZModStudio_Cache/security/` with a fingerprint of its files,
//! so Mod Health reads it again only when the mod changed or the rules did.

use std::collections::BTreeSet;
use std::io::Read;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// Bumped when a rule changes: older scans are made again (v6: Lua outside `media/lua` is not
/// read, the game never runs it; v7: nor Lua in a version folder the installed build does not
/// load, and the build is part of what a kept scan is for; v8: credential files only as file names
/// or paths, Lua calls only of the global itself outside strings and comments; v9: Lua that is not
/// valid UTF-8 is read, classes in a bundled library's package are read (their hits said as such),
/// class names written with dots count, and a jar that cannot be read says so).
const ENGINE: &str = "security-v9";

/// What a kept scan is for: the rules and the build (which version folders the game reads).
fn engine_for(game: Option<u32>) -> String {
    format!("{}-{}", ENGINE, game.map(|g| g.to_string()).unwrap_or_default())
}
const MAX_TEXT_BYTES: u64 = 2 * 1024 * 1024;
const MAX_JAR_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Risk {
    Info,
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Finding {
    /// A stable rule name (`lua_os_execute`, `java_exec`, `executable`...).
    pub rule: String,
    pub risk: Risk,
    /// The file, from the mod's folder on.
    pub file: String,
    pub line: Option<u32>,
    /// What was found, verbatim (an API name, a string, an extension).
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModScan {
    pub mod_id: String,
    pub risk: Risk,
    /// No file matched any rule.
    pub clean: bool,
    pub findings: Vec<Finding>,
    pub files_scanned: u32,
    pub fingerprint: String,
    pub engine: String,
    pub scanned_at: u64,
}

// ---------------------------------------------------------------- Lua

/// `(needle, rule, risk)`: the needle must start at a word boundary.
const LUA_RULES: &[(&str, &str, Risk)] = &[
    ("os.execute(", "lua_os_execute", Risk::High),
    ("io.popen(", "lua_io_popen", Risk::High),
    ("package.loadlib", "lua_loadlib", Risk::High),
    ("loadstring(", "lua_loadstring", Risk::Medium),
    ("loadfile(", "lua_loadfile", Risk::Medium),
    ("dofile(", "lua_dofile", Risk::Medium),
    ("socket.", "lua_socket", Risk::Medium),
    ("http.get(", "lua_http", Risk::Medium),
    ("http.post(", "lua_http", Risk::Medium),
    ("getUrlInputStream(", "lua_url", Risk::Medium),
];

fn at_word_start(text: &str, at: usize) -> bool {
    at == 0 || !text[..at].chars().next_back().is_some_and(|c| c.is_alphanumeric() || c == '_')
}

/// A call of the global itself: not a field or method of the same name (`M.loadstring(`,
/// `self:dofile(`), which is a mod's own function.
fn at_global_call(text: &str, at: usize) -> bool {
    at_word_start(text, at) && !text[..at].trim_end_matches([' ', '\t']).ends_with(['.', ':'])
}

fn line_of(text: &str, at: usize) -> u32 {
    text[..at].matches('\n').count() as u32 + 1
}

/// The rules a Lua file trips, one finding per rule and line.
pub fn scan_lua(rel: &str, text: &str) -> Vec<Finding> {
    let mut out = Vec::new();
    let lower = text.to_ascii_lowercase();
    // The calls are read with comments (`--[[ ]]` too) and strings blanked: a word in a text or a
    // note runs nothing.
    let code = crate::api_lint::blank_comments_and_strings(text).to_ascii_lowercase();
    for (needle, rule, risk) in LUA_RULES {
        let needle_l = needle.to_ascii_lowercase();
        let mut from = 0;
        while let Some(i) = code[from..].find(&needle_l) {
            let at = from + i;
            if at_global_call(&code, at) {
                out.push(Finding { rule: rule.to_string(), risk: *risk, file: rel.to_string(), line: Some(line_of(&code, at)), detail: needle.trim_end_matches('(').to_string() });
            }
            from = at + needle_l.len();
        }
    }
    // require("http://..."): code fetched from the net
    let mut from = 0;
    while let Some(i) = lower[from..].find("require") {
        let at = from + i;
        let rest = &lower[at + 7..];
        let rest = rest.trim_start().trim_start_matches('(').trim_start();
        if (rest.starts_with("\"http://") || rest.starts_with("\"https://") || rest.starts_with("'http://") || rest.starts_with("'https://")) && at_word_start(&lower, at) {
            out.push(Finding { rule: "lua_remote_require".to_string(), risk: Risk::High, file: rel.to_string(), line: Some(line_of(text, at)), detail: "require of a URL".to_string() });
        }
        from = at + 7;
    }
    // reads or writes with a literal path that climbs out of the mod or Lua folder (`..` alone
    // is Lua's concatenation; only what is inside quotes on the call's line counts)
    for api in ["getfilewriter(", "getmodfilewriter(", "getfilereader(", "getmodfilereader("] {
        let mut from = 0;
        while let Some(i) = lower[from..].find(api) {
            let at = from + i;
            let args = &lower[at + api.len()..];
            let line_end = args.find('\n').unwrap_or(args.len());
            if quoted_literals(&args[..line_end]).iter().any(|lit| escapes_folder(lit)) {
                out.push(Finding { rule: "lua_path_escape".to_string(), risk: Risk::High, file: rel.to_string(), line: Some(line_of(text, at)), detail: format!("{} with a path outside the mod", api.trim_end_matches('('))});
            }
            from = at + api.len();
        }
    }
    // obfuscation: a long run of \ddd or \x escapes, or string.char beside loadstring
    let escapes = lower.matches("\\x").count() + lower.matches("\\1").count() + lower.matches("\\9").count();
    if escapes >= 200 {
        out.push(Finding { rule: "lua_obfuscated".to_string(), risk: Risk::Medium, file: rel.to_string(), line: None, detail: format!("{} escaped characters in strings", escapes) });
    }
    let calls = |name: &str| code.match_indices(name).any(|(at, _)| at_global_call(&code, at));
    if calls("string.char(") && calls("loadstring(") {
        out.push(Finding { rule: "lua_obfuscated".to_string(), risk: Risk::Medium, file: rel.to_string(), line: None, detail: "string.char and loadstring in the same file".to_string() });
    }
    out
}

/// The string literals ("..." and '...') in a piece of Lua.
fn quoted_literals(code: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut chars = code.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '"' || c == '\'' {
            let mut lit = String::new();
            let mut escaped = false;
            for d in chars.by_ref() {
                if escaped {
                    lit.push(d);
                    escaped = false;
                } else if d == '\\' {
                    escaped = true;
                } else if d == c {
                    break;
                } else {
                    lit.push(d);
                }
            }
            out.push(lit);
        }
    }
    out
}

/// A literal path that leaves the folder the game allows: `../x`, `..\x`, `C:\x`, `/etc/x`.
fn escapes_folder(lit: &str) -> bool {
    let l = lit.replace('\\', "/");
    l.starts_with("../") || l.contains("/../") || l.contains(":/") || l.starts_with('/')
}


// ---------------------------------------------------------------- files

/// Compiled programs: loaded or run as they are.
const BINARY_EXT: &[&str] = &["exe", "dll", "com", "scr", "msi", "so", "dylib"];
/// Scripts: inert in a mod folder until someone runs them by hand (build helpers, mostly).
const SCRIPT_EXT: &[&str] = &["ps1", "bat", "cmd", "vbs", "sh"];
const CODE_EXT: &[&str] = &["exe", "dll", "com", "scr", "msi", "so", "dylib", "ps1", "bat", "cmd", "vbs", "sh", "jar", "class", "lua"];

/// Native files known to belong to a framework: named, not alarmed about.
const KNOWN_NATIVE: &[(&str, &str)] = &[
    ("zbnative.dll", "ZombieBuddy's native agent"),
    ("libzbnative.so", "ZombieBuddy's native agent"),
    ("pz3dloader.dll", "PZ3D's native hook"),
    ("libpz3dloader.so", "PZ3D's native hook"),
];

const SUSPECT_NAME_TOKENS: &[&str] = &["inject", "backdoor", "payload", "keygen", "miner", "keylogger", "rootkit", "stealer"];

fn name_has_token(name: &str) -> Option<&'static str> {
    let lower = name.to_ascii_lowercase();
    for token in SUSPECT_NAME_TOKENS {
        if let Some(i) = lower.find(token) {
            let before = lower[..i].chars().next_back().is_none_or(|c| !c.is_ascii_alphabetic());
            let after = lower[i + token.len()..].chars().next().is_none_or(|c| !c.is_ascii_alphabetic());
            if before && after {
                return Some(token);
            }
        }
    }
    None
}

// ---------------------------------------------------------------- Java

/// Libraries bundled whole by known frameworks. Their classes are read too (a package name is
/// only a name: anyone can put a class under `org/apache/`), but what they trip is said at Info,
/// as inside a bundled library; a class whose library the jar's own `META-INF/maven/` names is
/// left out as before.
const LIBRARY_PACKAGES: &[&str] = &[
    "net/bytebuddy/", "io/github/classgraph/", "nonapi/io/github/classgraph/", "org/bouncycastle/", "zb/org/bouncycastle/",
    "kotlin/", "kotlinx/", "org/javacord/", "com/google/", "org/apache/", "org/slf4j/", "org/objectweb/asm/", "org/lwjgl/",
    "com/sun/jna/", "okhttp3/", "okio/", "org/joml/", "org/json/", "com/fasterxml/", "org/yaml/", "io/netty/",
];

/// `(what the constant pool holds, rule, risk)`.
const JAVA_RULES: &[(&str, &str, Risk)] = &[
    ("java/lang/ProcessBuilder", "java_exec", Risk::High),
    ("java/lang/Runtime", "java_runtime", Risk::Medium),
    ("powershell", "java_shell", Risk::High),
    ("cmd.exe", "java_shell", Risk::High),
    ("/bin/sh", "java_shell", Risk::High),
    ("java/net/HttpURLConnection", "java_network", Risk::Medium),
    ("java/net/http/HttpClient", "java_network", Risk::Medium),
    ("java/net/Socket", "java_network", Risk::Medium),
    ("openConnection", "java_network", Risk::Medium),
    ("openStream", "java_network", Risk::Medium),
    ("java/net/URLClassLoader", "java_classloader", Risk::High),
    ("defineClass", "java_classloader", Risk::High),
    ("sun/misc/Unsafe", "java_unsafe", Risk::Medium),
    ("discord.com/api/webhooks", "java_webhook", Risk::High),
    ("loginusers.vdf", "java_credentials", Risk::High),
    ("ssfn", "java_credentials", Risk::High),
    ("Login Data", "java_credentials", Risk::High),
    ("Cookies", "java_credentials", Risk::Medium),
    ("APPDATA", "java_user_files", Risk::Low),
    ("user.home", "java_user_files", Risk::Info),
    ("java/awt/Robot", "java_input", Risk::High),
    ("java/io/FileOutputStream", "java_file_write", Risk::Info),
];

/// Classes of known frameworks that do these things on purpose (ZombieBuddy's approval window
/// and author lookups, Viewpoint's GPU probe and upscaler download): `(mod id, class prefix)`.
const KNOWN_FRAMEWORK_CLASSES: &[(&str, &str)] = &[
    ("ZombieBuddy", "me/zed_0xff/zombie_buddy/"),
    ("Viewpoint", "viewpoint/platform/GpuBusy"),
    ("Viewpoint", "viewpoint/platform/Collector"),
    ("Viewpoint", "viewpoint/upscale/NativeDownload"),
    ("Viewpoint", "viewpoint/platform/HotReload"),
];

fn known_framework_class(mod_id: &str, class: &str) -> bool {
    KNOWN_FRAMEWORK_CLASSES.iter().any(|(m, prefix)| *m == mod_id && class.starts_with(prefix))
}

/// The UTF8 strings of a class file's constant pool. None when it is not a class file.
pub fn class_strings(bytes: &[u8]) -> Option<Vec<String>> {
    if bytes.len() < 10 || bytes[..4] != [0xCA, 0xFE, 0xBA, 0xBE] {
        return None;
    }
    let count = u16::from_be_bytes([bytes[8], bytes[9]]) as usize;
    let mut i = 10;
    let mut out = Vec::new();
    let mut slot = 1;
    while slot < count {
        let tag = *bytes.get(i)?;
        i += 1;
        let size = match tag {
            1 => {
                let len = u16::from_be_bytes([*bytes.get(i)?, *bytes.get(i + 1)?]) as usize;
                let s = bytes.get(i + 2..i + 2 + len)?;
                out.push(String::from_utf8_lossy(s).to_string());
                2 + len
            }
            3 | 4 => 4,
            5 | 6 => {
                slot += 1;
                8
            }
            7 | 8 | 16 | 19 | 20 => 2,
            9 | 10 | 11 | 12 | 17 | 18 => 4,
            15 => 3,
            _ => return None,
        };
        i += size;
        slot += 1;
    }
    Some(out)
}

/// Whether a constant names the rule's needle. The credential files only as file names or paths
/// (`\\Network\\Cookies`, `Cookies`, `ssfn*`, `ssfn1234`): the game's own items are
/// `CookiesChocolate` and `ScoutCookies`, and a food mod names them too.
fn hits(needle: &str, s: &str) -> bool {
    match needle {
        "Cookies" => s == "Cookies" || s.contains("/Cookies") || s.contains("\\Cookies"),
        "ssfn" => s.match_indices("ssfn").any(|(at, _)| {
            let before_ok = at == 0 || s[..at].ends_with(['/', '\\']);
            let next = s[at + 4..].chars().next();
            before_ok && next.is_none_or(|c| c.is_ascii_digit() || c == '*')
        }),
        // A class named by a string (`Class.forName("java.lang.ProcessBuilder")`) is written with
        // dots, not the slashes of a reference.
        _ if needle.starts_with("java/") || needle.starts_with("sun/") => s.contains(needle) || s.contains(&needle.replace('/', ".")),
        _ => s.contains(needle),
    }
}

/// The rules one class trips (the class named by `rel`).
pub fn scan_class(rel: &str, strings: &[String]) -> Vec<Finding> {
    let has_runtime = strings.iter().any(|s| s == "java/lang/Runtime" || s == "java.lang.Runtime");
    let has_exec = strings.iter().any(|s| s == "exec");
    let mut out = Vec::new();
    let mut seen: BTreeSet<&str> = BTreeSet::new();
    for (needle, rule, risk) in JAVA_RULES {
        if strings.iter().any(|s| hits(needle, s)) {
            // Runtime alone is common (memory, processors); Runtime with exec is running programs.
            let (rule, risk) = if *needle == "java/lang/Runtime" && has_runtime && has_exec { ("java_exec", Risk::High) } else { (*rule, *risk) };
            if *needle == "java/lang/Runtime" && !has_exec {
                continue;
            }
            if seen.insert(needle) {
                out.push(Finding { rule: rule.to_string(), risk, file: rel.to_string(), line: None, detail: needle.to_string() });
            }
        }
    }
    out
}

fn is_library_class(name: &str) -> bool {
    library_prefix(name).is_some()
}

fn library_prefix(name: &str) -> Option<&'static str> {
    LIBRARY_PACKAGES.iter().copied().find(|p| name.starts_with(p))
}

/// The Maven groups a jar names under `META-INF/maven/<group>/<artifact>/`.
fn maven_groups(names: &[String]) -> Vec<String> {
    let mut out: Vec<String> = names
        .iter()
        .filter_map(|n| n.strip_prefix("META-INF/maven/"))
        .filter_map(|rest| rest.split_once('/').map(|(g, _)| g.to_string()))
        .filter(|g| !g.is_empty())
        .collect();
    out.sort();
    out.dedup();
    out
}

/// Whether one of the jar's Maven groups names the library this class is in: its package is the
/// group or under it (`com.google.errorprone.annotations`), or the package's first name past the
/// library prefix is one of the group's (`com/google/gson/` in `com.google.code.gson`). A class
/// put beside a real library (`com/google/evil/`) is not named by it.
fn named_by_maven(class: &str, prefix: &str, groups: &[String]) -> bool {
    let package = class.rsplit_once('/').map(|(p, _)| p.replace('/', ".")).unwrap_or_default();
    let lib = prefix.trim_start_matches("zb/").trim_end_matches('/').replace('/', ".");
    let next = class.strip_prefix(prefix).and_then(|rest| rest.split('/').next()).filter(|seg| !seg.ends_with(".class"));
    groups.iter().any(|g| {
        package == *g
            || package.starts_with(&format!("{}.", g))
            || (g.starts_with(&format!("{}.", lib)) && next.is_some_and(|seg| g.split('.').any(|part| part == seg)))
    })
}

/// Why a jar was not read: said as not checked, never as clean.
#[derive(Debug, Clone, PartialEq)]
pub enum JarUnread {
    /// Not read: not a zip the reader can open (damaged, or not a jar at all), or the file could
    /// not be read.
    Unreadable(String),
    /// Bigger than the scan reads.
    TooBig(u64),
}

/// Every class in a jar, scanned; the mod's known framework classes skipped, and the classes of
/// a bundled library the jar's Maven data names. A class in a library's package that no Maven
/// data names is read, and what it trips is said at Info, as inside a bundled library. `rel`
/// names the jar.
pub fn scan_jar(mod_id: &str, rel: &str, bytes: &[u8]) -> Result<Vec<Finding>, JarUnread> {
    let mut out = Vec::new();
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).map_err(|e| JarUnread::Unreadable(e.to_string()))?;
    let names: Vec<String> = zip.file_names().map(str::to_string).collect();
    let groups = maven_groups(&names);
    for i in 0..zip.len() {
        let Ok(mut entry) = zip.by_index(i) else { continue };
        let name = entry.name().to_string();
        if !name.ends_with(".class") || known_framework_class(mod_id, &name) || entry.size() > 4 * 1024 * 1024 {
            continue;
        }
        let library = library_prefix(&name);
        if library.is_some_and(|p| named_by_maven(&name, p, &groups)) {
            continue;
        }
        let mut buf = Vec::with_capacity(entry.size() as usize);
        if entry.read_to_end(&mut buf).is_err() {
            continue;
        }
        if let Some(strings) = class_strings(&buf) {
            let found = scan_class(&format!("{}!{}", rel, name), &strings);
            match library {
                Some(p) => out.extend(found.into_iter().map(|f| Finding {
                    risk: Risk::Info,
                    detail: format!("{} (inside a bundled library, {})", f.detail, p.trim_end_matches('/')),
                    ..f
                })),
                None => out.extend(found),
            }
        }
    }
    Ok(out)
}

/// The finding for a jar the scan could not read: Low, so the mod is not called clean.
fn jar_unread_finding(rel: &str, why: &JarUnread) -> Finding {
    let detail = match why {
        JarUnread::Unreadable(e) => format!("could not read this jar, so it was not checked ({})", e),
        JarUnread::TooBig(size) => format!("could not read this jar, so it was not checked ({} MB, more than the scan reads)", size / (1024 * 1024)),
    };
    Finding { rule: "java_unreadable".to_string(), risk: Risk::Low, file: rel.to_string(), line: None, detail }
}

// ---------------------------------------------------------------- a mod

pub(crate) fn fingerprint(root: &Path) -> (String, u32) {
    let mut files = 0u32;
    let mut bytes = 0u64;
    let mut newest = 0u64;
    for e in walkdir::WalkDir::new(root).into_iter().flatten().filter(|e| e.file_type().is_file()) {
        files += 1;
        if let Ok(m) = e.metadata() {
            bytes += m.len();
            if let Ok(t) = m.modified().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).map_err(|e| std::io::Error::other(e))) {
                newest = newest.max(t.as_secs());
            }
        }
    }
    (format!("{}-{}-{}", files, bytes, newest), files)
}

fn risk_of(findings: &[Finding]) -> Risk {
    findings.iter().map(|f| f.risk).max().unwrap_or(Risk::Info)
}

/// Top-level folders of a mod in development that hold the author's tooling, not the mod.
const DEV_TOOLING_DIRS: &[&str] = &["dev", "tools", "build", "node_modules"];

fn is_link(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_symlink() || is_reparse_point(&m))
}

#[cfg(windows)]
fn is_reparse_point(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
fn is_reparse_point(_meta: &std::fs::Metadata) -> bool {
    false
}

/// A mod in development: its folder is a link (junction or symlink) to a folder outside the
/// Workshop, usually the author's repository.
pub(crate) fn is_dev_link(root: &Path) -> bool {
    is_link(root)
        && std::fs::canonicalize(root)
            .map(|t| !t.to_string_lossy().replace('\\', "/").to_ascii_lowercase().contains("/steamapps/workshop/"))
            .unwrap_or(false)
}

/// Whether the walk goes into this entry: never a hidden folder (`.git`, `.claude`, `.vscode`),
/// which neither the game nor a Workshop download carries; and in a mod in development, not
/// its top-level tooling folders either.
fn scanned_entry(e: &walkdir::DirEntry, dev_link: bool) -> bool {
    if e.depth() == 0 {
        return true;
    }
    let name = e.file_name().to_string_lossy();
    if e.file_type().is_dir() && name.starts_with('.') {
        return false;
    }
    !(dev_link && e.depth() == 1 && e.file_type().is_dir() && DEV_TOOLING_DIRS.iter().any(|d| d.eq_ignore_ascii_case(&name)))
}

/// Scans the files under `root` the game reads or a player downloads, now (no cache). `game`:
/// the installed build (major*1000+minor), whose layers are the only Lua the game runs.
pub fn scan_tree(mod_id: &str, root: &Path, game: Option<u32>) -> ModScan {
    let mut findings = Vec::new();
    // The game runs Lua only from the build's layers (`common/` and one version folder, or the
    // root on Build 41): the same file in `42.13/` and `42.20/` is read once, the other never.
    let lua_dirs: Vec<String> = crate::load_order::mod_info::media_layers_for_build(root, game)
        .iter()
        .map(|l| l.join("media").join("lua").strip_prefix(root).unwrap_or(l).to_string_lossy().replace('\\', "/").to_lowercase())
        .collect();
    let (fp, _) = fingerprint(root);
    let dev_link = is_dev_link(root);
    let mut files = 0u32;
    let walk = walkdir::WalkDir::new(root).into_iter().filter_entry(|e| scanned_entry(e, dev_link));
    for e in walk.flatten().filter(|e| e.file_type().is_file()) {
        files += 1;
        let path = e.path();
        let rel = path.strip_prefix(root).unwrap_or(path).to_string_lossy().replace('\\', "/");
        let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let ext = path.extension().map(|x| x.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        let size = e.metadata().map(|m| m.len()).unwrap_or(0);
        // Not on Lua: "inject" is everyday modding talk there (a mod hooking a game function), and a
        // Lua file is read for what it calls anyway.
        if CODE_EXT.contains(&ext.as_str()) && ext != "lua" {
            if let Some(token) = name_has_token(&name) {
                findings.push(Finding { rule: "suspect_name".to_string(), risk: Risk::Medium, file: rel.clone(), line: None, detail: token.to_string() });
            }
        }
        if BINARY_EXT.contains(&ext.as_str()) {
            let known = KNOWN_NATIVE.iter().find(|(n, _)| n.eq_ignore_ascii_case(&name)).map(|(_, what)| *what);
            findings.push(Finding {
                rule: if known.is_some() { "known_native".to_string() } else { "executable".to_string() },
                risk: if known.is_some() { Risk::Info } else { Risk::High },
                file: rel.clone(),
                line: None,
                detail: known.map(str::to_string).unwrap_or_else(|| format!(".{}", ext)),
            });
            continue;
        }
        if SCRIPT_EXT.contains(&ext.as_str()) {
            findings.push(Finding { rule: "script".to_string(), risk: Risk::Medium, file: rel.clone(), line: None, detail: format!(".{}", ext) });
            continue;
        }
        if ext == "jar" {
            let read = if size > MAX_JAR_BYTES {
                Err(JarUnread::TooBig(size))
            } else {
                std::fs::read(path).map_err(|e| JarUnread::Unreadable(e.to_string())).and_then(|bytes| scan_jar(mod_id, &rel, &bytes))
            };
            match read {
                Ok(found) => {
                    if found.is_empty() {
                        findings.push(Finding { rule: "java_code".to_string(), risk: Risk::Info, file: rel.clone(), line: None, detail: "Java code, nothing flagged".to_string() });
                    }
                    findings.extend(found);
                }
                Err(why) => findings.push(jar_unread_finding(&rel, &why)),
            }
            continue;
        }
        if ext == "class" && size <= 4 * 1024 * 1024 {
            if let Ok(bytes) = std::fs::read(path) {
                if let Some(strings) = class_strings(&bytes) {
                    findings.extend(scan_class(&rel, &strings));
                }
            }
            continue;
        }
        // The game runs Lua from a `media/lua` folder only: an author's tools beside it
        // (`source/tools/keys/sim.lua` with its `dofile`) never run in the game.
        let lower = rel.to_lowercase();
        let under_media_lua = format!("/{}", lower).contains("/media/lua/");
        let in_layer = lua_dirs.is_empty() || lua_dirs.iter().any(|d| lower.starts_with(&format!("{}/", d)));
        if ext == "lua" && size <= MAX_TEXT_BYTES && under_media_lua && in_layer {
            // Read as bytes: one Latin-1 comment must not hide the file (the game's Kahlua runs it).
            if let Ok(text) = crate::sandbox::read_log_text(path) {
                findings.extend(scan_lua(&rel, &text));
            }
        }
    }
    findings.sort_by(|a, b| b.risk.cmp(&a.risk).then(a.file.cmp(&b.file)).then(a.line.cmp(&b.line)));
    ModScan {
        mod_id: mod_id.to_string(),
        risk: risk_of(&findings),
        clean: findings.iter().all(|f| f.risk == Risk::Info),
        findings,
        files_scanned: files,
        fingerprint: fp,
        engine: engine_for(game),
        scanned_at: std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0),
    }
}

/// A mod id as a file name.
pub(crate) fn safe_name(mod_id: &str) -> String {
    mod_id.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect()
}

fn cache_file(user_zomboid_dir: &Path, mod_id: &str) -> PathBuf {
    let safe = safe_name(mod_id);
    user_zomboid_dir.join("PZModStudio_Cache").join("security").join(format!("{}.json", safe))
}

/// The mod's scan, from the cache when its files and the rules are unchanged.
pub fn scan_mod(user_zomboid_dir: &Path, mod_id: &str, root: &Path, game: Option<u32>) -> ModScan {
    let file = cache_file(user_zomboid_dir, mod_id);
    let (fp, _) = fingerprint(root);
    if let Some(kept) = std::fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str::<ModScan>(&t).ok()) {
        if kept.fingerprint == fp && kept.engine == engine_for(game) {
            return kept;
        }
    }
    let scan = scan_tree(mod_id, root, game);
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(text) = serde_json::to_string(&scan) {
        let _ = std::fs::write(&file, text);
    }
    scan
}

/// The Studio's own mods: the bridge, the agent, the Link, the profiler, the packages.
pub fn is_studio_mod(id: &str) -> bool {
    id.starts_with("Z_PZModStudio_") || id.starts_with("PZModStudio_") || id == "Z_ClaudeAgent" || id == "Z_StudioLink"
}

/// The scans of these mods (ids or list entries), the Studio's own mods left out.
pub fn scan_mods(user_zomboid_dir: &Path, catalog: &crate::catalog::ModCatalog, ids: &[String]) -> Vec<ModScan> {
    let mut seen = BTreeSet::new();
    ids.iter()
        .filter_map(|e| catalog.resolve(e.trim()))
        .filter(|m| !is_studio_mod(&m.id) && seen.insert(m.id.clone()))
        .map(|m| scan_mod(user_zomboid_dir, &m.id, Path::new(&m.root_dir), catalog.game_version_int()))
        .collect()
}

/// What a Java rule means, for a sentence: "run programs", "reach the internet".
pub fn capability(rule: &str) -> &'static str {
    match rule {
        "java_exec" => "run programs",
        "java_shell" => "run shell commands",
        "java_network" => "reach the internet",
        "java_classloader" => "load code at run time",
        "java_credentials" => "read Steam or browser credential files",
        "java_webhook" => "post to a Discord webhook",
        "java_input" => "control the mouse and keyboard",
        "java_user_files" => "read your user folders",
        "java_unsafe" => "use unsafe memory access",
        "java_file_write" => "write files",
        "lua_os_execute" | "lua_io_popen" => "run programs",
        "lua_loadlib" => "load native libraries",
        "lua_loadstring" | "lua_loadfile" | "lua_dofile" => "run code built at run time",
        "lua_remote_require" => "fetch code from the internet",
        "lua_socket" | "lua_http" | "lua_url" => "reach the internet",
        "lua_path_escape" => "read or write files outside the mod",
        "lua_obfuscated" => "hide what its code says",
        _ => "something unusual",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lua_rules_find_calls_but_not_comments_or_words_that_contain_them() {
        let text = "local x = os.execute(\"calc\")\n-- loadstring(\"x\") in a comment\nlocal y = myloadstring(1)\nlocal z = loadstring(s)\nrequire(\"https://x.y/z.lua\")\ngetFileWriter(\"../../x.txt\", true, false)";
        let f = scan_lua("a.lua", text);
        let rules: Vec<(&str, Option<u32>)> = f.iter().map(|x| (x.rule.as_str(), x.line)).collect();
        assert!(rules.contains(&("lua_os_execute", Some(1))));
        assert!(rules.contains(&("lua_loadstring", Some(4))), "{:?}", rules);
        assert!(!rules.contains(&("lua_loadstring", Some(2))) && !rules.contains(&("lua_loadstring", Some(3))));
        assert!(rules.contains(&("lua_remote_require", Some(5))));
        assert!(rules.contains(&("lua_path_escape", Some(6))));
        assert!(scan_lua("b.lua", "local t = getText(\"IGUI_x\")\nprint(os.time())").is_empty());
        // Lua's `..` is concatenation: a name built from pieces is not a path that escapes
        assert!(scan_lua("c.lua", "local f = getFileWriter(name .. \".json\", true, false)\nlocal g = getModFileReader(\"MyMod\", \"data/\" .. id, true)").is_empty());
        assert!(!scan_lua("d.lua", "getFileWriter(\"C:\\\\Users\\\\x.txt\", true, false)").is_empty());
        // A mod's own function of the same name, a block comment and a string run nothing.
        let own = "function M.loadstring(s) return s end\nlocal r = self:dofile(p)\n--[[\nloadstring(x)\n]]\nlocal help = \"call dofile(path) to load\"\nlocal c = string.char(65)\n";
        assert!(scan_lua("e.lua", own).is_empty(), "{:?}", scan_lua("e.lua", own));
        let real = format!("{}local f = loadstring(c)\n", own);
        let rules: Vec<(String, Option<u32>)> = scan_lua("f.lua", &real).into_iter().map(|x| (x.rule, x.line)).collect();
        assert!(rules.contains(&("lua_loadstring".to_string(), Some(8))) && rules.iter().any(|(r, _)| r == "lua_obfuscated"), "{:?}", rules);
    }

    /// A class file by hand: magic, version, a pool of UTF8 strings.
    fn class_with(strings: &[&str]) -> Vec<u8> {
        let mut b = vec![0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 61];
        b.extend(((strings.len() + 1) as u16).to_be_bytes());
        for s in strings {
            b.push(1);
            b.extend((s.len() as u16).to_be_bytes());
            b.extend(s.as_bytes());
        }
        b
    }

    #[test]
    fn a_class_that_runs_programs_or_reads_steam_files_is_flagged_and_a_plain_one_is_not() {
        let strings = class_strings(&class_with(&["java/lang/Runtime", "exec", "loginusers.vdf", "zombie/Foo"])).expect("a class");
        let f = scan_class("Foo.class", &strings);
        let rules: Vec<&str> = f.iter().map(|x| x.rule.as_str()).collect();
        assert!(rules.contains(&"java_exec") && rules.contains(&"java_credentials"), "{:?}", rules);
        let plain = class_strings(&class_with(&["java/lang/Runtime", "availableProcessors", "zombie/Bar"])).unwrap();
        assert!(scan_class("Bar.class", &plain).is_empty(), "Runtime without exec is memory and cores");
        assert!(class_strings(b"not a class").is_none());
        assert!(is_library_class("net/bytebuddy/agent/Foo.class") && !is_library_class("me/author/Foo.class"));
    }

    /// The game's own items (`CookiesChocolate`, `ScoutCookies`) are not a browser's cookie file.
    #[test]
    fn credential_files_only_as_file_names_or_paths() {
        let rules = |names: &[&str]| scan_class("X.class", &names.iter().map(|s| s.to_string()).collect::<Vec<_>>()).into_iter().map(|f| f.rule).collect::<Vec<_>>();
        assert!(rules(&["Base.CookiesChocolate", "ScoutCookies", "CookiesOatmeal", "classfn"]).is_empty());
        assert_eq!(rules(&["\\Google\\Chrome\\User Data\\Default\\Network\\Cookies"]), vec!["java_credentials"]);
        assert_eq!(rules(&["Cookies"]), vec!["java_credentials"]);
        assert_eq!(rules(&["ssfn*"]), vec!["java_credentials"]);
        assert_eq!(rules(&["C:/Steam/ssfn1234567"]), vec!["java_credentials"]);
    }

    #[test]
    fn a_tree_is_scanned_and_the_worst_finding_sets_the_risk() {
        let dir = std::env::temp_dir().join(format!("pzms_security_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let lua = dir.join("42").join("media").join("lua").join("client");
        std::fs::create_dir_all(&lua).unwrap();
        std::fs::write(lua.join("ok.lua"), "print('hi')").unwrap();
        std::fs::write(lua.join("dyn.lua"), "local f = loadstring(data)").unwrap();
        std::fs::write(dir.join("zbNative.dll"), b"x").unwrap();
        std::fs::write(dir.join("helper.exe"), b"x").unwrap();
        std::fs::write(dir.join("build.ps1"), b"x").unwrap();
        std::fs::write(dir.join("Hat_Miner.xml"), b"x").unwrap();
        std::fs::write(lua.join("VPWindshield_Inject.lua"), "print(1)").unwrap();
        // An author's tool beside the mod, which the game never runs (measured 2026-11-18: a
        // mod's whole security_lua card was `source/tools/keys/sim.lua`'s dofile).
        let tools = dir.join("source").join("tools");
        std::fs::create_dir_all(&tools).unwrap();
        std::fs::write(tools.join("sim.lua"), "dofile(\"x.lua\")").unwrap();
        let scan = scan_tree("Test", &dir, None);
        assert_eq!(scan.risk, Risk::High);
        assert!(!scan.clean);
        let rules: Vec<&str> = scan.findings.iter().map(|f| f.rule.as_str()).collect();
        assert!(rules.contains(&"executable") && rules.contains(&"known_native") && rules.contains(&"lua_loadstring") && rules.contains(&"script"));
        assert!(!rules.contains(&"suspect_name"), "a miner's hat is not a miner: names count on code files only");
        assert!(!rules.contains(&"lua_dofile"), "Lua outside media/lua never runs in the game");
        assert_eq!(scan.files_scanned, 8);
        assert!(is_studio_mod("Z_ClaudeAgent") && !is_studio_mod("ZombieBuddy"));
        // the cache answers the second time
        let z = dir.join("z");
        std::fs::create_dir_all(&z).unwrap();
        let first = scan_mod(&z, "Test", &dir, None);
        let again = scan_mod(&z, "Test", &dir, None);
        assert_eq!(first.scanned_at, again.scanned_at);
        let _ = std::fs::remove_dir_all(&dir);
    }

    fn scripts_of(scan: &ModScan) -> Vec<String> {
        scan.findings.iter().filter(|f| f.rule == "script" || f.rule == "executable").map(|f| f.file.clone()).collect()
    }

    #[test]
    fn hidden_folders_are_not_scanned_but_a_script_the_game_folder_ships_is() {
        let dir = std::env::temp_dir().join(format!("pzms_security_hidden_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let put = |rel: &str, body: &str| {
            let p = dir.join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, body).unwrap();
        };
        put(".claude/worktrees/x/dev/a.sh", "rm -rf /");
        put(".git/hooks/pre-commit.sh", "x");
        put(".vscode/run.exe", "x");
        put("42/media/lua/client/a.lua", "print('hi')");
        let scan = scan_tree("Hidden", &dir, None);
        assert!(scripts_of(&scan).is_empty(), "{:?}", scan.findings);
        assert_eq!(scan.files_scanned, 1);
        put("42/media/run.bat", "x");
        // a plain folder (a Workshop download) keeps its dev/ and tools/: they are what a player gets
        put("dev/b.sh", "x");
        let scan = scan_tree("Hidden", &dir, None);
        let mut s = scripts_of(&scan);
        s.sort();
        assert_eq!(s, vec!["42/media/run.bat".to_string(), "dev/b.sh".to_string()]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(windows)]
    #[test]
    fn a_mod_linked_in_from_a_repository_leaves_its_tooling_folders_out() {
        let base = std::env::temp_dir().join(format!("pzms_security_link_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let repo = base.join("repo");
        for (rel, body) in [("dev/mp/watch.sh", "x"), ("tools/x.ps1", "x"), ("42/media/lua/client/a.lua", "print(1)"), ("42/media/run.bat", "x"), ("helper.exe", "x")] {
            let p = repo.join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, body).unwrap();
        }
        let mods = base.join("mods");
        std::fs::create_dir_all(&mods).unwrap();
        let link = mods.join("Linked");
        let ok = std::process::Command::new("cmd").args(["/C", "mklink", "/J"]).arg(&link).arg(&repo).output().map(|o| o.status.success()).unwrap_or(false);
        assert!(ok, "mklink /J failed");
        assert!(is_dev_link(&link) && !is_dev_link(&repo));
        let mut s = scripts_of(&scan_tree("Linked", &link, None));
        s.sort();
        assert_eq!(s, vec!["42/media/run.bat".to_string(), "helper.exe".to_string()]);
        let _ = std::fs::remove_dir(&link);
        let _ = std::fs::remove_dir_all(&base);
    }

    /// A jar by hand: `(path, bytes)` entries.
    fn jar_with(entries: &[(&str, Vec<u8>)]) -> Vec<u8> {
        let mut out = std::io::Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut out);
            let opts = zip::write::SimpleFileOptions::default();
            for (name, bytes) in entries {
                zip.start_file(*name, opts).unwrap();
                std::io::Write::write_all(&mut zip, bytes).unwrap();
            }
            zip.finish().unwrap();
        }
        out.into_inner()
    }

    /// One Latin-1 comment ("-- Tamaño", as in a real Workshop mod) must not hide the file.
    #[test]
    fn lua_that_is_not_utf8_is_still_read() {
        let dir = std::env::temp_dir().join(format!("pzms_security_latin1_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let lua = dir.join("media").join("lua").join("server");
        std::fs::create_dir_all(&lua).unwrap();
        let mut body = b"-- Tama".to_vec();
        body.push(0xF1);
        body.extend_from_slice(b"o del territorio
os.execute(\"calc\")
");
        assert!(String::from_utf8(body.clone()).is_err());
        std::fs::write(lua.join("IS_Claim.lua"), &body).unwrap();
        let scan = scan_tree("Latin1", &dir, None);
        assert!(!scan.clean);
        assert!(scan.findings.iter().any(|f| f.rule == "lua_os_execute" && f.line == Some(2)), "{:?}", scan.findings);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_class_named_with_dots_counts() {
        let strings: Vec<String> = ["forName", "java.lang.ProcessBuilder", "me/author/Run"].iter().map(|s| s.to_string()).collect();
        assert!(scan_class("Run.class", &strings).iter().any(|f| f.rule == "java_exec" && f.risk == Risk::High));
        let strings: Vec<String> = ["java.lang.Runtime", "exec"].iter().map(|s| s.to_string()).collect();
        assert!(scan_class("R.class", &strings).iter().any(|f| f.rule == "java_exec"));
        let strings: Vec<String> = ["java.awt.Robot"].iter().map(|s| s.to_string()).collect();
        assert_eq!(scan_class("X.class", &strings).into_iter().map(|f| f.rule).collect::<Vec<_>>(), vec!["java_input"]);
    }

    #[test]
    fn a_class_in_a_library_package_is_read_and_said_at_info() {
        let run = class_with(&["java/lang/ProcessBuilder", "discord.com/api/webhooks/1/x"]);
        let jar = jar_with(&[("org/apache/x/Run.class", run.clone()), ("me/author/Mod.class", class_with(&["zombie/Foo"]))]);
        let f = scan_jar("M", "m.jar", &jar).expect("a jar");
        assert!(!f.is_empty(), "a library-looking package is not a free pass");
        assert!(f.iter().all(|x| x.risk == Risk::Info && x.detail.contains("inside a bundled library") && x.file == "m.jar!org/apache/x/Run.class"), "{:?}", f);
        assert!(f.iter().any(|x| x.rule == "java_exec"));
        // The jar's Maven data names the library: left out as before.
        let named = jar_with(&[("META-INF/maven/com.google.code.gson/gson/pom.properties", b"x".to_vec()), ("com/google/gson/Run.class", run.clone())]);
        assert!(scan_jar("M", "m.jar", &named).unwrap().is_empty());
        // ...but not a class put beside it under another name.
        let beside = jar_with(&[("META-INF/maven/com.google.code.gson/gson/pom.properties", b"x".to_vec()), ("com/google/evil/Run.class", run.clone())]);
        assert!(scan_jar("M", "m.jar", &beside).unwrap().iter().any(|x| x.rule == "java_exec" && x.risk == Risk::Info));
        // The mod's own class is said at its risk.
        let own = jar_with(&[("me/author/Run.class", run)]);
        assert!(scan_jar("M", "m.jar", &own).unwrap().iter().any(|x| x.rule == "java_exec" && x.risk == Risk::High));
    }

    #[test]
    fn a_jar_that_cannot_be_read_is_not_called_clean() {
        assert!(matches!(scan_jar("M", "m.jar", b"not a zip"), Err(JarUnread::Unreadable(_))));
        let dir = std::env::temp_dir().join(format!("pzms_security_badjar_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("Broken.jar"), b"PK not really").unwrap();
        let scan = scan_tree("BadJar", &dir, None);
        assert!(!scan.clean, "{:?}", scan.findings);
        assert_eq!(scan.risk, Risk::Low);
        let rules: Vec<&str> = scan.findings.iter().map(|f| f.rule.as_str()).collect();
        assert_eq!(rules, vec!["java_unreadable"]);
        assert!(scan.findings[0].detail.contains("not checked"));
        let big = jar_unread_finding("big.jar", &JarUnread::TooBig(80 * 1024 * 1024));
        assert!(big.detail.contains("80 MB") && big.risk == Risk::Low);
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A real mod folder on this PC, read-only (`--ignored`):
    /// `PZMS_MOD_DIR=<a mod's folder> cargo test --lib -- --ignored real_mod_folder --nocapture`; skipped when not set.
    #[test]
    #[ignore]
    fn real_mod_folder() {
        let Ok(dir) = std::env::var("PZMS_MOD_DIR") else { return };
        let root = Path::new(&dir);
        let id = root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        let scan = scan_tree(&id, root, None);
        let s = scripts_of(&scan);
        println!("dev_link={} files_scanned={} scripts/executables={} {:?}", is_dev_link(root), scan.files_scanned, s.len(), s);
        for f in &scan.findings {
            println!("{:?} {} {} {:?} {}", f.risk, f.rule, f.file, f.line, f.detail);
        }
    }
}
