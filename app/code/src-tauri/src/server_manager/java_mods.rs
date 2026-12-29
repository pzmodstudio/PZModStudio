//! What a dedicated server needs for Build 42 Java mods (ZombieBuddy), and for mods that only
//! live in the Steam Workshop folder when the server runs without Steam.
//!
//! - ZombieBuddy is not loaded through the mod list alone: the JVM must start with its native
//!   agent, `-agentlib:zbNative` (`zbNative.dll` sits in the game folder, which is already on
//!   `java.library.path`). The game's own launcher reads it from `ProjectZomboid64.json`; a server
//!   started straight with `java.exe` has to be given it.
//! - With the agent, ZombieBuddy asks in a window before loading a jar it has not seen. A server
//!   has no one to answer that window and would wait for good, so the server gets
//!   `policy=deny-new`: it loads the jars this PC already approved (in
//!   `~/.zombie_buddy/mod_approvals.json`, by mod id and the jar's SHA-256) and refuses the rest.
//!   A jar that changed since it was approved (a mod update, a rebuild) is a new jar.
//! - A server started with `-nosteam` reads mods only from `<cachedir>/mods` (the game's
//!   `getCacheDirSub("mods")`; `-modfolders` is not a server option). A mod that exists only in
//!   `steamapps/workshop/content/108600/<item>/mods/<folder>` is "not found" there, and every mod
//!   that `require=`s it is dropped with it. A copy in `Zomboid/mods` fixes that. Not a link: with
//!   some Workshop mods linked there (a directory junction), a NoSteam server crashes while it
//!   creates the world (`NetChecksum$Checksummer.addFile` gets a null path from ScriptManager, then
//!   the map's WorldGenOverride.lua fails and the server says "Server Terminated" but stays up).
//!   A copy carries a marker with how new the Workshop folder was, so an update shows as stale.

use crate::studio_home::StudioJoin;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

use crate::catalog::{CatalogMod, HealthIssue, ModCatalog, ModSource, Severity};

/// What the server's JVM gets when its `Mods=` has ZombieBuddy.
pub const ZOMBIEBUDDY_AGENT_ARG: &str = "-agentlib:zbNative=policy=deny-new";

const ZOMBIEBUDDY_ID: &str = "ZombieBuddy";

#[derive(Serialize)]
pub struct JavaReviewRow {
    id: String,
    name: String,
    jar: String,
    state: &'static str,
    affected: Vec<String>,
}

fn review_rows(catalog: &ModCatalog, mods: &[String], approvals: &[Approval], client: bool) -> Vec<JavaReviewRow> {
    let mut active = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let mut pending = mods.to_vec();
    while let Some(id) = pending.pop() {
        let Some(m) = catalog.resolve(id.trim().trim_start_matches('\\')) else { continue };
        if !seen.insert(m.id.as_str()) { continue; }
        pending.extend(m.info.require.iter().cloned());
        active.push(m);
    }
    let mut rows = Vec::new();
    for m in &active {
        if m.id.eq_ignore_ascii_case(ZOMBIEBUDDY_ID) { continue; }
        for jar in java_jars(m) {
            if client && jar.strip_prefix(&m.root_dir).is_ok_and(|rel| rel.to_string_lossy().replace('\\', "/").contains("media/java/server/")) {
                continue;
            }
            let root = Path::new(&m.root_dir).canonicalize().ok();
            let hash = jar.canonicalize().ok().filter(|p| root.as_ref().is_some_and(|dir| p.starts_with(dir)) && p.is_file()).and_then(|p| sha256_file(&p));
            let state = match hash {
                None => "unreadable",
                Some(hash) => match approvals.iter().rev().find(|a| a.id == m.id && a.jar_hash == hash) {
                    Some(a) if a.decision => "approved",
                    Some(_) => "denied",
                    None if approvals.iter().any(|a| a.id == m.id && a.decision) => "changed",
                    None => "unknown",
                },
            };
            let affected = active.iter().filter(|other| other.id != m.id && other.info.require.iter()
                .any(|r| r.trim().trim_start_matches('\\') == m.id)).map(|other| other.name.clone()).collect();
            rows.push(JavaReviewRow { id: m.id.clone(), name: m.name.clone(), jar: jar.file_name().unwrap_or_default().to_string_lossy().into_owned(), state, affected });
        }
    }
    rows.sort_by_key(|r| (r.state == "approved", r.state, r.name.to_lowercase()));
    rows
}

pub(crate) static LAUNCH_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn repair_launcher(root: &Path) -> Result<PathBuf, String> {
    use std::fs;
    let path = root.join("ProjectZomboid64.json");
    for name in ["ProjectZomboid64.json", "zbNative.dll", "ZombieBuddy.jar"] {
        let meta = fs::symlink_metadata(root.join(name)).map_err(|_| "missing")?;
        if !meta.is_file() || meta.len() == 0 { return Err("missing".into()); }
    }
    let raw = fs::read(&path).map_err(|_| "read")?;
    let mut json: serde_json::Value = serde_json::from_slice(&raw).map_err(|_| "format")?;
    let args = json.get_mut("vmArgs").and_then(|a| a.as_array_mut()).ok_or("format")?;
    if args.iter().any(|a| !a.is_string() || has_zb_argument(a.as_str().unwrap_or_default())) { return Err("changed".into()); }
    args.insert(0, serde_json::json!("-agentlib:zbNative"));
    write_launcher(root, &raw, &json)
}

pub(crate) fn write_launcher(root: &Path, raw: &[u8], json: &serde_json::Value) -> Result<PathBuf, String> {
    use std::fs;
    use std::io::Write;
    let path = root.join("ProjectZomboid64.json");
    let updated = serde_json::to_vec_pretty(json).map_err(|_| "format")?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|_| "clock")?.as_nanos();
    let backup = root.join(format!("ProjectZomboid64.json.pzms-{stamp}.bak"));
    let mut copy = fs::File::create_new(&backup).map_err(|_| "backup")?;
    copy.write_all(&raw).and_then(|_| copy.sync_all()).map_err(|_| "backup")?;
    drop(copy);
    if fs::read(&backup).map_err(|_| "backup")? != raw || fs::read(&path).map_err(|_| "read")? != raw { return Err("changed".into()); }
    crate::load_order::ini_parser::atomic_write(&path, &updated).map_err(|_| "write")?;
    Ok(backup)
}

#[tauri::command]
pub fn repair_zb_launcher_cmd(confirmed: bool) -> Result<String, String> {

    let _guard = LAUNCH_LOCK.try_lock().map_err(|_| "busy")?;
    if !confirmed || !cfg!(windows) || crate::sandbox::find_running_pz_pid().is_some() { return Err("busy".into()); }
    let install = crate::vfs::trusted_install_dir();
    let root = Path::new(&install);
    if !root.is_absolute() || !root.join("ProjectZomboid64.exe").is_file() { return Err("missing".into()); }
    repair_launcher(root).map(|p| p.to_string_lossy().into_owned())
}

pub(crate) fn has_zb_argument(arg: &str) -> bool {
    let arg = arg.trim_matches('"');
    arg == "-agentlib:zbNative" || arg.starts_with("-agentlib:zbNative=")
        || arg.strip_prefix("-javaagent:").is_some_and(|path| path.split('=').next().unwrap_or("").rsplit(['/', '\\']).next().is_some_and(|f| f.eq_ignore_ascii_case("ZombieBuddy.jar")))
}

pub(crate) fn launcher_warning(install: &Path, dir: &Path, mods: &[String]) -> Option<&'static str> {
    if !cfg!(windows) || !mods.iter().any(|id| id.rsplit(['/', '\\']).next().is_some_and(|v| v.eq_ignore_ascii_case(ZOMBIEBUDDY_ID))) {
        return None;
    }
    let raw = std::fs::read_to_string(install.join("ProjectZomboid64.json")).ok()?;
    let json: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let enabled = json.get("vmArgs")?.as_array()?.iter().filter_map(|v| v.as_str()).any(has_zb_argument)
        || ["_JAVA_OPTIONS", "JAVA_TOOL_OPTIONS"].iter().any(|key| std::env::var(key).is_ok_and(|v| v.split_whitespace().any(has_zb_argument)))
        || crate::studio_link::plan_java_agents(install, dir, mods).is_ok_and(|plan| plan.restored.iter().any(|id| id == ZOMBIEBUDDY_ID));
    if !install.join("ZombieBuddy.jar").is_file() || !install.join("zbNative.dll").is_file() {
        Some("loaderFiles")
    } else if !enabled {
        Some("loaderOption")
    } else {
        None
    }
}

