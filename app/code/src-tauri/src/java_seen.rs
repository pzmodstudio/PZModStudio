//! What the player's own sessions showed of the game links a Java mod lacks (`java_links`).
//!
//! `java_links` reads a mod's jar and names what it uses of the game that the installed build no
//! longer has. Whether that ever goes wrong is in the game's log: ZombieBuddy writes each jar it
//! puts on the classpath (`[ZB] added to classpath: ...\mods\<folder>\...jar`), a fix mod writes
//! the classes it rewrites while they load (`[VPGetObjectsFix] patched pvads.Rest`), and code that
//! runs into a missing member throws `NoSuchMethodError` / `NoClassDefFoundError` /
//! `NoSuchFieldError` (or `AbstractMethodError`, `IncompatibleClassChangeError`). Per session and
//! per Java mod that loaded, each missing thing is then:
//!
//! - `failed`: a linkage error names its class (and member), and the stack under it is the mod's or
//!   names no other Java mod's classes;
//! - `fixed`: another mod logged `patched <class>` for every class of the mod that uses it, and
//!   nothing failed;
//! - otherwise the mod's Java loaded and nothing failed (weak: that code may not have run).
//!
//! Sessions are kept with the brain's (`PZModStudio_Learned.json`, `java_sessions`), read from the
//! same session logs in `Zomboid/Logs` by the same background reader, with the version of each
//! mod that ran: an update of the mod starts its count again. The session running or just ended
//! (`console.txt`) is read when Diagnostics runs, once per version of the file.

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::path::Path;

/// Sessions of one version with its Java loaded and no failure that make the finding "nothing to
/// do" instead of "worth doing".
pub const CLEAN_ENOUGH: u32 = 5;
/// Sessions kept (only those with a Java mod in them).
const SESSIONS_KEPT: usize = 400;
/// Distinct linkage errors kept per session, and per mod (the package of the stack's first frame
/// outside the JDK and the game): a mod throwing the same error on every call is kept once, and
/// one throwing many cannot crowd the others out.
const FAILURES_KEPT: usize = 600;
const FAILURES_PER_MOD: usize = 20;
const FRAMES_KEPT: usize = 24;

const LINK_ERRORS: [&str; 5] = ["NoSuchMethodError", "NoClassDefFoundError", "NoSuchFieldError", "AbstractMethodError", "IncompatibleClassChangeError"];

/// A class another mod's Java rewrote while it loaded.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Patched {
    /// `pvads.Rest`
    pub class: String,
    /// The log tag that said it (`VPGetObjectsFix`).
    pub tag: String,
    /// The mod folder whose jar ZombieBuddy loaded last before that tag first spoke: whose fix it is.
    #[serde(default)]
    pub by_folder: String,
}

/// A linkage error the game logged, with the stack frames under it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Failure {
    pub line: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub frames: Vec<String>,
}

/// What one log says of the Java mods, before it is matched with the mods on disk.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct JavaLog {
    /// The session's start, as the game writes it on its first lines (`07-12-2026 23:52:01`): the
    /// same in `console.txt` and in its copy in `Logs`.
    pub id: String,
    pub started: u64,
    pub build: String,
    /// The mod folders whose jars were put on the classpath, lower case.
    pub folders: Vec<String>,
    pub patched: Vec<Patched>,
    pub failures: Vec<Failure>,
    /// The session got into a save (`game loading took`) or the server started.
    pub in_game: bool,
}

/// One session kept: the Java mods that loaded (id, version) and what the log said.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct JavaSession {
    pub id: String,
    pub started: u64,
    pub build: String,
    pub mods: Vec<(String, String)>,
    #[serde(default)]
    pub patched: Vec<Patched>,
    #[serde(default)]
    pub failures: Vec<Failure>,
    /// Got into a save (or the server started); None for a session kept before this was read.
    #[serde(default)]
    pub in_game: Option<bool>,
}

/// What the sessions showed for one mod (its installed version, the installed build).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "outcome", rename_all = "snake_case")]
pub enum Seen {
    /// A missing thing failed in `sessions` of the `on` sessions; the last one's date and error;
    /// `quiet`: sessions that got into a save since then without it failing.
    Failed {
        sessions: u32,
        on: u32,
        when: String,
        error: String,
        #[serde(default)]
        quiet: u32,
    },
    /// Every missing thing was patched by another mod in the latest session (by these mods).
    Fixed { fixers: Vec<String>, when: String, sessions: u32 },
    /// Its Java loaded in this many sessions that got into a save and nothing failed.
    Clean { sessions: u32 },
}

// ------------------------------------------------------------------ reading a log

/// A log line without the game's prefix (`[time] LOG  : General      f:0> `) and the `.` the
/// archived copy adds at the end.
fn content(line: &str) -> &str {
    let rest = line.split_once("> ").map(|(_, r)| r).unwrap_or(line);
    let rest = rest.trim_end();
    rest.strip_suffix('.').unwrap_or(rest)
}

