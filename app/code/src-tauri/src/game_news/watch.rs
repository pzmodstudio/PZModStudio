//! Reading, comparing and keeping: what changed since the last look becomes an event.

use crate::studio_home::StudioJoin;
use super::branches::{self, Branch};
use super::news::{self, Channel, NewsItem};
use super::{BranchSeen, BuildEvent, BuildsFile, GameNews, InstalledSeen, NewsFile, HISTORY_FILE, NEWS_FILE};
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

const HOUR: u64 = 3600;
const NEWS_EVERY: u64 = 3 * HOUR;
const BUILDS_EVERY: u64 = 4 * HOUR;
const EVENTS_KEPT: usize = 40;
/// A post names a branch's build when it came out within this long of the branch's change.
const NEAR: u64 = 2 * 24 * HOUR;

static CHECKING: Mutex<()> = Mutex::new(());
static STEAMCMD_TRIED: Mutex<u64> = Mutex::new(0);

fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn read_json<T: serde::de::DeserializeOwned + Default>(path: &Path) -> T {
    std::fs::read_to_string(path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn write_json<T: serde::Serialize>(path: &Path, value: &T) {
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(text) = serde_json::to_string_pretty(value) {
        let _ = crate::load_order::ini_parser::atomic_write(path, text);
    }
}

fn public(name: &str) -> &str {
    if name == "stable" { "public" } else { name }
}

/// The version a post gives for a branch that changed at `t`.
fn version_near(items: &[NewsItem], channel: Channel, t: u64) -> Option<String> {
    let mut sorted: Vec<&NewsItem> = items.iter().filter(|i| i.date.abs_diff(t) <= NEAR).collect();
    sorted.sort_by(|a, b| b.date.cmp(&a.date));
    sorted.into_iter().find_map(|i| news::versions_in_title(&i.title).into_iter().find(|(_, c)| *c == channel).map(|(v, _)| v))
}

/// The branches now: from SteamCMD's record when there is one, else from the news titles.
pub fn observe(items: &[NewsItem], from_steam: Option<&[Branch]>, installed: Option<InstalledSeen>) -> BuildsFile {
    let mut now = BuildsFile::default();
    if let Some(list) = from_steam {
        now.source = "steamcmd".into();
        let seen = |b: &Branch, channel: Channel| BranchSeen {
            name: b.name.clone(),
            build_id: Some(b.build_id.clone()),
            time_updated: Some(b.time_updated),
            version: version_near(items, channel, b.time_updated),
            active: true,
        };
        let stable = branches::stable(list);
        now.stable = stable.map(|b| seen(b, Channel::Stable));
        now.pre_release = branches::pre_release(list).map(|b| BranchSeen { active: stable.is_none_or(|s| s.build_id != b.build_id), ..seen(b, Channel::PreRelease) });
        now.branches = list.to_vec();
    } else if !items.is_empty() {
        now.source = "news".into();
        let stable = news::newest_for(items, Channel::Stable);
        let pre = news::newest_for(items, Channel::PreRelease);
        now.stable = stable.clone().map(|(v, at)| BranchSeen { name: "public".into(), build_id: None, time_updated: Some(at), version: Some(v), active: true });
        now.pre_release = pre.map(|(v, at)| BranchSeen { name: String::new(), build_id: None, time_updated: Some(at), version: Some(v), active: stable.as_ref().is_none_or(|s| at > s.1) });
    }
    now.installed = installed.map(|mut i| {
        let branch = i.branch.as_deref().map(public).unwrap_or("");
        i.up_to_date = match &now.source[..] {
            "steamcmd" => now.branches.iter().find(|b| b.name == branch).zip(i.build_id.as_ref()).map(|(b, id)| &b.build_id == id),
            "news" if branch == "public" => now.stable.as_ref().and_then(|s| s.version.as_ref()).zip(i.version.as_ref()).filter(|(s, v)| s == v).map(|_| true),
            _ => None,
        };
        i
    });
    now
}

fn key(b: &BranchSeen, source: &str) -> Option<String> {
    if source == "steamcmd" { b.build_id.clone() } else { b.version.clone() }
}

fn say_branch(b: Option<&str>) -> String {
    match b.map(public) {
        Some("public") | None => "stable".into(),
        Some(other) => other.into(),
    }
}

fn event(kind: &str, at: u64, b: &BranchSeen, inst: &InstalledSeen, will_update: bool) -> BuildEvent {
    let v = b.version.clone().or_else(|| b.build_id.as_ref().map(|id| format!("build {}", id))).unwrap_or_else(|| "?".into());
    let iv = inst.version.clone().unwrap_or_else(|| "?".into());
    let text = match kind {
        "pre_release_new" => format!("New pre-release {} ({}): your game is {} {}.", v, if b.name.is_empty() { "pre-release" } else { &b.name }, iv, say_branch(inst.branch.as_deref())),
        "stable_new" if will_update => format!("{} is now stable: Steam will update your game.", v),
        "stable_new" => format!("{} is now stable.", v),
        _ => format!("Your game updated to {}.", iv),
    };
    BuildEvent { at, kind: kind.into(), version: b.version.clone(), branch: b.name.clone(), installed_version: inst.version.clone(), installed_branch: inst.branch.clone(), will_update, text }
}

/// What changed between the last look and this one. The first look reports a pre-release only;
/// a change of source (SteamCMD found or gone) starts over without events.
pub fn detect(prev: &BuildsFile, now: &BuildsFile, at: u64) -> Vec<BuildEvent> {
    let mut out = Vec::new();
    let first = prev.source.is_empty();
    let same = prev.source == now.source;
    let inst = now.installed.clone().unwrap_or_default();
    if let Some(p) = now.pre_release.as_ref().filter(|p| p.active) {
        let was = prev.pre_release.as_ref().filter(|q| q.active).and_then(|q| key(q, &prev.source));
        let is = key(p, &now.source);
        if (first || same) && is.is_some() && was != is {
            out.push(event("pre_release_new", at, p, &inst, false));
        }
    }
    if same && !first {
        if let (Some(s), Some(old)) = (&now.stable, &prev.stable) {
            let (is, was) = (key(s, &now.source), key(old, &prev.source));
            if is.is_some() && was.is_some() && is != was {
                let on_stable = inst.branch.as_deref().map(public) == Some("public");
                out.push(event("stable_new", at, s, &inst, on_stable && inst.up_to_date == Some(false)));
            }
        }
    }
    if let (Some(old), Some(new)) = (&prev.installed, &now.installed) {
        let version_moved = new.version.is_some() && old.version.is_some() && old.version != new.version;
        let build_moved = new.build_id.is_some() && old.build_id.is_some() && old.build_id != new.build_id;
        if version_moved || build_moved {
            out.push(event("game_updated", at, &BranchSeen { name: new.branch.clone().unwrap_or_default(), version: new.version.clone(), ..Default::default() }, new, false));
        }
    }
    out
}

fn installed_now(install_dir: &Path, zomboid: &Path) -> Option<InstalledSeen> {
    let steam = crate::catalog::read_game_install(&install_dir.to_string_lossy());
    let version = crate::game_archive::installed_build(install_dir, zomboid).map(|b| b.version);
    if steam.is_none() && version.is_none() {
        return None;
    }
    Some(InstalledSeen { version, build_id: steam.as_ref().and_then(|s| s.build_id.clone()), branch: steam.map(|s| public(&s.branch).to_string()), up_to_date: None })
}

fn fetch_news() -> Result<Vec<NewsItem>, String> {
    let query: Vec<(String, String)> = [("appid", news::APP_ID), ("count", "12"), ("feeds", "steam_community_announcements"), ("format", "json")]
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect();
    let body = crate::workshop::polite::fetch(crate::workshop::polite::Request::Get { url: news::NEWS_URL, query: &query }, Duration::ZERO, None).map_err(|r| r.say())?;
    news::parse_news(&body)
}

/// One look: the news when due, the branches when due, the installed game always.
fn check(install_dir: &Path, zomboid: &Path, force: bool) {
    let _guard = CHECKING.lock().unwrap_or_else(|e| e.into_inner());
    let t = now_secs();
    let news_path = zomboid.studio(NEWS_FILE);
    let mut cache: NewsFile = read_json(&news_path);
    let (every, retry) = if force { (60, 60) } else { (NEWS_EVERY, 15 * 60) };
    if t.saturating_sub(cache.fetched_at) >= every && t.saturating_sub(cache.tried_at) >= retry {
        cache.tried_at = t;
        match fetch_news() {
            Ok(items) => {
                cache.items = items;
                cache.fetched_at = t;
                cache.error = None;
            }
            Err(e) => cache.error = Some(e),
        }
        write_json(&news_path, &cache);
    }

    let hist_path = zomboid.studio(HISTORY_FILE);
    let prev: BuildsFile = read_json(&hist_path);
    let mut from_steam: Option<Vec<Branch>> = None;
    let mut fresh = false;
    if let Some(exe) = crate::server_manager::dedicated::find_steamcmd(&crate::server_manager::dedicated::load_config()) {
        let every = if force { 15 * 60 } else { BUILDS_EVERY };
        let due = prev.source != "steamcmd" || t.saturating_sub(prev.checked_at) >= every;
        let mut tried = STEAMCMD_TRIED.lock().unwrap_or_else(|e| e.into_inner());
        let busy = crate::server_manager::dedicated::progress().is_some_and(|p| p.running);
        if due && !busy && t.saturating_sub(*tried) >= 15 * 60 {
            *tried = t;
            let out = std::env::temp_dir().join(format!("pzms_app_info_{}.txt", std::process::id()));
            match branches::read_with_steamcmd(&exe, &out).map(|text| branches::parse_app_info(&text)) {
                Ok(list) if !list.is_empty() => {
                    from_steam = Some(list);
                    fresh = true;
                }
                Ok(_) => crate::diagnostics::log("WARN", "SteamCMD printed no branches for Project Zomboid."),
                Err(e) => crate::diagnostics::log("WARN", &format!("Could not read the game's branches with SteamCMD: {}", e)),
            }
        }
        if from_steam.is_none() && prev.source == "steamcmd" {
            from_steam = Some(prev.branches.clone());
        }
    }
    let mut now = observe(&cache.items, from_steam.as_deref(), installed_now(install_dir, zomboid));
    let events = detect(&prev, &now, t);
    for e in &events {
        crate::diagnostics::log("INFO", &format!("Game build watch: {}", e.text));
    }
    now.checked_at = if fresh || now.source == "news" { t } else { prev.checked_at };
    now.events = prev.events.into_iter().chain(events).collect();
    let extra = now.events.len().saturating_sub(EVENTS_KEPT);
    now.events.drain(..extra);
    if now.source.is_empty() && now.installed.is_none() {
        return;
    }
    write_json(&hist_path, &now);
}

fn zomboid_of(paths: &crate::vfs::StudioPaths) -> Option<std::path::PathBuf> {
    crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir).into_iter().next()
}

/// The news and the builds as kept; `refresh` looks again first (news at most once a minute,
/// SteamCMD at most every 15 minutes). The first call ever looks too.
pub fn status(paths: &crate::vfs::StudioPaths, refresh: bool) -> Result<GameNews, String> {
    let zomboid = zomboid_of(paths).ok_or("Zomboid folder not found")?;
    let install = Path::new(&paths.pz_install_dir);
    if refresh || !zomboid.studio(HISTORY_FILE).is_file() {
        check(install, &zomboid, refresh);
    }
    let cache: NewsFile = read_json(&zomboid.studio(NEWS_FILE));
    let hist: BuildsFile = read_json(&zomboid.studio(HISTORY_FILE));
    let steamcmd_found = crate::server_manager::dedicated::find_steamcmd(&crate::server_manager::dedicated::load_config()).is_some();
    Ok(GameNews {
        news: cache.items,
        news_fetched_at: (cache.fetched_at > 0).then_some(cache.fetched_at),
        news_error: cache.error,
        stable: hist.stable,
        pre_release: hist.pre_release,
        branches: hist.branches,
        builds_source: hist.source,
        builds_checked_at: (hist.checked_at > 0).then_some(hist.checked_at),
        steamcmd_found,
        installed: hist.installed,
        events: hist.events.into_iter().rev().take(10).collect(),
    })
}

/// A minute after the Studio starts, then every half hour: looks when something is due.
pub fn watch_in_background() {
    std::thread::spawn(|| {
        std::thread::sleep(Duration::from_secs(60));
        loop {
            let paths = crate::vfs::studio_paths();
            if let Some(z) = zomboid_of(&paths) {
                check(Path::new(&paths.pz_install_dir), &z, false);
            }
            std::thread::sleep(Duration::from_secs(30 * 60));
        }
    });
}

/// For the Doctor: the newest build change of the last week.
pub fn brain_insight(zomboid: &Path) -> Option<crate::rules::brain::Insight> {
    let hist: BuildsFile = read_json(&zomboid.studio(HISTORY_FILE));
    let e = hist.events.into_iter().rev().find(|e| now_secs().saturating_sub(e.at) <= 7 * 24 * HOUR)?;
    let mut params = std::collections::BTreeMap::new();
    params.insert("kind".to_string(), e.kind);
    params.insert("version".to_string(), e.version.unwrap_or_default());
    params.insert("branch".to_string(), e.branch);
    params.insert("installed".to_string(), e.installed_version.unwrap_or_default());
    params.insert("installed_branch".to_string(), e.installed_branch.unwrap_or_default());
    params.insert("will_update".to_string(), e.will_update.to_string());
    params.insert("at".to_string(), e.at.to_string());
    params.insert("text".to_string(), e.text);
    Some(crate::rules::brain::Insight { code: "game_build".into(), mod_id: String::new(), params, onset: None, mods: vec![] })
}

#[cfg(test)]
#[path = "watch_tests.rs"]
mod tests;
