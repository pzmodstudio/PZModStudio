//! The game's Steam branches as SteamCMD prints them for an anonymous login
//! (`+app_info_print 108600`): each branch's build id and when it last changed.

use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Branch {
    pub name: String,
    pub build_id: String,
    pub time_updated: u64,
    #[serde(default)]
    pub description: String,
}

/// The branches in SteamCMD's output (its own console lines around the record are skipped).
pub fn parse_app_info(text: &str) -> Vec<Branch> {
    let Some(start) = text.find("\"108600\"") else { return Vec::new() };
    let vdf = crate::vdf::parse(&text[start..]);
    let Some(branches) = vdf.get("108600").and_then(|a| a.get("depots")).and_then(|d| d.get("branches")).and_then(|b| b.block()) else { return Vec::new() };
    let mut out: Vec<Branch> = branches
        .iter()
        .filter_map(|(name, b)| {
            Some(Branch {
                name: name.clone(),
                build_id: b.str("buildid")?.trim().to_string(),
                time_updated: b.u64("timeupdated").unwrap_or(0),
                description: b.str("description").unwrap_or("").to_string(),
            })
        })
        .collect();
    out.sort_by(|a, b| b.time_updated.cmp(&a.time_updated));
    out
}

/// The branch Steam names "public": stable.
pub fn stable(branches: &[Branch]) -> Option<&Branch> {
    branches.iter().find(|b| b.name == "public")
}

fn says_pre_release(s: &str) -> bool {
    let s = s.to_ascii_lowercase();
    s.contains("pre-release") || s.contains("prerelease") || s.contains("unstable")
}

/// The pre-release branch: "unstable" or "pre-release" by name, or said so in its description.
pub fn pre_release(branches: &[Branch]) -> Option<&Branch> {
    branches.iter().filter(|b| b.name != "public").find(|b| says_pre_release(&b.name) || says_pre_release(&b.description))
}

/// Whether `branch` is the pre-release: the one `pre_release` finds in Steam's list, or a name that
/// says so. Every other branch (`legacy41`, a pinned `42.19`, a fall-back) is not: it plays with
/// the Zomboid folder like the stable.
pub fn is_pre_release(branch: &str, branches: &[Branch]) -> bool {
    branch != "public" && (pre_release(branches).is_some_and(|p| p.name == branch) || says_pre_release(branch))
}

/// Runs SteamCMD once (anonymous, read-only) and gives back what it printed.
pub fn read_with_steamcmd(steamcmd: &Path, out_file: &Path) -> Result<String, String> {
    let file = std::fs::File::create(out_file).map_err(|e| e.to_string())?;
    let err = file.try_clone().map_err(|e| e.to_string())?;
    let mut cmd = std::process::Command::new(steamcmd);
    cmd.args(["+login", "anonymous", "+app_info_update", "1", "+app_info_print", "108600", "+quit"])
        .current_dir(steamcmd.parent().unwrap_or(Path::new(".")))
        .stdin(std::process::Stdio::null())
        .stdout(file)
        .stderr(err);
    crate::platform::no_window(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("SteamCMD could not start: {}", e))?;
    let started = Instant::now();
    loop {
        if child.try_wait().map_err(|e| e.to_string())?.is_some() {
            break;
        }
        if started.elapsed() > Duration::from_secs(150) {
            let _ = child.kill();
            return Err("SteamCMD did not answer in 150 seconds.".into());
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    let text = std::fs::read_to_string(out_file).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(out_file);
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn steamcmds_record_gives_each_branch() {
        let branches = parse_app_info(include_str!("testdata/app_info_108600.txt"));
        assert_eq!(branches.len(), 5);
        let public = stable(&branches).unwrap();
        assert_eq!((public.build_id.as_str(), public.time_updated), ("26486631", 1794233005));
        let pre = pre_release(&branches).unwrap();
        assert_eq!((pre.name.as_str(), pre.build_id.as_str()), ("pre-release", "27118762"));
        assert!(parse_app_info("Connecting anonymously to Steam Public...FAILED").is_empty());
    }

    #[test]
    fn unstable_by_name_is_the_pre_release() {
        let b = |name: &str, desc: &str| Branch { name: name.into(), build_id: "1".into(), time_updated: 1, description: desc.into() };
        assert_eq!(pre_release(&[b("public", ""), b("42.21", "temporary fall-back"), b("unstable", "")]).unwrap().name, "unstable");
        assert!(pre_release(&[b("public", ""), b("legacy41", "Build 41.78.21")]).is_none());
        let all = [b("public", ""), b("pre-release", ""), b("42.21", "temporary fall-back"), b("42.19", "Build 42.19.2"), b("legacy41", "Build 41.78.21")];
        assert!(is_pre_release("pre-release", &all));
        for other in ["public", "42.21", "42.19", "legacy41"] {
            assert!(!is_pre_release(other, &all), "{other} is not the pre-release");
        }
        assert!(is_pre_release("unstable", &[]), "no list known: the name says it");
        assert!(!is_pre_release("legacy41", &[]));
    }
}
