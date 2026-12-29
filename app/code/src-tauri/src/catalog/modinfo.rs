//! `mod.info` reading that reproduces the game's own rules (ChooseGameInfo.readModInfoAux,
//! 42.20.4), so the Studio sees exactly the id, dependencies and version range the game sees.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct GameModInfo {
    /// None when there is no `id=` line the game accepts (the game cannot use the mod).
    pub id: Option<String>,
    pub name: Option<String>,
    pub description: String,
    pub poster: Option<String>,
    pub icon: Option<String>,
    pub author: Option<String>,
    pub mod_version: Option<String>,
    pub category: Option<String>,
    pub url: Option<String>,
    pub require: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub renamed_from: Vec<String>,
    /// `require=` entries with a space (or tab) around the id, as written: `require=A, B` has
    /// " B". The game's mods screen trims them, but the loader (ZomboidFileSystem.
    /// loadModAndRequired) looks the id up untrimmed, finds no mod called " B" and leaves the
    /// mod out, with every mod that requires it. `require` holds them trimmed.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub require_spaced: Vec<String>,
    pub incompatible: Vec<String>,
    pub load_after: Vec<String>,
    pub load_before: Vec<String>,
    /// major * 1000 + minor, like GameVersion.getInt().
    pub version_min: Option<u32>,
    pub version_max: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_patch: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_patch: Option<u32>,
    /// Set when the game rejects the whole file (e.g. `versionMin=42` without a minor part).
    pub invalid_reason: Option<String>,
    /// `tiledef=<file> <number>` lines: the mod's tile sheets and the number each one's tiles
    /// are filed under. Two mods with one number put their tiles in the same place.
    #[serde(default)]
    pub tiledefs: Vec<(String, u32)>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub packs: Vec<String>,
}

/// GameVersion.parse: `<major>.<minor><anything>`; anything else is an error.
pub fn parse_game_version(text: &str) -> Option<u32> {
    let (major, rest) = text.split_once('.')?;
    let major: u32 = major.parse().ok()?;
    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    let minor: u32 = digits.parse().ok()?;
    major.checked_mul(1000)?.checked_add(minor)
}

pub(crate) fn version_parts(text: &str) -> Option<(u32, Option<u32>)> {
    let number = |s: &str| {
        let digits = s.bytes().take_while(u8::is_ascii_digit).count();
        Some((s[..digits].parse::<u32>().ok()?, digits))
    };
    let (major, len) = number(text)?;
    let rest = text[len..].strip_prefix('.')?;
    let (minor, len) = number(rest)?;
    let mut suffix = &rest[len..];
    let mut patch = None;
    if let Some(rest) = suffix.strip_prefix('.') {
        let (v, len) = number(rest)?;
        patch = Some(v);
        suffix = &rest[len..];
    }
    if minor > 999 || patch.is_some_and(|v| v > 999)
        || suffix.starts_with('.')
        || !suffix.bytes().all(|c| c.is_ascii_alphanumeric() || b"_+.-".contains(&c)) {
        return None;
    }
    Some((major.checked_mul(1000)?.checked_add(minor)?, patch))
}

pub(crate) fn detailed_version(v: u32, patch: Option<u32>) -> String {
    let base = format_game_version(v);
    match patch {
        Some(p) => format!("{base}.{p}"),
        None => base,
    }
}

pub fn format_game_version(v: u32) -> String {
    format!("{}.{}", v / 1000, v % 1000)
}