/// `07-12-2026 23:52:01` (the game's first lines) -> the time.
fn start_line(c: &str) -> Option<u64> {
    let t = chrono::NaiveDateTime::parse_from_str(c.trim(), "%d-%m-%Y %H:%M:%S").ok()?;
    Some(t.and_local_timezone(chrono::Local).earliest()?.timestamp().max(0) as u64)
}

fn is_class_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_' || c == '$' || c == '.'
}

/// `[Tag] patched some.Class` -> (tag, class).
fn patched_line(c: &str) -> Option<(String, String)> {
    let (head, rest) = c.split_once("] patched ")?;
    let tag = head.rsplit('[').next()?.trim();
    let class: String = rest.chars().take_while(|&ch| is_class_char(ch)).collect();
    let class = class.trim_end_matches('.').to_string();
    let ok = !tag.is_empty() && class.contains('.') && class.starts_with(|ch: char| ch.is_ascii_alphabetic());
    ok.then(|| (tag.to_string(), class))
}

/// The folder (`\mods\<folder>\`) of a jar path, lower case.
fn jar_folder(path: &str) -> Option<String> {
    let p = path.to_ascii_lowercase().replace('/', "\\");
    let at = p.rfind("\\mods\\")?;
    let rest = &p[at + 6..];
    rest.split('\\').next().filter(|f| !f.is_empty()).map(str::to_string)
}

/// Whose a failure is, to cap them per mod: the package of its first frame that is not the JDK's
/// or the game's, else of the class its line names.
fn owner_of(f: &Failure) -> String {
    let outside = |fr: &&String| !["java.", "jdk.", "sun.", "zombie.", "se.krka."].iter().any(|p| fr.starts_with(p));
    if let Some(fr) = f.frames.iter().find(outside) {
        let class = fr.split('(').next().unwrap_or(fr);
        let class = class.rsplit_once('.').map(|(c, _)| c).unwrap_or(class);
        return package(class);
    }
    // A mod that caught it and logged it under its tag (`[TrueWeathers][error] ...`).
    if let Some(tag) = f.line.strip_prefix('[').and_then(|r| r.split(']').next()).filter(|t| !t.is_empty() && !t.contains(' ')) {
        return format!("[{}]", tag);
    }
    let after = f.line.rsplit("Error: ").next().unwrap_or(&f.line).replace('/', ".");
    let class: String = after.trim_start_matches(['\'', ' ']).trim_start_matches("Class ").chars().take_while(|&ch| is_class_char(ch)).collect();
    package(&class)
}

fn cap_per_mod(failures: &mut Vec<Failure>) {
    let mut count: HashMap<String, usize> = HashMap::new();
    failures.retain(|f| {
        let n = count.entry(owner_of(f)).or_insert(0);
        *n += 1;
        *n <= FAILURES_PER_MOD
    });
}

/// Reads what one session's log says of the Java mods.
pub fn read_log(text: &str) -> JavaLog {
    let mut out = JavaLog::default();
    let mut last_folder = String::new();
    let mut tags: HashMap<String, String> = HashMap::new();
    let mut open: Option<usize> = None; // the failure whose stack frames follow
    let mut seen_lines: std::collections::HashSet<String> = std::collections::HashSet::new();
    for (n, line) in text.lines().enumerate() {
        let c = content(line);
        if out.id.is_empty() && n < 60 {
            if let Some(t) = start_line(c) {
                out.id = c.trim().to_string();
                out.started = t;
            }
        }
        if out.build.is_empty() {
            if let Some(b) = crate::rules::learned::build_of(line) {
                out.build = b;
            }
        }
        if let Some(path) = c.strip_prefix("[ZB] added to classpath: ") {
            if let Some(f) = jar_folder(path) {
                if !out.folders.contains(&f) {
                    out.folders.push(f.clone());
                }
                last_folder = f;
            }
        }
        if let Some(at) = open {
            let frame = c.trim_start();
            if let Some(f) = frame.strip_prefix("at ") {
                if out.failures[at].frames.len() < FRAMES_KEPT {
                    out.failures[at].frames.push(f.to_string());
                }
                continue;
            }
            if frame.starts_with("...") || frame.starts_with("Caused by") {
                continue;
            }
            open = None;
        }
        if c.contains("game loading took ") || c.contains("SERVER STARTED") {
            out.in_game = true;
        }
        if let Some((tag, class)) = patched_line(c) {
            let by = tags.entry(tag.clone()).or_insert_with(|| last_folder.clone()).clone();
            if !out.patched.iter().any(|p| p.class == class && p.tag == tag) {
                out.patched.push(Patched { class, tag, by_folder: by });
            }
            continue;
        }
        if LINK_ERRORS.iter().any(|e| c.contains(e)) {
            let line: String = c.trim().chars().take(400).collect();
            if seen_lines.insert(line.clone()) && out.failures.len() < FAILURES_KEPT {
                out.failures.push(Failure { line, frames: Vec::new() });
                open = Some(out.failures.len() - 1);
            }
        }
    }
    cap_per_mod(&mut out.failures);
    if out.id.is_empty() {
        // An archived log without the date line: its first time stamp.
        if let Some((t, line)) = text.lines().take(60).find_map(|l| crate::rules::learned::line_time(l).map(|t| (t, l))) {
            out.started = t;
            out.id = line.split(']').next().unwrap_or_default().trim_start_matches('[').to_string();
        }
    }
    out
}

