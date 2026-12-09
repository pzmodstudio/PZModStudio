//! Project Zomboid's news and the build of each Steam branch, watched so the Studio says when a
//! pre-release comes out, when it turns stable and when the installed game updated.
//!
//! News: Steam's keyless `ISteamNews/GetNewsForApp` (official announcements only), at most every
//! 3 hours. Branch builds: SteamCMD's anonymous `app_info_print 108600`, only when SteamCMD is
//! already on this PC, at most every 4 hours; without it the news titles alone name the versions
//! and the build ids stay unknown. History: `Zomboid/PZModStudio_GameBuilds.json`.

pub mod branches;
pub mod news;
mod watch;

pub use watch::{brain_insight, detect, status, watch_in_background};

use serde::{Deserialize, Serialize};

pub const HISTORY_FILE: &str = "PZModStudio_GameBuilds.json";
pub const NEWS_FILE: &str = "PZModStudio_Cache/game_news.json";

/// What is known of one branch.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct BranchSeen {
    pub name: String,
    /// Steam's build id; None when only the news was read.
    pub build_id: Option<String>,
    pub time_updated: Option<u64>,
    /// As the news names it ("42.23.0-RC2"); None when no post matches the build.
    pub version: Option<String>,
    /// A pre-release with a build of its own (not the stable one again).
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct InstalledSeen {
    pub version: Option<String>,
    pub build_id: Option<String>,
    /// Steam's name for the branch it is on ("public" for stable).
    pub branch: Option<String>,
    /// Same build as its branch on Steam; None when that cannot be told.
    pub up_to_date: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BuildEvent {
    pub at: u64,
    /// "pre_release_new", "stable_new", "game_updated".
    pub kind: String,
    pub version: Option<String>,
    pub branch: String,
    pub installed_version: Option<String>,
    pub installed_branch: Option<String>,
    /// stable_new: the installed game is on stable and Steam has not updated it yet.
    #[serde(default)]
    pub will_update: bool,
    pub text: String,
}

/// The history file.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct BuildsFile {
    /// "steamcmd" or "news": where the branches were last read from.
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub checked_at: u64,
    #[serde(default)]
    pub stable: Option<BranchSeen>,
    #[serde(default)]
    pub pre_release: Option<BranchSeen>,
    #[serde(default)]
    pub branches: Vec<branches::Branch>,
    #[serde(default)]
    pub installed: Option<InstalledSeen>,
    #[serde(default)]
    pub events: Vec<BuildEvent>,
}

/// The news cache.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct NewsFile {
    #[serde(default)]
    pub fetched_at: u64,
    #[serde(default)]
    pub tried_at: u64,
    #[serde(default)]
    pub error: Option<String>,
    #[serde(default)]
    pub items: Vec<news::NewsItem>,
}

/// What the Hub card and `game_news` show.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct GameNews {
    pub news: Vec<news::NewsItem>,
    pub news_fetched_at: Option<u64>,
    /// The last try failed (offline, or Steam refused): the news shown is the cache.
    pub news_error: Option<String>,
    pub stable: Option<BranchSeen>,
    pub pre_release: Option<BranchSeen>,
    pub branches: Vec<branches::Branch>,
    pub builds_source: String,
    pub builds_checked_at: Option<u64>,
    pub steamcmd_found: bool,
    pub installed: Option<InstalledSeen>,
    /// Newest first.
    pub events: Vec<BuildEvent>,
}
