use crate::{load_order::ini_parser::same_folder, platform::is_reparse_meta, zomboid_folder};
use serde::{Deserialize, Serialize};
use std::{
    collections::hash_map::RandomState,
    fs::{self, File, Metadata},
    hash::{BuildHasher, Hash, Hasher},
    io::{Read, Seek, SeekFrom},
    path::Path,
    sync::OnceLock,
    time::UNIX_EPOCH,
};

const LIMIT: u64 = 512 * 1024;
const MAX_LINE: usize = 32 * 1024;
const MAX_EVENTS: usize = 128;
static CONTEXT_UNTIL: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

pub fn context_until() -> u64 {
    CONTEXT_UNTIL.load(std::sync::atomic::Ordering::Relaxed)
}

#[derive(Serialize, Deserialize)]
pub struct Cursor {
    offset: u64,
    tag: String,
}

#[derive(Serialize)]
struct Event {
    kind: &'static str,
    count: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    duration: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Observations {
    cursor: Cursor,
    events: Vec<Event>,
    partial: bool,
    reset: bool,
    modified_ms: u64,
}

fn stall_signal(line: &str) -> Option<(&'static str, u64)> {
    let (header, message) = line.trim_end().split_once('>')?;
    if !header.starts_with("LOG") {
        return None;
    }
    let message = message.trim_start();
    if header.contains(": Lua") {
        let ms = message.strip_prefix("[StudioLink.Context] stall ")?.parse::<u64>().ok()?;
        return (5001..=86_400_000).contains(&ms).then_some(("stall", ms));
    }
    if !header.contains(": General") {
        return None;
    }
    let line = message.strip_prefix("[Viewpoint] the main thread ")?;
    let (kind, seconds) = if let Some(start) = line.strip_prefix("has handed over no frame for ") {
        ("stall_wait", start.split_once(" s: it is ")?.0)
    } else {
        ("stall", line.strip_prefix("handed over a frame again, after ")?.strip_suffix(" s")?)
    };
    let seconds = seconds.replace(',', ".").parse::<f64>().ok()?;
    (5.0..=86400.0).contains(&seconds).then_some((kind, (seconds * 1000.0).round() as u64))
}

fn classify(line: &str) -> Option<&'static str> {
    let line = line.trim_end();
    let (header, message) = line.split_once('>')?;
    let message = message.trim_start();
    if header.starts_with("LOG") && header.contains(": Lua") {
        return match message.strip_prefix("[StudioLink.Context] ")? {
            "inventory" => Some("inventory"),
            "loot" => Some("loot"),
            "item_menu" => Some("item_menu"),
            "world_menu" => Some("world_menu"),
            "map" => Some("map"),
            "pause" => Some("pause"),
            "vehicle" => Some("vehicle"),
            "play" => Some("play"),
            _ => None,
        };
    }
    if header.starts_with("LOG") && header.contains(": General") {
        if message.starts_with("STATE: exit zombie.gameStates.TermsOfServiceState") {
            return Some("menu");
        }
        if message
            .strip_prefix("game loading took ")
            .and_then(|s| s.split_whitespace().next())
            .is_some_and(|s| s.parse::<u32>().is_ok())
        {
            return Some("world");
        }
        if message.starts_with("[ZB] Excluded: ")
            && message.contains("modId=")
            && !message.contains("(loaded as Java agent")
        {
            return Some("zb_excluded");
        }
    }
    if header.starts_with("ERROR:") {
        if header.starts_with("ERROR: Lua")
            || (message.starts_with("Lua(") && message.ends_with("> Exception thrown"))
        {
            return Some("lua_error");
        }
        if message.ends_with("> Exception thrown") {
            return Some("java_error");
        }
    }
    None
}

fn fingerprint(file: &mut File, meta: &Metadata, offset: u64) -> std::io::Result<String> {
    static KEY: OnceLock<RandomState> = OnceLock::new();
    let mut hasher = KEY.get_or_init(RandomState::new).build_hasher();
    offset.hash(&mut hasher);
    meta.created().ok().hash(&mut hasher);
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        meta.dev().hash(&mut hasher);
        meta.ino().hash(&mut hasher);
    }
    let mut buf = [0u8; 256];
    for start in [0, offset.saturating_sub(128)] {
        let n = (offset - start).min(buf.len() as u64) as usize;
        file.seek(SeekFrom::Start(start))?;
        file.read_exact(&mut buf[..n])?;
        hasher.write(&buf[..n]);
    }
    Ok(format!("{:016x}", hasher.finish()))
}

