use std::time::{Duration, Instant};

const KIND_RENDER_EXITED: i32 = 1;
const KIND_FRAME_RENDER_EXITED: i32 = 3;
const WINDOW: Duration = Duration::from_secs(60);
const MAX_IN_WINDOW: usize = 3;

pub fn needs_reload(kind: i32) -> bool {
    kind == KIND_RENDER_EXITED || kind == KIND_FRAME_RENDER_EXITED
}

#[derive(Default)]
pub struct ReloadBudget {
    recent: Vec<Instant>,
}

impl ReloadBudget {
    pub fn allow(&mut self, now: Instant) -> bool {
        self.recent.retain(|t| now.duration_since(*t) < WINDOW);
        if self.recent.len() >= MAX_IN_WINDOW {
            return false;
        }
        self.recent.push(now);
        true
    }
}

#[cfg(windows)]
pub fn install(window: &tauri::WebviewWindow) {
    use std::sync::{Arc, Mutex};
    use webview2_com::ProcessFailedEventHandler;
    let budget = Arc::new(Mutex::new(ReloadBudget::default()));
    let _ = window.with_webview(move |view| {
        let Ok(core) = (unsafe { view.controller().CoreWebView2() }) else { return };
        let handler_core = core.clone();
        let handler = ProcessFailedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = Default::default();
            unsafe { args.ProcessFailedKind(&mut kind)? };
            let allowed = budget.lock().map(|mut b| b.allow(Instant::now())).unwrap_or(false);
            crate::diagnostics::log("WARN", &format!("The window's renderer failed (kind {}); reload: {}", kind.0, needs_reload(kind.0) && allowed));
            if needs_reload(kind.0) && allowed {
                unsafe { handler_core.Reload()? };
            }
            Ok(())
        }));
        let mut token = 0i64;
        let _ = unsafe { core.add_ProcessFailed(&handler, &mut token) };
    });
}

#[cfg(not(windows))]
pub fn install(_window: &tauri::WebviewWindow) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_dead_renderer_reloads() {
        assert!(needs_reload(1));
        assert!(needs_reload(3));
        assert!(!needs_reload(0));
        assert!(!needs_reload(2));
    }

    #[test]
    fn reloads_are_limited_in_a_minute() {
        let mut b = ReloadBudget::default();
        let t = Instant::now();
        assert!(b.allow(t));
        assert!(b.allow(t));
        assert!(b.allow(t));
        assert!(!b.allow(t));
        assert!(b.allow(t + Duration::from_secs(61)));
    }
}
