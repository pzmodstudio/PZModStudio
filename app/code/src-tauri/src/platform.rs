//! What differs between Windows and Linux: program names, the processes running, ending them,
//! folder links and the PC's memory. On Windows each helper does what the Studio always did
//! (tasklist / taskkill / junctions); on Linux it reads `/proc` and uses signals and symlinks.
//! Things only Windows can do (the game window, the event log) say so where they are asked for.

pub mod commands;

use std::path::{Path, PathBuf};
use std::process::Command;

/// The game's own program in its folder: `ProjectZomboid64.exe` on Windows, the `ProjectZomboid64`
/// launcher on Linux (what `projectzomboid.sh` starts; it runs the JVM inside itself).
pub const GAME_EXE: &str = if cfg!(windows) { "ProjectZomboid64.exe" } else { "ProjectZomboid64" };

/// Java's program name inside `jre64/bin`.
pub const JAVA_EXE: &str = if cfg!(windows) { "java.exe" } else { "java" };

/// The separator of a Java class path or library path.
pub const PATH_LIST_SEP: &str = if cfg!(windows) { ";" } else { ":" };

/// The program that starts the game from its folder. On Linux the `projectzomboid.sh` script when
/// it is there (it sets the library paths the launcher needs), else the launcher itself.
pub fn game_launcher(install_dir: &Path) -> PathBuf {
    if cfg!(windows) {
        return install_dir.join(GAME_EXE);
    }
    let script = install_dir.join("projectzomboid.sh");
    if script.is_file() {
        script
    } else {
        install_dir.join(GAME_EXE)
    }
}

/// A command started from the Studio opens no console window (Windows' CREATE_NO_WINDOW).
pub fn no_window(cmd: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd
}

/// One running process.
#[derive(Debug, Clone, Default)]
pub struct Proc {
    pub pid: u32,
    /// The program's file name ("ProjectZomboid64.exe", "java").
    pub name: String,
    /// The command line, arguments separated by spaces.
    pub cmd: String,
    /// Resident memory in bytes.
    pub rss: u64,
    /// CPU time used so far, in 100-ns units (Windows' unit, which `resources` counts in).
    pub cpu_100ns: u64,
    /// Seconds since it started.
    pub up_secs: u64,
    pub ppid: u32,
}

#[cfg(unix)]
mod linux {
    use super::Proc;
    use std::path::Path;

    fn clock_ticks() -> u64 {
        // sysconf(_SC_CLK_TCK) is 100 on every Linux the game runs on.
        100
    }

    fn boot_uptime() -> f64 {
        std::fs::read_to_string("/proc/uptime")
            .ok()
            .and_then(|t| t.split_whitespace().next().and_then(|v| v.parse().ok()))
            .unwrap_or(0.0)
    }

    pub fn read(pid: u32) -> Option<Proc> {
        let base = Path::new("/proc").join(pid.to_string());
        let stat = std::fs::read_to_string(base.join("stat")).ok()?;
        // "pid (comm) state ppid ..." — comm may hold spaces and parentheses: split at the last ')'.
        let close = stat.rfind(')')?;
        let comm = stat[stat.find('(')? + 1..close].to_string();
        let fields: Vec<&str> = stat[close + 1..].split_whitespace().collect();
        let num = |i: usize| fields.get(i).and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
        // fields[0] is the state (stat field 3): ppid = 4, utime = 14, stime = 15, starttime = 22.
        let ppid = num(1) as u32;
        let ticks = clock_ticks();
        let cpu_100ns = (num(11) + num(12)) * 10_000_000 / ticks;
        let up_secs = (boot_uptime() - num(19) as f64 / ticks as f64).max(0.0) as u64;
        let rss_pages = std::fs::read_to_string(base.join("statm"))
            .ok()
            .and_then(|t| t.split_whitespace().nth(1).and_then(|v| v.parse::<u64>().ok()))
            .unwrap_or(0);
        let cmd = std::fs::read(base.join("cmdline"))
            .map(|b| {
                b.split(|c| *c == 0).filter(|a| !a.is_empty()).map(|a| {
                    let arg = String::from_utf8_lossy(a);
                    if arg.contains([' ', '\t']) { format!("\"{arg}\"") } else { arg.into_owned() }
                }).collect::<Vec<_>>().join(" ")
            })
            .unwrap_or_default();
        // The program's file name: the executable's, else the first argument's, else comm (15 chars).
        let name = std::fs::read_link(base.join("exe"))
            .ok()
            .and_then(|p| p.file_name().map(|n| n.to_string_lossy().trim_end_matches(" (deleted)").to_string()))
            .or_else(|| cmd.split(' ').next().and_then(|a| Path::new(a).file_name()).map(|n| n.to_string_lossy().to_string()))
            .filter(|n| !n.is_empty())
            .unwrap_or(comm);
        Some(Proc { pid, name, cmd, rss: rss_pages * 4096, cpu_100ns, up_secs, ppid })
    }