#[test]
fn detects_zombie_buddy_launcher_settings() {
    assert!(has_zb_argument("-agentlib:zbNative"));
    assert!(has_zb_argument("-agentlib:zbNative=policy=deny-new"));
    assert!(has_zb_argument("-javaagent:mods/ZombieBuddy.jar"));
    assert!(!has_zb_argument("-agentlib:zbNativeOther"));
    assert!(!has_zb_argument("-Ddescription=-agentlib:zbNative"));
}

#[derive(Serialize)]
pub struct JavaReview {
    rows: Vec<JavaReviewRow>,
    warning: Option<&'static str>,
}

#[tauri::command]
pub fn java_review_cmd(paths: crate::vfs::StudioPaths, ids: Option<Vec<String>>, server: Option<String>, prerelease: bool, version: Option<String>, main_install: Option<bool>) -> Result<JavaReview, String> {
    let primary = super::primary_dir(&paths.user_zomboid_dir)?;
    let dir = if prerelease { crate::game_builds::prerelease_dir(&crate::game_builds::load_config(), &primary) } else { primary };
    let client = server.is_none();
    let mods = if let Some(name) = server {
        if name.is_empty() || name.contains(['/', '\\', ':']) { return Err("server".into()); }
        let ini = std::fs::read_to_string(dir.join("Server").join(format!("{name}.ini"))).map_err(|e| e.to_string())?;
        super::mod_sync::ini_list(&ini, "Mods")
    } else if prerelease {
        crate::load_order::ini_parser::try_parse_default_txt(&dir.join("mods/default.txt")).unwrap_or_default()
    } else {
        ids.unwrap_or_else(|| crate::game_builds::active_list(&dir).1)
    };
    if mods.is_empty() { return Ok(JavaReview { rows: Vec::new(), warning: None }); }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &dir.to_string_lossy(), version.as_deref().and_then(crate::load_order::mod_info::version_dir_int));
    let file = approvals_path().ok_or("home")?;
    let warning = if client && !prerelease && main_install == Some(true) {
        launcher_warning(Path::new(&crate::vfs::trusted_install_dir()), &dir, &mods)
    } else { None };
    Ok(JavaReview { rows: review_rows(&catalog, &mods, &checked_approvals(&file)?, client), warning })
}

/// Whether the `.ini`'s `Mods=` names ZombieBuddy (B42 writes it `\ZombieBuddy`).
pub fn mods_line_has_zombiebuddy(ini_content: &str) -> bool {
    super::mod_sync::ini_list(ini_content, "Mods").iter().any(|m| m.eq_ignore_ascii_case(ZOMBIEBUDDY_ID))
}

/// The agent argument for this server's JVM, when it needs one.
pub fn agent_arg_for(ini_content: &str) -> Option<&'static str> {
    mods_line_has_zombiebuddy(ini_content).then_some(ZOMBIEBUDDY_AGENT_ARG)
}

/// One decision ZombieBuddy remembers: this mod's jar with this hash, loaded or refused.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Approval {
    pub id: String,
    pub jar_hash: String,
    pub decision: bool,
}

#[derive(Deserialize)]
struct ApprovalsFile {
    #[serde(default)]
    mods: Vec<ApprovalEntry>,
}

#[derive(Deserialize)]
struct ApprovalEntry {
    #[serde(default)]
    id: String,
    #[serde(default)]
    jar_hash: String,
    #[serde(default)]
    decision: bool,
}

/// `%USERPROFILE%\.zombie_buddy\mod_approvals.json`.
pub fn approvals_path() -> Option<PathBuf> {
    dirs_next::home_dir().map(|h| h.join(".zombie_buddy").join("mod_approvals.json"))
}

/// The approvals in that file; empty when there is none (nothing approved yet).
pub fn read_approvals(path: &Path) -> Vec<Approval> {
    checked_approvals(path).unwrap_or_default()
}

fn checked_approvals(path: &Path) -> Result<Vec<Approval>, String> {
    let data = match std::fs::read_to_string(path) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e.to_string()),
    };
    let parsed = serde_json::from_str::<ApprovalsFile>(data.trim_start_matches('\u{feff}')).map_err(|e| e.to_string())?;
    Ok(parsed.mods.into_iter().map(|e| Approval { id: e.id, jar_hash: e.jar_hash.to_ascii_lowercase(), decision: e.decision }).collect())
}

fn sha256_file(path: &Path) -> Option<String> {
    use sha2::{Digest, Sha256};
    let mut file = std::fs::File::open(path).ok()?;
    let mut hash = Sha256::new();
    std::io::copy(&mut file, &mut hash).ok()?;
    Some(format!("{:x}", hash.finalize()))
}

/// The jars a mod's `mod.info` names (`javaJarFile=`), resolved the way ZombieBuddy does:
/// relative to the folder of that `mod.info`, and, when the mod.info is in `common/`, in the
/// version folder (ZombieBuddy's Loader tries both: Viewpoint and others keep `common/mod.info`
/// with the jar under `42/`, and went unchecked for a server).
pub fn java_jars(m: &CatalogMod) -> Vec<PathBuf> {
    let Some(info_path) = m.mod_info_path.as_ref().map(PathBuf::from) else { return Vec::new() };
    let Ok(text) = std::fs::read_to_string(&info_path) else { return Vec::new() };
    let base = info_path.parent().map(Path::to_path_buf).unwrap_or_default();
    text.lines()
        .filter_map(|l| {
            let l = l.trim().trim_start_matches('\u{feff}');
            let (key, value) = l.split_once('=')?;
            key.trim().eq_ignore_ascii_case("javaJarFile").then(|| value.trim().to_string())
        })
        .flat_map(|v| v.split([',', ';']).map(|s| s.trim().to_string()).collect::<Vec<_>>())
        .filter(|v| !v.is_empty())
        .map(|v| {
            let rel = v.replace('\\', "/");
            let beside = base.join(&rel);
            if beside.is_file() {
                return beside;
            }
            let root = Path::new(&m.root_dir);
            let mut folders: Vec<&String> = m.version_folders.iter().collect();
            folders.sort_by(|a, b| b.cmp(a));
            folders
                .into_iter()
                .map(|f| root.join(f).join(&rel))
                .chain([root.join("common").join(&rel), root.join(&rel)])
                .find(|p| p.is_file())
                .unwrap_or(beside)
        })
        .collect()
}

