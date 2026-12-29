use serde::Serialize;
use std::path::Path;

const NATIVE_MB: u64 = 4096;
const PEAK_SESSIONS: usize = 5;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct CommitCheck {
    pub free_mb: u64,
    pub xmx_mb: u64,
    pub needed_mb: u64,
    pub peak_mb: Option<u64>,
    pub short: bool,
}

pub fn evaluate(free_mb: u64, xmx_mb: u64, peak_mb: Option<u64>) -> CommitCheck {
    let needed_mb = (xmx_mb + NATIVE_MB).max(peak_mb.unwrap_or(0));
    CommitCheck { free_mb, xmx_mb, needed_mb, peak_mb, short: free_mb < needed_mb }
}

pub fn xmx_in(launch_json: &str) -> Option<u64> {
    let value: serde_json::Value = serde_json::from_str(launch_json).ok()?;
    value
        .get("vmArgs")?
        .as_array()?
        .iter()
        .filter_map(|a| a.as_str())
        .find_map(crate::game_memory::parse_xmx)
}

fn leading_number(text: &str) -> Option<u64> {
    let digits: String = text.chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse().ok()
}

fn trailing_number(text: &str) -> Option<u64> {
    let start = text.rfind(|c: char| !c.is_ascii_digit()).map(|i| i + 1).unwrap_or(0);
    text[start..].parse().ok()
}

fn committed_in_line(line: &str) -> Option<u64> {
    const SAMPLE: &str = "process MiB committed ";
    if let Some(at) = line.find(SAMPLE) {
        let rest = &line[at + SAMPLE.len()..];
        let peak = rest.find("(peak ").and_then(|p| leading_number(&rest[p + "(peak ".len()..]));
        return leading_number(rest).max(peak);
    }
    if line.contains("process memory jumped") {
        let end = line.find(" MiB committed")?;
        return trailing_number(&line[..end]);
    }
    None
}

pub fn peak_committed_mb(text: &str) -> Option<u64> {
    text.lines().filter_map(committed_in_line).max()
}

fn session_peak_mb(z_dir: &Path, logs: &[String]) -> Option<u64> {
    logs.iter()
        .filter_map(|rel| std::fs::read(z_dir.join(rel)).ok())
        .filter_map(|bytes| peak_committed_mb(&String::from_utf8_lossy(&bytes)))
        .max()
}

pub fn list_peak_mb(zomboid: &Path, catalog: &crate::catalog::ModCatalog, active: &[String]) -> Option<u64> {
    if let Err(e) = crate::rules::learned::learn(zomboid, catalog) {
        crate::diagnostics::log("WARN", &format!("Could not learn the newest session before Play: {}", e));
    }
    let learned = crate::rules::brain::learned_under_ids_now(zomboid, catalog);
    session_peak_mb(zomboid, &crate::rules::brain::same_list_logs(&learned, active, PEAK_SESSIONS))
}

#[cfg(windows)]
pub(crate) fn free_commit_mb() -> Option<u64> {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    if unsafe { GlobalMemoryStatusEx(&mut status) } == 0 {
        return None;
    }
    Some(status.ullAvailPageFile / (1024 * 1024))
}

#[cfg(not(windows))]
pub(crate) fn free_commit_mb() -> Option<u64> {
    None
}