    pub fn all() -> Vec<Proc> {
        std::fs::read_dir("/proc")
            .map(|d| d.flatten().filter_map(|e| e.file_name().to_str().and_then(|n| n.parse::<u32>().ok())).filter_map(read).collect())
            .unwrap_or_default()
    }
}

/// Every process on this PC (Linux: from /proc). On Windows only the game's and Java's are
/// listed, through the callers' own tools; this returns nothing there.
pub fn processes() -> Vec<Proc> {
    #[cfg(unix)]
    {
        linux::all()
    }
    #[cfg(not(unix))]
    {
        Vec::new()
    }
}

/// The process with that id, when it runs (Linux only; None on Windows).
pub fn process(pid: u32) -> Option<Proc> {
    #[cfg(unix)]
    {
        linux::read(pid)
    }
    #[cfg(not(unix))]
    {
        let _ = pid;
        None
    }
}

pub(crate) fn java_image(name: &str) -> bool {
    matches!(name.to_ascii_lowercase().as_str(), "java" | "java.exe" | "javaw.exe")
}

pub(crate) fn java_entry(cmd: &str) -> Option<String> {
    let mut args = crate::server_manager::mp_test::split_args(cmd).into_iter();
    args.next()?;
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "-cp" | "-classpath" | "--class-path" | "-p" | "--module-path" | "--upgrade-module-path"
            | "--add-modules" | "--limit-modules" | "--add-reads" | "--add-exports" | "--add-opens"
            | "--patch-module" | "--enable-native-access" => { args.next()?; }
            "-jar" | "--module" | "-m" | "--source" | "--dry-run" | "-version" | "--version" | "-help" | "--help" | "--list-modules" => return None,
            _ if arg.starts_with("--module=") || arg.starts_with("--source=") => return None,
            _ if arg.starts_with('-') => {}
            _ => return Some(arg),
        }
    }
    None
}

pub fn is_game_process(name: &str, cmd: &str) -> bool {
    matches!(name.to_ascii_lowercase().as_str(), "projectzomboid64.exe" | "projectzomboid64" | "projectzomboid32")
        || (java_image(name) && java_entry(cmd).as_deref() == Some("zombie.gameStates.MainScreenState"))
}

#[derive(Clone)]
pub(crate) struct Client {
    pub pid: u32,
    pub image: String,
    pub heap: Option<u64>,
}

impl Client {
    pub fn memory_limit(&self, configured: Option<u64>) -> Option<u64> {
        if java_image(&self.image) { self.heap } else { configured }
    }
}

