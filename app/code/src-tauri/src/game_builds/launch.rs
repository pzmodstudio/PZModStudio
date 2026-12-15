//! Which builds the Play button can start, and starting one with its own data folder. After the
//! start the copy's `console.txt` says which Java ran (`java.home=`): the right build, or Steam
//! started its own install instead.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct BuildChoice {
    /// "steam", "frozen:<dir>" or "steamcmd:<dir>".
    pub key: String,
    /// steam, frozen, steamcmd.
    pub kind: String,
    pub version: Option<String>,
    /// Steam's branch ("public" = stable).
    pub branch: String,
    pub build_id: Option<String>,
    pub dir: String,
    /// normal (the Zomboid folder) or prerelease (its own -cachedir).
    pub data: String,
    pub data_dir: String,
    /// Why it cannot start now (a code and words), or None.
    pub problem: Option<String>,
}

impl BuildChoice {
    pub fn is_stable(&self) -> bool {
        self.branch == "public"
    }
}

/// The data folder a build runs with: the pre-release (only the branch Steam's list or its name
/// says is the pre-release) its own folder; the stable and every other branch (`legacy41`, a
/// pinned build) the Zomboid folder, where their saves are.
pub fn data_for(branch: &str, branches: &[crate::game_news::branches::Branch], primary: &Path, prerelease: &Path) -> (String, PathBuf) {
    if crate::game_news::branches::is_pre_release(branch, branches) { ("prerelease".into(), prerelease.to_path_buf()) } else { ("normal".into(), primary.to_path_buf()) }
}

/// The game's arguments for a build run with `data_dir`: its own -cachedir unless it is the
/// Zomboid folder. Local mods first comes with every launch's own arguments
/// (`compat::launch_args` asks `compat::launches_local_first`, true for the Studio's data folder),
/// the same answer the catalog reads its folders by.
pub fn launch_args(data: &str, data_dir: &Path) -> Vec<String> {
    let mut a = Vec::new();
    if data != "normal" {
        a.push(format!("-cachedir={}", data_dir.to_string_lossy().replace('\\', "/")));
    }
    a
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct LaunchCheck {
    pub key: String,
    pub expected_dir: String,
    pub data_dir: String,
    pub started_at: u64,
    /// waiting, ok, wrong (another build ran), no_log (nothing said it in 3 minutes).
    pub state: String,
    pub seen: Option<String>,
}

static CHECK: Mutex<Option<LaunchCheck>> = Mutex::new(None);

pub fn last_check() -> Option<LaunchCheck> {
    CHECK.lock().ok().and_then(|g| g.clone())
}

/// `java.home=...` from a console.txt.
pub fn java_home(log: &str) -> Option<String> {
    log.lines().find_map(|l| l.split_once("java.home=").map(|(_, v)| v.trim().to_string())).filter(|v| !v.is_empty())
}

/// Whether the Java that ran is the one inside `expected` (the build's folder).
pub fn ran_from(java_home: &str, expected: &Path) -> bool {
    let norm = |s: &str| s.replace('\\', "/").trim_end_matches('/').to_ascii_lowercase();
    let (j, e) = (norm(java_home), norm(&expected.to_string_lossy()));
    !e.is_empty() && (j == e || j.starts_with(&format!("{}/", e)))
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Watches the data folder's console.txt for up to 3 minutes after a start.
pub fn watch(key: String, expected: PathBuf, data_dir: PathBuf) {
    let started = now();
    let mut c = LaunchCheck { key, expected_dir: expected.to_string_lossy().to_string(), data_dir: data_dir.to_string_lossy().to_string(), started_at: started, state: "waiting".into(), seen: None };
    if let Ok(mut g) = CHECK.lock() {
        *g = Some(c.clone());
    }
    std::thread::spawn(move || {
        let log = data_dir.join("console.txt");
        for _ in 0..90 {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let fresh = std::fs::metadata(&log).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).is_some_and(|d| d.as_secs() + 2 >= started);
            if !fresh {
                continue;
            }
            if let Some(home) = std::fs::read(&log).ok().and_then(|b| java_home(&String::from_utf8_lossy(&b))) {
                c.state = if ran_from(&home, &expected) { "ok".into() } else { "wrong".into() };
                c.seen = Some(home);
                break;
            }
        }
        if c.state == "waiting" {
            c.state = "no_log".into();
        }
        if c.state == "wrong" {
            crate::diagnostics::log("WARN", &format!("Game builds: {} was to run from {} but its Java was {}.", c.key, c.expected_dir, c.seen.clone().unwrap_or_default()));
        }
        if let Ok(mut g) = CHECK.lock() {
            *g = Some(c);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_pre_release_gets_its_own_cachedir() {
        let (z, pre) = (Path::new("C:/Users/p/Zomboid"), Path::new("C:/Users/p/Zomboid_prerelease"));
        let branches = crate::game_news::branches::parse_app_info(include_str!("../game_news/testdata/app_info_108600.txt"));
        assert!(branches.iter().any(|b| b.name == "legacy41") && branches.iter().any(|b| b.name == "42.19"));
        assert_eq!(data_for("public", &branches, z, pre), ("normal".to_string(), z.to_path_buf()));
        let pre_name = crate::game_news::branches::pre_release(&branches).unwrap().name.clone();
        assert_eq!(data_for(&pre_name, &branches, z, pre), ("prerelease".to_string(), pre.to_path_buf()));
        for other in ["legacy41", "42.19", "42.21"] {
            assert_eq!(data_for(other, &branches, z, pre), ("normal".to_string(), z.to_path_buf()), "{other}");
        }
        assert_eq!(data_for("legacy41", &[], z, pre).0, "normal", "branch list unknown");
        assert!(launch_args("normal", z).is_empty());
        assert_eq!(launch_args("prerelease", Path::new("C:\\Users\\p\\Zomboid_prerelease")), ["-cachedir=C:/Users/p/Zomboid_prerelease"]);
    }

    #[test]
    fn the_log_says_which_build_ran() {
        let log = "LOG  : General , 1> 0> version=42.22.2 3d39148846\n        java.home=D:\\PZStudioTest\\Game_42.22.2\\jre64\n";
        let home = java_home(log).unwrap();
        assert!(ran_from(&home, Path::new("D:/PZStudioTest/Game_42.22.2")));
        assert!(!ran_from(&home, Path::new("D:\\Games\\Steam\\steamapps\\common\\ProjectZomboid")));
        assert!(!ran_from(&home, Path::new("D:/PZStudioTest/Game_42")), "a folder name that only starts the same");
        assert_eq!(java_home("nothing here"), None);
    }
}
