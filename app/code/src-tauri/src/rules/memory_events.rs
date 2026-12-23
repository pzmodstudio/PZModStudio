use std::sync::Mutex;
use std::time::{Duration, Instant};

const NEAR_SECS: u64 = 300;
const CACHE: Duration = Duration::from_secs(60);

static LAST: Mutex<Option<(Instant, Vec<u64>)>> = Mutex::new(None);

fn between<'a>(block: &'a str, open: &str, close: &str) -> Option<&'a str> {
    let from = block.find(open)? + open.len();
    let len = block[from..].find(close)?;
    Some(&block[from..from + len])
}

fn block_time(block: &str) -> Option<u64> {
    let stamp = between(block, "SystemTime='", "'")?;
    let base = stamp.split('.').next()?.trim_end_matches('Z');
    let t = chrono::NaiveDateTime::parse_from_str(base, "%Y-%m-%dT%H:%M:%S").ok()?;
    Some(t.and_utc().timestamp().max(0) as u64)
}

fn block_counts(block: &str) -> bool {
    match between(block, "<EventID", "</EventID>").and_then(|v| v.rsplit('>').next()).map(str::trim) {
        Some("2004") => true,
        Some("26") => block.to_ascii_lowercase().contains("c000012d"),
        _ => false,
    }
}

pub fn parse_events(text: &str) -> Vec<u64> {
    text.split("<Event ").filter(|b| block_counts(b)).filter_map(block_time).collect()
}

pub fn near(events: &[u64], last_line: u64) -> bool {
    last_line > 0 && events.iter().any(|e| e.abs_diff(last_line) <= NEAR_SECS)
}

#[cfg(windows)]
fn read_log() -> Vec<u64> {
    use std::os::windows::process::CommandExt;
    let out = crate::child_process::run_with_deadline(
        std::process::Command::new("wevtutil")
            .args(["qe", "System", "/q:*[System[(EventID=26 or EventID=2004)]]", "/c:20", "/rd:true", "/f:xml"])
            .creation_flags(0x0800_0000),
        crate::child_process::SLOW_TOOL,
    );
    match out {
        Ok(o) if o.status.success() => parse_events(&String::from_utf8_lossy(&o.stdout)),
        _ => Vec::new(),
    }
}

#[cfg(not(windows))]
fn read_log() -> Vec<u64> {
    Vec::new()
}

pub fn windows_ran_out_near(last_line: u64) -> bool {
    let Ok(mut cache) = LAST.lock() else { return false };
    if cache.as_ref().is_none_or(|(at, _)| at.elapsed() > CACHE) {
        *cache = Some((Instant::now(), read_log()));
    }
    cache.as_ref().is_some_and(|(_, events)| near(events, last_line))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = "<Event xmlns='x'><System><Provider Name='Application Popup'/><EventID>26</EventID><TimeCreated SystemTime='2026-12-15T23:23:00.9819473Z'/></System><EventData><Data Name='Message'>The application was unable to start correctly (0xc000012d).</Data></EventData></Event><Event xmlns='x'><System><EventID Qualifiers='16384'>2004</EventID><TimeCreated SystemTime='2026-12-15T23:23:50.0Z'/></System></Event><Event xmlns='x'><System><EventID>26</EventID><TimeCreated SystemTime='2026-12-15T23:00:00.0Z'/></System><EventData><Data>something else</Data></EventData></Event><Event xmlns='x'><System><EventID>7036</EventID><TimeCreated SystemTime='2026-12-15T23:10:00.0Z'/></System></Event>";

    #[test]
    fn keeps_commit_limit_and_exhaustion_events_only() {
        assert_eq!(parse_events(SAMPLE).len(), 2);
    }

    #[test]
    fn near_means_within_five_minutes_of_the_last_line() {
        let events = parse_events(SAMPLE);
        let at = events[0];
        assert!(near(&events, at - 200));
        assert!(near(&events, at + 100));
        assert!(!near(&events, at - 3600));
        assert!(!near(&[], at));
        assert!(!near(&events, 0));
    }

    #[test]
    fn garbage_reads_as_no_events() {
        assert!(parse_events("").is_empty());
        assert!(parse_events("Error: access denied").is_empty());
    }
}
