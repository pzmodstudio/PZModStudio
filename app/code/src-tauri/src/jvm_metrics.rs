use serde::{Deserialize, Serialize};
use std::fs::OpenOptions;
use std::io::Read;
use std::sync::Mutex;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(default)]
pub struct JvmMetrics {
    pub available: bool,
    pub uptime_s: Option<u64>,
    pub threads: Option<u64>,
    pub peak_threads: Option<u64>,
    pub gc_count: Option<u64>,
    pub gc_ms: Option<u64>,
    pub gc_delta_ms: Option<u64>,
    pub gc_delta_count: Option<u64>,
    pub collector: Option<String>,
}

const LIMIT: u64 = 1024 * 1024;

fn read_perf(pid: u32) -> Option<Vec<u8>> {
    let user = std::env::var(if cfg!(windows) { "USERNAME" } else { "USER" }).ok()?;
    if pid == 0 || user.is_empty() || user.contains(['/', '\\', ':']) {
        return None;
    }
    let dir = std::env::temp_dir().join(format!("hsperfdata_{user}"));
    let path = dir.join(pid.to_string());
    if crate::platform::is_reparse_point_or_unreadable(&dir)
        || !std::fs::symlink_metadata(&path).ok()?.is_file()
    {
        return None;
    }
    let mut opts = OpenOptions::new();
    opts.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        opts.share_mode(7).custom_flags(0x00200000);
    }
    let file = opts.open(path).ok()?;
    let meta = file.metadata().ok()?;
    if !meta.is_file()
        || crate::platform::is_reparse_meta(&meta)
        || !(32..=LIMIT).contains(&meta.len())
    {
        return None;
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    file.take(LIMIT).read_to_end(&mut bytes).ok()?;
    Some(bytes)
}

fn word(data: &[u8], offset: usize) -> Option<usize> {
    Some(u32::from_le_bytes(data.get(offset..offset + 4)?.try_into().ok()?) as usize)
}

fn parse(data: &[u8], now_ms: u64) -> Option<(u64, JvmMetrics)> {
    if data.get(..8)? != [0xca, 0xfe, 0xc0, 0xc0, 1, 2, 0, 1] || word(data, 12)? != 0 {
        return None;
    }
    let first = word(data, 24)?;
    if first < 32 {
        return None;
    }
    let mut entries = data.get(..word(data, 8)?)?.get(first..)?;
    let mut start = None;
    let mut frequency = None;
    let mut metrics = JvmMetrics::default();
    let mut collectors = [(None, None); 16];
    for _ in 0..word(data, 28)? {
        let len = word(entries, 0)?;
        let entry = entries.get(..len)?;
        entries = entries.get(len..)?;
        let offset = word(entry, 16)?;
        let name = entry.get(word(entry, 4)?..offset)?;
        let name = std::str::from_utf8(&name[..name.iter().position(|b| *b == 0)?]).ok()?;
        let payload = entry.get(offset..)?;
        let vector = word(entry, 8)?;
        let number = || {
            if entry[12] != b'J' || vector != 0 {
                return None;
            }
            u64::try_from(i64::from_le_bytes(payload.get(..8)?.try_into().ok()?)).ok()
        };
        match name {
            "sun.rt.createVmBeginTime" => start = number(),
            "sun.os.hrt.frequency" => frequency = number(),
            "java.threads.live" => metrics.threads = number(),
            "java.threads.livePeak" => metrics.peak_threads = number(),
            _ => {
                let Some(key) = name.strip_prefix("sun.gc.collector.") else {
                    continue;
                };
                let (index, field) = key.split_once('.')?;
                let slot = collectors.get_mut(index.parse::<usize>().ok()?)?;
                match field {
                    "invocations" if entry[14] == 4 => slot.0 = Some(number()?),
                    "time" if entry[14] == 3 => slot.1 = Some(number()?),
                    "name" if entry[12] == b'B' => {
                        let value = payload.get(..vector)?;
                        let family = ["Shenandoah", "G1", "ZGC", "Serial", "Parallel"]
                            .into_iter()
                            .find(|s| {
                                value
                                    .strip_prefix(s.as_bytes())
                                    .is_some_and(|v| matches!(v.first(), Some(b' ' | 0)))
                            });
                        if let Some(family) = family {
                            metrics.collector = Some(family.to_owned());
                        }
                    }
                    _ => {}
                }
            }
        }
    }
    let start = start.filter(|t| *t > 0)?;
    metrics.uptime_s = Some(now_ms.checked_sub(start)? / 1000);
    metrics.available = metrics.threads? > 0;
    if !metrics.available {
        return None;
    }
    if let Some(hz) = frequency.filter(|f| *f > 0) {
        let mut calls = 0u64;
        let mut ticks = 0u64;
        for (count, time) in collectors {
            if count.is_none() && time.is_none() {
                continue;
            }
            calls = calls.checked_add(count?)?;
            ticks = ticks.checked_add(time?)?;
            metrics.gc_count = Some(calls);
            metrics.gc_ms = Some(u64::try_from(u128::from(ticks) * 1000 / u128::from(hz)).ok()?);
        }
    }
    Some((start, metrics))
}

