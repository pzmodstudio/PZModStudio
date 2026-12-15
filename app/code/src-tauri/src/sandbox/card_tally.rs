use super::{count_step, without_frame_stamp, without_log_time, TranslatedErrorPayload};

pub fn signature(line: &str) -> String {
    let line = without_frame_stamp(without_log_time(line).trim());
    let words: Vec<String> = line
        .split(' ')
        .map(|word| {
            let absolute = word.contains(":\\") || word.contains(":/") || word.starts_with('/') || word.starts_with("\\\\");
            let word = if absolute { word.rsplit(['/', '\\']).next().unwrap_or(word) } else { word };
            blur(word)
        })
        .collect();
    words.join(" ")
}

fn blur(word: &str) -> String {
    let mut out = String::with_capacity(word.len());
    let mut chars = word.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '@' && chars.peek().is_some_and(|n| n.is_ascii_hexdigit()) {
            while chars.peek().is_some_and(|n| n.is_ascii_hexdigit()) {
                chars.next();
            }
            out.push_str("@ID");
        } else if c.is_ascii_digit() {
            while chars.peek().is_some_and(|n| n.is_ascii_digit()) {
                chars.next();
            }
            out.push('N');
        } else {
            out.push(c);
        }
    }
    out
}

struct Group {
    key: String,
    card: Option<TranslatedErrorPayload>,
    count: usize,
    sent: usize,
}

#[derive(Default)]
pub struct Tally {
    groups: Vec<Group>,
}

fn with_count(card: &TranslatedErrorPayload, count: usize) -> TranslatedErrorPayload {
    let mut card = card.clone();
    if count > 1 {
        card.params.insert("times".to_string(), count.to_string());
    }
    card
}

impl Tally {
    pub fn clear(&mut self) {
        self.groups.clear();
    }

    pub fn first(&mut self, key: &str) -> bool {
        if self.groups.iter().any(|g| g.key == key) {
            return false;
        }
        self.groups.push(Group { key: key.to_string(), card: None, count: 1, sent: 0 });
        true
    }

    pub fn again(&mut self, key: &str, resend: bool) -> Option<TranslatedErrorPayload> {
        let group = self.groups.iter_mut().find(|g| g.key == key)?;
        group.count += 1;
        if !resend || !count_step(group.count) {
            return None;
        }
        let card = group.card.as_ref()?;
        group.sent = group.count;
        Some(with_count(card, group.count))
    }

    pub fn bind(&mut self, key: &str, card: &mut TranslatedErrorPayload) {
        if let Some(group) = self.groups.iter_mut().find(|g| g.key == key) {
            *card = with_count(card, group.count);
            group.sent = group.count;
            group.card = Some(card.clone());
        }
    }

    pub fn due(&mut self) -> Option<TranslatedErrorPayload> {
        let group = self.groups.iter_mut().find(|g| g.card.is_some() && g.sent < g.count)?;
        group.sent = group.count;
        Some(with_count(group.card.as_ref()?, group.count))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_error_printed_many_ways_has_one_signature() {
        let a = signature("[08-12-26 03:35:22.713] ERROR: General      f:47404 st:1,2,3> attempted index: getClass of non-table: zombie.ai.states.GenericDefaultState@1e82795b at KahluaThread.tableget(KahluaThread.java:1430).");
        let b = signature("ERROR: General      f:9 st:7> attempted index: getClass of non-table: zombie.ai.states.GenericDefaultState@aa01 at KahluaThread.tableget(KahluaThread.java:1431).");
        assert_eq!(a, b);
        assert!(a.contains("GenericDefaultState@ID"));
        assert_eq!(signature("failed to load C:/Games/PZ/media/font_0.png."), signature("failed to load D:\\Other\\media\\font_7.png."));
    }

    #[test]
    fn a_long_name_keeps_what_follows_it_apart() {
        let head = "WARN : Lua          f:0 at Lua((MOD:PZ Mod Studio Patch: Town Life MergePatch Test)).RC_RoomLogic.lua>";
        assert_ne!(signature(&format!("{} require(\"RC_TempSimModule\") failed.", head)), signature(&format!("{} require(\"RC_RoomLogic/RC_RoomLogicShared\") failed.", head)));
    }

    fn card() -> TranslatedErrorPayload {
        super::super::translate_log_error("java.lang.NullPointerException", 1).expect("a card")
    }

    #[test]
    fn a_card_comes_again_with_its_count_and_last_at_the_end() {
        let mut tally = Tally::default();
        assert!(tally.first("k"));
        let mut c = card();
        tally.bind("k", &mut c);
        assert!(!tally.first("k"));
        assert_eq!(tally.again("k", true).and_then(|c| c.params.get("times").cloned()).as_deref(), Some("2"));
        assert!(tally.again("k", true).is_none());
        assert!(tally.due().is_some_and(|c| c.params.get("times").map(String::as_str) == Some("3")));
        assert!(tally.due().is_none());
        assert!(tally.again("k", false).is_none());
    }
}
