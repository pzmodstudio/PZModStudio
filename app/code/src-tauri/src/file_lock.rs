use std::fs::{File, OpenOptions, TryLockError};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const POLL: Duration = Duration::from_millis(10);
const STORE_PATIENCE: Duration = Duration::from_secs(10);

pub struct Held {
    _file: File,
    #[cfg(target_os = "linux")]
    _handoff: Handoff,
}

#[cfg(target_os = "linux")]
thread_local! {
    static LAST_SLOW_WRITE: std::cell::RefCell<Option<(PathBuf, Instant)>> = const { std::cell::RefCell::new(None) };
}

#[cfg(target_os = "linux")]
struct Handoff(PathBuf, Instant);

#[cfg(target_os = "linux")]
impl Drop for Handoff {
    fn drop(&mut self) {
        if self.1.elapsed() >= POLL * 5 {
            let _ = LAST_SLOW_WRITE.try_with(|last| last.replace(Some((std::mem::take(&mut self.0), Instant::now()))));
        }
    }
}

pub fn studio_lock(zomboid: &Path, name: &str) -> PathBuf {
    match crate::studio_home::home() {
        Some(home) => crate::studio_home::zomboid_part(&home, zomboid).join("locks").join(name),
        None => zomboid.join("PZModStudio_Locks").join(name),
    }
}

pub fn hold_in(zomboid: &Path, name: &str, patience: Duration) -> Result<Held, String> {
    if !zomboid.is_dir() {
        return Err(format!("Zomboid folder not found: {}", zomboid.display()));
    }
    hold(&studio_lock(zomboid, name), patience)
}

pub fn hold_store(zomboid: &Path, name: &str) -> Result<Held, String> {
    hold_in(zomboid, name, STORE_PATIENCE)
}

pub fn hold_store_of(user_zomboid_dir: &str, name: &str) -> Result<Held, String> {
    hold_store(&crate::zomboid_folder::resolve(user_zomboid_dir)?, name)
}

pub fn hold(lock: &Path, patience: Duration) -> Result<Held, String> {
    if let Some(dir) = lock.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("Cannot make {}: {}", dir.display(), e))?;
    }
    let file = OpenOptions::new().read(true).write(true).create(true).truncate(false).open(lock).map_err(|e| format!("Cannot open {}: {}", lock.display(), e))?;
    let started = Instant::now();
    #[cfg(target_os = "linux")]
    if patience > POLL * 2 {
        if let Some((previous, released)) = LAST_SLOW_WRITE.with(|last| last.take()) {
            if previous == lock {
                let delay = (POLL * 2).saturating_sub(released.elapsed());
                if !delay.is_zero() { std::thread::sleep(delay); }
            }
        }
    }
    loop {
        match file.try_lock() {
            Ok(()) => return Ok(Held {
                _file: file,
                #[cfg(target_os = "linux")]
                _handoff: Handoff(lock.to_owned(), Instant::now()),
            }),
            Err(TryLockError::WouldBlock) if started.elapsed() < patience => std::thread::sleep(POLL),
            Err(TryLockError::WouldBlock) => {
                let why = format!("Another Studio window or the MCP server kept {} busy for more than {} seconds; try again.", lock.display(), patience.as_secs());
                crate::diagnostics::log("WARN", &why);
                return Err(why);
            }
            Err(TryLockError::Error(e)) => return Err(format!("Cannot lock {}: {}", lock.display(), e)),
        }
    }
}

#[cfg(test)]
pub mod race {
    use std::path::{Path, PathBuf};
    use std::process::Command;
    use std::time::{Duration, Instant};

    pub const DIR_VAR: &str = "PZMS_LOCK_RACE_DIR";
    const GO: &str = "go";

    pub fn dir() -> Option<PathBuf> {
        std::env::var_os(DIR_VAR).map(PathBuf::from)
    }

    pub fn wait_for_go(dir: &Path) {
        let started = Instant::now();
        while !dir.join(GO).exists() {
            assert!(started.elapsed() < Duration::from_secs(60), "never told to go");
            std::thread::sleep(Duration::from_millis(2));
        }
    }

    pub fn child(test: &str, dir: &Path) -> Command {
        let mut command = Command::new(std::env::current_exe().unwrap());
        command.args([test, "--exact", "--ignored", "--test-threads=1"]).env(DIR_VAR, dir);
        command
    }

    pub fn in_threads(writers: usize, rounds: usize, write: impl Fn(usize, usize) + Send + Sync + 'static) {
        let write = std::sync::Arc::new(write);
        let runs: Vec<_> = (0..writers)
            .map(|w| {
                let write = write.clone();
                std::thread::spawn(move || {
                    let _home = crate::zomboid_folder::empty_test_home();
                    for i in 0..rounds {
                        write(w, i);
                    }
                })
            })
            .collect();
        for run in runs {
            run.join().unwrap();
        }
    }

