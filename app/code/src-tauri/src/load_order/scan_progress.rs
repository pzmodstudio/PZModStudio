use serde::Serialize;
use std::cell::RefCell;
use std::time::{Duration, Instant};

pub const SCAN_PROGRESS_EVENT: &str = "scan-progress";
const EVERY: Duration = Duration::from_millis(80);
const KEEP_NAMES: usize = 6;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct ScanTick {
    pub done: usize,
    pub total: usize,
    pub names: Vec<String>,
}

type Sink = Box<dyn Fn(ScanTick)>;

struct Watch {
    sink: Sink,
    done: usize,
    total: usize,
    names: Vec<String>,
    last: Option<Instant>,
}

thread_local! {
    static WATCH: RefCell<Option<Watch>> = const { RefCell::new(None) };
}

pub struct Watching;

impl Drop for Watching {
    fn drop(&mut self) {
        WATCH.with(|w| {
            if let Some(mut watch) = w.borrow_mut().take() {
                watch.done = watch.total.max(watch.done);
                send(&mut watch);
            }
        });
    }
}

pub fn watch(sink: impl Fn(ScanTick) + 'static) -> Watching {
    WATCH.with(|w| *w.borrow_mut() = Some(Watch { sink: Box::new(sink), done: 0, total: 0, names: Vec::new(), last: None }));
    Watching
}

pub fn add_total(n: usize) {
    with(|w| w.total += n);
}

pub fn step() {
    with(|w| w.done += 1);
}

pub fn read(name: &str) {
    with(|w| {
        w.names.push(name.to_string());
        if w.names.len() > KEEP_NAMES {
            w.names.remove(0);
        }
    });
}

fn with(f: impl FnOnce(&mut Watch)) {
    WATCH.with(|w| {
        if let Some(watch) = w.borrow_mut().as_mut() {
            f(watch);
            if watch.last.is_none_or(|t| t.elapsed() >= EVERY) {
                send(watch);
            }
        }
    });
}

fn send(w: &mut Watch) {
    w.last = Some(Instant::now());
    (w.sink)(ScanTick { done: w.done, total: w.total, names: std::mem::take(&mut w.names) });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::rc::Rc;

    #[test]
    fn ticks_are_throttled_and_the_last_one_is_full() {
        let seen: Rc<RefCell<Vec<ScanTick>>> = Rc::default();
        {
            let out = seen.clone();
            let _w = watch(move |t| out.borrow_mut().push(t));
            add_total(1000);
            for i in 0..1000 {
                step();
                read(&format!("Mod {i}"));
            }
        }
        let seen = seen.borrow();
        assert!(seen.len() < 50);
        let last = seen.last().unwrap();
        assert_eq!((last.done, last.total), (1000, 1000));
        assert!(seen.windows(2).all(|p| p[0].done <= p[1].done));
        assert!(seen.iter().all(|t| t.names.len() <= KEEP_NAMES));
    }

    #[test]
    fn nothing_is_sent_without_a_watch() {
        add_total(3);
        step();
        read("x");
        WATCH.with(|w| assert!(w.borrow().is_none()));
    }
}
