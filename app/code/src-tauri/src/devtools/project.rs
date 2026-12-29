use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectFile {
    pub path: String,
    pub content: String,
}

pub(super) fn reserved(name: &str) -> bool {
    let stem = name.to_ascii_uppercase();
    matches!(stem.as_str(), "CON" | "NUL" | "AUX" | "PRN")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.as_bytes()[3].is_ascii_digit())
}

fn segment(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && s.trim() == s
        && !reserved(s)
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-' | b' '))
}

pub(super) fn allowed(path: &str) -> bool {
    if path.len() > 240 || path.eq_ignore_ascii_case("42/media/scripts/README.txt") {
        return false;
    }
    let Some((dirs, file)) = path.rsplit_once('/') else {
        return false;
    };
    let Some((stem, ext)) = file.rsplit_once('.') else {
        return false;
    };
    if !segment(stem) || !dirs.split('/').all(segment) {
        return false;
    }
    let dirs: Vec<_> = dirs.split('/').collect();
    match dirs.as_slice() {
        ["42", "media", "lua", "shared", "Translate", ..] => matches!(ext, "json" | "txt"),
        ["42", "media", "lua", "shared", name, ..] if name.eq_ignore_ascii_case("Translate") => {
            false
        }
        ["42", "media", "lua", "client" | "server" | "shared", ..] => ext == "lua",
        ["42", "media", "scripts", ..] => ext == "txt",
        ["42", "media", "maps", _] => matches!(
            file,
            "map.info" | "spawnpoints.lua" | "spawnregions.lua" | "objects.lua"
        ),
        _ => false,
    }
}

fn parse(file: &ProjectFile) -> String {
    if file.path.ends_with(".lua") {
        let result = crate::diff_engine::lua::validate_lua_syntax(&file.content);
        if !result.is_valid {
            return result.error_message.unwrap_or_else(|| "content".into());
        }
    } else if file.path.ends_with(".json") {
        if let Err(err) = serde_json::from_str::<serde_json::Value>(&file.content) {
            return err.to_string();
        }
    }
    String::new()
}

pub(super) fn check(files: &[ProjectFile]) -> Result<Vec<String>, String> {
    if !(1..=16).contains(&files.len()) {
        return Err("count".into());
    }
    let lengths: Vec<_> = files
        .iter()
        .map(|f| f.content.encode_utf16().take(16001).count())
        .collect();
    let over = lengths.iter().sum::<usize>() > 64000;
    Ok(files
        .iter()
        .enumerate()
        .map(|(i, f)| {
            if !allowed(&f.path) {
                "path".into()
            } else if files
                .iter()
                .enumerate()
                .any(|(j, other)| i != j && other.path.eq_ignore_ascii_case(&f.path))
            {
                "duplicate".into()
            } else if over
                || lengths[i] > 16000
                || f.content.trim().is_empty()
                || f.content.contains('\0')
            {
                "content".into()
            } else {
                parse(f)
            }
        })
        .collect())
}

#[cfg(target_os = "linux")]
fn install(from: &Path, to: &Path) -> std::io::Result<()> {
    use std::ffi::{c_char, c_int, c_uint, CString};
    use std::os::unix::ffi::OsStrExt;
    unsafe extern "C" {
        fn renameat2(
            from_fd: c_int,
            from: *const c_char,
            to_fd: c_int,
            to: *const c_char,
            flags: c_uint,
        ) -> c_int;
    }
    const AT_FDCWD: c_int = -100;
    const RENAME_NOREPLACE: c_uint = 1;
    let a = CString::new(from.as_os_str().as_bytes())?;
    let b = CString::new(to.as_os_str().as_bytes())?;
    if unsafe { renameat2(AT_FDCWD, a.as_ptr(), AT_FDCWD, b.as_ptr(), RENAME_NOREPLACE) } != 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(not(target_os = "linux"))]