/// What a server with this `Mods=` will do with the Java mods in it, as issues: a jar
/// ZombieBuddy has not approved on this PC (refused under `deny-new`), one it was told to refuse,
/// and Java mods with no ZombieBuddy in the list at all.
pub fn java_issues(catalog: &ModCatalog, mods: &[String], approvals: &[Approval]) -> Vec<HealthIssue> {
    let mut issues = Vec::new();
    let has_zb = mods.iter().any(|m| m.eq_ignore_ascii_case(ZOMBIEBUDDY_ID));
    let mut without_zb: Vec<String> = Vec::new();
    for entry in mods {
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        if m.id.eq_ignore_ascii_case(ZOMBIEBUDDY_ID) {
            continue; // its own jar is the agent's, not one it approves
        }
        let jars: Vec<PathBuf> = java_jars(m).into_iter().filter(|j| j.is_file()).collect();
        if jars.is_empty() {
            continue;
        }
        if !has_zb {
            without_zb.push(m.name.clone());
            continue;
        }
        let mut blocked = false;
        for jar in jars {
            let Some(hash) = sha256_file(&jar) else { continue };
            let jar_name = jar.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let decided = approvals.iter().rev().find(|a| a.id == m.id && a.jar_hash == hash);
            blocked |= !decided.is_some_and(|a| a.decision);
            match decided {
                Some(a) if a.decision => {}
                Some(_) => issues.push(issue(
                    Severity::Error,
                    "server_java_denied",
                    format!(
                        "{}: ZombieBuddy remembers a refusal for {}. The server skips it. Review the decision in ZombieBuddy if needed.",
                        m.name, jar_name
                    ),
                    &[("mod", &m.name), ("jar", &jar_name)],
                    &m.id,
                )),
                None if approvals.iter().any(|a| a.id == m.id && a.decision) => issues.push(issue(
                    Severity::Error,
                    "server_java_changed",
                    format!("{}: the previous approval does not cover {}. Review this version in ZombieBuddy in the game before starting the server. Only allow code you trust.", m.name, jar_name),
                    &[("mod", &m.name), ("jar", &jar_name)],
                    &m.id,
                )),
                None => issues.push(issue(
                    Severity::Error,
                    "server_java_not_approved",
                    format!(
                        "{}: the server skips {} without approval. Review it in ZombieBuddy in the game. Only allow code you trust.",
                        m.name, jar_name
                    ),
                    &[("mod", &m.name), ("jar", &jar_name)],
                    &m.id,
                )),
            }
        }
        if blocked {
            let names = mods.iter().filter_map(|id| catalog.resolve(id.trim()))
                .filter(|other| other.id != m.id && other.info.require.iter().any(|r| r.trim().trim_start_matches('\\') == m.id))
                .map(|other| other.name.as_str()).collect::<Vec<_>>().join(", ");
            if !names.is_empty() {
                issues.push(issue(
                    Severity::Warning,
                    "server_java_dependents",
                    format!("{} depend on {}. Without its Java code the server may fail to start.", names, m.name),
                    &[("mods", &names), ("mod", &m.name)],
                    &m.id,
                ));
            }
        }
    }
    if !without_zb.is_empty() {
        let names = without_zb.join(", ");
        issues.push(issue(
            Severity::Warning,
            "server_java_without_zombiebuddy",
            format!(
                "{} carry Java code (javaJarFile=), but Mods= has no ZombieBuddy: their jars never load on the server, only their Lua.",
                names
            ),
            &[("mods", &names)],
            "",
        ));
    }
    issues
}

/// Why a mod of `Mods=` needs a copy in `Zomboid/mods`.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CopyNeed {
    /// Only in the Workshop folder: a server without Steam reports it "not found".
    Missing,
    /// `Zomboid/mods` has a link (junction) to the Workshop folder instead of a copy. A NoSteam
    /// server crashes at world creation with some of those (ScriptManager gets a null path from
    /// `NetChecksum$Checksummer.addFile`, then the map's WorldGenOverride.lua fails).
    Linked,
    /// A copy the Studio made, and the Workshop item has been updated since.
    Stale,
}

/// A mod of `Mods=` that needs a (fresh) copy in `Zomboid/mods`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct WorkshopCopy {
    pub id: String,
    pub name: String,
    /// The mod's folder in the Workshop item (`.../108600/<item>/mods/<folder>`).
    pub source: String,
    /// Its folder name, the name the copy gets in `Zomboid/mods`.
    pub folder: String,
    pub workshop_id: String,
    pub need: CopyNeed,
    /// The mods of `Mods=` that require it, dropped by the server with it.
    pub required_by: Vec<String>,
}

/// The file a copy made by the Studio carries, saying where it came from and how new that was.
pub const COPY_MARKER: &str = ".pzms_workshop_copy.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
struct CopyMarker {
    id: String,
    workshop_id: String,
    source: String,
    /// The newest modification time (unix seconds) in the Workshop folder when it was copied.
    source_newest: u64,
    copied_at: u64,
}

fn unix_secs(t: std::time::SystemTime) -> u64 {
    t.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// The newest modification time of anything in a folder (Steam rewrites the files it updates).
fn newest_mtime(root: &Path) -> u64 {
    walkdir::WalkDir::new(root)
        .into_iter()
        .flatten()
        .filter_map(|e| e.metadata().ok().and_then(|m| m.modified().ok()))
        .map(unix_secs)
        .max()
        .unwrap_or(0)
}

/// Whether the Studio's copy at `copy_root` is older than `source` (None: no marker, not the Studio's).
pub fn marker_is_stale(copy_root: &Path, source: &Path) -> Option<bool> {
    read_marker(copy_root).map(|m| newest_mtime(source) > m.source_newest)
}

/// Whether a folder without the Studio's marker holds something else than `source`: another
/// number of files, another total size, or a source file newer than every file in it. For the second
/// player's folder of a multiplayer test, where a copy put by a script must still match the server's.
pub fn unmarked_differs(copy_root: &Path, source: &Path) -> bool {
    if read_marker(copy_root).is_some() {
        return false;
    }
    let shape = |root: &Path| {
        walkdir::WalkDir::new(root)
            .into_iter()
            .flatten()
            .filter(|e| e.file_type().is_file() && e.file_name().to_string_lossy() != COPY_MARKER)
            .fold((0u64, 0u64, 0u64), |(n, bytes, newest), e| {
                let meta = e.metadata().ok();
                let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
                let time = meta.and_then(|m| m.modified().ok()).map(unix_secs).unwrap_or(0);
                (n + 1, bytes + size, newest.max(time))
            })
    };
    // Files only: a folder's own date is when it was copied, which says nothing of its content.
    let (copy, src) = (shape(copy_root), shape(source));
    (copy.0, copy.1) != (src.0, src.1) || src.2 > copy.2
}

/// Makes a folder without a marker the Studio's own, as an outgrown copy of `id`, so
/// `copy_into_mods` replaces it the safe way (the old one aside, the new one in, then the old one let go).
pub fn adopt_unmarked(copy_root: &Path, id: &str, workshop_id: &str, source: &Path) -> Result<(), String> {
    let marker = CopyMarker { id: id.to_string(), workshop_id: workshop_id.to_string(), source: source.to_string_lossy().to_string(), source_newest: 0, copied_at: 0 };
    std::fs::write(copy_root.join(COPY_MARKER), serde_json::to_string_pretty(&marker).unwrap_or_default())
        .map_err(|e| format!("Could not write {} in {}: {}", COPY_MARKER, copy_root.display(), e))
}

fn read_marker(copy_root: &Path) -> Option<CopyMarker> {
    serde_json::from_str(&std::fs::read_to_string(copy_root.join(COPY_MARKER)).ok()?).ok()
}


fn same_folder(a: &Path, b: &Path) -> bool {
    match (std::fs::canonicalize(a), std::fs::canonicalize(b)) {
        (Ok(x), Ok(y)) => x == y,
        _ => false,
    }
}

/// The mods of `Mods=` that need a copy of their Workshop folder in `Zomboid/mods`: those only
/// in the Workshop folder (when `nosteam`: a server with Steam downloads them), those linked
/// there instead of copied, and the Studio's own copies the Workshop item has outgrown. A copy
/// someone made by hand (no marker) is theirs and is left alone.
pub fn copies_needed(catalog: &ModCatalog, mods: &[String], nosteam: bool) -> Vec<WorkshopCopy> {
    let mut out: Vec<WorkshopCopy> = Vec::new();
    for entry in mods {
        let Some(m) = catalog.resolve(entry.trim()) else { continue };
        if out.iter().any(|w| w.id == m.id) {
            continue;
        }
        let Some((ws, workshop_id)) = catalog.mods.iter().find_map(|c| match &c.source {
            ModSource::Workshop { workshop_id } if c.id == m.id => Some((c, workshop_id.clone())),
            _ => None,
        }) else {
            continue;
        };
        let local = catalog.mods.iter().find(|c| c.id == m.id && matches!(c.source, ModSource::Local));
        let need = match local {
            None if nosteam => CopyNeed::Missing,
            None => continue,
            Some(l) => {
                let root = Path::new(&l.root_dir);
                if crate::platform::is_reparse_point(root) {
                    if !same_folder(root, Path::new(&ws.root_dir)) {
                        continue; // a link to something else (a mod in development) is not ours to judge
                    }
                    CopyNeed::Linked
                } else {
                    match read_marker(root) {
                        Some(marker) if newest_mtime(Path::new(&ws.root_dir)) > marker.source_newest => CopyNeed::Stale,
                        _ => continue,
                    }
                }
            }
        };
        let folder = Path::new(&ws.root_dir).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        if folder.is_empty() {
            continue;
        }
        let required_by: Vec<String> = mods
            .iter()
            .filter_map(|e| catalog.resolve(e.trim()))
            .filter(|d| d.info.require.iter().any(|r| r.trim().trim_start_matches('\\') == m.id))
            .map(|d| d.name.clone())
            .collect();
        out.push(WorkshopCopy {
            id: m.id.clone(),
            name: m.name.clone(),
            source: ws.root_dir.clone(),
            folder,
            workshop_id,
            need,
            required_by,
        });
    }
    out
}

/// A real folder in `Zomboid/mods` holding a mod that is also in the Workshop folder (same id):
/// a copy, made by the Studio (marker) or by hand. It wins over the Workshop in every profile the
/// Studio starts (`-modfolders mods,...`) and in a NoSteam server, and does not follow updates.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ModCopy {
    pub id: String,
    pub name: String,
    pub folder: String,
    pub copy_root: PathBuf,
    pub workshop_root: PathBuf,
    pub workshop_id: String,
    /// None: no marker (made by hand). Some(true): the Studio's copy, the Workshop item updated since.
    pub stale: Option<bool>,
    /// The id the Workshop item has now, when its author renamed the one this copy has: the copy
    /// keeps loading the version from before (name, version).
    pub renamed: Option<(String, String)>,
}

