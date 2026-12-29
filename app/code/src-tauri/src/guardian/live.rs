use serde::Serialize;

#[path = "tracking.rs"]
mod tracking;

pub use tracking::{tick, track_launcher};

#[derive(Debug, Serialize)]
pub struct LiveSample {
    supported: bool,
    clients: usize,
    pid: Option<u32>,
    started: Option<u64>,
    external: Option<u32>,
    local: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tracking: Option<tracking::Report>,
}

#[derive(Default)]
struct Counts {
    external: u32,
    local: u32,
}

#[cfg(any(windows, test))]
impl Counts {
    fn add(&mut self, remote: std::net::IpAddr) {
        use std::net::IpAddr;
        let local = match remote.to_canonical() {
            IpAddr::V4(ip) => ip.is_loopback() || ip.is_private() || ip.is_link_local(),
            IpAddr::V6(ip) => {
                ip.is_loopback() || ip.is_unique_local() || ip.is_unicast_link_local()
            }
        };
        if local {
            self.local += 1;
        } else {
            self.external += 1;
        }
    }
}

#[cfg(windows)]
mod tcp {
    use super::Counts;
    use std::mem::{offset_of, size_of};
    use std::net::{Ipv4Addr, Ipv6Addr};
    use windows_sys::Win32::{
        Foundation::{ERROR_INSUFFICIENT_BUFFER, ERROR_SUCCESS},
        NetworkManagement::IpHelper::{
            GetExtendedTcpTable, MIB_TCP6ROW_OWNER_PID, MIB_TCP6TABLE_OWNER_PID,
            MIB_TCPROW_OWNER_PID, MIB_TCPTABLE_OWNER_PID, MIB_TCP_STATE_ESTAB,
            TCP_TABLE_OWNER_PID_CONNECTIONS,
        },
        Networking::WinSock::{AF_INET, AF_INET6},
    };

    fn table(family: u16) -> Option<Vec<u32>> {
        let mut size = 16384u32;
        for _ in 0..4 {
            if !(4..=16 * 1024 * 1024).contains(&size) {
                return None;
            }
            let mut data = vec![0u32; (size as usize).div_ceil(4)];
            let result = unsafe {
                GetExtendedTcpTable(
                    data.as_mut_ptr().cast(),
                    &mut size,
                    0,
                    family.into(),
                    TCP_TABLE_OWNER_PID_CONNECTIONS,
                    0,
                )
            };
            match result {
                ERROR_SUCCESS => return Some(data),
                ERROR_INSUFFICIENT_BUFFER => continue,
                _ => return None,
            }
        }
        None
    }

    fn tally(data: &[u32], v6: bool, pids: &[u32], counts: &mut Counts) -> Option<()> {
        use MIB_TCP6ROW_OWNER_PID as V6;
        use MIB_TCPROW_OWNER_PID as V4;
        let (header, width, owner, state, addr) = if v6 {
            (
                offset_of!(MIB_TCP6TABLE_OWNER_PID, table),
                size_of::<V6>(),
                offset_of!(V6, dwOwningPid),
                offset_of!(V6, dwState),
                offset_of!(V6, ucRemoteAddr),
            )
        } else {
            (
                offset_of!(MIB_TCPTABLE_OWNER_PID, table),
                size_of::<V4>(),
                offset_of!(V4, dwOwningPid),
                offset_of!(V4, dwState),
                offset_of!(V4, dwRemoteAddr),
            )
        };
        let count = *data.first()? as usize;
        let rows = data
            .get(header / 4..)?
            .get(..count.checked_mul(width / 4)?)?;
        for row in rows.chunks_exact(width / 4) {
            if row[state / 4] != MIB_TCP_STATE_ESTAB as u32 || !pids.contains(&row[owner / 4]) {
                continue;
            }
            if v6 {
                let mut bytes = [0; 16];
                for (dest, part) in bytes.chunks_exact_mut(4).zip(&row[addr / 4..]) {
                    dest.copy_from_slice(&part.to_ne_bytes());
                }
                counts.add(Ipv6Addr::from(bytes).into());
            } else {
                counts.add(Ipv4Addr::from(row[addr / 4].to_ne_bytes()).into());
            }
        }
        Some(())
    }

    pub(super) fn sample(pid: u32) -> Option<Counts> {
        group(&[pid])
    }