fn sample(path: &Path, previous: Option<Cursor>, tail_only: bool) -> std::io::Result<Observations> {
    let regular = |meta: &Metadata| meta.is_file() && !is_reparse_meta(meta);
    if !regular(&fs::symlink_metadata(path)?) {
        return Err(std::io::ErrorKind::InvalidInput.into());
    }
    let mut options = File::options();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(0x00200000);
    }
    let mut file = options.open(path)?;
    let meta = file.metadata()?;
    if !regular(&meta) || !regular(&fs::symlink_metadata(path)?) {
        return Err(std::io::ErrorKind::InvalidInput.into());
    }
    let modified_ms = meta
        .modified()?
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    let end = meta.len();
    let mut reset = false;
    let mut start = 0;
    if let Some(c) = previous {
        if c.offset <= end && c.tag == fingerprint(&mut file, &meta, c.offset)? {
            start = c.offset;
        } else {
            reset = true;
        }
    }
    if tail_only {
        start = end;
    }
    let mut partial = end - start > LIMIT;
    start = start.max(end.saturating_sub(LIMIT));
    let mut offset = start;
    let mut events: Vec<Event> = Vec::new();
    if start < end {
        let from = start.saturating_sub(1);
        file.seek(SeekFrom::Start(from))?;
        let mut bytes = vec![0; (end - from) as usize];
        file.read_exact(&mut bytes)?;
        let mut skip = start > 0 && bytes[0] != b'\n';
        for row in bytes[(start - from) as usize..].split_inclusive(|b| *b == b'\n') {
            if row.last() != Some(&b'\n') {
                if row.len() > MAX_LINE {
                    partial = true;
                    offset += row.len() as u64;
                }
                break;
            }
            offset += row.len() as u64;
            if skip || row.len() > MAX_LINE {
                partial = true;
                skip = false;
                continue;
            }
            let text = String::from_utf8_lossy(row);
            if text.trim_start().starts_with("java.lang.NullPointerException:") &&
                text.contains("getFileName()") && text.contains("at JavaModInfo.workshopItemIdFromInfPath(") {
                if let Some(event) = events.last_mut().filter(|e| e.kind == "java_error" && e.count == 1) {
                    event.kind = "zb_path";
                }
            }
            let stall = if text.contains("stall ") || text.contains("[Viewpoint] the main thread ") {
                stall_signal(&text)
            } else {
                None
            };
            if let Some(kind) = stall.map(|s| s.0).or_else(|| classify(&text)) {
                let duration = stall.map(|s| s.1);
                if let Some(event) = events.last_mut().filter(|event| event.kind == kind) {
                    if duration.is_none() {
                        event.count += 1;
                    }
                    event.duration = event.duration.max(duration);
                } else {
                    if events.len() == MAX_EVENTS {
                        partial = true;
                        let mut combined: Vec<Event> = Vec::new();
                        for event in events.drain(..) {
                            if let Some(prior) = combined.iter_mut().find(|v| v.kind == event.kind)
                            {
                                prior.count += event.count;
                            } else {
                                combined.push(event);
                            }
                        }
                        events = combined;
                    }
                    events.push(Event { kind, count: 1, duration });
                }
            }
        }
    }
    let cursor = Cursor {
        offset,
        tag: fingerprint(&mut file, &meta, offset)?,
    };
    Ok(Observations {
        cursor,
        events,
        partial,
        reset,
        modified_ms,
    })
}