/// The copies of Workshop mods among `mods` (the active list) in `Zomboid/mods`. Links (to the
/// Workshop or to a mod in development) and the Studio's compatible copies are not copies here.
pub fn mod_copies(catalog: &ModCatalog, mods: &[String]) -> Vec<ModCopy> {
    let mut out: Vec<ModCopy> = Vec::new();
    for entry in mods {
        let Some(resolved) = catalog.resolve(entry.trim()) else { continue };
        // The copy in Zomboid/mods, whichever of the two the catalog's own order has first (the
        // Studio starts the game with -modfolders mods,..., which puts it first).
        let Some(m) = catalog.mods.iter().find(|c| c.id == resolved.id && matches!(c.source, ModSource::Local)) else { continue };
        if out.iter().any(|c| c.id == m.id) {
            continue;
        }
        if matches!(m.origin, Some(crate::origins::ModOrigin::Compat { .. })) {
            continue;
        }
        let root = Path::new(&m.root_dir);
        if crate::platform::is_reparse_point(root) {
            continue;
        }
        let same_id = catalog.mods.iter().find_map(|c| match &c.source {
            ModSource::Workshop { workshop_id } if c.id == m.id => Some((c, workshop_id.clone())),
            _ => None,
        });
        // No Workshop mod has this id any more: the item it came from may have renamed it.
        let renamed_in_item = || {
            let item = catalog.known_workshop.get(&m.id)?;
            catalog.mods.iter().find_map(|c| match &c.source {
                ModSource::Workshop { workshop_id } if workshop_id == item && c.id != m.id && c.shadowed_by.is_none() => Some((c, workshop_id.clone())),
                _ => None,
            })
        };
        let renamed = same_id.is_none();
        let Some((ws, workshop_id)) = same_id.or_else(renamed_in_item) else {
            continue;
        };
        let stale = read_marker(root).map(|marker| newest_mtime(Path::new(&ws.root_dir)) > marker.source_newest);
        out.push(ModCopy {
            id: m.id.clone(),
            name: m.name.clone(),
            folder: root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
            copy_root: root.to_path_buf(),
            workshop_root: PathBuf::from(&ws.root_dir),
            workshop_id,
            stale,
            renamed: renamed.then(|| (ws.id.clone(), ws.info.mod_version.clone().unwrap_or_default())),
        });
    }
    out
}

/// Mod Health's rows for the copies: one made by hand wins and freezes without anyone knowing
/// (recommended: let the Studio mark it, so a Workshop update shows); the Studio's own copy is
/// handled while current and recommended to copy again once the Workshop item is newer.
pub fn mod_copy_issues(copies: &[ModCopy], servers: &std::collections::BTreeMap<String, Vec<String>>) -> Vec<HealthIssue> {
    copies
        .iter()
        .map(|c| {
            let listed = servers.get(&c.id).map(|s| s.join(", ")).unwrap_or_default();
            let on_server = if listed.is_empty() { String::new() } else { format!(" The server {} lists it.", listed) };
            let (severity, code, message, fixes) = match (&c.renamed, c.stale) {
                (Some((new_id, version)), _) => (
                    Severity::Warning,
                    "workshop_copy_renamed",
                    format!(
                        "{} runs from a copy in Zomboid/mods ({}) of the version from before its author renamed it: Workshop item {} now has {}{}. Your games keep loading the old copy.{} Use the new one: the list then names it, and the old copy can go.",
                        c.name, c.folder, c.workshop_id, new_id, if version.is_empty() { String::new() } else { format!(" ({})", version) }, on_server
                    ),
                    vec![crate::catalog::SuggestedFix::ReplaceInList { entry: c.id.clone(), mod_id: new_id.clone() }],
                ),
                (None, None) => (
                    Severity::Warning,
                    "workshop_copy_by_hand",
                    format!(
                        "{} runs from a copy in Zomboid/mods ({}) made by hand of Workshop item {}. It wins over the Workshop in every profile the Studio starts and in a NoSteam server, and it does not update when the author does.{} Let the Studio keep it: it then says when the Workshop item is newer and copies it again.",
                        c.name, c.folder, c.workshop_id, on_server
                    ),
                    vec![crate::catalog::SuggestedFix::AdoptWorkshopCopy { folder: c.folder.clone() }],
                ),
                (None, Some(true)) => (
                    Severity::Warning,
                    "workshop_copy_stale",
                    format!(
                        "{}: its copy in Zomboid/mods is older than Workshop item {}, which was updated since. Your games and a NoSteam server still load the old copy.{} Copy it again.",
                        c.name, c.workshop_id, on_server
                    ),
                    vec![crate::catalog::SuggestedFix::RecopyWorkshop { mod_id: c.id.clone() }],
                ),
                (None, Some(false)) => (
                    Severity::Info,
                    "workshop_copy_kept",
                    format!(
                        "{} runs from the Studio's copy in Zomboid/mods (for a server without Steam), up to date with Workshop item {}. It wins over the Workshop in your games too; the Studio says when the item is updated.{}",
                        c.name, c.workshop_id, on_server
                    ),
                    vec![],
                ),
            };
            let (new_id, new_version) = c.renamed.clone().unwrap_or_default();
            let mut issue = issue(severity, code, message, &[("mod", c.name.as_str()), ("folder", c.folder.as_str()), ("item", c.workshop_id.as_str()), ("servers", listed.as_str()), ("renamed", new_id.as_str()), ("version", new_version.as_str())], &c.id);
            if !listed.is_empty() {
                issue.params.insert("variant".to_string(), "server".to_string());
            }
            issue.fixes = fixes;
            issue
        })
        .collect()
}

/// Marks a copy made by hand as the Studio's: from now on a Workshop update shows as stale. The
/// copy's own newest file stands for how new its source was when copied.
pub fn adopt_copy(c: &ModCopy) -> Result<(), String> {
    if c.stale.is_some() {
        return Ok(()); // already marked
    }
    let marker = CopyMarker {
        id: c.id.clone(),
        workshop_id: c.workshop_id.clone(),
        source: c.workshop_root.to_string_lossy().to_string(),
        source_newest: newest_mtime(&c.copy_root),
        copied_at: unix_secs(std::time::SystemTime::now()),
    };
    std::fs::write(c.copy_root.join(COPY_MARKER), serde_json::to_string_pretty(&marker).unwrap_or_default())
        .map_err(|e| format!("Could not write {}: {}", c.copy_root.join(COPY_MARKER).display(), e))
}

/// Copies a marked copy again from its Workshop folder (the old one replaced).
pub fn recopy(user_zomboid_dir: &Path, c: &ModCopy) -> Result<Vec<String>, String> {
    if c.stale.is_none() {
        return Err(format!("{} in Zomboid/mods was not copied by the Studio: let the Studio keep it first.", c.folder));
    }
    let w = WorkshopCopy {
        id: c.id.clone(),
        name: c.name.clone(),
        source: c.workshop_root.to_string_lossy().to_string(),
        folder: c.folder.clone(),
        workshop_id: c.workshop_id.clone(),
        need: CopyNeed::Stale,
        required_by: vec![],
    };
    copy_into_mods(user_zomboid_dir, &[w])
}