pub fn check(build_dir: &str, peak_mb: Option<u64>) -> Option<CommitCheck> {
    let text = std::fs::read_to_string(Path::new(build_dir).join("ProjectZomboid64.json")).ok()?;
    Some(evaluate(free_commit_mb()?, xmx_in(&text)?, peak_mb))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn short_when_free_is_under_xmx_plus_native() {
        let c = evaluate(12_000, 10_240, None);
        assert_eq!(c.needed_mb, 14_336);
        assert!(c.short);
        assert!(!evaluate(14_336, 10_240, None).short);
    }

    #[test]
    fn a_peak_above_xmx_plus_native_is_what_is_needed() {
        let c = evaluate(18_000, 10_240, Some(21_300));
        assert_eq!(c.needed_mb, 21_300);
        assert_eq!(c.peak_mb, Some(21_300));
        assert!(c.short);
        let low = evaluate(15_000, 10_240, Some(9_000));
        assert_eq!(low.needed_mb, 14_336);
        assert!(!low.short);
    }

    #[test]
    fn reads_xmx_from_the_launch_file() {
        let json = r#"{"vmArgs":["-Djava.awt.headless=true","-Xmx10240m","-Xms1g"]}"#;
        assert_eq!(xmx_in(json), Some(10_240));
        assert_eq!(xmx_in(r#"{"vmArgs":["-Xms1g"]}"#), None);
        assert_eq!(xmx_in("nope"), None);
    }

    #[test]
    fn the_highest_committed_memory_of_either_line_is_the_peak() {
        let log = "\
[01-01-30 10:00:00.000] LOG  : General      f:0> textures 10/10, sound files 5/5 | process MiB committed 9000 (peak 12500), heap used 4000 of 10240, direct buffers 300 | system MiB free physical 8000, commit left 9000 | gc Shenandoah
[01-01-30 10:05:00.000] WARN : General      f:0> process memory jumped +2100 MiB in 4.5 s: 14800 MiB committed, 1100 MiB of the system's commit left.
[01-01-30 10:06:00.000] LOG  : General      f:0> textures 10/10, sound files 5/5 | process MiB committed 13900 (peak 14200), heap used 6000 of 10240, direct buffers 300 | system MiB free physical 2000, commit left 3000 | gc Shenandoah
[01-01-30 10:07:00.000] LOG  : General      f:0> an unrelated line with 99999 MiB in it
";
        assert_eq!(peak_committed_mb(log), Some(14_800));
        assert_eq!(peak_committed_mb("process MiB committed 7000 (peak 7300), heap used 1 of 2"), Some(7_300));
        assert_eq!(peak_committed_mb("process memory jumped +500 MiB in 1.0 s: 6100 MiB committed, 900 MiB of the system's commit left."), Some(6_100));
        assert_eq!(peak_committed_mb("nothing about memory here"), None);
    }

    const LIST: [&str; 7] = ["ModA", "ModB", "ModC", "ModD", "ModE", "ModF", "ModG"];

    fn session_log(day: u32, peak: u64, filler: usize) -> String {
        let mut text = format!("[{:02}-12-26 10:00:00.000] LOG  : General      f:0> version=42.22.2 3d39148846 demo\n", day);
        for m in LIST {
            text.push_str(&format!("[{:02}-12-26 10:00:01.000] LOG  : Mod          f:0> loading {}.\n", day, m));
        }
        for i in 0..filler {
            text.push_str(&format!("[{:02}-12-26 10:{:02}:00.000] LOG  : General      f:0> textures 10/10, sound files 5/5 | process MiB committed {} (peak {}), heap used 4000 of 10240, direct buffers 300 | system MiB free physical 8000, commit left 9000 | gc Shenandoah\n", day, i % 60, peak / 2, peak / 2));
        }
        text.push_str(&format!("[{:02}-12-26 10:59:00.000] WARN : General      f:0> process memory jumped +2100 MiB in 4.5 s: {} MiB committed, 100 MiB of the system's commit left.\n", day, peak));
        text
    }

    fn temp_zomboid(tag: &str) -> std::path::PathBuf {
        let z = std::env::temp_dir().join(format!("pzms_play_peak_{}_{}_{}", tag, std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        std::fs::create_dir_all(z.join("Logs")).unwrap();
        z
    }

    #[test]
    fn a_session_the_brain_has_not_read_yet_counts_before_play_and_only_once() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = temp_zomboid("once");
        let catalog = crate::catalog::ModCatalog::default();
        let active: Vec<String> = LIST.iter().map(|m| m.to_string()).collect();
        std::fs::write(z.join("Logs").join("2026-12-10_10-00_DebugLog.txt"), session_log(10, 12_000, 3)).unwrap();
        assert_eq!(list_peak_mb(&z, &catalog, &active), Some(12_000));
        let crashed = z.join("Logs").join("2026-12-11_10-00_DebugLog.txt");
        std::fs::write(&crashed, session_log(11, 21_000, 3)).unwrap();
        assert_eq!(list_peak_mb(&z, &catalog, &active), Some(21_000), "the crash just before Play is read first");
        let mut grown = session_log(11, 21_000, 3);
        grown.push_str("[11-12-26 11:00:00.000] WARN : General      f:0> process memory jumped +900 MiB in 1.0 s: 23000 MiB committed, 10 MiB of the system's commit left.\n");
        std::fs::write(&crashed, grown).unwrap();
        std::fs::File::options().write(true).open(&crashed).unwrap().set_modified(std::time::SystemTime::now() - std::time::Duration::from_secs(600)).unwrap();
        assert_eq!(list_peak_mb(&z, &catalog, &active), Some(23_000));
        assert_eq!(list_peak_mb(&z, &catalog, &active), Some(23_000));
        let learned = crate::rules::learned::load(&z);
        assert_eq!(learned.sessions.len(), 2, "a session read again is the same session");
        assert_eq!(learned.files.get("Logs/2026-12-11_10-00_DebugLog.txt").copied(), std::fs::metadata(&crashed).ok().map(|m| m.len()), "the grown log was read again");
        let _ = std::fs::remove_dir_all(&z);
    }

    #[test]
    #[ignore]
    fn time_learning_a_crash_sized_log_before_play() {
        let z = temp_zomboid("time");
        let catalog = crate::catalog::ModCatalog::default();
        let active: Vec<String> = LIST.iter().map(|m| m.to_string()).collect();
        let text = session_log(12, 22_000, 200_000);
        std::fs::write(z.join("Logs").join("2026-12-12_10-00_DebugLog.txt"), &text).unwrap();
        let first = std::time::Instant::now();
        let peak = list_peak_mb(&z, &catalog, &active);
        let first = first.elapsed();
        let again = std::time::Instant::now();
        list_peak_mb(&z, &catalog, &active);
        let again = again.elapsed();
        println!("log {} MB: first check {} ms, nothing new {} ms", text.len() / (1024 * 1024), first.as_millis(), again.as_millis());
        assert_eq!(peak, Some(22_000));
        let _ = std::fs::remove_dir_all(&z);
    }

    #[test]
    fn the_peak_is_the_highest_of_the_logs_given() {
        let z = std::env::temp_dir().join(format!("pzms_commit_peak_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&z);
        std::fs::create_dir_all(z.join("Logs")).unwrap();
        std::fs::write(z.join("Logs").join("a_DebugLog.txt"), "x | process MiB committed 8000 (peak 11000), heap used 1 of 2\n").unwrap();
        std::fs::write(z.join("console.txt"), "process memory jumped +1 MiB in 1.0 s: 16000 MiB committed, 1 MiB of the system's commit left.\n").unwrap();
        std::fs::write(z.join("Logs").join("b_DebugLog.txt"), "no memory lines\n").unwrap();
        let logs = |names: &[&str]| names.iter().map(|n| n.to_string()).collect::<Vec<_>>();
        assert_eq!(session_peak_mb(&z, &logs(&["Logs/a_DebugLog.txt", "console.txt"])), Some(16_000));
        assert_eq!(session_peak_mb(&z, &logs(&["Logs/a_DebugLog.txt", "Logs/b_DebugLog.txt"])), Some(11_000));
        assert_eq!(session_peak_mb(&z, &logs(&["Logs/b_DebugLog.txt", "Logs/gone.txt"])), None);
        assert_eq!(session_peak_mb(&z, &[]), None);
        let _ = std::fs::remove_dir_all(&z);
    }
}
