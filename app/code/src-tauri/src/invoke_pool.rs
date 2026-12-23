use std::sync::Arc;
use tauri::ipc::Invoke;
use tauri::Runtime;

pub trait Call: Send + 'static {
    fn command(&self) -> &str;
    fn when_unknown(&self) -> Box<dyn FnOnce() + Send>;
}

impl<R: Runtime> Call for Invoke<R> {
    fn command(&self) -> &str {
        self.message.command()
    }

    fn when_unknown(&self) -> Box<dyn FnOnce() + Send> {
        let resolver = self.resolver.clone();
        let command = self.message.command().to_string();
        Box::new(move || resolver.reject(format!("Command {command} not found")))
    }
}

pub fn on_blocking_pool<C: Call>(
    handler: impl Fn(C) -> bool + Send + Sync + 'static,
    stay_on_calling_thread: &'static [&'static str],
) -> impl Fn(C) -> bool + Send + Sync + 'static {
    let handler = Arc::new(handler);
    move |call: C| {
        if stay_on_calling_thread.contains(&call.command()) {
            return handler(call);
        }
        let handler = handler.clone();
        let unknown = call.when_unknown();
        tauri::async_runtime::spawn_blocking(move || {
            if !handler(call) {
                unknown();
            }
        });
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::sync::{Condvar, Mutex};
    use std::time::Duration;

    struct Fake {
        name: &'static str,
        done: mpsc::Sender<(&'static str, std::thread::ThreadId)>,
    }

    impl Call for Fake {
        fn command(&self) -> &str {
            self.name
        }

        fn when_unknown(&self) -> Box<dyn FnOnce() + Send> {
            let done = self.done.clone();
            Box::new(move || {
                let _ = done.send(("unknown", std::thread::current().id()));
            })
        }
    }

    fn handler(gate: Arc<(Mutex<bool>, Condvar)>) -> impl Fn(Fake) -> bool + Send + Sync + 'static {
        move |call: Fake| {
            match call.name {
                "held" => {
                    let (open, ring) = &*gate;
                    let mut open = open.lock().unwrap();
                    while !*open {
                        open = ring.wait_timeout(open, Duration::from_secs(20)).unwrap().0;
                    }
                }
                "quick" | "inline" => {}
                _ => return false,
            }
            let _ = call.done.send((call.name, std::thread::current().id()));
            true
        }
    }

    #[test]
    fn a_cheap_command_answers_while_more_commands_than_workers_are_held() {
        let gate = Arc::new((Mutex::new(false), Condvar::new()));
        let dispatch = on_blocking_pool(handler(gate.clone()), &["inline"]);
        let (tx, rx) = mpsc::channel();
        let call = |name| Fake { name, done: tx.clone() };
        let workers = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(8);
        for _ in 0..workers * 2 + 1 {
            assert!(dispatch(call("held")));
        }
        assert!(dispatch(call("quick")));
        let first = rx.recv_timeout(Duration::from_secs(5));
        assert!(dispatch(call("nothing_by_that_name")));
        let second = rx.recv_timeout(Duration::from_secs(5));
        assert!(dispatch(call("inline")));
        let third = rx.recv_timeout(Duration::from_secs(5));
        *gate.0.lock().unwrap() = true;
        gate.1.notify_all();
        let held = (0..workers * 2 + 1).filter(|_| matches!(rx.recv_timeout(Duration::from_secs(20)), Ok(("held", _)))).count();
        assert_eq!(first.map(|f| f.0), Ok("quick"), "the cheap command waited behind the held ones");
        assert_eq!(second.map(|s| s.0), Ok("unknown"));
        assert_eq!(third, Ok(("inline", std::thread::current().id())));
        assert_eq!(held, workers * 2 + 1);
    }

    #[test]
    fn no_command_is_spawned_onto_the_async_workers() {
        let mut found = Vec::new();
        for entry in walkdir::WalkDir::new(concat!(env!("CARGO_MANIFEST_DIR"), "/src")).into_iter().filter_map(Result::ok) {
            if entry.path().extension().and_then(|e| e.to_str()) != Some("rs") {
                continue;
            }
            let text = std::fs::read_to_string(entry.path()).unwrap_or_default();
            let lines: Vec<&str> = text.lines().map(str::trim).collect();
            for (i, line) in lines.iter().enumerate() {
                let is_command = line.starts_with("#[tauri::command");
                let next_is_async = lines.iter().skip(i + 1).find(|l| !l.starts_with("#[")).is_some_and(|l| l.contains("async fn"));
                if is_command && (line.contains("async") || next_is_async) {
                    found.push(format!("{}:{}", entry.path().display(), i + 1));
                }
            }
        }
        assert!(found.is_empty(), "these commands would run on an async worker, not the blocking pool: {found:?}");
    }
}