pub fn copy_issues(found: &[WorkshopCopy]) -> Vec<HealthIssue> {
    found
        .iter()
        .map(|w| {
            let dropped = w.required_by.join(", ");
            let also = if dropped.is_empty() { String::new() } else { format!(" and also drops {}, which require it", dropped) };
            let (severity, code, message) = match w.need {
                CopyNeed::Missing => (
                    Severity::Error,
                    "server_mod_workshop_only",
                    format!(
                        "{} is only in the Steam Workshop folder. A server started without Steam (NoSteam) only reads Zomboid/mods, so it reports it \"not found\"{}. Copy it into Zomboid/mods.",
                        w.name, also
                    ),
                ),
                CopyNeed::Linked => (
                    Severity::Error,
                    "server_mod_workshop_linked",
                    format!(
                        "{} is in Zomboid/mods as a link to its Workshop folder, not a copy. With some linked mods a server started without Steam crashes while it creates the world (\"absPath:null\", then \"Server Terminated\"). Replace the link with a copy.",
                        w.name
                    ),
                ),
                CopyNeed::Stale => (
                    Severity::Warning,
                    "server_mod_copy_stale",
                    format!(
                        "{}: its copy in Zomboid/mods is older than its Workshop item ({}), which was updated since. The server, and the game on this PC, still load the old copy. Copy it again.",
                        w.name, w.workshop_id
                    ),
                ),
            };
            let mut params: Vec<(&str, &str)> = vec![("mod", w.name.as_str()), ("item", w.workshop_id.as_str())];
            if !dropped.is_empty() && w.need == CopyNeed::Missing {
                params.push(("variant", "required"));
                params.push(("dropped", dropped.as_str()));
            }
            issue(severity, code, message, &params, &w.id)
        })
        .collect()
}

/// Copies each mod's Workshop folder into `<zomboid>/mods/<folder>`, with a marker saying where
/// from and how new it was (so a later Workshop update shows as stale). Replaces only what the
/// check found there: a link to that same Workshop folder, or the Studio's own stale copy; any
/// other folder of that name is never touched. Returns the copies made.
/// Where copies are made before they are moved into Zomboid/mods.
fn copying_dir(user_zomboid_dir: &Path) -> PathBuf {
    user_zomboid_dir.studio("PZModStudio_Cache/copying")
}

/// Puts right what an older Studio could leave in Zomboid/mods when a copy could not be moved in:
/// a `.<folder>.pzms-copying` folder (the game loaded it as a mod) with the mod itself gone.
/// A complete leftover (it carries the marker) takes the mod's place when that is empty; one
/// whose mod is there is removed. Returns what was done, for the log.
pub fn repair_copy_leftovers(user_zomboid_dir: &Path) -> Vec<String> {
    let mods_dir = user_zomboid_dir.join("mods");
    let mut done = Vec::new();
    let Ok(entries) = std::fs::read_dir(&mods_dir) else { return done };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        let Some(folder) = name.strip_prefix('.').and_then(|n| n.strip_suffix(".pzms-copying")) else { continue };
        if folder.is_empty() || folder.contains(['/', '\\']) {
            continue;
        }
        let leftover = entry.path();
        let dest = mods_dir.join(folder);
        if std::fs::symlink_metadata(&dest).is_err() && leftover.join(COPY_MARKER).is_file() {
            if std::fs::rename(&leftover, &dest).is_ok() {
                done.push(format!("restored {}", folder));
            }
        } else if std::fs::symlink_metadata(&dest).is_ok() && std::fs::remove_dir_all(&leftover).is_ok() {
            done.push(format!("removed the leftover copy of {}", folder));
        }
    }
    done
}

pub fn copy_into_mods(user_zomboid_dir: &Path, found: &[WorkshopCopy]) -> Result<Vec<String>, String> {
    let mods_dir = user_zomboid_dir.join("mods");
    std::fs::create_dir_all(&mods_dir).map_err(|e| format!("Cannot create {}: {}", mods_dir.display(), e))?;
    repair_copy_leftovers(user_zomboid_dir);
    let mut made = Vec::new();
    for w in found {
        if w.folder.is_empty() || w.folder.contains(['/', '\\']) || w.folder.contains("..") {
            return Err(format!("Invalid folder name: {}", w.folder));
        }
        let source = Path::new(&w.source);
        let dest = mods_dir.join(&w.folder);
        let exists = std::fs::symlink_metadata(&dest).is_ok();
        // What is there now must be what the check saw, or it is not the Studio's to replace.
        let replace_ok = match w.need {
            CopyNeed::Missing => !exists,
            CopyNeed::Linked => crate::platform::is_reparse_point(&dest) && same_folder(&dest, source),
            CopyNeed::Stale => !crate::platform::is_reparse_point(&dest) && read_marker(&dest).is_some_and(|m| m.id == w.id),
        };
        if !replace_ok {
            return Err(format!(
                "Zomboid/mods already has a folder called {} that the Studio did not put there for {}: rename or move it first.",
                w.folder, w.id
            ));
        }

        let newest = newest_mtime(source);
        // Built outside Zomboid/mods (the game reads every folder there as a mod, a half-made copy
        // too), on the same disk so it can be moved in at once.
        let tmp = copying_dir(user_zomboid_dir).join(&w.folder);
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(tmp.parent().unwrap_or(user_zomboid_dir)).map_err(|e| e.to_string())?;
        if let Err(e) = copy_tree(source, &tmp) {
            let _ = std::fs::remove_dir_all(&tmp);
            return Err(format!("Could not copy {}: {}", w.name, e));
        }
        let marker = CopyMarker {
            id: w.id.clone(),
            workshop_id: w.workshop_id.clone(),
            source: w.source.clone(),
            source_newest: newest,
            copied_at: unix_secs(std::time::SystemTime::now()),
        };
        std::fs::write(tmp.join(COPY_MARKER), serde_json::to_string_pretty(&marker).unwrap_or_default())
            .map_err(|e| format!("Could not write {}: {}", COPY_MARKER, e))?;

        // What is there goes aside first (a rename: nothing deleted yet), the copy goes in, and only
        // then is the old one let go. If the copy cannot go in, the old one comes back: the mod is
        // never left missing (a server holding the files open used to leave it so).
        let aside = copying_dir(user_zomboid_dir).join(format!("{}.old", w.folder));
        if exists {
            let _ = std::fs::remove_dir_all(&aside);
            if let Err(e) = std::fs::rename(&dest, &aside) {
                let _ = std::fs::remove_dir_all(&tmp);
                return Err(format!("Could not replace {} (is the game or a server using it?): {}", dest.display(), e));
            }
        }
        if let Err(e) = std::fs::rename(&tmp, &dest) {
            if exists {
                let _ = std::fs::rename(&aside, &dest);
            }
            let _ = std::fs::remove_dir_all(&tmp);
            return Err(format!("Could not put the copy of {} in place (is the game or a server using it?): {}", w.name, e));
        }
        if exists {
            if w.need == CopyNeed::Linked {
                // Removes the link itself, never what it points to.
                let _ = std::fs::remove_dir(&aside);
            } else {
                let _ = std::fs::remove_dir_all(&aside);
            }
        }
        made.push(dest.to_string_lossy().to_string());
    }
    Ok(made)
}

fn copy_tree(from: &Path, to: &Path) -> std::io::Result<()> {
    for entry in walkdir::WalkDir::new(from) {
        let entry = entry.map_err(std::io::Error::other)?;
        let rel = entry.path().strip_prefix(from).map_err(std::io::Error::other)?;
        let target = to.join(rel);
        if entry.file_type().is_dir() {
            std::fs::create_dir_all(&target)?;
        } else {
            if crate::jobs::stop_asked() {
                return Err(std::io::Error::other("cancelled"));
            }
            let n = std::fs::copy(entry.path(), &target)?;
            crate::jobs::tick(n, 1);
        }
    }
    Ok(())
}

/// ZombieBuddy's two files in a program folder: its native agent (the JVM refuses to start with
/// `-agentlib:zbNative` and no dll) and its jar.
/// On Linux the JVM looks for the agent as `libzbNative.so`.
pub const ZOMBIEBUDDY_FILES: [&str; 2] = [if cfg!(windows) { "zbNative.dll" } else { "libzbNative.so" }, "ZombieBuddy.jar"];

