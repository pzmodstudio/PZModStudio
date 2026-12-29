use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
#[serde(default)]
pub struct DisplayMetrics {
    pub gpu_3d_pct: Option<f64>,
    pub dedicated_mb: Option<u64>,
    pub shared_mb: Option<u64>,
    pub displayed_fps: Option<f64>,
}

pub fn sample(pid: u32) -> DisplayMetrics {
    #[cfg(windows)]
    if pid != 0 {
        return windows::sample(pid).unwrap_or_default();
    }
    let _ = pid;
    DisplayMetrics::default()
}

#[cfg(any(windows, test))]
fn aggregate<'a>(
    pid: u32,
    engine: bool,
    entries: impl Iterator<Item = (&'a str, f64)>,
) -> Option<f64> {
    let prefix = format!("pid_{pid}_luid_");
    entries
        .filter(|(name, value)| {
            value.is_finite()
                && *value >= 0.0
                && name.starts_with(&prefix)
                && (!engine
                    || name
                        .rsplit_once('_')
                        .is_some_and(|(_, ty)| ty.eq_ignore_ascii_case("3D")))
        })
        .map(|(_, value)| value)
        .reduce(|a, b| if engine { a.max(b) } else { a + b })
        .map(|v| {
            if engine {
                v.min(100.0)
            } else {
                v / 1_048_576.0
            }
        })
}

