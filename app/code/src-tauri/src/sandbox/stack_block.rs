use super::card_tally::signature;
use super::{is_level_line, is_studio_mod_name, lua_failure_in_words, lua_frame_place, mislabelled_vanilla_frame, rule_card, ModBlame, Severity, TranslatedErrorPayload};

const MOST_LINES: usize = 400;

pub struct StackBlock {
    pub lines: Vec<String>,
    message: Option<String>,
    top: Option<String>,
    mods: Vec<String>,
}

pub fn starts(line: &str) -> bool {
    let t = line.trim();
    is_level_line(line) && t.starts_with("ERROR") && t.contains("Lua(Vanilla).") && t.ends_with("> Exception thrown") && !t.contains("(MOD:") && !t.contains("addModOptionsPanel")
}

impl StackBlock {
    pub fn new(line: &str) -> Self {
        StackBlock { lines: vec![line.to_string()], message: None, top: None, mods: Vec::new() }
    }

    pub fn takes(&self, line: &str) -> bool {
        !is_level_line(line) && self.lines.len() < MOST_LINES
    }

    pub fn push(&mut self, line: &str) {
        self.lines.push(line.to_string());
        let t = line.trim();
        if self.message.is_none() && self.top.is_none() && (t.starts_with("java.") || t.starts_with("se.krka.")) {
            self.message = Some(t.to_string());
        }
        if !t.starts_with("Lua(") {
            return;
        }
        if self.top.is_none() {
            self.top = Some(t.to_string());
        }
        if let Some(name) = ModBlame::named_in(t) {
            if !self.mods.contains(&name) {
                self.mods.push(name);
            }
        }
    }

    pub fn culprit(&self) -> Option<&String> {
        self.mods.iter().find(|m| !is_studio_mod_name(m))
    }

    pub fn card(&self, counter: usize) -> Option<(String, TranslatedErrorPayload)> {
        let name = self.culprit()?.clone();
        let error = self.lines[0].trim();
        let words = self.message.clone().unwrap_or_else(|| error.to_string());
        let top = self.top.clone().unwrap_or_default();
        let place = lua_frame_place(&top);
        let file = place.as_ref().map(|(f, _)| f.clone()).unwrap_or_default();
        let own = mislabelled_vanilla_frame(&top);
        let params = crate::catalog::issue_params(&[("mod", &name), ("variant", "")]);
        let mut card = rule_card(counter, error, "mod_named_exception", params, "", &words, "", Severity::Exception);
        card.mod_name = Some(name.clone());
        card.source_file = place.as_ref().map(|(f, _)| f.clone());
        card.line_number = place.map(|(_, n)| n);
        card.called_from = self.mods.iter().filter(|m| **m != name && !is_studio_mod_name(m)).take(3).cloned().collect();
        if own {
            lua_failure_in_words(&mut card);
        }
        if card.params.get("variant").is_none_or(|v| v != "lua") {
            said_from_stack(&mut card, &name, &file, own, &words);
        }
        Some((format!("stack|{}|{}|{}", name, file, signature(&words)), card))
    }
}

fn said_from_stack(card: &mut TranslatedErrorPayload, name: &str, file: &str, own: bool, words: &str) {
    let file_said = if file.is_empty() { String::new() } else { format!(" ({})", file) };
    let own_said = if own {
        format!(" The game shows code a mod runs or builds while playing under a map file's name or as stdin, so this code is most likely {}'s own.", name)
    } else {
        String::new()
    };
    let short = short_words(words);
    card.title = format!("{}: code it called failed ({})", name, short);
    card.explanation = format!(
        "The game labels this error Vanilla{}, but the first mod in its stack is {}: the error came up in code {} called.{} What it was doing at that moment stopped; the game carried on. The game's words: {}",
        file_said, name, name, own_said, words
    );
    card.recommended_action = format!(
        "If something of {} does not work in game, this is the likely reason. Switching {} off tells whether it is the cause; Save report writes the note for its author, with the stack.",
        name, name
    );
    for (k, v) in [
        ("variant", "stack"),
        ("file", file),
        ("fileKey", if file.is_empty() { "" } else { "stack_file" }),
        ("ownKey", if own { "stack_own" } else { "" }),
        ("own", ""),
        ("words", words),
        ("short", &short),
    ] {
        card.params.insert(k.to_string(), v.to_string());
    }
}