/// A list value: the game removes every backslash and splits on commas. Empty entries and
/// surrounding spaces are dropped here (the mods screen trims them; the loader does not: see
/// `GameModInfo::require_spaced`).
fn list_value(line: &str, key: &str) -> Vec<String> {
    line.replace(key, "")
        .replace('\\', "")
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// The entries of a list value that the game's loader cannot find: Java's `split(",")` keeps
/// every entry but trailing empty ones, and an entry with whitespace around it is looked up as
/// it is. An empty entry before another (`require=,A`, `require=A,,B`) is kept too: the game
/// trims it and looks a mod called "" up, finds none and leaves the mod out
/// (ChooseGameInfo.isAvailableRequired).
fn spaced_entries(line: &str, key: &str) -> Vec<String> {
    let value = line.replace(key, "").replace('\\', "");
    let mut entries: Vec<&str> = value.split(',').collect();
    while entries.last().is_some_and(|e| e.is_empty()) {
        entries.pop();
    }
    entries.into_iter().filter(|e| e.trim() != *e || e.is_empty()).map(str::to_string).collect()
}

/// Lines the way Java's BufferedReader.readLine splits them (\r\n, \n or a lone \r).
fn java_lines(text: &str) -> impl Iterator<Item = &str> {
    text.split('\n').flat_map(|l| l.split('\r'))
}

pub fn parse_game_mod_info(text: &str) -> GameModInfo {
    parse_for_build(text, true)
}

pub(crate) fn parse_for_build(text: &str, modern: bool) -> GameModInfo {
    let mut info = GameModInfo::default();
    let non_empty = |s: String| (!s.trim().is_empty()).then_some(s);

    // Same order of checks as the game: the first key a line *contains* wins, so a description
    // line that happens to contain "name=" really does replace the name in game.
    for line in java_lines(text) {
        if modern && line.starts_with("renamedFromId=") {
            let old = line["renamedFromId=".len()..].trim();
            if !old.is_empty() {
                info.renamed_from.push(old.to_owned());
            }
        } else if line.contains("name=") {
            if let Some(v) = non_empty(line.replace("name=", "")) {
                info.name = Some(v);
            }
        } else if line.contains("poster=") {
            info.poster = non_empty(line.replace("poster=", "").trim().to_string());
        } else if line.contains("description=") {
            info.description.push_str(&line.replace("description=", ""));
        } else if line.contains("require=") {
            info.require = list_value(line, "require=");
            info.require_spaced = spaced_entries(line, "require=");
        } else if line.contains("incompatible=") {
            info.incompatible = list_value(line, "incompatible=");
        } else if line.contains("loadModAfter=") {
            info.load_after = list_value(line, "loadModAfter=");
        } else if line.contains("loadModBefore=") {
            info.load_before = list_value(line, "loadModBefore=");
        } else if line.starts_with("id=") {
            if let Some(v) = non_empty(line.replace("id=", "").trim().to_string()) {
                info.id = Some(v);
            }
        } else if line.contains("author=") {
            info.author = Some(line.replace("author=", ""));
        } else if line.contains("modversion=") {
            info.mod_version = Some(line.replace("modversion=", ""));
        } else if line.contains("icon=") {
            info.icon = non_empty(line.replace("icon=", "").trim().to_string());
        } else if line.contains("category=") {
            info.category = Some(line.replace("category=", ""));
        } else if line.contains("url=") {
            info.url = Some(line.replace("url=", ""));
        } else if line.contains("pack=") {
            // The game rejects the whole mod.info for an empty pack= line.
            let pack = line.replace("pack=", "");
            match pack.split_whitespace().next() {
                Some(file) => info.packs.push(file.to_string()),
                None if info.invalid_reason.is_none() => info.invalid_reason = Some("a pack= line names no file; the game rejects this mod.info".to_string()),
                None => {}
            }
        } else if line.contains("tiledef=") {
            // Exactly a file name and a number from 100 to 8189, or the game rejects the mod.info.
            let rest = line.replace("tiledef=", "");
            let words: Vec<&str> = rest.split_whitespace().collect();
            match (words.as_slice(), words.get(1).and_then(|n| n.parse::<i64>().ok())) {
                ([file, _], Some(number)) if (100..=8189).contains(&number) => info.tiledefs.push((file.to_string(), number as u32)),
                _ => {
                    if info.invalid_reason.is_none() {
                        info.invalid_reason = Some(format!("tiledef={} needs a file name and a number from 100 to 8189; the game rejects this mod.info", rest.trim()));
                    }
                }
            }
        } else if line.starts_with("versionMax=") || line.starts_with("versionMin=") {
            let (key, is_max) = if line.starts_with("versionMax=") { ("versionMax=", true) } else { ("versionMin=", false) };
            let value = line.replace(key, "").trim().to_string();
            if value.is_empty() {
                continue;
            }
            match if modern { version_parts(&value) } else { parse_game_version(&value).map(|v| (v, None)) } {
                Some((v, patch)) if is_max => {
                    info.version_max = Some(v);
                    info.max_patch = patch;
                }
                Some((v, patch)) => {
                    info.version_min = Some(v);
                    info.min_patch = patch;
                }
                None => {
                    info.invalid_reason = Some(format!(
                        "{}{} is not a valid game version (the game needs major.minor, e.g. 42.0); the game rejects this mod.info",
                        key, value
                    ));
                }
            }
        }
    }
    info
}

impl GameModInfo {
    pub(crate) fn needs_newer(&self, game: u32, patch: Option<u32>) -> bool {
        self.version_min.is_some_and(|v| v > game || (v == game && patch.is_some_and(|p| self.min_patch.unwrap_or(0) > p)))
    }

    pub(crate) fn fits_build(&self, game: u32, patch: Option<u32>) -> bool {
        self.fits_version(game) && !self.needs_newer(game, patch)
            && !(self.version_max == Some(game) && patch.is_some_and(|p| p > self.max_patch.unwrap_or(999)))
    }

    /// ChooseGameInfo.Mod.isAvailableSelf: inside versionMin..versionMax for this build.
    pub fn fits_version(&self, game_version: u32) -> bool {
        self.version_min.is_none_or(|min| min <= game_version) && self.version_max.is_none_or(|max| max >= game_version)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manifest_bounds_follow_the_selected_loader() {
        let r = parse_game_mod_info("versionMin=42.23.1-RC1\nversionMax=42.23");
        assert!(!r.fits_build(42_023, Some(0)));
        assert!(r.fits_build(42_023, Some(999)));
        let r = parse_game_mod_info("versionMax=42.23.0");
        assert!(!r.fits_build(42_023, Some(1)));
        for bad in ["42.23.1000", "42.23.", "42.1000", "42.23.1.2", "42.23 beta"] {
            assert!(parse_game_mod_info(&format!("versionMin={bad}")).invalid_reason.is_some(), "{bad}");
        }
        let old = parse_for_build("versionMin=42.22.1000\nrenamedFromId=older", false);
        assert!(old.invalid_reason.is_none() && old.renamed_from.is_empty());
    }

    #[test]
    fn parses_like_the_game() {
        let info = parse_game_mod_info(
            "name=My Mod\r\nid= MyMod \r\nrequire=\\LibA, \\LibB,\r\nincompatible=\\Neat_Building\r\nloadModAfter=Viewpoint\r\nversionMin=42.13.0\rversionMax=42.20\n",
        );
        assert_eq!(info.id.as_deref(), Some("MyMod"));
        assert_eq!(info.name.as_deref(), Some("My Mod"));
        assert_eq!(info.require, vec!["LibA", "LibB"]);
        // " LibB" is looked up with its space by the game's loader: the mod does not load.
        assert_eq!(info.require_spaced, vec![" LibB"]);
        assert_eq!(info.incompatible, vec!["Neat_Building"]);
        assert_eq!(info.load_after, vec!["Viewpoint"]);
        assert_eq!(info.version_min, Some(42_013));
        let tiles = parse_game_mod_info("id=T\ntiledef=my_tiles 7811\ntiledef=more 7812\n");
        assert_eq!(tiles.tiledefs, vec![("my_tiles".to_string(), 7811), ("more".to_string(), 7812)]);
        assert!(tiles.invalid_reason.is_none());
        // The game rejects the whole mod.info for a tiledef= line it cannot read or an empty pack=.
        for bad in ["id=T\ntiledef=broken\n", "id=T\ntiledef=a 7811 extra\n", "id=T\ntiledef=a 99\n", "id=T\ntiledef=a 8190\n", "id=T\ntiledef=a x\n", "id=T\npack= \n"] {
            assert!(parse_game_mod_info(bad).invalid_reason.is_some(), "{}", bad);
        }
        assert!(parse_game_mod_info("id=T\npack=mytex\ntiledef=a 100\n").invalid_reason.is_none());
        assert_eq!(parse_game_mod_info("id=T\npack=mytex type=ui\npack=more\n").packs, ["mytex", "more"]);
        assert_eq!(info.version_max, Some(42_020));
        assert!(info.invalid_reason.is_none());
        assert!(info.fits_version(42_015) && !info.fits_version(42_021));
    }

    #[test]
    fn a_require_with_a_space_around_an_id_is_kept_as_written() {
        // Plain lists and a trailing comma load fine.
        for ok in ["require=\\A,\\B\n","require=A,B,\n"] {
            let info = parse_game_mod_info(ok);
            assert_eq!(info.require, vec!["A", "B"], "{}", ok);
            assert!(info.require_spaced.is_empty(), "{}", ok);
        }
        // An empty entry before another is looked up as a mod called "": the mod is left out.
        for empty in ["require=A,,B\n", "require=,A,B\n"] {
            let info = parse_game_mod_info(empty);
            assert_eq!(info.require, vec!["A", "B"], "{}", empty);
            assert_eq!(info.require_spaced, vec![""], "{}", empty);
        }
        assert_eq!(parse_game_mod_info("require=\\A, \\B\n").require_spaced, vec![" B"]);
        assert_eq!(parse_game_mod_info("require=A ,B\n").require_spaced, vec!["A "]);
        assert_eq!(parse_game_mod_info("require= A\r\n").require_spaced, vec![" A"]);
        // "A, " leaves an entry of one space: not empty, so the game looks it up too.
        let trailing = parse_game_mod_info("require=A, \n");
        assert_eq!(trailing.require, vec!["A"]);
        assert_eq!(trailing.require_spaced, vec![" "]);
    }

    #[test]
    fn reproduces_game_quirks() {
        // Keys are case-sensitive: the game ignores "ID=" and "versionmin=".
        let info = parse_game_mod_info("ID=Upper\nversionmin=42.0\n");
        assert_eq!(info.id, None);
        assert_eq!(info.version_min, None);
        // "versionMin=42" has no minor part: GameVersion.parse throws and the mod is rejected.
        assert!(parse_game_mod_info("id=X\nversionMin=42\n").invalid_reason.is_some());
        // A UTF-8 BOM before "id=" hides the id from startsWith("id=").
        assert_eq!(parse_game_mod_info("\u{feff}id=X\n").id, None);
        // First matching key wins: this description line becomes the name.
        let quirky = parse_game_mod_info("id=X\ndescription=Use rename= to rename\n");
        assert_eq!(quirky.name.as_deref(), Some("description=Use re to rename"));
    }
}
