use super::{CardMaker, TranslatedErrorPayload};

pub struct CaughtUp {
    pub cards: Vec<TranslatedErrorPayload>,
    pub offset: u64,
}

pub fn session_so_far(bytes: &[u8], cards: &mut CardMaker) -> CaughtUp {
    let end = bytes.iter().rposition(|b| *b == b'\n').map(|p| p + 1).unwrap_or(0);
    let mut out: Vec<TranslatedErrorPayload> = Vec::new();
    let keep = |card: TranslatedErrorPayload, out: &mut Vec<TranslatedErrorPayload>| match out.iter().position(|c| c.id == card.id) {
        Some(at) => out[at] = card,
        None => out.push(card),
    };
    for raw in bytes[..end].split(|b| *b == b'\n') {
        let line = String::from_utf8_lossy(raw).trim_end().to_string();
        for card in cards.line(&line) {
            keep(card, &mut out);
        }
    }
    while let Some(card) = cards.flush() {
        keep(card, &mut out);
    }
    CaughtUp { cards: out, offset: end as u64 }
}

pub fn session_is_live(path: &std::path::Path) -> bool {
    let recent = std::fs::metadata(path).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|age| age.as_secs() < 120);
    recent || super::find_running_pz_pid().is_some()
}

const MOST_CARDS_KEPT: usize = 500;

#[derive(Default)]
pub struct SessionCards {
    cards: Vec<TranslatedErrorPayload>,
    read_line: Option<String>,
}

impl SessionCards {
    pub fn keep(&mut self, card: &TranslatedErrorPayload) {
        match self.cards.iter().position(|c| c.id == card.id) {
            Some(at) => self.cards[at] = card.clone(),
            None => {
                if self.cards.len() >= MOST_CARDS_KEPT {
                    self.cards.remove(0);
                }
                self.cards.push(card.clone());
            }
        }
    }

    pub fn so_far(&self) -> Vec<TranslatedErrorPayload> {
        self.cards.clone()
    }

    pub fn forget_log(&mut self, log: Option<&str>) {
        self.cards.retain(|c| c.log.as_deref() != log);
        if log.is_none() {
            self.read_line = None;
        }
    }

    pub fn keep_read_line(&mut self, line: &str) {
        self.read_line = Some(line.to_string());
    }

    pub fn read_line(&self) -> Option<String> {
        self.read_line.clone()
    }
}

static KEPT: std::sync::Mutex<Option<SessionCards>> = std::sync::Mutex::new(None);

fn with_kept<T>(f: impl FnOnce(&mut SessionCards) -> T) -> T {
    let mut guard = KEPT.lock().unwrap_or_else(|e| e.into_inner());
    f(guard.get_or_insert_with(SessionCards::default))
}

pub fn send_card<R: tauri::Runtime>(app: &tauri::AppHandle<R>, card: TranslatedErrorPayload) {
    use tauri::Emitter;
    with_kept(|kept| kept.keep(&card));
    let _ = app.emit("sandbox-error-card", card);
}

pub fn send_read_line<R: tauri::Runtime>(app: &tauri::AppHandle<R>, line: String) {
    use tauri::Emitter;
    with_kept(|kept| kept.keep_read_line(&line));
    let _ = app.emit("sandbox-log", super::LogLinePayload { line, is_error: false });
}

pub fn read_line_so_far() -> Option<String> {
    with_kept(|kept| kept.read_line())
}

pub fn cards_so_far() -> Vec<TranslatedErrorPayload> {
    with_kept(|kept| kept.so_far())
}

pub fn forget_log(log: Option<&str>) {
    with_kept(|kept| kept.forget_log(log));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_session_so_far_gives_its_cards_once_and_stops_before_a_cut_line() {
        let warn = |c: &str| format!("LOG  : General      f:0> [TrueWeathers][warn] {}: off.\n", c);
        let text = format!("{}{}{}LOG  : General f:0> half a li", warn("glass"), warn("glass"), warn("shadows"));
        let mut cards = CardMaker::new();
        cards.repeats = true;
        let got = session_so_far(text.as_bytes(), &mut cards);
        assert_eq!(got.cards.len(), 1);
        assert!(got.cards[0].explanation.contains("glass") && got.cards[0].explanation.contains("shadows"));
        assert_eq!(got.offset as usize, text.rfind('\n').unwrap() + 1);
    }

    fn card(counter: usize, log: Option<&str>) -> TranslatedErrorPayload {
        let mut card = super::super::translate_log_error("java.lang.NullPointerException", counter).expect("a card");
        card.log = log.map(str::to_string);
        card
    }

    fn ids(kept: &SessionCards) -> Vec<String> {
        kept.so_far().into_iter().map(|c| c.id).collect()
    }

    #[test]
    fn a_card_kept_twice_is_kept_once_with_its_latest_texts() {
        let mut kept = SessionCards::default();
        kept.keep(&card(1, None));
        kept.keep(&card(2, None));
        let mut again = card(1, None);
        again.explanation = "newer".to_string();
        kept.keep(&again);
        assert_eq!(ids(&kept), vec!["err_1", "err_2"]);
        assert_eq!(kept.so_far()[0].explanation, "newer");
    }

    #[test]
    fn the_cards_kept_are_bounded_and_the_oldest_goes_first() {
        let mut kept = SessionCards::default();
        for n in 0..MOST_CARDS_KEPT + 3 {
            kept.keep(&card(n, None));
        }
        let got = ids(&kept);
        assert_eq!(got.len(), MOST_CARDS_KEPT);
        assert_eq!(got[0], "err_3");
        assert_eq!(got[MOST_CARDS_KEPT - 1], format!("err_{}", MOST_CARDS_KEPT + 2));
    }

    #[test]
    fn the_read_line_is_kept_for_a_late_window_until_the_game_log_starts_over() {
        let mut kept = SessionCards::default();
        assert_eq!(kept.read_line(), None);
        kept.keep_read_line("Read this session from its start: 2 cards");
        assert_eq!(kept.read_line().as_deref(), Some("Read this session from its start: 2 cards"));
        kept.forget_log(Some("server"));
        assert!(kept.read_line().is_some(), "another log's restart leaves it");
        kept.forget_log(None);
        assert_eq!(kept.read_line(), None);
    }

    #[test]
    fn a_new_session_forgets_only_its_own_log() {
        let mut kept = SessionCards::default();
        kept.keep(&card(1, None));
        kept.keep(&card(2, Some("server")));
        kept.keep(&card(3, None));
        kept.forget_log(None);
        assert_eq!(ids(&kept), vec!["err_2"]);
        kept.forget_log(Some("server"));
        assert!(kept.so_far().is_empty());
    }
}