#[cfg(windows)]
fn java_clients(candidates: &[(u32, String)]) -> Vec<Client> {
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    type Verdicts = HashMap<(u32, u64), Option<Client>>;
    static CACHE: OnceLock<Mutex<Verdicts>> = OnceLock::new();
    let mut cache = CACHE.get_or_init(Default::default).lock().unwrap_or_else(|e| e.into_inner());
    let keys: Vec<_> = candidates.iter().filter(|(_, name)| java_image(name))
        .filter_map(|(pid, _)| Some((*pid, process_creation_time(*pid)?))).collect();
    cache.retain(|k, _| keys.contains(k));
    let unknown: Vec<_> = keys.iter().filter(|k| !cache.contains_key(*k)).map(|k| k.0).collect();
    if !unknown.is_empty() {
        let script = r#"$ErrorActionPreference='Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$rows = @(Get-CimInstance Win32_Process -Filter "Name='java.exe' OR Name='javaw.exe'" | Where-Object { $_.CommandLine } | ForEach-Object {
  $line = if ($_.CommandLine.Contains('zombie.gameStates.MainScreenState')) { $_.CommandLine } else { '' }
  [pscustomobject]@{pid=[uint32]$_.ProcessId;name=$_.Name;cmd=$line}
})
ConvertTo-Json -InputObject $rows -Compress"#;
        #[derive(serde::Deserialize)]
        struct Row { pid: u32, name: String, cmd: String }
        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-NonInteractive", "-Command", script]);
        if let Ok(out) = crate::child_process::run_with_deadline(no_window(&mut cmd), std::time::Duration::from_secs(4)) {
            for row in serde_json::from_slice::<Vec<Row>>(&out.stdout).unwrap_or_default() {
                if !unknown.contains(&row.pid) || !java_image(&row.name) { continue; }
                let Some(created) = process_creation_time(row.pid) else { continue };
                let key = (row.pid, created);
                if !keys.contains(&key) { continue; }
                let found = is_game_process(&row.name, &row.cmd).then(|| Client {
                    pid: row.pid, image: row.name, heap: crate::server_manager::mp_test::xmx_mb(&row.cmd),
                });
                cache.insert(key, found);
            }
        }
    }
    cache.values().flatten().cloned().collect()
}

pub(crate) fn game_clients() -> Vec<Client> {
    #[cfg(windows)]
    {
        let rows = crate::resources::client_candidates().unwrap_or_else(tasklist_candidates);
        let mut clients = java_clients(&rows);
        clients.extend(rows.into_iter().filter(|(_, name)| name.eq_ignore_ascii_case(GAME_EXE))
            .map(|(pid, image)| Client { pid, image, heap: None }));
        clients.sort_by_key(|c| process_creation_time(c.pid).unwrap_or(u64::MAX));
        clients
    }
    #[cfg(not(windows))]
    {
        let mut games: Vec<Proc> = processes().into_iter().filter(|p| is_game_process(&p.name, &p.cmd)).collect();
        games.sort_by(|a, b| b.up_secs.cmp(&a.up_secs));
        games.into_iter().map(|p| Client { pid:p.pid, image:p.name, heap:crate::server_manager::mp_test::xmx_mb(&p.cmd) }).collect()
    }
}

pub fn game_pids() -> Vec<u32> {
    game_clients().into_iter().map(|c| c.pid).collect()
}

#[cfg(windows)]
fn tasklist_candidates() -> Vec<(u32, String)> {
    let mut cmd = Command::new("tasklist");
    cmd.args(["/FO", "CSV", "/NH"]);
    let Ok(out) = crate::child_process::run_with_deadline(no_window(&mut cmd), crate::child_process::QUICK_TOOL) else { return Vec::new() };
    String::from_utf8_lossy(&out.stdout).lines().filter_map(|l| {
        let mut cols = l.split(',').map(|c| c.trim().trim_matches('"'));
        let name = cols.next()?;
        let pid = cols.next()?.parse::<u32>().ok()?;
        (name.eq_ignore_ascii_case(GAME_EXE) || java_image(name)).then(|| (pid, name.to_string()))
    }).collect()
}

