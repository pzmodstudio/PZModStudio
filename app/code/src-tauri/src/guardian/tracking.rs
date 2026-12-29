use super::LiveSample;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::Mutex;
use std::time::{Duration, Instant};

const LIMIT: usize = 64;
const LEASE: Duration = Duration::from_secs(12);
type Tree = BTreeMap<u32, u32>;
type Identity = (u32, u64);

#[derive(Debug, Clone, Serialize)]
pub struct Report {
    launcher: bool,
    active: bool,
    game_seen: bool,
    descendants: usize,
    peak_external: Option<u32>,
    partial: bool,
    started: u64,
}

struct Session {
    scope: String,
    report: Report,
    members: BTreeSet<Identity>,
    root: Identity,
    last_poll: Instant,
    last_scan: Option<Instant>,
}

static SESSION: Mutex<Option<Session>> = Mutex::new(None);

#[cfg(windows)]
fn stamp(pid: u32) -> Option<u64> {
    use windows_sys::Win32::Foundation::{CloseHandle, FILETIME};
    use windows_sys::Win32::System::Threading::{
        GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let (mut birth, mut exit, mut kernel, mut user): (FILETIME, FILETIME, FILETIME, FILETIME) =
            std::mem::zeroed();
        let ok = GetProcessTimes(process, &mut birth, &mut exit, &mut kernel, &mut user);
        CloseHandle(process);
        (ok != 0).then_some(((birth.dwHighDateTime as u64) << 32) | birth.dwLowDateTime as u64)
    }
}

#[cfg(windows)]
fn tree() -> Option<Tree> {
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_NO_MORE_FILES, INVALID_HANDLE_VALUE,
    };
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    unsafe {
        let handle = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if handle == INVALID_HANDLE_VALUE {
            return None;
        }
        let mut row: PROCESSENTRY32W = std::mem::zeroed();
        row.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut ok = Process32FirstW(handle, &mut row);
        let mut out = Tree::new();
        while ok != 0 {
            out.insert(row.th32ProcessID, row.th32ParentProcessID);
            ok = Process32NextW(handle, &mut row);
        }
        let complete = GetLastError() == ERROR_NO_MORE_FILES;
        CloseHandle(handle);
        (complete && !out.is_empty()).then_some(out)
    }
}

#[cfg(target_os = "linux")]
fn stat(pid: u32) -> Option<(u32, u64)> {
    let data = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    let mut fields = data.rsplit_once(')')?.1.split_whitespace();
    let parent = fields.nth(1)?.parse().ok()?;
    let birth = fields.nth(17)?.parse().ok()?;
    Some((parent, birth))
}

#[cfg(target_os = "linux")]
fn stamp(pid: u32) -> Option<u64> {
    stat(pid).map(|(_, birth)| birth)
}

#[cfg(target_os = "linux")]
fn tree() -> Option<Tree> {
    let entries = std::fs::read_dir("/proc").ok()?;
    Some(
        entries
            .flatten()
            .filter_map(|entry| {
                let pid = entry.file_name().to_str()?.parse().ok()?;
                Some((pid, stat(pid)?.0))
            })
            .collect(),
    )
}

#[cfg(not(any(windows, target_os = "linux")))]
fn stamp(_: u32) -> Option<u64> {
    None
}

#[cfg(not(any(windows, target_os = "linux")))]
fn tree() -> Option<Tree> {
    None
}

impl Session {
    fn new(scope: String, root: Identity, started: u64, launcher: bool) -> Self {
        Self {
            scope,
            report: Report {
                launcher,
                active: true,
                game_seen: !launcher,
                descendants: 0,
                peak_external: None,
                partial: false,
                started,
            },
            root,
            members: BTreeSet::from([root]),
            last_poll: Instant::now(),
            last_scan: None,
        }
    }

    fn discover(&mut self, tree: &Tree, get: impl Fn(u32) -> Option<u64>) {
        self.members.retain(|&(pid, at)| {
            if !tree.contains_key(&pid) {
                return false;
            }
            match get(pid) {
                Some(now) if at == now => true,
                _ => {
                    self.report.partial = true;
                    false
                }
            }
        });
        let mut frontier = self.members.clone();
        while !frontier.is_empty() {
            let mut next = BTreeSet::new();
            for (&pid, &parent) in tree {
                let Some(&(owner, since)) = frontier.range((parent, 0)..=(parent, u64::MAX)).next()
                else {
                    continue;
                };
                if self
                    .members
                    .range((pid, 0)..=(pid, u64::MAX))
                    .next()
                    .is_some()
                {
                    continue;
                }
                if self.report.descendants >= LIMIT {
                    self.report.partial = true;
                    break;
                }
                let Some(birth) = get(pid) else {
                    self.report.partial = true;
                    continue;
                };
                if birth < since || get(owner) != Some(since) {
                    self.report.partial = true;
                    continue;
                }
                next.insert((pid, birth));
                self.members.insert((pid, birth));
                self.report.descendants += 1;
            }
            frontier = next;
        }
        self.report.active = !self.members.is_empty();
    }

    fn inspect(&mut self) {
        if self.report.active {
            self.last_scan = Some(Instant::now());
            if let Some(tree) = tree() {
                self.discover(&tree, stamp);
            } else {
                self.report.partial = true;
            }
        }
    }

