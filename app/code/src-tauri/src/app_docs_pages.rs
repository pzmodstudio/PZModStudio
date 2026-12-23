pub const LANGUAGES: [&str; 7] = ["en", "es", "pt-BR", "fr", "de", "ru", "zh-CN"];

macro_rules! pages {
    ($(($part:literal, $name:literal)),* $(,)?) => {
        pub const PAGES: &[(&str, &str, [&str; 7])] = &[
            $(($part, $name, [
               include_str!(concat!("../../../../docs/app/en/", $part, "/", $name, ".md")),
               include_str!(concat!("../../../../docs/app/es/", $part, "/", $name, ".md")),
               include_str!(concat!("../../../../docs/app/pt-BR/", $part, "/", $name, ".md")),
               include_str!(concat!("../../../../docs/app/fr/", $part, "/", $name, ".md")),
               include_str!(concat!("../../../../docs/app/de/", $part, "/", $name, ".md")),
               include_str!(concat!("../../../../docs/app/ru/", $part, "/", $name, ".md")),
               include_str!(concat!("../../../../docs/app/zh-CN/", $part, "/", $name, ".md")),
            ])),*
        ];
    };
}

pages!(
    ("studio", "index"), ("studio", "hub"), ("studio", "workspace"), ("studio", "look"), ("studio", "profiles"), ("studio", "saves"),
    ("studio", "monitor"), ("studio", "mod-list"), ("studio", "whats-new"), ("studio", "health"), ("studio", "browse"), ("studio", "downloads"),
    ("studio", "maps"), ("studio", "merger"), ("studio", "developer"), ("studio", "servers"), ("studio", "settings"), ("game", "builds"), ("studio", "play-builds"), ("studio", "mod-list-find"), ("studio", "mod-list-organize"), ("studio", "mod-list-versions"), ("studio", "servers-host"), ("studio", "servers-restarts"), ("studio", "servers-mods-sync"), ("studio", "servers-discord"), ("studio", "servers-test"), ("studio", "health-mods"), ("studio", "health-problems"), ("studio", "health-doctor"), ("studio", "health-game"),("studio", "starting-the-game"), ("studio", "studio-link"),
    ("game", "mod-kinds"), ("studio", "folders"), ("studio", "fixed-copies"), ("game", "kept-versions"),
    ("studio", "backups"), ("studio", "cache"), ("game", "save-mod-list"), ("game", "load-order"), ("modding", "what-is-a-mod"), ("modding", "make-a-mod"),
    ("modding", "first-lua"), ("modding", "change-an-item"), ("modding", "patch-another-mod"), ("modding", "test-your-mod"), ("modding", "share-your-mod"),
);

pub fn split(text: &'static str) -> (&'static str, &'static str) {
    let text = text.trim_start_matches('\u{feff}');
    let Some(rest) = text.strip_prefix("---") else { return ("", text) };
    match rest.find("\n---") {
        Some(end) => {
            let after = &rest[end + 4..];
            (&rest[..end], after.trim_start_matches(['\r', '\n']))
        }
        None => ("", text),
    }
}

pub fn field(text: &'static str, key: &str) -> &'static str {
    split(text).0.lines().find_map(|l| l.trim().strip_prefix(key).and_then(|r| r.strip_prefix(':'))).map(str::trim).unwrap_or("")
}

pub fn language_index(language: &str) -> usize {
    let lower = language.trim().to_lowercase();
    if let Some(i) = LANGUAGES.iter().position(|l| l.to_lowercase() == lower) {
        return i;
    }
    let base = lower.split(['-', '_']).next().unwrap_or("");
    LANGUAGES.iter().position(|l| l.to_lowercase().split('-').next() == Some(base)).unwrap_or(0)
}

pub fn text_in(texts: &[&'static str; 7], language: &str) -> &'static str {
    texts[language_index(language)]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_page_has_a_header_and_no_translation_is_older_than_english() {
        for (part, name, texts) in PAGES {
            assert_eq!(field(texts[0], "part"), *part, "{name}");
            let en: u32 = field(texts[0], "version").parse().unwrap_or(0);
            for (lang, text) in LANGUAGES.iter().zip(texts.iter()) {
                assert_eq!(field(text, "id"), *name, "{name} ({lang})");
                let v: u32 = field(text, "version").parse().unwrap_or(0);
                assert!(v >= en, "{name} ({lang}) follows version {v} of the English page, which is at {en}");
                assert!(split(text).1.starts_with("# "), "{name} ({lang}) starts with its title");
            }
        }
    }
}