#[tauri::command]
pub fn guardian_observations_cmd(
    user_zomboid_dir: String,
    cursor: Option<Cursor>,
    tail_only: Option<bool>,
) -> Result<Observations, String> {
    let selected = zomboid_folder::chosen().map_err(|_| "missing")?;
    let dir = zomboid_folder::resolve(&user_zomboid_dir).map_err(|_| "missing")?;
    if !same_folder(&selected, &dir) {
        return Err("invalid".into());
    }
    CONTEXT_UNTIL.store(crate::doctor_memory::now_secs() + 9, std::sync::atomic::Ordering::Relaxed);
    sample(
        &selected.join("console.txt"),
        cursor,
        tail_only.unwrap_or(false),
    )
    .map_err(|_| "unavailable".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::guardian::tests::Fixture;
    use std::io::Write;

    const MENU: &str = "LOG  : General f:0> STATE: exit zombie.gameStates.TermsOfServiceState\r\n";
    const WORLD: &str = "LOG  : General f:0> game loading took 44 seconds\n";
    const LUA: &str = "ERROR: General f:2> Lua((MOD:private-name)).tick> Exception thrown\n";
    const JAVA: &str = "ERROR: Multiplayer f:2> StateMachine.stateExecute> Exception thrown\n";

    #[test]
    fn stall_signals_keep_only_the_duration_and_merge_adjacent_reports() {
        let fixture = Fixture::fresh();
        let path = fixture.0.join("console.txt");
        let pending = "LOG  : General f:0> [Viewpoint] the main thread has handed over no frame for 5.0 s: it is RUNNABLE private-name";
        let resumed = "LOG  : General f:0> [Viewpoint] the main thread handed over a frame again, after 87,2 s";
        let link = "LOG  : Lua f:27> [StudioLink.Context] stall 87215";
        fs::write(&path, format!("{pending}\n{resumed}\n{link}\n")).unwrap();
        let report = sample(&path, None, false).unwrap();
        assert_eq!(report.events.len(), 2);
        assert_eq!(report.events[0].kind, "stall_wait");
        assert_eq!(report.events[1].kind, "stall");
        assert_eq!(report.events[1].count, 1);
        assert_eq!(report.events[1].duration, Some(87215));
        assert!(!serde_json::to_string(&report).unwrap().contains("private-name"));
        assert!(stall_signal("LOG  : Lua f:1> [StudioLink.Context] stall 4999").is_none());
        assert!(stall_signal("LOG  : Lua f:1> [StudioLink.Context] stall 5001 private").is_none());
        assert!(stall_signal("LOG  : General f:0> [Viewpoint] the main thread handed over a frame again, after NaN s").is_none());
    }

    #[test]
    fn context_is_bounded_to_codes_and_zb_path_does_not_double_count() {
        let fixture = Fixture::fresh();
        let path = fixture.0.join("console.txt");
        fs::write(&path,format!("LOG  : Lua f:0> [StudioLink.Context] map\nLOG  : Lua f:0> [StudioLink.Context] private-name\n{JAVA}\tjava.lang.NullPointerException: getFileName() at JavaModInfo.workshopItemIdFromInfPath(JavaModInfo.java:51)\n")).unwrap();
        let frame = sample(&path, None, false).unwrap();
        assert_eq!(frame.events.iter().map(|e| e.kind).collect::<Vec<_>>(), ["map", "zb_path"]);
    }

    #[test]
    fn incremental_without_exposing_text_or_replaying_old_lines() {
        let fixture = Fixture::fresh();
        let path = fixture.0.join("console.txt");
        let selected = fixture.0.to_string_lossy().into_owned();
        let _guard = zomboid_folder::test_chosen(&selected);
        fs::write(&path, MENU).unwrap();
        let first = guardian_observations_cmd(selected.clone(), None, Some(true)).unwrap();
        assert!(first.events.is_empty());
        let mut out = File::options().append(true).open(&path).unwrap();
        write!(out, "{LUA}{LUA}{JAVA}{}", &WORLD[..20]).unwrap();
        let next = guardian_observations_cmd(selected.clone(), Some(first.cursor), None).unwrap();
        assert!(!next.reset);
        assert_eq!(next.events.len(), 2);
        assert_eq!(next.events[0].kind, "lua_error");
        assert_eq!(next.events[0].count, 2);
        assert_eq!(next.events[1].kind, "java_error");
        assert!(!serde_json::to_string(&next)
            .unwrap()
            .contains("private-name"));
        out.write_all(&WORLD.as_bytes()[20..]).unwrap();
        let last = sample(&path, Some(next.cursor), false).unwrap();
        assert_eq!(last.events.len(), 1);
        assert_eq!(last.events[0].kind, "world");
        assert!(sample(&path, Some(last.cursor), false)
            .unwrap()
            .events
            .is_empty());
        assert!(guardian_observations_cmd(
            fixture.0.parent().unwrap().to_string_lossy().into_owned(),
            None,
            None
        )
        .is_err());
    }

    #[test]
    fn bounded_rotation_and_replacement() {
        let fixture = Fixture::fresh();
        let path = fixture.0.join("console.txt");
        fs::write(&path, LUA).unwrap();
        let first = sample(&path, None, false).unwrap();
        fs::write(&path, format!("{MENU}{WORLD}")).unwrap();
        let second = sample(&path, Some(first.cursor), false).unwrap();
        assert!(second.reset);
        assert_eq!(second.events[0].kind, "menu");
        fs::write(
            &path,
            format!("{JAVA}{}\n{WORLD}", "x".repeat(LIMIT as usize)),
        )
        .unwrap();
        let large = sample(&path, Some(second.cursor), false).unwrap();
        assert!(large.partial && large.reset);
        assert_eq!(large.events.len(), 1);
        assert_eq!(large.events[0].kind, "world");
        fs::write(&path, "").unwrap();
        assert!(sample(&path, Some(large.cursor), false).unwrap().reset);
    }

    #[test]
    fn event_bursts_are_bounded_without_dropping_a_new_kind() {
        let fixture = Fixture::fresh();
        let path = fixture.0.join("console.txt");
        let burst = format!("{LUA}{JAVA}").repeat(300);
        fs::write(&path, format!("{burst}{WORLD}")).unwrap();
        let report = sample(&path, None, false).unwrap();
        assert!(report.partial && report.events.len() <= MAX_EVENTS);
        assert_eq!(report.events.last().unwrap().kind, "world");
        assert_eq!(report.events.iter().map(|e| e.count).sum::<u32>(), 601);
    }

    #[test]
    fn skips_self_loading_warnings_and_unstructured_messages() {
        assert_eq!(classify("LOG  : General f:0> [ZB] Excluded: X/mod.info (blocked by policy=deny-new, modId=X)."), Some("zb_excluded"));
        assert_eq!(
            classify(
                "LOG  : General f:0> [ZB] Excluded: X/mod.info (loaded as Java agent, modId=X)."
            ),
            None
        );
        assert_eq!(classify("WARN : General f:3> Translator.reportMissingArgumentsFromPastAbuse> Exception thrown"), None);
        assert_eq!(
            classify("LOG  : Lua f:3> someone said game loading took 23 seconds"),
            None
        );
        assert_eq!(classify("ERROR: General f:9> Could not find bone"), None);
    }
}
