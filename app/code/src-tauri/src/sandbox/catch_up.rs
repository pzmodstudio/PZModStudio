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
}