/// The lowercase program name of a running process, or None when no process has that id.
pub fn process_image_name(pid: u32) -> Option<String> {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("tasklist");
        cmd.args(["/FI", &format!("PID eq {}", pid), "/FO", "CSV", "/NH"]);
        no_window(&mut cmd);
        let output = crate::child_process::run_with_deadline(&mut cmd, crate::child_process::QUICK_TOOL).ok()?;
        let text = String::from_utf8_lossy(&output.stdout);
        let line = text.lines().find(|l| l.starts_with('"'))?;
        let mut cols = line.split(',').map(|c| c.trim_matches('"'));
        let image = cols.next()?.to_lowercase();
        let listed_pid = cols.next()?.parse::<u32>().ok()?;
        (listed_pid == pid).then_some(image)
    }
    #[cfg(not(windows))]
    {
        process(pid).map(|p| p.name.to_lowercase())
    }
}

#[cfg(windows)]
fn process_creation_time(pid: u32) -> Option<u64> {
    {
        use windows_sys::Win32::Foundation::{CloseHandle, FILETIME};
        use windows_sys::Win32::System::Threading::{GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
        // SAFETY: the handle is checked and closed; the FILETIMEs are zeroed.
        unsafe {
            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if handle.is_null() {
                return None;
            }
            let (mut created, mut exited, mut kernel, mut user): (FILETIME, FILETIME, FILETIME, FILETIME) = std::mem::zeroed();
            let ok = GetProcessTimes(handle, &mut created, &mut exited, &mut kernel, &mut user) != 0;
            CloseHandle(handle);
            if !ok {
                return None;
            }
            // 100-ns units since 1601-01-01.
            let ft = ((created.dwHighDateTime as u64) << 32) | created.dwLowDateTime as u64;
            Some(ft)
        }
    }
}

pub fn process_started_unix(pid: u32) -> Option<u64> {
    #[cfg(windows)]
    {
        (process_creation_time(pid)? / 10_000_000).checked_sub(11_644_473_600)
    }
    #[cfg(not(windows))]
    {
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
        process(pid).map(|p| now.saturating_sub(p.up_secs))
    }
}

/// Ends a process; `tree` also ends the processes it started, `force` without asking it first
/// (taskkill /F; SIGKILL instead of SIGTERM). Ok when it is gone or was not running.
pub fn kill(pid: u32, tree: bool, force: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("taskkill");
        if force {
            cmd.arg("/F");
        }
        if tree {
            cmd.arg("/T");
        }
        cmd.args(["/PID", &pid.to_string()]);
        no_window(&mut cmd);
        let out = crate::child_process::run_with_deadline(&mut cmd, crate::child_process::QUICK_TOOL).map_err(|e| format!("Failed to run taskkill: {}", e))?;
        if out.status.success() || process_image_name(pid).is_none() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
    #[cfg(not(windows))]
    {
        let mut targets = vec![pid];
        if tree {
            // Children first found breadth-first from the whole process list.
            let all = processes();
            let mut i = 0;
            while i < targets.len() {
                let parent = targets[i];
                targets.extend(all.iter().filter(|p| p.ppid == parent && !targets.contains(&p.pid)).map(|p| p.pid).collect::<Vec<_>>());
                i += 1;
            }
        }
        let signal = if force { "-KILL" } else { "-TERM" };
        let out = crate::child_process::run_with_deadline(Command::new("kill").arg(signal).args(targets.iter().map(|p| p.to_string())), crate::child_process::QUICK_TOOL)
            .map_err(|e| format!("Failed to run kill: {}", e))?;
        if out.status.success() || process(pid).is_none() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
}

/// A folder link at `link` to `target`: a directory junction on Windows (no admin rights needed),
/// a symbolic link on Linux.
pub fn link_dir(link: &Path, target: &Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("cmd.exe");
        cmd.args(["/c", "mklink", "/J"]).arg(link).arg(target);
        no_window(&mut cmd);
        let out = crate::child_process::run_with_deadline(&mut cmd, crate::child_process::QUICK_TOOL)?;
        if out.status.success() {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stdout).trim().to_string())
        }
    }
    #[cfg(not(windows))]
    {
        std::os::unix::fs::symlink(target, link).map_err(|e| e.to_string())
    }
}

