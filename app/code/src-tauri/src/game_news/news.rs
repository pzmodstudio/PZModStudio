//! The game's official news, from Steam's keyless news API, as plain text.

use serde::{Deserialize, Serialize};

pub const NEWS_URL: &str = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/";
pub const APP_ID: &str = "108600";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct NewsItem {
    pub gid: String,
    pub title: String,
    /// The post on Steam's store site, for the web browser.
    pub url: String,
    pub date: u64,
    pub author: String,
    pub excerpt: String,
    #[serde(default)]
    pub article: String,
    #[serde(default)]
    pub media: Vec<String>,
    /// Steam tagged it as patch notes.
    pub patch_notes: bool,
}

/// Which branch a title speaks of.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Channel {
    Stable,
    PreRelease,
}

#[derive(Deserialize)]
struct Raw {
    appnews: RawNews,
}
#[derive(Deserialize)]
struct RawNews {
    #[serde(default)]
    newsitems: Vec<RawItem>,
}
#[derive(Deserialize)]
struct RawItem {
    gid: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    author: String,
    #[serde(default)]
    contents: String,
    #[serde(default)]
    date: u64,
    #[serde(default)]
    tags: Vec<String>,
}

/// The API's answer, newest first.
pub fn parse_news(json: &str) -> Result<Vec<NewsItem>, String> {
    let raw: Raw = serde_json::from_str(json).map_err(|e| format!("Steam's news could not be read: {}", e))?;
    let mut items: Vec<NewsItem> = raw
        .appnews
        .newsitems
        .into_iter()
        .filter(|i| !i.gid.is_empty() && i.gid.chars().all(|c| c.is_ascii_digit()))
        .map(|i| NewsItem {
            url: format!("https://store.steampowered.com/news/app/{}/view/{}", APP_ID, i.gid),
            excerpt: excerpt(&plain_text(&i.contents), 280),
            media: article_media(&i.contents),
            article: i.contents.lines().map(plain_text).filter(|p| !p.is_empty()).collect::<Vec<_>>().join("\n\n"),
            patch_notes: i.tags.iter().any(|t| t == "patchnotes"),
            title: plain_text(&i.title),
            gid: i.gid,
            date: i.date,
            author: i.author,
        })
        .collect();
    items.sort_by(|a, b| b.date.cmp(&a.date));
    Ok(items)
}

/// BBCode and HTML taken out, entities read, white space folded.
pub fn plain_text(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        let close = match c {
            '[' => ']',
            '<' => '>',
            _ => {
                out.push(c);
                continue;
            }
        };
        // A tag is a short run without spaces before its first letter; anything else is text.
        let rest: String = chars.clone().take(400).collect();
        match rest.find(close) {
            Some(end) if looks_like_tag(&rest[..end]) => {
                let tag = rest[..end].trim_start_matches('/').trim_end_matches('/').to_ascii_lowercase();
                if ["p", "br", "h1", "h2", "h3", "list", "*", "li", "div", "img"].iter().any(|t| tag == *t || tag.starts_with(&format!("{} ", t)) || tag.starts_with(&format!("{}=", t))) {
                    out.push(' ');
                }
                for _ in 0..rest[..end].chars().count() + 1 {
                    chars.next();
                }
            }
            _ => out.push(c),
        }
    }
    let decoded = out.replace("&nbsp;", " ").replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
    decoded.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn article_media(body: &str) -> Vec<String> {
    let mut items = Vec::new();
    for segment in body.split('[').skip(1) {
        let Some((tag, value)) = segment.split_once(']') else { continue };
        let link = if tag.eq_ignore_ascii_case("img") {
            value.trim().replace("{STEAM_CLAN_IMAGE}", "https://clan.akamai.steamstatic.com/images")
        } else if let Some(video) = tag.strip_prefix("previewyoutube=") {
            let id = video.split(';').next().unwrap_or("");
            if id.len() != 11 || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-') { continue; }
            format!("https://www.youtube.com/watch?v={id}")
        } else { continue };
        if link.starts_with("https://") && link.len() <= 2048 && !items.contains(&link) { items.push(link); }
        if items.len() >= 32 { break; }
    }
    items
}

#[test]
fn article_media_skips_invalid_sources() {
    assert_eq!(article_media("[img]file:///a[/img][img]{STEAM_CLAN_IMAGE}/123/hi.png[/img][previewyoutube=abc_456-789;full][/previewyoutube]"), vec!["https://clan.akamai.steamstatic.com/images/123/hi.png", "https://www.youtube.com/watch?v=abc_456-789"]);
}

fn looks_like_tag(inner: &str) -> bool {
    let name = inner.trim_start_matches('/').trim_end_matches('/');
    let word: String = name.chars().take_while(|c| !c.is_whitespace() && *c != '=').collect();
    !word.is_empty() && word.len() <= 12 && (word == "*" || (word.starts_with(|c: char| c.is_ascii_alphabetic()) && word.chars().all(|c| c.is_ascii_alphanumeric())))
}

