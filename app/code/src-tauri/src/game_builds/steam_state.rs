//! What Steam's `appmanifest_108600.acf` says about the install: the branch chosen in
//! Properties > Betas (`UserConfig/BetaKey`), the one on disk (`MountedConfig/BetaKey`), the build,
//! and whether an update or a branch switch is still downloading.

use serde::{Deserialize, Serialize};
use std::path::Path;

/// EAppState bits Steam writes in `StateFlags`.
const FULLY_INSTALLED: u64 = 4;
const UPDATE_BITS: u64 = 2 | 256 | 512 | 1024 | 65536 | 131072 | 262144 | 524288 | 1048576 | 2097152 | 4194304;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct SteamInstallState {
    /// The branch chosen in Steam ("public" for none).
    pub chosen_branch: String,
    /// The branch the files on disk are ("public" for none).
    pub mounted_branch: String,
    pub build_id: Option<String>,
    /// The build Steam is going to; None or the same as `build_id` when nothing is pending.
    pub target_build_id: Option<String>,
    pub state_flags: u64,
    pub bytes_to_download: Option<u64>,
    pub bytes_downloaded: Option<u64>,
    /// Steam is still downloading or switching branch.
    pub updating: bool,
    #[serde(default)]
    pub queued: bool,
    /// Fully installed, on the chosen branch, nothing pending.
    pub ready: bool,
}

fn beta_of(state: &crate::vdf::Vdf, key: &str) -> String {
    state
        .get(key)
        .and_then(|c| c.str("BetaKey"))
        .map(str::trim)
        .filter(|b| !b.is_empty())
        .unwrap_or("public")
        .to_string()
}

pub fn parse(text: &str) -> SteamInstallState {
    let vdf = crate::vdf::parse(text);
    let state = vdf.get("AppState").unwrap_or(&vdf);
    let chosen = beta_of(state, "UserConfig");
    // An install that never switched has no MountedConfig: its files are the chosen branch.
    let mounted = if state.get("MountedConfig").is_some() { beta_of(state, "MountedConfig") } else { chosen.clone() };
    let flags = state.u64("StateFlags").unwrap_or(0);
    let build = state.str("buildid").map(|s| s.trim().to_string()).filter(|s| !s.is_empty() && s != "0");
    let target = state.str("TargetBuildID").map(|s| s.trim().to_string()).filter(|s| !s.is_empty() && s != "0");
    let to_dl = state.u64("BytesToDownload").filter(|b| *b > 0);
    let pending = target.as_ref().is_some_and(|t| Some(t) != build.as_ref());
    let updating = flags & UPDATE_BITS != 0 || pending || chosen != mounted;
    let queued = updating && flags & FULLY_INSTALLED != 0 && flags & !(FULLY_INSTALLED | 2) == 0
        && chosen == mounted && build.is_some() && (pending || flags & 2 != 0);
    SteamInstallState {
        queued,
        ready: flags & FULLY_INSTALLED != 0 && !updating,
        chosen_branch: chosen,
        mounted_branch: mounted,
        build_id: build,
        target_build_id: target,
        state_flags: flags,
        bytes_to_download: to_dl,
        bytes_downloaded: state.u64("BytesDownloaded").filter(|_| to_dl.is_some()),
        updating,
    }
}

/// `<library>/steamapps/appmanifest_108600.acf` beside `<library>/steamapps/common/ProjectZomboid`.
pub fn manifest_path(game_dir: &Path) -> Option<std::path::PathBuf> {
    Some(game_dir.parent()?.parent()?.join("appmanifest_108600.acf"))
}

pub fn read(game_dir: &Path) -> Option<SteamInstallState> {
    Some(parse(&std::fs::read_to_string(manifest_path(game_dir)?).ok()?))
}

/// The record SteamCMD writes inside a folder it installed the game into.
pub fn read_steamcmd_folder(dir: &Path) -> Option<SteamInstallState> {
    Some(parse(&std::fs::read_to_string(dir.join("steamapps").join("appmanifest_108600.acf")).ok()?))
}

#[cfg(test)]
mod tests {
    #[test]
    fn only_an_idle_installed_copy_can_be_protected() {
        for (flags, queued) in [(4,true),(6,true),(2,false),(518,false),(1030,false),(262150,false),(0,false)] {
            let s=super::parse(&format!(r#""AppState" {{ "StateFlags" "{flags}" "buildid" "1" "TargetBuildID" "2" }}"#));
            assert_eq!(s.queued,queued,"{flags}");
            assert!(!s.ready && s.updating);
        }
    }
    use super::*;

    #[test]
    fn stable_install_is_ready_on_public() {
        let s = parse("\"AppState\"\n{\n\t\"StateFlags\"\t\t\"4\"\n\t\"buildid\"\t\t\"26486631\"\n\t\"TargetBuildID\"\t\t\"0\"\n}\n");
        assert_eq!((s.chosen_branch.as_str(), s.mounted_branch.as_str(), s.ready, s.updating), ("public", "public", true, false));
        assert_eq!(s.build_id.as_deref(), Some("26486631"));
    }

    #[test]
    fn a_branch_chosen_but_not_downloaded_yet_is_updating() {
        let text = "\"AppState\"\n{\n\"StateFlags\" \"1026\"\n\"buildid\" \"26486631\"\n\"TargetBuildID\" \"27118762\"\n\"BytesToDownload\" \"4860000000\"\n\"BytesDownloaded\" \"1200000000\"\n\"UserConfig\" { \"BetaKey\" \"pre-release\" }\n\"MountedConfig\" { \"BetaKey\" \"public\" }\n}\n";
        let s = parse(text);
        assert_eq!((s.chosen_branch.as_str(), s.mounted_branch.as_str()), ("pre-release", "public"));
        assert!(s.updating && !s.ready);
        assert_eq!((s.bytes_to_download, s.bytes_downloaded), (Some(4_860_000_000), Some(1_200_000_000)));
    }

    #[test]
    fn switched_and_done_is_ready_on_the_new_branch() {
        let text = "\"AppState\"\n{\n\"StateFlags\" \"4\"\n\"buildid\" \"27118762\"\n\"TargetBuildID\" \"27118762\"\n\"UserConfig\" { \"BetaKey\" \"pre-release\" }\n\"MountedConfig\" { \"BetaKey\" \"pre-release\" }\n}\n";
        let s = parse(text);
        assert!(s.ready && !s.updating);
        assert_eq!(s.mounted_branch, "pre-release");
    }
}