/// Mods= has ZombieBuddy but the folder the server starts from has no zbNative.dll: the server
/// then starts without the agent and no Java mod loads. `game_dir` is the game's folder, where
/// ZombieBuddy puts its files when the game starts with it; `program_dir` is the same folder, or
/// the dedicated server's when servers start from it.
pub fn agent_issue(ini_content: &str, program_dir: &Path, game_dir: &Path, dedicated: bool) -> Option<HealthIssue> {
    if !mods_line_has_zombiebuddy(ini_content) || program_dir.join(ZOMBIEBUDDY_FILES[0]).is_file() {
        return None;
    }
    let folder = program_dir.to_string_lossy().to_string();
    let game = game_dir.to_string_lossy().to_string();
    let game_has = ZOMBIEBUDDY_FILES.iter().all(|f| game_dir.join(f).is_file());
    let (code, message) = match (dedicated, game_has) {
        (true, true) => (
            "server_java_no_agent_dedicated",
            format!(
                "Mods= has ZombieBuddy, but the dedicated server's folder ({}) has no zbNative.dll: the server starts without ZombieBuddy and no Java mod loads (their Lua does). To have them, copy zbNative.dll and ZombieBuddy.jar from the game's folder ({}) into the dedicated server's folder, or start servers from the game's files.",
                folder, game
            ),
        ),
        (true, false) => (
            "server_java_no_agent_dedicated_nowhere",
            format!(
                "Mods= has ZombieBuddy, but the dedicated server's folder ({}) has no zbNative.dll: the server starts without ZombieBuddy and no Java mod loads (their Lua does). ZombieBuddy puts zbNative.dll and ZombieBuddy.jar in the game's folder ({}) when the game starts with it on; then copy both into the dedicated server's folder.",
                folder, game
            ),
        ),
        (false, _) => (
            "server_java_no_agent",
            format!(
                "Mods= has ZombieBuddy, but the game's folder ({}) has no zbNative.dll: the server starts without ZombieBuddy and no Java mod loads (their Lua does). Start the game once with ZombieBuddy on (it puts zbNative.dll and ZombieBuddy.jar there), then start the server.",
                folder
            ),
        ),
    };
    let message = if cfg!(windows) { message } else { message.replace("zbNative.dll", ZOMBIEBUDDY_FILES[0]) };
    Some(issue(Severity::Warning, code, message, &[("folder", &folder), ("game", &game)], ZOMBIEBUDDY_ID))
}

/// Copies ZombieBuddy's agent and jar from the game's folder into another program folder (the
/// dedicated server's), so a server started from there loads its Java mods. Each file goes in
/// under a temporary name first, then takes the old one's place. Returns the files copied.
pub fn copy_agent_files(game_dir: &Path, program_dir: &Path) -> Result<Vec<String>, String> {
    let same = match (game_dir.canonicalize(), program_dir.canonicalize()) {
        (Ok(a), Ok(b)) => a == b,
        _ => game_dir == program_dir,
    };
    if same {
        return Err("Servers start from the game's own folder: ZombieBuddy's files are already there when the game ran with it.".to_string());
    }
    if !program_dir.is_dir() {
        return Err(format!("The dedicated server's folder ({}) is not there.", program_dir.display()));
    }
    if let Some(missing) = ZOMBIEBUDDY_FILES.iter().find(|f| !game_dir.join(f).is_file()) {
        return Err(format!(
            "The game's folder ({}) has no {}: start the game once with ZombieBuddy on (it puts its files there), then copy them.",
            game_dir.display(),
            missing
        ));
    }
    let mut copied = Vec::new();
    for f in ZOMBIEBUDDY_FILES {
        let target = program_dir.join(f);
        let part = program_dir.join(format!("{}.pzms-new", f));
        std::fs::copy(game_dir.join(f), &part).map_err(|e| format!("Could not copy {}: {}", f, e))?;
        if let Err(e) = std::fs::rename(&part, &target) {
            let _ = std::fs::remove_file(&part);
            return Err(format!("Could not put {} in {} (is a server running from that folder?): {}", f, program_dir.display(), e));
        }
        copied.push(f.to_string());
    }
    crate::diagnostics::log("INFO", &format!("[Servers] ZombieBuddy's files copied from {} to {}: {}", game_dir.display(), program_dir.display(), copied.join(", ")));
    Ok(copied)
}

fn issue(severity: Severity, code: &str, message: String, params: &[(&str, &str)], mod_id: &str) -> HealthIssue {
    HealthIssue {
        params: crate::catalog::issue_params(params),
        details: vec![],
        severity,
        state: crate::catalog::issue_state(severity, code),
        code: code.to_string(),
        mod_id: (!mod_id.is_empty()).then(|| mod_id.to_string()),
        message,
        fixes: Vec::new(),
        related: Vec::new(),
        own_mod: false,
    }
}