/// The session as kept: the Java mods that loaded, as `mod_of` names them (id and the version
/// that ran, `UNKNOWN` when its files changed since the session began). None when no Java mod of
/// those installed loaded.
pub fn session_of(log: &JavaLog, mod_of: &dyn Fn(&str) -> Vec<(String, String)>) -> Option<JavaSession> {
    if log.id.is_empty() {
        return None;
    }
    let mut mods: Vec<(String, String)> = Vec::new();
    for f in &log.folders {
        for m in mod_of(f) {
            if !mods.contains(&m) {
                mods.push(m);
            }
        }
    }
    if mods.is_empty() {
        return None;
    }
    Some(JavaSession { id: log.id.clone(), started: log.started, build: log.build.clone(), mods, patched: log.patched.clone(), failures: log.failures.clone(), in_game: Some(log.in_game) })
}

/// Puts a session in (the same id replaces), keeping the newest [`SESSIONS_KEPT`].
pub fn keep(sessions: &mut Vec<JavaSession>, s: JavaSession) {
    sessions.retain(|k| k.id != s.id);
    sessions.push(s);
    sessions.sort_by_key(|k| k.started);
    if sessions.len() > SESSIONS_KEPT {
        let drop = sessions.len() - SESSIONS_KEPT;
        sessions.drain(..drop);
    }
}

// ------------------------------------------------------------------ judging

/// `hay` names `needle` as a whole (not `PZArrayList` inside `PZArrayListX`).
pub(crate) fn names(hay: &str, needle: &str) -> bool {
    if needle.is_empty() {
        return false;
    }
    let mut from = 0;
    while let Some(at) = hay[from..].find(needle) {
        let end = from + at + needle.len();
        let before_ok = from + at == 0 || !hay[..from + at].ends_with(|c: char| c.is_ascii_alphanumeric() || c == '_' || c == '$');
        let after_ok = !hay[end..].starts_with(|c: char| c.is_ascii_alphanumeric() || c == '_' || c == '$');
        if before_ok && after_ok {
            return true;
        }
        from = end;
    }
    false
}

/// The package of a class (`pvads.Rest` -> `pvads.`).
fn package(class: &str) -> String {
    match class.rfind('.') {
        Some(at) => class[..=at].to_string(),
        None => class.to_string(),
    }
}

/// Whether a failure is about this missing thing, thrown in this mod's code: the error names its
/// class (and member), and the stack under it names the mod's packages, or no other Java mod's.
fn failure_is(f: &Failure, b: &crate::java_links::Broken, mine: &[String], others: &[String]) -> bool {
    let line = f.line.replace('/', ".");
    let what = if b.member.is_empty() || b.kind == "class" { b.class.clone() } else { format!("{}.{}", b.class, b.member) };
    // A field as the JDK says it: `Class a.B does not have member field 'int name'`.
    let field_said = b.kind == "field"
        && line.split("Class ").skip(1).any(|r| {
            r.strip_prefix(b.class.as_str()).and_then(|r| r.strip_prefix(" does not have member field '")).and_then(|r| r.split('\'').next()).is_some_and(|d| d == b.member || d.ends_with(&format!(" {}", b.member)))
        });
    if !field_said && !names(&line, &what) {
        return false;
    }
    let frames: Vec<String> = f.frames.iter().map(|x| x.replace('/', ".")).collect();
    let in_mine = |fr: &String| mine.iter().any(|p| fr.contains(p.as_str()));
    if frames.iter().any(in_mine) {
        return true;
    }
    !frames.iter().any(|fr| others.iter().any(|p| fr.contains(p.as_str())))
}

fn date(t: u64) -> String {
    chrono::DateTime::from_timestamp(t as i64, 0).map(|d| d.with_timezone(&chrono::Local).format("%Y-%m-%d %H:%M").to_string()).unwrap_or_default()
}