fn short_words(words: &str) -> String {
    let (head, rest) = words.split_once(": ").unwrap_or((words, ""));
    let class = head.trim().trim_end_matches(':');
    let named = !class.contains(' ') && class.contains('.');
    let text = if named { rest } else { words };
    let text = match text.rfind(" at ") {
        Some(at) if text[at..].contains(".java:") || text[at..].contains("Unknown Source") => &text[..at],
        _ => text,
    };
    let text = text.trim().trim_end_matches('.').trim();
    if text.is_empty() {
        return class.rsplit('.').next().unwrap_or(class).trim_end_matches(':').trim().to_string();
    }
    let cut: String = text.chars().take(80).collect();
    if cut.len() < text.len() { format!("{}...", cut) } else { cut }
}

#[cfg(test)]
mod tests {
    use super::super::CardMaker;

    fn cards(lines: &[&str]) -> Vec<super::TranslatedErrorPayload> {
        let mut maker = CardMaker::new();
        maker.repeats = true;
        let mut out: Vec<super::TranslatedErrorPayload> = Vec::new();
        for l in lines {
            out.extend(maker.line(l));
        }
        while let Some(c) = maker.flush() {
            out.push(c);
        }
        out
    }

    const LINK: [&str; 7] = [
        "ERROR: General      f:4685 st:259,034,669> Lua(Vanilla).menuButton> Exception thrown",
        "\tjava.lang.RuntimeException: Object tried to call nil in menuButton at KahluaUtil.fail(KahluaUtil.java:100).",
        "\tStack trace:",
        "\t\tse.krka.kahlua.vm.KahluaUtil.fail(KahluaUtil.java:100)",
        "\t\tLua(Vanilla).menuButton(roomtones.lua:108)",
        "\t\tLua((MOD:PZ Mod Manager Studio Link)).prerender(PZModStudio_Errors.lua:1265)",
        "\t\tLua(Vanilla).prerender(roomtones.lua:10)",
    ];

    #[test]
    fn a_map_labelled_frame_is_blamed_on_the_mod_that_called_it() {
        let out = cards(&LINK);
        let card = out.iter().find(|c| c.mod_name.as_deref() == Some("PZ Mod Manager Studio Link")).expect("the Link's card");
        assert_eq!(card.params.get("variant").map(String::as_str), Some("lua"));
        assert_eq!(card.source_file.as_deref(), Some("roomtones.lua"));
        assert!(!card.explanation.contains("map's folder"));
    }

    #[test]
    fn an_unknown_message_with_a_mod_in_the_stack_still_gets_a_card() {
        let out = cards(&[
            "ERROR: General      f:91529 st:172,559,588> Lua(Vanilla).stdin> Exception thrown",
            "\tjava.lang.RuntimeException: Expected a table at KahluaUtil.fail(KahluaUtil.java:100).",
            "\t\tse.krka.kahlua.stdlib.TableLib.ipairs(TableLib.java:148)",
            "\t\tLua(Vanilla).stdin(roomtones.lua:2)",
            "\t\tLua((MOD:Claude Agent)).poll(ClaudeAgent.lua:1011)",
            "\t\tLua((MOD:PZ Mod Studio Profiler)).fn(PZModStudio_Profiler.lua:96)",
        ]);
        let card = out.iter().find(|c| c.mod_name.as_deref() == Some("Claude Agent")).expect("a card");
        assert!(card.explanation.contains("Expected a table") && card.explanation.contains("most likely Claude Agent's own"));
        assert!(card.called_from.is_empty());
        assert_eq!(card.title, "Claude Agent: code it called failed (Expected a table)");
        assert_eq!(super::short_words("java.lang.RuntimeException:  at KahluaUtil.fail(KahluaUtil.java:100)."), "RuntimeException");
    }

    #[test]
    fn the_same_error_again_is_counted_on_its_card() {
        let mut lines: Vec<&str> = Vec::new();
        for _ in 0..7 {
            lines.extend(LINK);
        }
        let out = cards(&lines);
        let last = out.iter().rev().find(|c| c.mod_name.as_deref() == Some("PZ Mod Manager Studio Link")).expect("a card");
        assert_eq!(last.params.get("times").map(String::as_str), Some("7"));
        assert!(out.iter().all(|c| c.id == last.id));
    }

    #[test]
    fn a_stack_of_the_games_own_files_reads_as_before() {
        let out = cards(&[
            "ERROR: General      f:1> Lua(Vanilla).pcall> Exception thrown",
            "\tjava.lang.RuntimeException: Object tried to call nil in pcall at KahluaUtil.fail(KahluaUtil.java:100).",
            "\t\tLua(Vanilla).pcall(roomtones.lua:48)",
            "\t\tLua(Vanilla).tick(roomtones.lua:34)",
        ]);
        assert!(out.iter().any(|c| c.code == "lua_failure" && c.mod_name.is_none()));
    }
}