    pub(super) fn group(pids: &[u32]) -> Option<Counts> {
        let mut counts = Counts::default();
        tally(&table(AF_INET)?, false, pids, &mut counts)?;
        tally(&table(AF_INET6)?, true, pids, &mut counts)?;
        Some(counts)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn only_established_rows_owned_by_the_client_count() {
            let mut counts = Counts::default();
            let remote = u32::from_ne_bytes([192, 168, 1, 2]);
            let rows = [
                3, 5, 0, 0, remote, 0, 7, 5, 0, 0, remote, 0, 8, 2, 0, 0, 0, 0, 7,
            ];
            tally(&rows, false, &[7], &mut counts).unwrap();
            assert_eq!((counts.local, counts.external), (1, 0));
            let mut rows = [0; 15];
            rows[0] = 1;
            rows[7] = u32::from_ne_bytes([0x20, 1, 0xd, 0xb8]);
            rows[13] = 5;
            rows[14] = 7;
            tally(&rows, true, &[7], &mut counts).unwrap();
            assert_eq!((counts.local, counts.external), (1, 1));
            assert!(tally(&rows[..14], true, &[7], &mut counts).is_none());
            assert!(tally(&[u32::MAX], false, &[7], &mut counts).is_none());
        }

        #[test]
        fn both_ends_of_a_loopback_pair_are_local() {
            use std::net::{TcpListener, TcpStream};
            let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
            let _client = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
            let _peer = listener.accept().unwrap();
            assert!(sample(std::process::id()).unwrap().local >= 2);
        }
    }
}

fn read(
    clients: &[u32],
    started: impl Fn(u32) -> Option<u64>,
    measure: impl FnOnce(u32) -> Option<Counts>,
) -> LiveSample {
    let mut sample = LiveSample {
        supported: cfg!(windows),
        clients: clients.len(),
        pid: None,
        started: None,
        external: None,
        local: None,
        tracking: None,
    };
    if let &[pid] = clients {
        sample.pid = Some(pid);
        sample.started = started(pid);
        if let Some(start) = sample.started {
            if let Some(counts) = measure(pid) {
                if started(pid) == Some(start) {
                    sample.external = Some(counts.external);
                    sample.local = Some(counts.local);
                }
            }
        }
    }
    sample
}

#[cfg(target_os = "linux")]
fn linux_started(pid: u32) -> Option<u64> {
    let proc = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    let ticks = proc
        .rsplit_once(')')?
        .1
        .split_whitespace()
        .nth(19)?
        .parse::<u64>()
        .ok()?;
    let stats = std::fs::read_to_string("/proc/stat").ok()?;
    let boot = stats
        .lines()
        .find_map(|line| line.strip_prefix("btime "))?
        .trim()
        .parse::<u64>()
        .ok()?;
    boot.checked_add(ticks / 100)
}

#[tauri::command]
pub fn guardian_reset_tracking_cmd() {
    tracking::reset();
}

#[tauri::command]
pub fn guardian_live_cmd(scope: Option<String>) -> LiveSample {
    let clients = crate::platform::game_pids();
    #[cfg(windows)]
    let measure = tcp::sample;
    #[cfg(not(windows))]
    let measure = |_| None;
    #[cfg(target_os = "linux")]
    let started = linux_started;
    #[cfg(not(target_os = "linux"))]
    let started = crate::platform::process_started_unix;
    let mut result = read(&clients, started, measure);
    if let Some(scope) = scope {
        result.tracking = tracking::poll(scope, &result);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_client_has_a_stable_start_time() {
        let pid = std::process::id();
        let start = linux_started(pid).unwrap();
        assert!(start.abs_diff(crate::platform::process_started_unix(pid).unwrap()) <= 2);
        assert_eq!(linux_started(pid), Some(start));
    }

    #[test]
    fn no_process_or_multiple_processes_never_scan_other_traffic() {
        for clients in [vec![], vec![1, 2]] {
            let result = read(&clients, |_| panic!(), |_| panic!());
            assert_eq!(result.clients, clients.len());
            assert_eq!(result.pid, None);
            assert_eq!(result.external, None);
        }
    }

    #[test]
    fn unknown_counts_differ_from_no_traffic_and_never_cross_a_pid_change() {
        let empty = read(&[5], |_| Some(9), |_| Some(Counts::default()));
        assert_eq!(empty.external, Some(0));
        let failed = read(&[5], |_| Some(9), |_| None);
        assert_eq!(failed.external, None);
        let start = std::cell::Cell::new(9);
        let changed = read(
            &[5],
            |_| Some(start.replace(10)),
            |_| Some(Counts::default()),
        );
        assert_eq!(changed.external, None);
    }

    #[test]
    fn aggregate_private_and_public_networks_without_retaining_addresses() {
        let mut counts = Counts::default();
        for addr in [
            "127.0.0.1",
            "10.0.0.1",
            "::ffff:192.168.0.2",
            "::1",
            "fe80::1",
            "fd02::1",
            "169.254.1.2",
            "8.8.8.8",
            "2001:db8::1",
        ] {
            counts.add(addr.parse().unwrap());
        }
        assert_eq!((counts.local, counts.external), (7, 2));
        let sample = read(&[7], |_| Some(29), |_| Some(counts));
        let report = serde_json::to_value(sample).unwrap();
        assert_eq!(report.as_object().unwrap().len(), 6);
        assert_eq!(report["local"], 7);
        assert_eq!(report["external"], 2);
    }
}