pub fn is_link(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|m| m.file_type().is_symlink())
}

pub fn is_link_or_unreadable(path: &Path) -> bool {
    std::fs::symlink_metadata(path).map(|m| m.file_type().is_symlink()).unwrap_or(true)
}

pub fn is_reparse_meta(meta: &std::fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
        meta.file_type().is_symlink() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
    }
    #[cfg(not(windows))]
    {
        meta.file_type().is_symlink()
    }
}

pub fn is_reparse_point(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|m| is_reparse_meta(&m))
}

pub fn is_reparse_point_or_unreadable(path: &Path) -> bool {
    std::fs::symlink_metadata(path).map(|m| is_reparse_meta(&m)).unwrap_or(true)
}

/// The PC's physical memory and what is free of it, in bytes; (0, 0) when unknown.
pub fn memory_bytes() -> (u64, u64) {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
        let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
        status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        // SAFETY: a zeroed MEMORYSTATUSEX with its length set, as the call asks.
        if unsafe { GlobalMemoryStatusEx(&mut status) } == 0 {
            return (0, 0);
        }
        (status.ullTotalPhys, status.ullAvailPhys)
    }
    #[cfg(not(windows))]
    {
        let Ok(text) = std::fs::read_to_string("/proc/meminfo") else { return (0, 0) };
        let kb = |key: &str| {
            text.lines()
                .find_map(|l| l.strip_prefix(key).map(|v| v.trim().trim_end_matches("kB").trim().parse::<u64>().unwrap_or(0)))
                .unwrap_or(0)
        };
        (kb("MemTotal:") * 1024, kb("MemAvailable:") * 1024)
    }
}

/// Free and total bytes of the drive holding `path` (Linux: `df`); None when unknown.
#[cfg(not(windows))]
pub fn disk_space(path: &Path) -> Option<(u64, u64)> {
    let out = crate::child_process::run_with_deadline(Command::new("df").args(["-P", "-B1"]).arg(path), crate::child_process::QUICK_TOOL).ok()?;
    let text = String::from_utf8_lossy(&out.stdout);
    let cols: Vec<&str> = text.lines().nth(1)?.split_whitespace().collect();
    let total = cols.get(1)?.parse::<u64>().ok()?;
    let free = cols.get(3)?.parse::<u64>().ok()?;
    Some((free, total))
}