#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn temp(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-javamods-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn zb_repair_preserves_original_and_rejects_repeats() {
        let dir = temp("repair");
        let path = dir.join("ProjectZomboid64.json");
        let raw = br#"{"vmArgs":["-Xmx6g"],"other":true}"#;
        fs::write(&path, raw).unwrap();
        assert!(repair_launcher(&dir).is_err());
        for name in ["zbNative.dll","ZombieBuddy.jar"] { fs::write(dir.join(name), b"test").unwrap(); }
        let backup = repair_launcher(&dir).unwrap();
        assert_eq!(fs::read(backup).unwrap(), raw);
        let value: serde_json::Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(value, serde_json::json!({"vmArgs":["-agentlib:zbNative","-Xmx6g"], "other":true}));
        assert!(repair_launcher(&dir).is_err());
        fs::write(&path, b"bad").unwrap();
        assert!(repair_launcher(&dir).is_err());
        assert_eq!(fs::read(path).unwrap(), b"bad");
    }

    fn write_mod(root: &Path, info: &str) {
        fs::create_dir_all(root.join("42")).unwrap();
        fs::write(root.join("42").join("mod.info"), info).unwrap();
    }

    #[test]
    fn a_copy_without_a_marker_differs_only_when_its_files_do() {
        let base = temp("unmarked");
        let (source, copy) = (base.join("source").join("Mod"), base.join("second").join("Mod"));
        write_mod(&source, "id=Mod\nname=Mod\n");
        copy_tree(&source, &copy).unwrap();
        // The same files: the same, whenever the folders themselves were made, and with the
        // Studio's marker in the source (a copy kept for a server has one).
        fs::write(source.join(COPY_MARKER), "{}").unwrap();
        assert!(!unmarked_differs(&copy, &source));
        // A file rewritten to another size (a compatible copy rewrites require paths).
        fs::write(source.join("42").join("mod.info"), "id=Mod\nname=Mod\nversionMax=42.22\n").unwrap();
        assert!(unmarked_differs(&copy, &source));
        // Made the Studio's, it is no longer judged this way: the marker's date decides.
        adopt_unmarked(&copy, "Mod", "", &source).unwrap();
        assert!(!unmarked_differs(&copy, &source));
        assert_eq!(marker_is_stale(&copy, &source), Some(true));
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn a_server_folder_without_zbnative_is_said_with_what_to_do() {
        let _home = crate::zomboid_folder::empty_test_home();
        let base = temp("agent");
        let (game, ded) = (base.join("game"), base.join("dedicated"));
        fs::create_dir_all(&game).unwrap();
        fs::create_dir_all(&ded).unwrap();
        let ini = "Mods=\\ZombieBuddy;\\SomeMod\n";
        let code = |program: &Path, dedicated: bool| agent_issue(ini, program, &game, dedicated).map(|i| i.code);
        assert_eq!(agent_issue("Mods=SomeMod\n", &ded, &game, true).map(|i| i.code), None, "no ZombieBuddy in Mods=");
        assert_eq!(code(&game, false).as_deref(), Some("server_java_no_agent"));
        assert_eq!(code(&ded, true).as_deref(), Some("server_java_no_agent_dedicated_nowhere"));
        for f in ZOMBIEBUDDY_FILES {
            fs::write(game.join(f), b"x").unwrap();
        }
        assert_eq!(code(&game, false), None, "the game's folder has it");
        let i = agent_issue(ini, &ded, &game, true).unwrap();
        assert_eq!(i.code, "server_java_no_agent_dedicated");
        assert!(i.message.contains(&*ded.to_string_lossy()) && i.message.contains(&*game.to_string_lossy()) && i.message.contains("ZombieBuddy.jar"));
        assert!(i.code.starts_with("server_java_"), "server_start's will_not_load lists it");
        // The button's copy: refused onto the game's own folder, then both files, replacing an old jar.
        assert!(copy_agent_files(&game, &game).is_err());
        fs::write(ded.join(ZOMBIEBUDDY_FILES[1]), b"old").unwrap();
        assert_eq!(copy_agent_files(&game, &ded).unwrap(), ZOMBIEBUDDY_FILES.map(String::from).to_vec());
        assert_eq!(fs::read(ded.join(ZOMBIEBUDDY_FILES[1])).unwrap(), b"x");
        assert!(!ded.join(format!("{}.pzms-new", ZOMBIEBUDDY_FILES[0])).exists());
        assert_eq!(code(&ded, true), None);
        let empty = base.join("empty-game");
        fs::create_dir_all(&empty).unwrap();
        assert!(copy_agent_files(&empty, &ded).unwrap_err().contains("start the game once"));
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn the_agent_goes_in_only_when_mods_has_zombiebuddy() {
        assert_eq!(agent_arg_for("Mods=\\ZombieBuddy;\\SomeMod\r\n"), Some(ZOMBIEBUDDY_AGENT_ARG));
        assert_eq!(agent_arg_for("Mods=SomeMod;ZombieBuddy\n"), Some(ZOMBIEBUDDY_AGENT_ARG));
        assert_eq!(agent_arg_for("Mods=SomeMod\nWorkshopItems=ZombieBuddy\n"), None);
        assert_eq!(agent_arg_for("Mods=ZombieBuddyAddon\n"), None);
        assert!(ZOMBIEBUDDY_AGENT_ARG.ends_with("policy=deny-new"), "a server must never wait on the approval window");
    }

    #[test]
    fn java_jars_are_flagged_until_their_hash_is_approved() {
        let _home = crate::zomboid_folder::empty_test_home();
        let base = temp("approve");
        let workshop = base.join("108600");
        let zomboid = base.join("Zomboid");
        fs::create_dir_all(&workshop).unwrap();
        let zb = zomboid.join("mods").join("ZombieBuddy");
        write_mod(&zb, "id=ZombieBuddy\nname=ZombieBuddy\njavaJarFile=../libs/ZombieBuddy.jar\n");
        fs::create_dir_all(zb.join("libs")).unwrap();
        fs::write(zb.join("libs").join("ZombieBuddy.jar"), b"zb").unwrap();
        let kl = zomboid.join("mods").join("SomeMod");
        write_mod(&kl, "id=SomeMod\nname=Some Mod\njavaJarFile=media/java/SomeMod.jar\n");
        fs::create_dir_all(kl.join("42").join("media").join("java")).unwrap();
        let jar = kl.join("42").join("media").join("java").join("SomeMod.jar");
        fs::write(&jar, b"version 1").unwrap();

        let catalog = crate::catalog::build_catalog(&workshop.to_string_lossy(), &zomboid.to_string_lossy(), None);
        let mods = vec!["ZombieBuddy".to_string(), "SomeMod".to_string()];
        let m = catalog.resolve("SomeMod").unwrap();
        assert_eq!(java_jars(m), vec![kl.join("42").join("media/java/SomeMod.jar")]);

        let codes = |a: &[Approval]| java_issues(&catalog, &mods, a).into_iter().map(|i| i.code).collect::<Vec<_>>();
        assert_eq!(codes(&[]), vec!["server_java_not_approved"], "ZombieBuddy's own jar is never asked about");

        let hash = sha256_file(&jar).unwrap();
        assert_eq!(hash.len(), 64);
        let approved = Approval { id: "SomeMod".into(), jar_hash: hash.clone(), decision: true };
        assert!(codes(&[approved.clone()]).is_empty());
        let other_mod = Approval { id: "Other".into(), jar_hash: hash.clone(), decision: true };
        assert_eq!(codes(&[other_mod]), vec!["server_java_not_approved"], "approvals are per mod id");
        let denied = Approval { id: "SomeMod".into(), jar_hash: hash, decision: false };
        assert_eq!(codes(&[denied]), vec!["server_java_denied"]);

        // A mod.info in common/ with its jar in the version folder is found too.
        let vp = zomboid.join("mods").join("Viewpointish");
        fs::create_dir_all(vp.join("common")).unwrap();
        fs::create_dir_all(vp.join("42").join("media").join("java")).unwrap();
        fs::write(vp.join("common").join("mod.info"), "id=Viewpointish\nname=Viewpointish\njavaJarFile=media/java/V.jar\n").unwrap();
        fs::write(vp.join("42").join("media").join("java").join("V.jar"), b"v").unwrap();
        let catalog2 = crate::catalog::build_catalog(&workshop.to_string_lossy(), &zomboid.to_string_lossy(), None);
        let v = catalog2.resolve("Viewpointish").expect("the mod with common/mod.info is listed");
        assert_eq!(java_jars(v).iter().filter(|j| j.is_file()).count(), 1, "{:?} from {:?}", java_jars(v), v.mod_info_path);

        // A rebuilt jar is a new jar.
        fs::write(&jar, b"version 2").unwrap();
        assert_eq!(codes(&[approved.clone()]), vec!["server_java_changed"]);
        write_mod(&zomboid.join("mods").join("Addon"), "id=Addon\nname=Camera Addon\nrequire=\\SomeMod\n");
        let catalog3 = crate::catalog::build_catalog(&workshop.to_string_lossy(), &zomboid.to_string_lossy(), None);
        let issues = java_issues(&catalog3, &["ZombieBuddy".into(), "SomeMod".into(), "Addon".into()], &[approved]);
        assert!(issues.iter().any(|i| i.code == "server_java_dependents"));
        let review = |a: &[Approval]| review_rows(&catalog3, &["Addon".into(), "SomeMod".into()], a, true);
        let current = Approval { id: "SomeMod".into(), jar_hash: sha256_file(&jar).unwrap(), decision: true };
        assert_eq!(review(&[])[0].state, "unknown");
        assert_eq!(review(&[])[0].affected, ["Camera Addon"]);
        assert_eq!(review(&[current.clone()])[0].state, "approved");
        assert_eq!(review(&[Approval { decision: false, ..current.clone() }])[0].state, "denied");
        assert_eq!(review(&[Approval { jar_hash: "older".into(), ..current }])[0].state, "changed");

        // Without ZombieBuddy in Mods= the jar never loads at all.
        let no_zb = java_issues(&catalog, &["SomeMod".to_string()], &[]);
        assert_eq!(no_zb.iter().map(|i| i.code.as_str()).collect::<Vec<_>>(), vec!["server_java_without_zombiebuddy"]);
        write_mod(&kl, "id=SomeMod\nname=Some Mod\njavaJarFile=media/java/server/SomeMod.jar\n");
        assert!(review(&[]).is_empty());
        assert_eq!(review_rows(&catalog3, &mods, &[], false)[0].state, "unreadable");

        // The approvals file as ZombieBuddy writes it.
        let file = base.join("mod_approvals.json");
        fs::write(&file, r#"{"formatVersion":2,"mods":[{"id":"SomeMod","jar_hash":"ABC","decision":true,"author_id":1},{"id":"X","workshop_id":5,"jar_hash":"def","decision":false}]}"#).unwrap();
        assert_eq!(
            read_approvals(&file),
            vec![
                Approval { id: "SomeMod".into(), jar_hash: "abc".into(), decision: true },
                Approval { id: "X".into(), jar_hash: "def".into(), decision: false }
            ]
        );
        assert!(read_approvals(&base.join("missing.json")).is_empty());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn a_half_moved_copy_is_put_right_and_copies_are_made_outside_mods() {
        let base = temp("leftover");
        let zomboid = base.join("Zomboid");
        let mods = zomboid.join("mods");
        // As found on this PC: the mod gone, its complete copy left under the temporary name.
        let left = mods.join(".ZombieBuddy.pzms-copying");
        write_mod(&left, "id=ZombieBuddy\n");
        fs::write(left.join(COPY_MARKER), "{}").unwrap();
        // And one whose mod is still there: the leftover only goes.
        write_mod(&mods.join("NaturesCall"), "id=NC\n");
        write_mod(&mods.join(".NaturesCall.pzms-copying"), "id=NC\n");
        let done = repair_copy_leftovers(&zomboid);
        assert_eq!(done.len(), 2, "{:?}", done);
        assert!(mods.join("ZombieBuddy").join(COPY_MARKER).is_file(), "the copy is back under its name");
        assert!(!left.exists() && !mods.join(".NaturesCall.pzms-copying").exists());

        // A copy now: nothing under mods but the copy itself.
        let ws_root = base.join("108600").join("1").join("mods").join("Wsh");
        write_mod(&ws_root, "id=Wsh\n");
        let w = WorkshopCopy { id: "Wsh".into(), name: "Wsh".into(), source: ws_root.to_string_lossy().to_string(), folder: "Wsh".into(), workshop_id: "1".into(), need: CopyNeed::Missing, required_by: vec![] };
        copy_into_mods(&zomboid, &[w]).unwrap();
        let names: Vec<String> = fs::read_dir(&mods).unwrap().flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
        assert!(names.iter().all(|n| !n.starts_with('.')), "{:?}", names);
        assert!(mods.join("Wsh").join(COPY_MARKER).is_file());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn a_copy_made_by_hand_is_named_kept_when_asked_and_copied_again_once_stale() {
        let _home = crate::zomboid_folder::empty_test_home();
        let base = temp("handcopy");
        let workshop = base.join("108600");
        let zomboid = base.join("Zomboid");
        let ws_root = workshop.join("3396446795").join("mods").join("MoodleFramework");
        write_mod(&ws_root, "id=MoodleFramework\nname=Moodle Framework\n");
        // Copied by hand: the same mod as a real folder in Zomboid/mods, no marker.
        write_mod(&zomboid.join("mods").join("MoodleFramework"), "id=MoodleFramework\nname=Moodle Framework\n");
        let mods = vec!["MoodleFramework".to_string()];
        let catalog = || crate::catalog::build_catalog(&workshop.to_string_lossy(), &zomboid.to_string_lossy(), None);
        let mut servers = std::collections::BTreeMap::new();
        servers.insert("MoodleFramework".to_string(), vec!["myserver".to_string()]);

        let copies = mod_copies(&catalog(), &mods);
        assert_eq!(copies.len(), 1);
        assert_eq!((copies[0].stale, copies[0].workshop_id.as_str()), (None, "3396446795"));
        let issues = mod_copy_issues(&copies, &servers);
        assert_eq!(issues[0].code, "workshop_copy_by_hand");
        assert_eq!(issues[0].state, crate::catalog::IssueState::Recommended);
        assert!(issues[0].message.contains("myserver"), "{}", issues[0].message);
        assert!(matches!(issues[0].fixes[0], crate::catalog::SuggestedFix::AdoptWorkshopCopy { .. }));
        assert!(recopy(&zomboid, &copies[0]).is_err(), "a copy made by hand is not replaced before it is kept");

        // Kept: the Studio's now, up to date, nothing to do.
        adopt_copy(&copies[0]).unwrap();
        let kept = mod_copies(&catalog(), &mods);
        assert_eq!(kept[0].stale, Some(false));
        let issues = mod_copy_issues(&kept, &std::collections::BTreeMap::new());
        assert_eq!((issues[0].code.as_str(), issues[0].state), ("workshop_copy_kept", crate::catalog::IssueState::Handled));

        // The Workshop item updates: worth copying again, and copying again makes it current.
        let dest = zomboid.join("mods").join("MoodleFramework");
        let mut marker = read_marker(&dest).unwrap();
        marker.source_newest = 0;
        fs::write(dest.join(COPY_MARKER), serde_json::to_string(&marker).unwrap()).unwrap();
        let stale = mod_copies(&catalog(), &mods);
        assert_eq!(stale[0].stale, Some(true));
        assert_eq!(mod_copy_issues(&stale, &servers)[0].code, "workshop_copy_stale");
        recopy(&zomboid, &stale[0]).unwrap();
        assert_eq!(mod_copies(&catalog(), &mods)[0].stale, Some(false));

        // A mod only in the Workshop has no copy to speak of.
        fs::remove_dir_all(&dest).unwrap();
        assert!(mod_copies(&catalog(), &mods).is_empty());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn workshop_mods_are_copied_never_linked_and_copies_go_stale() {
        let _home = crate::zomboid_folder::empty_test_home();
        let base = temp("nosteam");
        let workshop = base.join("108600");
        let zomboid = base.join("Zomboid");
        let ws_root = workshop.join("3396446795").join("mods").join("MoodleFramework");
        write_mod(&ws_root, "id=MoodleFramework\nname=Moodle Framework\n");
        fs::create_dir_all(ws_root.join("42").join("media").join("scripts")).unwrap();
        fs::write(ws_root.join("42").join("media").join("scripts").join("a.txt"), "module Base {}").unwrap();
        write_mod(&zomboid.join("mods").join("NaturesCall"), "id=NC_NaturesCall\nname=Nature's Call\nrequire=\\MoodleFramework\n");
        let mods = vec!["MoodleFramework".to_string(), "NC_NaturesCall".to_string()];
        let catalog = || crate::catalog::build_catalog(&workshop.to_string_lossy(), &zomboid.to_string_lossy(), None);

        // With Steam the server downloads it: nothing to copy. Without, it is missing.
        assert!(copies_needed(&catalog(), &mods, false).is_empty());
        let found = copies_needed(&catalog(), &mods, true);
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].need, found[0].folder.as_str(), found[0].workshop_id.as_str()), (CopyNeed::Missing, "MoodleFramework", "3396446795"));
        assert_eq!(found[0].required_by, vec!["Nature's Call"]);
        let issues = copy_issues(&found);
        assert_eq!(issues[0].code, "server_mod_workshop_only");
        assert_eq!(issues[0].params.get("variant").map(String::as_str), Some("required"));

        // Copied: a real folder with its marker, and nothing more to do.
        let made = copy_into_mods(&zomboid, &found).unwrap();
        let dest = zomboid.join("mods").join("MoodleFramework");
        assert_eq!(made, vec![dest.to_string_lossy().to_string()]);
        assert!(!crate::platform::is_reparse_point(&dest) && dest.join("42").join("media").join("scripts").join("a.txt").is_file());
        assert!(dest.join(COPY_MARKER).is_file());
        assert!(copies_needed(&catalog(), &mods, true).is_empty());
        assert!(copy_into_mods(&zomboid, &found).is_err(), "a folder already there is never replaced as missing");

        // The Workshop item updates: the copy is stale (with Steam too: the game loads the copy).
        let mut marker = read_marker(&dest).unwrap();
        marker.source_newest -= 10;
        fs::write(dest.join(COPY_MARKER), serde_json::to_string(&marker).unwrap()).unwrap();
        let stale = copies_needed(&catalog(), &mods, false);
        assert_eq!(stale.iter().map(|w| w.need).collect::<Vec<_>>(), vec![CopyNeed::Stale]);
        assert_eq!(copy_issues(&stale)[0].code, "server_mod_copy_stale");
        copy_into_mods(&zomboid, &stale).unwrap();
        assert!(copies_needed(&catalog(), &mods, false).is_empty(), "copied again, fresh");

        // A copy made by hand (no marker) is the player's: never flagged.
        fs::remove_file(dest.join(COPY_MARKER)).unwrap();
        assert!(copies_needed(&catalog(), &mods, true).is_empty());
        fs::remove_dir_all(&dest).unwrap();

        // A link to the Workshop folder (what an older Studio made) is replaced by a copy.
        #[cfg(target_os = "windows")]
        {
            let out = std::process::Command::new("cmd.exe").arg("/c").arg("mklink").arg("/J").arg(&dest).arg(&ws_root).output().unwrap();
            assert!(out.status.success());
            let linked = copies_needed(&catalog(), &mods, false);
            assert_eq!(linked.iter().map(|w| w.need).collect::<Vec<_>>(), vec![CopyNeed::Linked]);
            assert_eq!(copy_issues(&linked)[0].code, "server_mod_workshop_linked");
            copy_into_mods(&zomboid, &linked).unwrap();
            assert!(!crate::platform::is_reparse_point(&dest) && dest.join(COPY_MARKER).is_file());
            assert!(ws_root.join("42").join("mod.info").is_file(), "the Workshop folder the link pointed to is untouched");
            assert!(copies_needed(&catalog(), &mods, true).is_empty());
        }
        let _ = fs::remove_dir_all(&base);
    }
}