    fn network(&mut self, sample: &LiveSample) {
        if !self.report.active {
            return;
        }
        let matched = sample
            .pid
            .and_then(|pid| Some((pid, stamp(pid)?)))
            .is_some_and(|identity| self.members.contains(&identity));
        if sample.clients > 1 || (sample.clients == 1 && !matched) {
            self.report.partial = true;
            return;
        }
        self.report.game_seen |= matched;
        #[cfg(windows)]
        {
            let count = if self.members.len() == 1 && matched {
                sample.external
            } else {
                let pids: Vec<_> = self.members.iter().map(|m| m.0).collect();
                super::tcp::group(&pids).map(|counts| counts.external)
            };
            if let Some(n) =
                count.filter(|_| self.members.iter().all(|&(pid, at)| stamp(pid) == Some(at)))
            {
                self.report.peak_external =
                    Some(self.report.peak_external.unwrap_or_default().max(n));
            } else {
                self.report.partial = true;
            }
        }
    }
}

fn valid_scope(scope: &str) -> bool {
    !scope.is_empty() && scope.len() <= 4096
}

pub fn track_launcher(pid: u32, scope: String) {
    if !valid_scope(&scope) || pid == 0 {
        return;
    }
    let mut slot = SESSION.lock().unwrap_or_else(|e| e.into_inner());
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let birth = stamp(pid);
    let mut s = Session::new(scope, (pid, birth.unwrap_or_default()), now, true);
    if birth.is_none() {
        s.report.active = false;
        s.report.partial = true;
    }
    *slot = Some(s);
}

pub fn tick() {
    let Ok(mut slot) = SESSION.try_lock() else {
        return;
    };
    if let Some(s) = slot.as_mut() {
        if s.report.launcher
            && s.last_poll.elapsed() < LEASE
            && s.last_scan
                .is_none_or(|when| when.elapsed() >= Duration::from_millis(650))
        {
            s.inspect();
        }
    }
}

pub(super) fn reset() {
    *SESSION.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

pub(super) fn poll(scope: String, sample: &LiveSample) -> Option<Report> {
    if !valid_scope(&scope) {
        return None;
    }
    let mut slot = SESSION.lock().unwrap_or_else(|e| e.into_inner());
    if slot.as_ref().is_some_and(|s| s.scope != scope) {
        *slot = None;
    }
    if let (Some(pid), Some(started)) = (sample.pid, sample.started) {
        let current = (pid, stamp(pid)?);
        if !slot.as_ref().is_some_and(|s| {
            (s.report.launcher && s.report.active) || (s.report.active && s.root == current)
        }) {
            *slot = Some(Session::new(scope, current, started, false));
        }
    }
    let s = slot.as_mut()?;
    if s.last_poll.elapsed() >= LEASE && s.report.active {
        s.report.partial = true;
    }
    s.last_poll = Instant::now();
    if sample.clients > 1 {
        s.report.partial = true;
        return None;
    }
    s.inspect();
    s.network(sample);
    Some(s.report.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_verified_descendants_are_counted_even_when_the_parent_goes_away() {
        let mut s = Session::new("p".into(), (7, 10), 9, true);
        let family = Tree::from([(7, 1), (8, 7), (3, 8), (10, 4), (4, 1)]);
        s.discover(&family, |pid| Some(if pid == 7 { 10 } else { 20 }));
        assert_eq!(s.report.descendants, 2);
        assert!(s.members.contains(&(3, 20)));
        s.discover(&Tree::from([(3, 1), (9, 3)]), |_| Some(20));
        assert!(s.report.active);
        assert_eq!(s.report.descendants, 3);
        s.discover(&Tree::new(), |_| None);
        assert!(!s.report.active);
        assert_eq!(s.report.descendants, 3);
        assert!(!s.report.game_seen);
    }

    #[test]
    fn pid_reuse_and_children_older_than_the_parent_never_match() {
        let mut s = Session::new("p".into(), (7, 10), 9, true);
        let family = Tree::from([(7, 1), (8, 7)]);
        s.discover(&family, |pid| Some(if pid == 7 { 10 } else { 8 }));
        assert_eq!(s.report.descendants, 0);
        assert!(s.report.partial);
        s.discover(&family, |_| Some(30));
        assert!(!s.report.active);
        assert_eq!(s.report.descendants, 0);
    }

    #[test]
    fn tree_limit_and_multiple_clients_leave_gaps_explicit() {
        let mut s = Session::new("p".into(), (7, 10), 9, true);
        let mut family = Tree::from([(7, 1)]);
        family.extend((50..300).map(|pid| (pid, 7)));
        s.discover(&family, |_| Some(10));
        assert_eq!(s.report.descendants, LIMIT);
        assert!(s.report.partial);
        s.report.partial = false;
        s.network(&super::super::read(&[7, 8], |_| panic!(), |_| panic!()));
        assert!(s.report.partial);
        assert_eq!(s.report.peak_external, None);
        assert!(!s.report.game_seen);
    }

    #[cfg(any(windows, target_os = "linux"))]
    #[test]
    fn current_process_visible_without_a_command_line() {
        let pid = std::process::id();
        let birth = stamp(pid).unwrap();
        let mut session = Session::new("not-in-report".into(), (pid, birth), 10, true);
        session.inspect();
        assert!(session.report.active);
        let sample = super::super::read(
            &[pid],
            |_| Some(10),
            |_| Some(super::super::Counts::default()),
        );
        session.network(&sample);
        assert!(session.report.game_seen);
        let json = serde_json::to_string(&session.report).unwrap();
        assert!(!json.contains("not-in-report"));
        assert!(!json.contains("pid"));
    }
}