/// What the sessions with this version of the mod (on this build) showed of its missing things.
/// `others`: the packages of the other Java mods with missing things (to tell whose stack it is).
/// `fixer_name`: a mod folder -> the name to say. None when no such session is kept.
pub fn judge(m: &crate::java_links::ModLinks, version: &str, build: &str, sessions: &[JavaSession], others: &[String], fixer_name: &dyn Fn(&str) -> String) -> Option<Seen> {
    let mine: Vec<String> = {
        let mut p: Vec<String> = m.broken.iter().flat_map(|b| b.user_classes()).map(|c| package(&c)).collect();
        p.sort();
        p.dedup();
        p
    };
    let others: Vec<String> = others.iter().filter(|o| !mine.contains(o)).cloned().collect();
    let with: Vec<&JavaSession> = sessions
        .iter()
        .filter(|s| crate::rules::learned::same_build(&s.build, build) || s.build.is_empty())
        .filter(|s| s.mods.iter().any(|(id, v)| *id == m.mod_id && v == version))
        .collect();
    if with.is_empty() {
        return None;
    }
    let mut failed: Vec<(usize, &Failure)> = Vec::new();
    for (at, s) in with.iter().enumerate() {
        if let Some(f) = s.failures.iter().find(|f| m.broken.iter().any(|b| failure_is(f, b, &mine, &others))) {
            failed.push((at, f));
        }
    }
    // Every missing thing, in each session: are all the classes using it patched by another mod?
    let fixers_in = |s: &JavaSession| -> Option<Vec<String>> {
        let mut by: Vec<String> = Vec::new();
        for b in &m.broken {
            for user in b.user_classes() {
                let p = s.patched.iter().find(|p| p.class == user)?;
                let name = if p.by_folder.is_empty() { p.tag.clone() } else { fixer_name(&p.by_folder) };
                if !by.contains(&name) {
                    by.push(name);
                }
            }
        }
        Some(by)
    };
    // Only the sessions after the last failure judge it now: a fix installed since, or enough
    // sessions in a save without it failing, outweigh a failure from before.
    let since = failed.last().map(|(at, _)| at + 1).unwrap_or(0);
    let after = &with[since..];
    let in_game = |s: &&&JavaSession| s.in_game == Some(true);
    if let Some(latest) = after.last() {
        if let Some(fixers) = fixers_in(latest) {
            let sessions = after.iter().filter(|s| fixers_in(s).is_some()).count() as u32;
            return Some(Seen::Fixed { fixers, when: date(latest.started), sessions });
        }
    }
    if let Some((at, f)) = failed.last() {
        let quiet = after.iter().filter(in_game).count() as u32;
        return Some(Seen::Failed { sessions: failed.len() as u32, on: with.len() as u32, when: date(with[*at].started), error: f.line.clone(), quiet });
    }
    Some(Seen::Clean { sessions: after.iter().filter(in_game).count() as u32 })
}

// ------------------------------------------------------------------ the app's side

/// The mod folder a jar path shows (`...\mods\<folder>\...`): the folder of its version or
/// `common` is the one above.
pub fn mod_folder(m: &crate::catalog::CatalogMod) -> String {
    let root = Path::new(&m.root_dir);
    let last = root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    if last == "common" || last.chars().next().is_some_and(|c| c.is_ascii_digit()) {
        root.parent().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().to_string()).unwrap_or_default()
    } else {
        last
    }
}

/// Folder (lower case) -> the installed mods in it, as the brain counts them (id, version as
/// `learned::installed_mods` says it, `UNKNOWN` when its files changed after `started`).
pub fn mods_by_folder(catalog: &crate::catalog::ModCatalog, mods: &BTreeMap<String, crate::rules::learned::ModNow>) -> HashMap<String, Vec<(String, crate::rules::learned::ModNow)>> {
    let mut out: HashMap<String, Vec<(String, crate::rules::learned::ModNow)>> = HashMap::new();
    for m in catalog.mods.iter().filter(|m| m.shadowed_by.is_none()) {
        let Some(now) = mods.get(&m.id) else { continue };
        out.entry(mod_folder(m).to_ascii_lowercase()).or_default().push((m.id.clone(), now.clone()));
    }
    out
}

/// The version that ran in a session that began at `started`.
pub fn version_then(now: &crate::rules::learned::ModNow, started: u64) -> String {
    if now.changed > started {
        crate::rules::learned::UNKNOWN.to_string()
    } else {
        now.version.clone()
    }
}

/// `console.txt` read once per version of the file (it runs to tens of MB).
fn console_log(path: &Path) -> Option<JavaLog> {
    static CACHE: std::sync::Mutex<Option<(u64, std::time::SystemTime, JavaLog)>> = std::sync::Mutex::new(None);
    let md = std::fs::metadata(path).ok()?;
    let (len, modified) = (md.len(), md.modified().ok()?);
    if let Ok(c) = CACHE.lock() {
        if let Some((l, m, log)) = c.as_ref() {
            if *l == len && *m == modified {
                return Some(log.clone());
            }
        }
    }
    let bytes = std::fs::read(path).ok()?;
    let log = read_log(&String::from_utf8_lossy(&bytes));
    if let Ok(mut c) = CACHE.lock() {
        *c = Some((len, modified, log.clone()));
    }
    Some(log)
}