struct Previous {
    pid: u32,
    start: u64,
    time: Instant,
    count: u64,
    ms: u64,
}

fn delta(previous: &mut Option<Previous>, pid: u32, start: u64, metrics: &mut JvmMetrics) {
    let (Some(count), Some(ms)) = (metrics.gc_count, metrics.gc_ms) else {
        *previous = None;
        return;
    };
    if let Some(last) = previous {
        if last.pid == pid
            && last.start == start
            && last.time.elapsed().as_secs() < 30
            && count >= last.count
            && ms >= last.ms
        {
            metrics.gc_delta_count = Some(count - last.count);
            metrics.gc_delta_ms = Some(ms - last.ms);
        }
    }
    *previous = Some(Previous {
        pid,
        start,
        time: Instant::now(),
        count,
        ms,
    });
}

pub fn sample(pid: u32) -> JvmMetrics {
    static LAST: Mutex<Option<Previous>> = Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    let current = read_perf(pid).and_then(|data| {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .ok()?
            .as_millis();
        let (start, metrics) = parse(&data, now as u64)?;
        #[cfg(windows)]
        if start / 1000 < crate::platform::process_started_unix(pid)? {
            return None;
        }
        Some((start, metrics))
    });
    let Some((start, mut metrics)) = current else {
        *last = None;
        return JvmMetrics::default();
    };
    delta(&mut last, pid, start, &mut metrics);
    metrics
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> Vec<u8> {
        let mut data = vec![0; 32];
        data[..8].copy_from_slice(&[0xca, 0xfe, 0xc0, 0xc0, 1, 2, 0, 1]);
        data[24] = 32;
        let fields: [(&str, u8, i64); 9] = [
            ("sun.rt.createVmBeginTime", 1, 10000),
            ("java.threads.live", 1, 7),
            ("java.threads.livePeak", 1, 8),
            ("sun.os.hrt.frequency", 6, 10000000),
            ("sun.gc.collector.0.invocations", 4, 4),
            ("sun.gc.collector.1.invocations", 4, 1),
            ("sun.gc.collector.0.time", 3, 6000),
            ("sun.gc.collector.1.time", 3, 166000),
            (
                "sun.gc.collector.0.name",
                5,
                i64::from_le_bytes(*b"G1 test\0"),
            ),
        ];
        data[28] = fields.len() as u8;
        for (name, units, value) in fields {
            let mut entry = vec![0; 20];
            entry[4] = 20;
            entry[12] = if units == 5 { b'B' } else { b'J' };
            entry[8] = if units == 5 { 8 } else { 0 };
            entry[14] = units;
            entry.extend_from_slice(name.as_bytes());
            entry.resize((entry.len() + 8) & !7, 0);
            entry[16] = entry.len() as u8;
            entry.extend_from_slice(&value.to_le_bytes());
            entry[0] = entry.len() as u8;
            data.extend(entry);
        }
        let used = data.len() as u32;
        data[8..12].copy_from_slice(&used.to_le_bytes());
        data
    }

    #[test]
    fn sums_gc_ticks_before_converting_to_ms() {
        let (start, metrics) = parse(&fixture(), 13456).unwrap();
        assert_eq!(start, 10000);
        assert_eq!(metrics.uptime_s, Some(3));
        assert_eq!(metrics.collector.as_deref(), Some("G1"));
        assert_eq!(metrics.threads, Some(7));
        assert_eq!(metrics.peak_threads, Some(8));
        assert_eq!(metrics.gc_count, Some(5));
        assert_eq!(metrics.gc_ms, Some(17));
        assert_eq!(metrics.gc_delta_ms, None);
    }

    #[test]
    fn incomplete_or_changed_formats_are_unavailable() {
        let mut bytes = fixture();
        for size in 0..bytes.len() {
            assert!(parse(&bytes[..size], 20000).is_none());
        }
        for index in [0, 4, 5, 7, 12, 24, 32, 48] {
            let old = bytes[index];
            bytes[index] = 255;
            assert!(parse(&bytes, 20000).is_none());
            bytes[index] = old;
        }
        assert!(parse(&bytes, 9999).is_none());
    }

    #[test]
    fn delta_requires_continuity_even_if_the_pid_is_reused() {
        let mut last = None;
        let mut run = |pid, start, count, ms| {
            let mut sample = JvmMetrics {
                gc_count: Some(count),
                gc_ms: Some(ms),
                ..Default::default()
            };
            delta(&mut last, pid, start, &mut sample);
            (sample.gc_delta_count, sample.gc_delta_ms)
        };
        assert_eq!(run(1, 100, 2, 5), (None, None));
        assert_eq!(run(1, 100, 4, 10), (Some(2), Some(5)));
        assert_eq!(run(1, 200, 6, 15), (None, None));
        assert_eq!(run(2, 200, 7, 20), (None, None));
        assert_eq!(run(2, 200, 1, 3), (None, None));
    }
}