/// At most `max` characters, cut at a word.
pub fn excerpt(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_string();
    }
    let cut: String = text.chars().take(max).collect();
    let at = cut.rfind(' ').filter(|&i| i > max / 2).unwrap_or(cut.len());
    format!("{}…", cut[..at].trim_end_matches([',', '.', ';', ':', ' ']))
}

/// The versions a title announces and for which branch: "42.20.4 STABLE & 42.19.2 UNSTABLE".
pub fn versions_in_title(title: &str) -> Vec<(String, Channel)> {
    title
        .split('&')
        .filter_map(|part| {
            let low = part.to_ascii_lowercase();
            let channel = if low.contains("pre-release") || low.contains("prerelease") || low.contains("unstable") {
                Channel::PreRelease
            } else if low.contains("stable") {
                Channel::Stable
            } else {
                return None;
            };
            part.split(|c: char| c.is_whitespace() || c == ':' || c == ',').find(|w| is_version(w)).map(|w| (w.to_string(), channel))
        })
        .collect()
}

fn is_version(word: &str) -> bool {
    let core = word.split('-').next().unwrap_or("");
    let parts: Vec<&str> = core.split('.').collect();
    parts.len() >= 2 && parts.len() <= 4 && parts.iter().all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_digit()))
}

/// The newest version the news gives for a branch, with its date.
pub fn newest_for(items: &[NewsItem], channel: Channel) -> Option<(String, u64)> {
    let mut sorted: Vec<&NewsItem> = items.iter().collect();
    sorted.sort_by(|a, b| b.date.cmp(&a.date));
    sorted.into_iter().find_map(|i| versions_in_title(&i.title).into_iter().find(|(_, c)| *c == channel).map(|(v, _)| (v, i.date)))
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIXTURE: &str = include_str!("testdata/news_108600.json");

    #[test]
    fn steams_answer_becomes_plain_news_newest_first() {
        let items = parse_news(FIXTURE).unwrap();
        assert_eq!(items.len(), 12);
        assert!(items.windows(2).all(|w| w[0].date >= w[1].date));
        let rc2 = items.iter().find(|i| i.title == "42.23.0-RC2 Pre-Release").unwrap();
        assert!(rc2.patch_notes);
        assert_eq!(rc2.url, format!("https://store.steampowered.com/news/app/108600/view/{}", rc2.gid));
        for i in &items {
            assert!(!i.excerpt.contains("[/") && !i.excerpt.contains("[h") && !i.excerpt.contains("[url"), "{}", i.excerpt);
            assert!(i.excerpt.chars().count() <= 281);
            assert!(i.url.starts_with("https://"));
        }
        assert!(rc2.excerpt.contains("here."), "{}", rc2.excerpt);
    }

    #[test]
    fn markup_goes_and_text_stays() {
        let raw = serde_json::json!({"appnews":{"newsitems":[{"gid":"42","title":"Test","contents":format!("[b]Intro[/b]\\n{}", "x".repeat(600)).replace("\\n","\n")}]}}).to_string();
        let row = parse_news(&raw).unwrap().remove(0);
        assert!(row.article.starts_with("Intro\n\n"));
        assert!(row.article.len() > row.excerpt.len());
        assert_eq!(plain_text("[p]Hi [b]there[/b][/p][p]a < b and [1] [/p]"), "Hi there a < b and [1]");
        assert_eq!(plain_text("[url=https://x.y/z]here[/url] &amp; <br/>more"), "here & more");
        assert_eq!(plain_text("[list][*]one[*]two[/list]"), "one two");
        assert_eq!(excerpt("one two three four five", 12), "one two…");
    }

    #[test]
    fn titles_name_versions_and_branches() {
        assert_eq!(versions_in_title("42.23.0-RC2 Pre-Release"), vec![("42.23.0-RC2".to_string(), Channel::PreRelease)]);
        assert_eq!(
            versions_in_title("42.20.4 STABLE & 42.19.2 UNSTABLE & 41.78.21 LEGACY Hotfixes Released"),
            vec![("42.20.4".to_string(), Channel::Stable), ("42.19.2".to_string(), Channel::PreRelease)]
        );
        assert_eq!(versions_in_title("Build 42.21 Stable Released"), vec![("42.21".to_string(), Channel::Stable)]);
        assert!(versions_in_title("Update on Build 41 and ‘back-up’ betas").is_empty());
        let items = parse_news(FIXTURE).unwrap();
        assert_eq!(newest_for(&items, Channel::PreRelease).map(|v| v.0), Some("42.23.0-RC2".to_string()));
        assert_eq!(newest_for(&items, Channel::Stable).map(|v| v.0), Some("42.22.2".to_string()));
    }
}