#[cfg(windows)]
mod windows {
    use super::{aggregate, DisplayMetrics};
    use std::sync::Mutex;
    use std::time::{Duration, Instant};
    use windows_sys::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW,
        PdhOpenQueryW, PDH_CSTATUS_NEW_DATA, PDH_CSTATUS_VALID_DATA, PDH_FMT_COUNTERVALUE_ITEM_W,
        PDH_FMT_DOUBLE, PDH_MORE_DATA,
    };

    struct Query {
        handle: isize,
        counters: [isize; 3],
        process: (u32, u64),
        last: Option<(Instant, DisplayMetrics)>,
    }

    impl Drop for Query {
        fn drop(&mut self) {
            unsafe { PdhCloseQuery(self.handle) };
        }
    }

    impl Query {
        fn open(process: (u32, u64)) -> Option<Self> {
            let mut handle = 0;
            if unsafe { PdhOpenQueryW(std::ptr::null(), 0, &mut handle) } != 0 {
                return None;
            }
            let mut q = Self {
                handle,
                counters: [0; 3],
                process,
                last: None,
            };
            for (counter, name) in q.counters.iter_mut().zip([
                r"\GPU Engine(*)\Utilization Percentage",
                r"\GPU Process Memory(*)\Dedicated Usage",
                r"\GPU Process Memory(*)\Shared Usage",
            ]) {
                let path: Vec<u16> = name.encode_utf16().chain([0]).collect();
                if unsafe { PdhAddEnglishCounterW(handle, path.as_ptr(), 0, counter) } != 0 {
                    *counter = 0;
                }
            }
            q.counters.iter().any(|c| *c != 0).then_some(q)
        }
    }

    fn read(counter: isize, pid: u32, engine: bool) -> Option<f64> {
        if counter == 0 {
            return None;
        }
        let mut bytes = 0;
        let mut count = 0;
        let status = unsafe {
            PdhGetFormattedCounterArrayW(
                counter,
                PDH_FMT_DOUBLE,
                &mut bytes,
                &mut count,
                std::ptr::null_mut(),
            )
        };
        if status != PDH_MORE_DATA || !(1..=16_777_216).contains(&bytes) {
            return None;
        }
        let mut buffer = vec![0u64; (bytes as usize).div_ceil(8)];
        let items = buffer.as_mut_ptr().cast::<PDH_FMT_COUNTERVALUE_ITEM_W>();
        let status = unsafe {
            PdhGetFormattedCounterArrayW(counter, PDH_FMT_DOUBLE, &mut bytes, &mut count, items)
        };
        if status != 0
            || count as usize > bytes as usize / std::mem::size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>()
            || bytes as usize > buffer.len() * 8
        {
            return None;
        }
        let rows = unsafe { std::slice::from_raw_parts(items, count as usize) };
        let data = unsafe { std::slice::from_raw_parts(items.cast::<u16>(), bytes as usize / 2) };
        let prefix: Vec<_> = format!("pid_{pid}_").encode_utf16().collect();
        let entries: Vec<_> = rows
            .iter()
            .filter_map(|row| {
                if !matches!(
                    row.FmtValue.CStatus,
                    PDH_CSTATUS_VALID_DATA | PDH_CSTATUS_NEW_DATA
                ) {
                    return None;
                }
                let offset = (row.szName as usize).checked_sub(items as usize)?;
                let tail = data.get(offset / 2..)?;
                if offset % 2 != 0 || !tail.starts_with(&prefix) {
                    return None;
                }
                let len = tail.iter().position(|c| *c == 0)?;
                let name = String::from_utf16(&tail[..len]).ok()?;
                Some((name, unsafe { row.FmtValue.Anonymous.doubleValue }))
            })
            .collect();
        aggregate(
            pid,
            engine,
            entries.iter().map(|(name, v)| (name.as_str(), *v)),
        )
    }

    pub(super) fn sample(pid: u32) -> Option<DisplayMetrics> {
        static QUERY: Mutex<Option<Query>> = Mutex::new(None);
        let process = (pid, crate::platform::process_started_unix(pid)?);
        let mut slot = QUERY.lock().ok()?;
        if slot.as_ref().map(|q| q.process) != Some(process) {
            *slot = Query::open(process);
        }
        let query = slot.as_mut()?;
        if let Some((when, last)) = &query.last {
            if when.elapsed() < Duration::from_millis(850) {
                return Some(last.clone());
            }
        }
        if unsafe { PdhCollectQueryData(query.handle) } != 0 {
            *slot = None;
            return None;
        }
        let [gpu, dedicated, shared] = query.counters;
        let metrics = DisplayMetrics {
            gpu_3d_pct: query
                .last
                .as_ref()
                .filter(|(when, _)| when.elapsed() < Duration::from_secs(10))
                .and_then(|_| read(gpu, pid, true)),
            dedicated_mb: read(dedicated, pid, false).map(|mb| mb.round() as u64),
            shared_mb: read(shared, pid, false).map(|mb| mb.round() as u64),
            displayed_fps: None,
        };
        query.last = Some((Instant::now(), metrics.clone()));
        Some(metrics)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_busiest_3d_engine_of_the_requested_process() {
        let values = [
            ("pid_12_luid_a_phys_0_eng_0_engtype_3D", 12.0),
            ("pid_12_luid_b_phys_0_eng_1_engtype_3d", 31.5),
            ("pid_12_luid_b_phys_0_eng_2_engtype_Copy", 97.0),
            ("pid_123_luid_b_phys_0_eng_1_engtype_3D", 98.0),
        ];
        assert_eq!(aggregate(12, true, values.into_iter()), Some(31.5));
        assert_eq!(aggregate(1, true, values.into_iter()), None);
    }

    #[test]
    fn sums_adapter_bytes_and_distinguishes_idle_from_unknown() {
        let values = [
            ("pid_12_luid_a_phys_0", 1_048_576.0),
            ("pid_12_luid_b_phys_0", 2_097_152.0),
            ("pid_123_luid_b_phys_0", 0.0),
            ("pid_11_luid_b_phys_0", f64::NAN),
        ];
        assert_eq!(aggregate(12, false, values.into_iter()), Some(3.0));
        assert_eq!(aggregate(123, false, values.into_iter()), Some(0.0));
        assert_eq!(aggregate(11, false, values.into_iter()), None);
        assert_eq!(sample(0), DisplayMetrics::default());
    }
}