pub fn has_extension(path: &str, allowed: &[&str]) -> bool {
    std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| allowed.iter().any(|a| e.eq_ignore_ascii_case(a)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_game_is_the_launcher_or_java_running_its_main_class() {
        assert!(is_game_process("ProjectZomboid64.exe", ""));
        assert!(is_game_process("ProjectZomboid64", "./ProjectZomboid64 -debug"));
        assert!(is_game_process("java", "java -cp projectzomboid.jar zombie.gameStates.MainScreenState"));
        assert!(!is_game_process("java", "java -cp projectzomboid.jar zombie.network.GameServer"));
        assert!(!is_game_process("bash", "bash projectzomboid.sh"));
        assert!(!is_game_process("java-test.exe", "javaw.exe zombie.gameStates.MainScreenState"));
        assert!(is_game_process("JAVA.EXE", r#""F:\Path with space\java.exe" -Xmx4g -classpath ".;game file.jar" "zombie.gameStates.MainScreenState" -debug"#));
        assert!(is_game_process("javaw.exe", "javaw.exe --add-opens java.base/java.util=ALL-UNNAMED zombie.gameStates.MainScreenState"));
        for cmd in [
            "", "java.exe zombie.gameStates.MainScreenStateTest", "javaw.exe -cp zombie.gameStates.MainScreenState unrelated.Main",
            "java.exe -jar game.jar zombie.gameStates.MainScreenState", "java.exe other.Main zombie.gameStates.MainScreenState",
            "java.exe -Dtest=zombie.gameStates.MainScreenState zombie.network.GameServer -servername myserver",
        ] {
            assert!(!is_game_process("javaw.exe", cmd));
        }
    }

    #[test]
    fn a_java_client_never_inherits_the_launchers_heap() {
        let mut c = Client { pid: 1, image:"javaw.exe".into(), heap:None };
        assert_eq!(c.memory_limit(Some(4096)), None);
        c.heap = Some(8192);
        assert_eq!(c.memory_limit(Some(4096)), Some(8192));
        c.image = GAME_EXE.into();
        assert_eq!(c.memory_limit(Some(4096)), Some(4096));
    }

    fn link_fixture(tag: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("pzms-links-{}-{}", tag, std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("real")).unwrap();
        std::fs::write(root.join("real").join("file.txt"), "x").unwrap();
        root
    }

    fn take_down(root: &Path, links: &[&str]) {
        for l in links {
            let _ = std::fs::remove_dir(root.join(l)).or_else(|_| std::fs::remove_file(root.join(l)));
        }
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn a_folder_link_is_a_link_and_a_reparse_point() {
        let root = link_fixture("junction");
        link_dir(&root.join("linked"), &root.join("real")).unwrap();
        let p = root.join("linked");
        assert!(is_link(&p));
        assert!(is_reparse_point(&p));
        assert!(is_reparse_point_or_unreadable(&p));
        assert!(is_link_or_unreadable(&p));
        assert!(is_reparse_meta(&std::fs::symlink_metadata(&p).unwrap()));
        assert!(!is_link(&root.join("linked").join("file.txt")), "a file reached through a link is not one");
        take_down(&root, &["linked"]);
    }

    #[test]
    fn a_real_folder_or_file_is_neither_and_a_missing_one_counts_only_where_unreadable_does() {
        let root = link_fixture("real");
        for p in [root.join("real"), root.join("real").join("file.txt")] {
            assert!(!is_link(&p) && !is_reparse_point(&p) && !is_reparse_point_or_unreadable(&p) && !is_link_or_unreadable(&p), "{}", p.display());
        }
        let gone = root.join("gone");
        assert!(!is_link(&gone) && !is_reparse_point(&gone));
        assert!(is_reparse_point_or_unreadable(&gone) && is_link_or_unreadable(&gone));
        take_down(&root, &[]);
    }

    #[test]
    fn a_symbolic_link_is_a_link_and_a_reparse_point_where_one_can_be_made() {
        let root = link_fixture("symlink");
        #[cfg(windows)]
        let made = std::os::windows::fs::symlink_dir(root.join("real"), root.join("sym")).and_then(|_| std::os::windows::fs::symlink_file(root.join("real").join("file.txt"), root.join("sym.txt")));
        #[cfg(not(windows))]
        let made = std::os::unix::fs::symlink(root.join("real"), root.join("sym")).and_then(|_| std::os::unix::fs::symlink(root.join("real").join("file.txt"), root.join("sym.txt")));
        match made {
            Ok(()) => {
                for p in [root.join("sym"), root.join("sym.txt")] {
                    assert!(is_link(&p) && is_reparse_point(&p), "{}", p.display());
                }
            }
            Err(e) => {
                assert!(cfg!(windows), "{}", e);
                eprintln!("symbolic links cannot be made on this PC ({}); only the junction test covers links", e);
            }
        }
        take_down(&root, &["sym", "sym.txt"]);
    }

    #[test]
    fn this_process_is_listed_with_its_memory() {
        if cfg!(windows) {
            return;
        }
        let me = process(std::process::id()).expect("own process");
        assert!(me.rss > 0);
        assert!(process_image_name(std::process::id()).is_some());
        assert!(memory_bytes().0 > 0);
    }
}
