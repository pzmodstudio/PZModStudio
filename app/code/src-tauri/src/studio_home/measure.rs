use serde::Serialize;
use std::cell::RefCell;
use std::time::{Duration, Instant};

pub const MEASURE_EVENT: &str = "studio-home-measure";
const EVERY: Duration = Duration::from_millis(150);

#[derive(Serialize, Clone, Debug, PartialEq, Default)]
pub struct Tick {
    pub ticket: u64,
    pub files: u64,
    pub bytes: u64,
    pub done: bool,
}

type Sink = Box<dyn Fn(Tick)>;
type Stop = Box<dyn Fn() -> bool>;

struct Watch {
    sink: Sink,
    stop: Stop,
    tick: Tick,
    last: Option<Instant>,
}

thread_local! {
    static WATCH: RefCell<Option<Watch>> = const { RefCell::new(None) };
}

pub struct Watching;

impl Drop for Watching {
    fn drop(&mut self) {
        let Some(mut w) = WATCH.with(|c| c.borrow_mut().take()) else { return };
        if !(w.stop)() {
            w.tick.done = true;
            (w.sink)(w.tick.clone());
        }
    }
}

pub fn watch(ticket: u64, sink: impl Fn(Tick) + 'static, stop: impl Fn() -> bool + 'static) -> Watching {
    let tick = Tick { ticket, ..Default::default() };
    WATCH.with(|c| *c.borrow_mut() = Some(Watch { sink: Box::new(sink), stop: Box::new(stop), tick, last: None }));
    Watching
}

pub fn found(bytes: u64) {
    WATCH.with(|c| {
        let mut slot = c.borrow_mut();
        let Some(w) = slot.as_mut() else { return };
        w.tick.files += 1;
        w.tick.bytes += bytes;
        if w.last.is_none_or(|t| t.elapsed() >= EVERY) {
            w.last = Some(Instant::now());
            (w.sink)(w.tick.clone());
        }
    });
}

pub fn stopped() -> bool {
    WATCH.with(|c| c.borrow().as_ref().is_some_and(|w| (w.stop)()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::rc::Rc;

    #[test]
    fn counts_are_throttled_and_the_last_one_is_whole() {
        let seen: Rc<RefCell<Vec<Tick>>> = Rc::default();
        {
            let out = seen.clone();
            let _w = watch(3, move |t| out.borrow_mut().push(t), || false);
            for _ in 0..1000 {
                found(10);
            }
            assert!(!stopped());
        }
        let seen = seen.borrow();
        assert!(seen.len() < 20);
        assert_eq!(seen.last().unwrap(), &Tick { ticket: 3, files: 1000, bytes: 10_000, done: true });
    }

    #[test]
    fn a_stopped_measure_sends_no_last_count() {
        let seen: Rc<RefCell<Vec<Tick>>> = Rc::default();
        {
            let out = seen.clone();
            let _w = watch(1, move |t| out.borrow_mut().push(t), || true);
            assert!(stopped());
        }
        assert!(seen.borrow().iter().all(|t| !t.done));
        found(5);
        assert!(!stopped(), "nothing is counted outside a watch");
    }
}
