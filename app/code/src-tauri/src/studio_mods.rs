//! The Studio's own mods as one family: the Link (always on), the Agent, the Mod Profiler, the
//! Live Bridge, and the merge / patch packages the Merger makes (`Z_PZModStudio_*`). They are
//! shown in the Mod List like any mod but only switched on and off there: the Studio installs,
//! updates and removes them itself. Their ids and folders never change (saves, profiles and the
//! game's lists name them); only their display names (`name=` of mod.info) say whose they are.

/// The Link: connects the game to the app, on in every profile.
pub const LINK: &str = crate::studio_link::LINK_MOD_ID;
/// The Agent: lets an AI agent drive the game through files (Z_ClaudeAgent, any agent can use it).
pub const AGENT: &str = crate::claude_agent::MOD_ID;
/// The Mod Profiler: times each mod's Lua while it is on.
pub const PROFILER: &str = crate::sandbox::profiler::PROFILER_ID;
/// The Live Bridge companion.
pub const BRIDGE: &str = crate::patch_generator::BRIDGE_FOLDER;

/// The Studio's tools, in the order its group lists them.
pub const TOOLS: [&str; 4] = [LINK, AGENT, PROFILER, BRIDGE];

/// The group every profile gets with the Studio's tools in it.
pub const GROUP: &str = "PZ Mod Studio";

/// What every package's `name=` starts with, then its own name.
pub const PACKAGE_NAME_PREFIX: &str = "PZ Mod Studio - Merged Package - ";
/// The prefix packages had before (still in packages not published since, and in old logs).
pub const OLD_PACKAGE_NAME_PREFIX: &str = "PZ Mod Studio Patch: ";

fn plain(id: &str) -> &str {
    id.trim().trim_start_matches('\\')
}

/// One of the Studio's tools (Link, Agent, Profiler, Bridge).
pub fn is_tool(id: &str) -> bool {
    TOOLS.contains(&plain(id))
}

/// A merge / patch package of the Merger (not the Bridge, which shares the prefix).
pub fn is_package(id: &str) -> bool {
    let id = plain(id);
    id.starts_with(crate::patch_generator::PACKAGE_PREFIX) && id != BRIDGE
}

/// Anything of the Studio's own: a tool or a package.
pub fn is_studio_mod(id: &str) -> bool {
    is_tool(id) || is_package(id)
}

/// The in-game name of a package called `display`.
pub fn package_title(display: &str) -> String {
    format!("{}{}", PACKAGE_NAME_PREFIX, display.trim())
}

/// The package's own name from a `name=` (or a log's `MOD:` name), in the new form or the old one.
pub fn package_display(name: &str) -> Option<&str> {
    name.strip_prefix(PACKAGE_NAME_PREFIX).or_else(|| name.strip_prefix(OLD_PACKAGE_NAME_PREFIX)).map(str::trim)
}

/// A package's `name=` as this build writes it: the old default form becomes the new one; a name
/// the player gave it is kept.
pub fn current_package_name(kept: &str) -> String {
    match kept.strip_prefix(OLD_PACKAGE_NAME_PREFIX) {
        Some(display) => package_title(display),
        None => kept.to_string(),
    }
}

/// The Studio's note on one of its own mods, in the words MCP clients read (the app shows the
/// same in the player's language).
pub fn note(id: &str) -> Option<&'static str> {
    match plain(id) {
        LINK => Some("Connects the game to PZ Mod Studio: the profile on the game's Mods screen, the error notices, the checks before a save loads. Always on."),
        AGENT => Some("Lets an AI agent (Claude or another, through the Studio's MCP server) set up scenarios and control the game for testing. Off by default: turn it on in the profile you test with."),
        PROFILER => Some("Measures how much Lua time each mod takes while the game runs. Turn it on to measure, off when done."),
        BRIDGE => Some("Lets the Studio and AI agents run commands in a game in progress (give items, run Lua). Turn it on only when you use it."),
        id if is_package(id) => Some(PACKAGES_NOTE),
        _ => None,
    }
}

const PACKAGES_NOTE: &str = "A merge or patch package the Studio made in the Merger: it loads last so its copies of files win. Made, published and removed in the Merger.";

/// The Studio's note on its group.
pub const GROUP_NOTE: &str = "PZ Mod Studio's own mods. The Link is always on; the Agent and the Mod Profiler are off until you turn them on in a profile. The Studio's merge and patch packages (PZ Mod Studio - Merged Package) load last, in their own place.";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_family_is_told_apart() {
        for id in ["Z_StudioLink", "Z_ClaudeAgent", "PZModStudio_Profiler", "Z_PZModStudio_Bridge", "\\Z_StudioLink"] {
            assert!(is_tool(id) && is_studio_mod(id), "{}", id);
            assert!(!is_package(id), "{}", id);
        }
        assert!(is_package("Z_PZModStudio_MergedPatch") && is_studio_mod("Z_PZModStudio_MergedPatch"));
        assert!(!is_studio_mod("ZombieBuddy") && !is_studio_mod("PZModStudioFan"));
    }

    #[test]
    fn package_names_have_one_form_and_read_both() {
        assert_eq!(package_title("My Fixes"), "PZ Mod Studio - Merged Package - My Fixes");
        assert_eq!(package_display("PZ Mod Studio - Merged Package - My Fixes"), Some("My Fixes"));
        assert_eq!(package_display("PZ Mod Studio Patch: MergedPatch"), Some("MergedPatch"));
        assert_eq!(package_display("Some Mod"), None);
        assert_eq!(current_package_name("PZ Mod Studio Patch: MergedPatch"), "PZ Mod Studio - Merged Package - MergedPatch");
        assert_eq!(current_package_name("My fixes"), "My fixes", "a name the player gave stays");
    }

    #[test]
    fn every_tool_and_package_has_a_note() {
        for id in TOOLS.iter().copied().chain(["Z_PZModStudio_Mine"]) {
            assert!(note(id).is_some(), "{}", id);
        }
        assert!(note("SomeMod").is_none());
    }
}
