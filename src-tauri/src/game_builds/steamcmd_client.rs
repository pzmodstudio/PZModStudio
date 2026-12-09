//! Advanced: the pre-release downloaded by SteamCMD into a folder of its own, leaving Steam's
//! install as it is. The game needs the player's own Steam account, so SteamCMD opens in its own
//! window and the player types the account, password and Steam Guard code there: the Studio
//! never sees them. It only opens the window and reads the folder's record afterwards.

use std::path::{Path, PathBuf};

pub fn default_dir(root: &Path) -> PathBuf {
    root.join("pre-release-steamcmd")
}

/// What the player types in SteamCMD's window, in order.
pub fn typed_lines(branch: &str) -> Vec<String> {
    vec!["login <your Steam account name>".into(), format!("app_update 108600 -beta {} validate", branch), "quit".into()]
}

/// Why `dir` cannot take the download, or None: a full path, outside the game's and the
/// Zomboid folder, new, empty or one SteamCMD already put the game in.
pub fn problem(dir: &Path, game_dir: &Path, zomboid: &Path) -> Option<String> {
    let p = super::plan::dest_problem(dir, game_dir, zomboid)?;
    if p.starts_with("not_empty") && super::steam_state::read_steamcmd_folder(dir).is_some() {
        return None;
    }
    Some(p)
}

/// Opens SteamCMD in a window of its own, set to install into `dir`.
pub fn open(steamcmd: &Path, dir: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("Cannot make {}: {}", dir.display(), e))?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
        std::process::Command::new(steamcmd)
            .arg("+force_install_dir")
            .arg(dir)
            .current_dir(steamcmd.parent().unwrap_or(Path::new(".")))
            .creation_flags(CREATE_NEW_CONSOLE)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("SteamCMD could not start: {}", e))
    }
    #[cfg(not(windows))]
    {
        let _ = steamcmd;
        Err(format!("in_terminal: Open a terminal and run: steamcmd +force_install_dir \"{}\"", dir.display()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_player_types_the_account_and_the_studio_only_the_folder() {
        let lines = typed_lines("pre-release");
        assert_eq!(lines[1], "app_update 108600 -beta pre-release validate");
        assert!(lines.iter().all(|l| !l.contains("password")));
        let t = std::env::temp_dir().join(format!("pzms_cmdclient_{}", std::process::id()));
        let (game, z) = (t.join("lib/steamapps/common/ProjectZomboid"), t.join("Zomboid"));
        let dir = default_dir(&t.join("Builds"));
        assert_eq!(problem(&dir, &game, &z), None);
        std::fs::create_dir_all(dir.join("steamapps")).unwrap();
        std::fs::write(dir.join("steamapps/appmanifest_108600.acf"), "\"AppState\"\n{\n\"StateFlags\" \"4\"\n\"buildid\" \"27118762\"\n}\n").unwrap();
        assert_eq!(problem(&dir, &game, &z), None, "SteamCMD's own folder can be updated");
        assert!(problem(&game.join("x"), &game, &z).is_some());
        let _ = std::fs::remove_dir_all(&t);
    }
}