/// What the player's sessions showed for each of these mods (by id): the brain's kept sessions and
/// the one in `console.txt`. Reads only.
pub fn seen_for(zomboid: &Path, catalog: &crate::catalog::ModCatalog, links: &[crate::java_links::ModLinks]) -> HashMap<String, Seen> {
    let mut out = HashMap::new();
    if links.iter().all(|l| l.broken.is_empty()) {
        return out;
    }
    let mut sessions = crate::rules::learned::load(zomboid).java_sessions;
    let installed = crate::rules::learned::installed_mods(catalog);
    if let Some(log) = console_log(&zomboid.join("console.txt")) {
        let by_folder = mods_by_folder(catalog, &installed);
        let mod_of = |f: &str| by_folder.get(f).map(|v| v.iter().map(|(id, now)| (id.clone(), version_then(now, log.started))).collect()).unwrap_or_default();
        if let Some(s) = session_of(&log, &mod_of) {
            keep(&mut sessions, s);
        }
    }
    let build = catalog.game_version.clone().unwrap_or_default();
    let fixer_name = |folder: &str| -> String {
        catalog
            .mods
            .iter()
            .filter(|m| m.shadowed_by.is_none())
            .find(|m| mod_folder(m).eq_ignore_ascii_case(folder))
            .map(|m| m.name.clone())
            .unwrap_or_else(|| folder.to_string())
    };
    for m in links.iter().filter(|l| !l.broken.is_empty()) {
        let Some(version) = installed.get(&m.mod_id).map(|n| n.version.clone()) else { continue };
        let others: Vec<String> = links
            .iter()
            .filter(|o| o.mod_id != m.mod_id)
            .flat_map(|o| o.broken.iter().flat_map(|b| b.user_classes()))
            .map(|c| package(&c))
            .collect();
        if let Some(seen) = judge(m, &version, &build, &sessions, &others, &fixer_name) {
            out.insert(m.mod_id.clone(), seen);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::java_links::{Broken, ModLinks};

    const START: &str = "LOG  : General      f:0> 07-12-2026 23:52:01\n\
LOG  : General      f:0> version=42.22.2 3d39148846 demo\n";

    fn links(id: &str, users: &[&str]) -> ModLinks {
        let b = |kind: &str, class: &str, member: &str| Broken {
            kind: kind.into(),
            class: class.into(),
            member: member.into(),
            descriptor: String::new(),
            used_by: users[0].into(),
            users: users.iter().map(|u| u.to_string()).collect(),
        };
        ModLinks {
            mod_id: id.into(),
            name: id.into(),
            broken: vec![b("class", "zombie.util.list.PZArrayList", ""), b("method", "zombie.iso.IsoGridSquare", "getObjects")],
            total: 2,
            ..Default::default()
        }
    }

    fn session(log: &str, mods: &[(&str, &str)]) -> JavaSession {
        let l = read_log(log);
        let table: Vec<(String, String, String)> = mods.iter().map(|(f, id)| (f.to_ascii_lowercase(), id.to_string(), "1.0".to_string())).collect();
        session_of(&l, &|f: &str| table.iter().filter(|(x, _, _)| x == f).map(|(_, id, v)| (id.clone(), v.clone())).collect()).expect("a java session")
    }

    fn name(f: &str) -> String {
        if f == "viewpointgetobjectsfix" { "Viewpoint GetObjects Fix".into() } else { f.into() }
    }

    #[test]
    fn a_fix_mod_patching_every_user_is_fixed_by_it() {
        let log = format!(
            "{}LOG  : General      f:0> [ZB] added to classpath: D:\\Steam\\108600\\3812702301\\mods\\ViewpointAdvancedMovement\\42\\media\\java\\client\\ViewpointAdvancedMovement.jar\n\
LOG  : General      f:0> [ZB] added to classpath: D:\\Steam\\108600\\3837103588\\mods\\ViewpointGetObjectsFix\\42\\media\\java\\client\\ViewpointGetObjectsFix.jar\n\
LOG  : General      f:0> [VPGetObjectsFix] patched viewpointlivingprops.Mannequins\n\
LOG  : General      f:0> [ZB] added to classpath: E:\\Zomboid\\mods\\Other\\42\\media\\java\\client\\Other.jar\n\
LOG  : General      f:0> [VPGetObjectsFix] patched com.viewpointmovement.core.Surfaces\n\
LOG  : General      f:0> [Shader] patched (tone mapping)\n\
LOG  : General      f:0> game loading took 41 seconds.\n",
            START
        );
        let l = read_log(&log);
        assert_eq!(l.id, "07-12-2026 23:52:01");
        assert_eq!(l.build, "42.22.2");
        assert_eq!(l.patched.len(), 2, "`patched (tone` is no class");
        assert!(l.patched.iter().all(|p| p.by_folder == "viewpointgetobjectsfix"), "the tag belongs to the jar loaded before it first spoke");
        let s = session(&log, &[("ViewpointAdvancedMovement", "ViewpointAdvancedMovement")]);
        let m = links("ViewpointAdvancedMovement", &["com.viewpointmovement.core.Surfaces"]);
        match judge(&m, "1.0", "42.22", &[s], &[], &name) {
            Some(Seen::Fixed { fixers, sessions, .. }) => {
                assert_eq!(fixers, vec!["Viewpoint GetObjects Fix".to_string()]);
                assert_eq!(sessions, 1);
            }
            other => panic!("expected fixed, got {:?}", other),
        }
        // One user class left unpatched: not fixed, only loaded clean.
        let m2 = links("ViewpointAdvancedMovement", &["com.viewpointmovement.core.Surfaces", "com.viewpointmovement.core.Other"]);
        let s = session(&log, &[("ViewpointAdvancedMovement", "ViewpointAdvancedMovement")]);
        assert_eq!(judge(&m2, "1.0", "42.22", &[s], &[], &name), Some(Seen::Clean { sessions: 1 }));
    }

    #[test]
    fn a_linkage_error_in_the_mods_stack_is_failed_even_when_patched() {
        let log = format!(
            "{}[07-12-26 23:52:30.000] LOG  : General      f:0> [ZB] added to classpath: E:\\Zomboid\\mods\\ProjectViewpointADS\\42\\media\\java\\client\\ADS.jar.\n\
[07-12-26 23:52:31.000] LOG  : General      f:0> [VPGetObjectsFix] patched pvads.Rest.\n\
[07-12-26 23:53:00.000] LOG  : General      f:0> java.lang.NoSuchMethodError: 'zombie.util.list.PZArrayList zombie.iso.IsoGridSquare.getObjects()'.\n\
[07-12-26 23:53:00.000] LOG  : General      f:0> \tat pvads.Rest.tick(Rest.java:12).\n\
[07-12-26 23:53:00.000] LOG  : General      f:0> \tat zombie.GameWindow.logic(GameWindow.java:1).\n\
[07-12-26 23:53:00.000] LOG  : General      f:0> next line\n\
[07-12-26 23:54:00.000] LOG  : General      f:0> game loading took 41 seconds.\n",
            START
        );
        let l = read_log(&log);
        assert_eq!(l.failures.len(), 1);
        assert_eq!(l.failures[0].frames.len(), 2);
        let s = session(&log, &[("ProjectViewpointADS", "ProjectViewpointADS")]);
        let m = links("ProjectViewpointADS", &["pvads.Rest"]);
        match judge(&m, "1.0", "42.22", &[s.clone()], &["vpthrow.".to_string()], &name) {
            Some(Seen::Failed { sessions, on, error, .. }) => {
                assert_eq!((sessions, on), (1, 1));
                assert!(error.contains("NoSuchMethodError"));
            }
            other => panic!("expected failed, got {:?}", other),
        }
        // The same error under another Java mod's stack is that mod's, not this one's.
        let theirs = links("ViewpointAdvancedThrowables", &["vpthrow.Fx"]);
        assert_eq!(judge(&theirs, "1.0", "42.22", &[s.clone()], &["pvads.".to_string()], &name), None, "not loaded in that session");
        let mut s2 = s.clone();
        s2.mods.push(("ViewpointAdvancedThrowables".into(), "1.0".into()));
        assert_eq!(judge(&theirs, "1.0", "42.22", &[s2], &["pvads.".to_string()], &name), Some(Seen::Clean { sessions: 1 }));
        // A slash-separated class name (NoClassDefFoundError) matches the dotted one.
        let f = Failure { line: "java.lang.NoClassDefFoundError: zombie/util/list/PZArrayList".into(), frames: vec![] };
        assert!(failure_is(&f, &m.broken[0], &["pvads.".into()], &[]));
        let f2 = Failure { line: "java.lang.NoClassDefFoundError: zombie/util/list/PZArrayListX".into(), frames: vec![] };
        assert!(!failure_is(&f2, &m.broken[0], &["pvads.".into()], &[]));
    }

    /// The JDK's words for a missing field (Logs/logs_2026-12-08_10-43, the [TrueWeathers] line).
    #[test]
    fn a_missing_field_is_matched_as_the_jdk_words_it() {
        let b = Broken { kind: "field".into(), class: "viewpoint.render.SceneData".into(), member: "torchCount".into(), descriptor: String::new(), used_by: "tw.Sky".into(), users: vec!["tw.Sky".into()] };
        let line = "[TrueWeathers][error] weather to the horizon (switched off for this session): java.lang.NoSuchFieldError: Class viewpoint.render.SceneData does not have member field 'int torchCount'";
        assert!(failure_is(&Failure { line: line.into(), frames: vec![] }, &b, &["tw.".into()], &[]));
        let other = line.replace("torchCount", "torchCountX");
        assert!(!failure_is(&Failure { line: other, frames: vec![] }, &b, &["tw.".into()], &[]));
        let arr = "java.lang.NoSuchFieldError: Class viewpoint.platform.VertexFormat does not have member field 'int[] ATTRIBUTE_SIZES'";
        let b2 = Broken { class: "viewpoint.platform.VertexFormat".into(), member: "ATTRIBUTE_SIZES".into(), ..b };
        assert!(failure_is(&Failure { line: arr.into(), frames: vec![] }, &b2, &[], &[]));
    }

    /// One mod throwing on every call (and many kinds) leaves room for another mod's failure.
    #[test]
    fn one_mod_s_failures_never_crowd_out_another_s() {
        let mut log = START.to_string();
        for i in 0..3000 {
            log.push_str(&format!("LOG  : General      f:0> java.lang.NoSuchMethodError: 'void zombie.Spam.m{}()'.\nLOG  : General      f:0> \tat spam.Mod.tick(Mod.java:1).\n", i % 50));
        }
        log.push_str("LOG  : General      f:0> java.lang.NoClassDefFoundError: zombie/util/list/PZArrayList.\nLOG  : General      f:0> \tat pvads.Rest.tick(Rest.java:12).\n");
        let l = read_log(&log);
        assert_eq!(l.failures.iter().filter(|f| f.line.contains("Spam")).count(), FAILURES_PER_MOD, "the same line once, and at most the cap per mod");
        assert!(l.failures.iter().any(|f| f.line.contains("PZArrayList")), "the other mod's failure is kept");
    }

    #[test]
    fn loaded_without_a_word_is_ran_clean_and_counts_sessions() {
        let one = |stamp: &str| {
            format!(
                "LOG  : General      f:0> {}\nLOG  : General      f:0> version=42.22.2 x\nLOG  : General      f:0> [ZB] added to classpath: D:\\Steam\\3819322670\\mods\\VisibleHelicopterEvent\\42\\media\\java\\client\\VHE.jar\n{}",
                stamp,
                // The first session stopped at the main menu: it says nothing of in-world code.
                if stamp.starts_with("01") { "" } else { "LOG  : General      f:0> game loading took 41 seconds.\n" }
            )
        };
        let mut kept = Vec::new();
        for st in ["01-12-2026 10:00:00", "02-12-2026 10:00:00", "03-12-2026 10:00:00"] {
            keep(&mut kept, session(&one(st), &[("VisibleHelicopterEvent", "VisibleHelicopterEvent")]));
        }
        // The same session read again (console.txt and its copy in Logs) counts once.
        keep(&mut kept, session(&one("03-12-2026 10:00:00"), &[("VisibleHelicopterEvent", "VisibleHelicopterEvent")]));
        let m = links("VisibleHelicopterEvent", &["visiblehelicopter.HelicopterVisual"]);
        assert_eq!(judge(&m, "1.0", "42.22", &kept, &[], &name), Some(Seen::Clean { sessions: 2 }), "only sessions that got into a save count");
        // Another build's sessions say nothing about this one.
        assert_eq!(judge(&m, "1.0", "42.23", &kept, &[], &name), None);
    }

    /// A failure from before a fix mod was installed, or before sessions in a save without it,
    /// no longer decides alone.
    #[test]
    fn only_the_sessions_after_the_last_failure_judge_it_now() {
        let at = |day: u32, body: &str| format!("LOG  : General      f:0> 0{}-12-2026 10:00:00\nLOG  : General      f:0> version=42.22.2 x\n{}LOG  : General      f:0> game loading took 41 seconds.\n", day, body);
        let jar = "LOG  : General      f:0> [ZB] added to classpath: E:\\Zomboid\\mods\\ProjectViewpointADS\\42\\media\\java\\client\\ADS.jar\n";
        let fail = format!("{}LOG  : General      f:0> java.lang.NoClassDefFoundError: zombie/util/list/PZArrayList\nLOG  : General      f:0> \tat pvads.Rest.tick(Rest.java:12).\n", jar);
        let fixed = format!("LOG  : General      f:0> [ZB] added to classpath: E:\\Zomboid\\mods\\Fix\\42\\media\\java\\client\\Fix.jar\nLOG  : General      f:0> [FixTag] patched pvads.Rest\n{}", jar);
        let mods = [("ProjectViewpointADS", "ProjectViewpointADS"), ("Fix", "Fix")];
        let m = links("ProjectViewpointADS", &["pvads.Rest"]);
        let kept = vec![session(&at(1, &fail), &mods), session(&at(2, jar), &mods), session(&at(3, jar), &mods)];
        assert!(matches!(judge(&m, "1.0", "42.22", &kept, &[], &name), Some(Seen::Failed { sessions: 1, on: 3, quiet: 2, .. })));
        let kept = vec![session(&at(1, &fail), &mods), session(&at(2, &fixed), &mods)];
        assert!(matches!(judge(&m, "1.0", "42.22", &kept, &[], &name), Some(Seen::Fixed { sessions: 1, .. })), "the fix installed after the failure");
        let kept = vec![session(&at(1, &fixed), &mods), session(&at(2, &fail), &mods)];
        assert!(matches!(judge(&m, "1.0", "42.22", &kept, &[], &name), Some(Seen::Failed { quiet: 0, .. })), "failed after the fix");
    }

    #[test]
    fn an_update_of_the_mod_starts_over() {
        let log = format!(
            "{}LOG  : General      f:0> [ZB] added to classpath: E:\\Zomboid\\mods\\ProjectViewpointADS\\42\\media\\java\\client\\ADS.jar\n\
LOG  : General      f:0> java.lang.NoClassDefFoundError: zombie/util/list/PZArrayList\n",
            START
        );
        let s = session(&log, &[("ProjectViewpointADS", "ProjectViewpointADS")]);
        let m = links("ProjectViewpointADS", &["pvads.Rest"]);
        assert!(matches!(judge(&m, "1.0", "42.22", &[s.clone()], &[], &name), Some(Seen::Failed { .. })));
        assert_eq!(judge(&m, "1.1", "42.22", &[s], &[], &name), None, "the failure was version 1.0's");
        // The version that ran: unknown when the files changed after the session began.
        let now = crate::rules::learned::ModNow { version: "1.1".into(), changed: 200, name: "x".into(), skip: false };
        assert_eq!(version_then(&now, 100), crate::rules::learned::UNKNOWN);
        assert_eq!(version_then(&now, 300), "1.1");
    }

    #[test]
    fn jar_folders_and_patched_lines_are_read_as_written() {
        assert_eq!(jar_folder("D:\\Games\\Steam\\108600\\3840916373\\mods\\YOUR_MOD_HERE\\42\\media\\java\\client\\X.jar"), Some("your_mod_here".into()));
        assert_eq!(patched_line("[VPGetObjectsFix] patched pvadsfix.RestFix$1"), Some(("VPGetObjectsFix".into(), "pvadsfix.RestFix$1".into())));
        assert_eq!(patched_line("[X] patched successfully."), None);
        assert_eq!(content("[07-12-26 23:52:36.295] LOG  : General      f:0> [VPGetObjectsFix] patched viewpointlivingprops.Mannequins."), "[VPGetObjectsFix] patched viewpointlivingprops.Mannequins");
    }
    /// Read-only, against a real Zomboid folder (PZMS_REAL_ZOMBOID, PZMS_REAL_WORKSHOP, PZMS_REAL_PROFILE):
    /// how each java_link_broken finding of the profile reads with the sessions on disk. Writes nothing:
    /// the jar readings come from the java_links cache as it is, the sessions are read in memory.
    #[test]
    #[ignore]
    fn real_folder_findings() {
        let (Ok(z), Ok(ws), Ok(profile)) = (std::env::var("PZMS_REAL_ZOMBOID"), std::env::var("PZMS_REAL_WORKSHOP"), std::env::var("PZMS_REAL_PROFILE")) else { return };
        let z = std::path::PathBuf::from(z);
        let p: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&profile).unwrap()).unwrap();
        let active: Vec<String> = p["active_mod_ids"].as_array().unwrap().iter().filter_map(|v| v.as_str().map(str::to_string)).collect();
        let catalog = crate::catalog::build_catalog(&ws, &z.to_string_lossy(), None);
        let mut links: Vec<ModLinks> = Vec::new();
        for id in &active {
            let Some(m) = catalog.resolve(id) else { continue };
            let file = z.join("PZModStudio_Cache").join("java_links").join(format!("{}.json", m.id));
            if let Some(l) = std::fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str::<ModLinks>(&t).ok()) {
                if !l.broken.is_empty() {
                    // Every class using each missing thing, read from the jar now (in memory).
                    let mut l = ModLinks { name: m.name.clone(), ..l };
                    if let (Ok(install), Some((_, jar, None))) = (std::env::var("PZMS_REAL_INSTALL"), crate::java_patches::jar_of(m, catalog.game_version_int())) {
                        if let Some(game) = crate::java_links::game_classes(std::path::Path::new(&install)) {
                            if let Ok((broken, _)) = crate::java_links::check_jar(&std::fs::read(&jar).unwrap(), &game, &[]) {
                                l.broken = broken.into_iter().filter(|b| b.kind != "patch").collect();
                                eprintln!("{} users: {:?}", m.id, l.broken.iter().map(|b| b.users.clone()).collect::<Vec<_>>());
                            }
                        }
                    }
                    links.push(l);
                }
            }
        }
        // The kept sessions as the background reader would make them, in memory.
        let installed = crate::rules::learned::installed_mods(&catalog);
        let by_folder = mods_by_folder(&catalog, &installed);
        let mut kept = crate::rules::learned::load(&z).java_sessions;
        let mut logs: Vec<std::path::PathBuf> = vec![z.join("console.txt")];
        for d in std::iter::once(z.join("Logs")).chain(std::fs::read_dir(z.join("Logs")).unwrap().flatten().map(|e| e.path()).filter(|p| p.is_dir())) {
            for e in std::fs::read_dir(&d).unwrap().flatten() {
                if e.file_name().to_string_lossy().ends_with("_DebugLog.txt") {
                    logs.push(e.path());
                }
            }
        }
        for path in logs {
            let log = read_log(&String::from_utf8_lossy(&std::fs::read(&path).unwrap()));
            let mod_of = |f: &str| by_folder.get(f).map(|v| v.iter().map(|(id, now)| (id.clone(), version_then(now, log.started))).collect()).unwrap_or_default();
            if let Some(s) = session_of(&log, &mod_of) {
                keep(&mut kept, s);
            }
        }
        eprintln!("sessions with Java: {}", kept.len());
        let build = catalog.game_version.clone().unwrap_or_default();
        let fixer_name = |folder: &str| catalog.mods.iter().filter(|m| m.shadowed_by.is_none()).find(|m| mod_folder(m).eq_ignore_ascii_case(folder)).map(|m| m.name.clone()).unwrap_or_else(|| folder.to_string());
        let mut seen = HashMap::new();
        for m in &links {
            let version = installed.get(&m.mod_id).map(|n| n.version.clone()).unwrap_or_default();
            let others: Vec<String> = links.iter().filter(|o| o.mod_id != m.mod_id).flat_map(|o| o.broken.iter().flat_map(|b| b.user_classes())).map(|c| package(&c)).collect();
            if let Some(s) = judge(m, &version, &build, &kept, &others, &fixer_name) {
                seen.insert(m.mod_id.clone(), s);
            }
        }
        for i in crate::java_links::issues(&links, true, &seen) {
            eprintln!("
[{:?}/{:?}] {}: {}", i.severity, i.state, i.mod_id.unwrap_or_default(), i.message);
        }
    }
}