    pub fn in_processes(test: &str, dir: &Path, count: usize) {
        let _ = std::fs::remove_file(dir.join(GO));
        let runs: Vec<_> = (0..count)
            .map(|_| {
                let mut command = child(test, dir);
                std::thread::spawn(move || crate::child_process::run_with_deadline(&mut command, Duration::from_secs(120)))
            })
            .collect();
        std::thread::sleep(Duration::from_millis(1500));
        std::fs::write(dir.join(GO), "").unwrap();
        for run in runs {
            let out = run.join().unwrap().expect("the child finished in time");
            let text = String::from_utf8_lossy(&out.stdout);
            assert!(out.status.success() && text.contains("1 passed"), "child failed:\n{}\n{}", text, String::from_utf8_lossy(&out.stderr));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-lock-{}-{}", name, std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_lock_file_left_on_disk_by_no_one_does_not_block() {
        let dir = temp("leftover");
        let lock = dir.join("locks").join("x.lock");
        std::fs::create_dir_all(lock.parent().unwrap()).unwrap();
        std::fs::write(&lock, "").unwrap();
        let started = Instant::now();
        let held = hold(&lock, Duration::from_secs(5)).unwrap();
        assert!(started.elapsed() < Duration::from_secs(1));
        drop(held);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn with_a_studio_folder_chosen_the_lock_sits_in_its_part_and_never_in_the_zomboid_folder() {
        let dir = temp("chosen");
        let (exe, home, z) = (dir.join("exe"), dir.join("home"), dir.join("Zomboid"));
        std::fs::create_dir_all(&exe).unwrap();
        std::fs::create_dir_all(&z).unwrap();
        std::fs::write(exe.join(crate::studio_home::POINTER_FILE), serde_json::json!({ "home": home.to_string_lossy() }).to_string()).unwrap();
        let env = crate::studio_home::Env { exe_dir: Some(exe), ..Default::default() };
        let (lock, held) = crate::studio_home::with_test_env(env, || (studio_lock(&z, "x.lock"), hold_store(&z, "x.lock").map(|_| ())));
        held.unwrap();
        assert_eq!(lock, crate::studio_home::zomboid_part(&home, &z).join("locks").join("x.lock"));
        assert!(lock.is_file());
        assert_eq!(std::fs::read_dir(&z).unwrap().count(), 0, "nothing new in the Zomboid folder");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_lock_in_a_missing_zomboid_folder_is_refused_and_makes_nothing() {
        let dir = temp("missing");
        let gone = dir.join("Zomboid");
        assert!(hold_store(&gone, "x.lock").is_err());
        assert!(!gone.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_held_lock_waits_and_then_says_so_instead_of_hanging() {
        let dir = temp("busy");
        let lock = dir.join("x.lock");
        let held = hold(&lock, Duration::from_secs(1)).unwrap();
        let started = Instant::now();
        let err = hold(&lock, Duration::from_millis(300)).err().expect("a second holder is refused");
        assert!(started.elapsed() >= Duration::from_millis(300) && err.contains("busy"), "{}", err);
        drop(held);
        hold(&lock, Duration::from_millis(300)).expect("free once let go");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn threads_take_turns() {
        let dir = temp("threads");
        let lock = dir.join("x.lock");
        let counter = dir.join("n.txt");
        std::fs::write(&counter, "0").unwrap();
        let workers: Vec<_> = (0..4)
            .map(|_| {
                let (lock, counter) = (lock.clone(), counter.clone());
                std::thread::spawn(move || {
                    for _ in 0..50 {
                        let _held = hold(&lock, Duration::from_secs(20)).unwrap();
                        let n: u32 = std::fs::read_to_string(&counter).unwrap().parse().unwrap();
                        std::thread::yield_now();
                        std::fs::write(&counter, (n + 1).to_string()).unwrap();
                    }
                })
            })
            .collect();
        for w in workers {
            w.join().unwrap();
        }
        assert_eq!(std::fs::read_to_string(&counter).unwrap(), "200");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    #[ignore]
    fn child_holds_the_lock_until_killed() {
        let Some(dir) = race::dir() else { return };
        let _held = hold(&dir.join("x.lock"), Duration::from_secs(5)).unwrap();
        std::fs::write(dir.join("ready"), "").unwrap();
        std::thread::sleep(Duration::from_secs(60));
    }

    #[test]
    fn a_lock_held_by_a_process_that_died_is_free() {
        let dir = temp("crashed");
        let lock = dir.join("x.lock");
        let mut child = race::child("file_lock::tests::child_holds_the_lock_until_killed", &dir).stdout(std::process::Stdio::null()).spawn().unwrap();
        let started = Instant::now();
        while !dir.join("ready").exists() {
            assert!(started.elapsed() < Duration::from_secs(60), "the child never took the lock");
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(hold(&lock, Duration::from_millis(200)).is_err(), "the child holds it");
        child.kill().unwrap();
        child.wait().unwrap();
        let started = Instant::now();
        hold(&lock, Duration::from_secs(10)).expect("free after the holder died");
        assert!(started.elapsed() < Duration::from_secs(10));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