fn install(from: &Path, to: &Path) -> std::io::Result<()> {
    if to.symlink_metadata().is_ok() {
        return Err(std::io::ErrorKind::AlreadyExists.into());
    }
    fs::rename(from, to)
}

pub(super) fn stage<T>(
    target: &Path,
    write: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let mut nonce = [0_u8; 16];
    getrandom::fill(&mut nonce).map_err(|e| e.to_string())?;
    let parent = target
        .parent()
        .ok_or("path")?
        .canonicalize()
        .map_err(|e| e.to_string())?;
    let destination = parent.join(target.file_name().ok_or("path")?);
    let dir = parent.join(format!(".pzms-new-{:032x}", u128::from_le_bytes(nonce)));
    fs::create_dir(&dir).map_err(|e| e.to_string())?;
    let payload = dir.join("payload");
    let result = fs::create_dir(&payload)
        .map_err(|e| e.to_string())
        .and_then(|_| write(&payload))
        .and_then(|files| {
            install(&payload, &destination).map_err(|e| e.to_string())?;
            Ok(files)
        });
    if result.is_err() {
        let _ = fs::remove_dir_all(&dir);
    } else {
        let _ = fs::remove_dir(&dir);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::devtools::{commands::check_mod_project_cmd, create_mod, NewMod};

    fn item(p: &str, c: &str) -> ProjectFile {
        ProjectFile {
            path: p.into(),
            content: c.into(),
        }
    }

    #[test]
    fn scopes_paths_and_marks_both_duplicate_rows() {
        for path in [
            "/42/media/lua/client/a.lua",
            "42/media/lua/client/../a.lua",
            "42/media/lua/client/a.lua:more",
            "42/media/scripts/Readme.txt",
            "42/media/lua/shared/Translate/EN/unsafe.lua",
            "42/media/scripts/NUL.txt",
            "42/media/lua/client/CoM1/a.lua",
            "42/media/scripts//bad.txt",
            "42/media/maps/P/test.lua",
            "42/media/maps/P/N/objects.lua",
            "42/media/lua/server/a\\b.lua",
            "42/media/scripts/x.jar",
            "42/media/lua/client/a .lua",
            "42/media/lua/client/.lua",
            "42/media/scripts/trailing /ok.txt",
            "42/media/lua/client/a.lua.exe",
            "42/media/lua/shared/x.json",
            "42/mod.info",
        ] {
            assert_eq!(
                check(&[item(path, "return 1")]).unwrap(),
                ["path"],
                "{path}"
            );
        }
        let files = vec![
            item("42/media/lua/client/a.lua", "return 1"),
            item("42/media/lua/client/A.lua", "return 2"),
        ];
        assert_eq!(
            check_mod_project_cmd(files).unwrap(),
            ["duplicate", "duplicate"]
        );
        for file in [
            "map.info",
            "spawnpoints.lua",
            "spawnregions.lua",
            "objects.lua",
        ] {
            assert!(allowed(&format!("42/media/maps/My Town/{file}")));
        }
    }

    #[test]
    fn checks_utf16_and_reports_parser_messages_per_file() {
        assert!(check(&[]).is_err());
        assert!(check(&vec![item("x", "x"); 17]).is_err());
        let mut files: Vec<_> = (0..4)
            .map(|i| item(&format!("42/media/scripts/F{i}.txt"), &"🧪".repeat(8000)))
            .collect();
        assert_eq!(check(&files).unwrap(), ["", "", "", ""]);
        files.push(item("42/media/scripts/G.txt", "x"));
        assert_eq!(check(&files).unwrap(), ["content"; 5]);
        files.truncate(1);
        files[0].content.push('x');
        assert_eq!(check(&files).unwrap(), ["content"]);
        let result = check(&[
            item("42/media/lua/server/a.lua", "local ="),
            item("42/media/lua/shared/Translate/EN/UI_EN.json", "{"),
            item("42/media/maps/Place/objects.lua", "return {}"),
            item("42/media/scripts/test.txt", " \n"),
            item("42/media/scripts/null.txt", "a\0b"),
        ])
        .unwrap();
        assert!(!result[0].is_empty() && !result[1].is_empty());
        assert_eq!(&result[2..], ["", "content", "content"]);
    }

    #[test]
    fn new_project_validates_before_creating_and_never_overwrites() {
        let dir = std::env::temp_dir().join(format!("pz-project-{}", getrandom::u64().unwrap()));
        fs::create_dir(&dir).unwrap();
        let home = dir.to_str().unwrap();
        let mut m: NewMod = serde_json::from_str(r#"{"id":"Example","name":"Example"}"#).unwrap();
        assert!(m.project_files.is_empty());
        m.project_files = vec![
            item("42/media/lua/client/Sub/ui.lua", "print('ui')"),
            item("42/media/lua/shared/core.lua", "return 3"),
            item("42/media/lua/server/init.lua", "print('server')"),
            item(
                "42/media/lua/shared/Translate/EN/UI_EN.json",
                r#"{"key":"Value"}"#,
            ),
            item("42/media/lua/shared/Translate/DE/UI_DE.txt", "UI_DE = {}"),
            item("42/media/maps/Example/map.info", "title=Mine"),
            item("42/media/scripts/items.txt", "module Base {}"),
        ];
        for bad in [
            NewMod {
                client_lua: "print(1)".into(),
                ..m.clone()
            },
            NewMod {
                builds: vec!["41".into()],
                ..m.clone()
            },
            NewMod {
                project_files: vec![item("42/media/lua/client/error.lua", "local =")],
                ..m.clone()
            },
            NewMod {
                project_files: vec![item("42/media/scripts/../test.txt", "a")],
                ..m.clone()
            },
        ] {
            assert!(create_mod(home, &bad).is_err());
            assert_eq!(fs::read_dir(&dir).unwrap().count(), 0);
        }
        let made = create_mod(home, &m).unwrap();
        let root = dir.join("mods/Example");
        assert!(!root.join("42/media/lua/client/Example_Client.lua").exists());
        for file in &m.project_files {
            assert!(made.files.contains(&file.path));
            assert_eq!(
                fs::read_to_string(root.join(&file.path)).unwrap(),
                file.content
            );
        }
        assert!(create_mod(home, &m).is_err());
        let result = stage(&dir.join("mods/Broken"), |p| {
            fs::write(p.join("partial"), "partial").unwrap();
            Err::<(), String>("stop".into())
        });
        assert!(result.is_err());
        assert!(!dir.join("mods/Broken").exists());
        let race = dir.join("mods/Race");
        assert!(stage(&race, |p| {
            fs::write(p.join("test"), "test").unwrap();
            fs::create_dir(&race).unwrap();
            Ok(())
        })
        .is_err());
        assert_eq!(fs::read_dir(&race).unwrap().count(), 0);
        assert_eq!(fs::read_dir(dir.join("mods")).unwrap().count(), 2);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn staging_stays_on_the_mods_volume_out_of_the_catalog() {
        let _home = crate::zomboid_folder::empty_test_home();
        let dir = std::env::temp_dir().join(format!("pz-stage-{}", getrandom::u64().unwrap()));
        let mods = dir.join("mods");
        fs::create_dir_all(&mods).unwrap();
        let catalog = || crate::catalog::build_catalog("", dir.to_str().unwrap(), Some(42_023));
        stage(&mods.join("Ready"), |p| {
            assert_eq!(
                p.parent().and_then(Path::parent),
                Some(mods.canonicalize().unwrap().as_path())
            );
            fs::create_dir(p.join("42")).unwrap();
            fs::create_dir(p.join("common")).unwrap();
            for file in ["42/mod.info", "mod.info"] {
                fs::write(p.join(file), "name=Ready\nid=Ready\n").unwrap();
            }
            assert!(catalog().mods.is_empty());
            Ok(())
        })
        .unwrap();
        assert!(catalog().get("Ready").is_some());
        assert_eq!(fs::read_dir(&mods).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }
}
