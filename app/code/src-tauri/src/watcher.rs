use std::panic::{catch_unwind, AssertUnwindSafe};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

const FIRST_WAIT: Duration = Duration::from_secs(5);
const LONGEST_WAIT: Duration = Duration::from_secs(300);

pub fn spawn_watcher(name: &'static str, body: impl Fn() + Send + 'static) {
    spawn_with_waits(name, body, FIRST_WAIT, LONGEST_WAIT);
}

pub fn or_skip<T>(work: impl FnOnce() -> T) -> Option<T> {
    catch_unwind(AssertUnwindSafe(work)).ok()
}

fn spawn_with_waits(name: &'static str, body: impl Fn() + Send + 'static, first: Duration, longest: Duration) -> Option<JoinHandle<()>> {
    let started = std::thread::Builder::new().name(name.to_string()).spawn(move || keep_running(name, &body, first, longest));
    if let Err(e) = &started {
        crate::diagnostics::log("ERROR", &format!("{name} could not start: {e}"));
    }
    started.ok()
}

fn keep_running(name: &str, body: &dyn Fn(), first: Duration, longest: Duration) {
    let mut wait = first;
    loop {
        let run = Instant::now();
        if catch_unwind(AssertUnwindSafe(body)).is_ok() {
            return;
        }
        if run.elapsed() > longest {
            wait = first;
        }
        crate::diagnostics::log("ERROR", &format!("{name} stopped on an internal error; it starts again in {} s", wait.as_secs()));
        std::thread::sleep(wait);
        wait = (wait * 2).min(longest);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    fn counted(panics_first: usize) -> (Arc<AtomicUsize>, impl Fn() + Send + 'static) {
        let runs = Arc::new(AtomicUsize::new(0));
        let seen = runs.clone();
        (runs, move || {
            if seen.fetch_add(1, Ordering::SeqCst) < panics_first {
                panic!("an odd line");
            }
        })
    }

    #[test]
    fn a_watcher_that_panics_is_started_again_until_it_ends_by_itself() {
        let (runs, body) = counted(3);
        let handle = spawn_with_waits("test watcher", body, Duration::from_millis(1), Duration::from_millis(4)).unwrap();
        assert!(handle.join().is_ok());
        assert_eq!(runs.load(Ordering::SeqCst), 4);
    }

    #[test]
    fn a_line_that_panics_is_skipped_and_the_reader_keeps_its_place() {
        let mut read = Vec::new();
        for line in ["first", "odd", "third"] {
            if let Some(kept) = or_skip(|| {
                assert_ne!(line, "odd", "an odd line");
                line
            }) {
                read.push(kept);
            }
        }
        assert_eq!(read, ["first", "third"]);
    }

    #[test]
    fn a_watcher_that_ends_by_itself_is_not_started_again() {
        let (runs, body) = counted(0);
        spawn_with_waits("test watcher", body, Duration::from_millis(1), Duration::from_millis(4)).unwrap().join().unwrap();
        assert_eq!(runs.load(Ordering::SeqCst), 1);
    }
}
