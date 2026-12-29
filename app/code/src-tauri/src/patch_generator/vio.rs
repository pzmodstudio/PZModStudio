use super::*;
use sha2::{Digest, Sha256};

const ID: &str = "ViewpointInteractionOverhaul";
const ONLY: &str = "VPInteractionOnly";
const FILES: [&str; 3] = [
    "media/lua/client/VIO_Panel.lua",
    "media/lua/client/VIO_Options.lua",
    "media/lua/client/VPInteractionOnly/Main.lua",
];
const INPUT: [&str; 3] = [
    "3c402ed9329686ddd7dfefe3c5706f729671b89e4e4d520510cbebde9aa22e4c",
    "4367500c3709956ff5f0a9a59dc74b3e1e19da9eb2c2f1ca3e79a092da8c611f",
    "12f440b53423a463571a98371487688c8e9ebd3fb8f6a3db7e9c1e8ef9d778b8",
];
const OUTPUT: [&str; 3] = [
    "958345512f57f83eae581007b0d53e880e76f19ee853a75c65389ddc2952ea9a",
    "64693f183451d8d17464b3c9c44b2b0c70ef95cc7af15f8e27a5e02c30f7c9a7",
    "5366e7cf27cedd73d080d475693d811e9d02ca8a9a4d4c574cc9210612e736f3",
];

fn digest(text: &str) -> String {
    format!("{:x}", Sha256::digest(text.as_bytes()))
}

fn transform(i: usize, text: &str) -> Option<String> {
    if digest(text) != INPUT[i] {
        return None;
    }
    let mut out = String::new();
    if i == 0 {
        let start = text.find("local function drawContent(")?;
        let a = start + text[start..].find("    local gear = nil")?;
        let b = a + text[a..].find("    -- One row at ry")?;
        let c = b + text[b..].find("        local cc, dd = {}, {}")?;
        let d = c + text[c..].find("        view.listShot =")?;
        out.push_str(&text[..a]);
        out.push_str("    local function drawHeader()\n");
        for line in text[a..b].split_inclusive('\n') {
            if !line.trim().is_empty() {
                out.push_str("    ");
            }
            out.push_str(line);
        }
        out.push_str("        return gear\n    end\n    local gear = drawHeader()\n");
        out.push_str(&text[b..c]);
        out.push_str("        local function shallowCopy(source)\n            local dest = {}\n            for k, v in pairs(source) do dest[k] = v end\n            return dest\n        end\n        local cc = shallowCopy(c)\n        if c.choice then cc.choice = shallowCopy(c.choice) end\n        local dd = shallowCopy(d)\n");
        out.push_str(&text[d..]);
        out = out.replacen("        local sq = o:getSquare()\n        return sq:getX()", "        local sq = o:getSquare()\n        if not sq then return nil end\n        return sq:getX()", 1);
    } else if i == 2 {
        out = text.replacen(
            "S.panel.title=c:getCustomName() or",
            "S.panel.title=(c:getParent() and c:getCustomName()) or",
            1,
        );
    } else {
        for line in text.split_inclusive('\n') {
            if line.contains("page:addSlider(") && line.contains('%') {
                let mut parts: Vec<_> = line.split('"').map(str::to_owned).collect();
                let label = parts.get_mut(3)?;
                *label = label.replace('%', "%%");
                out.push_str(&parts.join("\""));
            } else {
                out.push_str(line);
            }
        }
    }
    (digest(&out) == OUTPUT[i]).then_some(out)
}

fn check(profile: String, apply: bool, only: bool) -> Result<String, String> {
    let source = if only { ONLY } else { ID };
    let range = if only { 2..3 } else { 0..2 };
    let paths = crate::vfs::studio_paths();
    let z = &paths.user_zomboid_dir;
    let list = &paths.mod_list_ini_path;
    let current = || crate::instance_manager::active_profile(z).map(|x| x.0);
    if profile.is_empty() || current().as_ref() != Some(&profile) {
        return Err("profile".into());
    }
    let ids = read_mod_list_ini(list)?.active_mods;
    if !ids.iter().any(|id| id == source) {
        return Ok("".into());
    }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, z, None);
    let root = Path::new(&catalog.get(source).ok_or("missing")?.root_dir).join("42");
    let tag = if only { "VPIO" } else { "VIOGuard" };
    let name = format!("Z_PZModStudio_{tag}_{}", &digest(&profile)[..12]);
    let dest = Path::new(z).join("mods").join(&name);
    let mut merged_files = Vec::new();
    let mut drafts = std::collections::HashMap::new();
    let mut matches = 0;
    for i in range.clone() {
        let path = FILES[i];
        let Some(content) = fs::read_to_string(root.join(path))
            .ok()
            .and_then(|s| transform(i, &s))
        else {
            return Ok(if dest.exists() { "stale" } else { "" }.into());
        };
        let mut covered = false;
        for id in &ids {
            if id == source {
                continue;
            }
            let Some(other) = catalog.get(id) else {
                continue;
            };
            let base = Path::new(&other.root_dir);
            for folder in [base.join("42"), base.join("common"), base.to_path_buf()] {
                let f = folder.join(path);
                if f.exists() {
                    let hash = digest(&fs::read_to_string(f).map_err(|_| "read")?);
                    if i == 0
                        && hash
                            == "70828ef49042b9b142d1e79b799cdc70d99325b72b9dc3f21b46378d7383dfab"
                    {
                        return Ok("legacyPatch".into());
                    }
                    if hash != OUTPUT[i] {
                        return Ok("conflict".into());
                    }
                    covered = true;
                    break;
                }
            }
        }
        if covered {
            matches += 1;
        }
        let relative_path = path.to_string();
        drafts.insert(
            relative_path.clone(),
            DraftResolutionItem {
                relative_path: relative_path.clone(),
                resolved_content: content.clone(),
                status: "RESOLVED".into(),
                kept: true,
            },
        );
        merged_files.push(MergedFilePayload {
            relative_path,
            content,
        });
    }
    if matches != 0 {
        return Ok(if matches == range.len() {
            "covered"
        } else {
            "conflict"
        }
        .into());
    }
    if dest.symlink_metadata().is_ok() {
        return Ok("exists".into());
    }
    if catalog.game_version.as_deref() != Some("42.23") {
        return Ok("unknown".into());
    }
    if !apply {
        return Ok("ready".into());
    }
    refuse_package_change_while_game_runs()?;
    if current().as_ref() != Some(&profile) || read_mod_list_ini(list)?.active_mods != ids {
        return Err("changed".into());
    }
    let result = super::publish::publish_package(
        MasterPatchRequest {
            workshop_dir: None,
            pz_install_dir: None,
            user_zomboid_dir: z.clone(),
            mod_list_ini_path: list.clone(),
            merged_files,
            package_folder_name: Some(name.clone()),
        },
        false,
        Some((name, drafts)),
    )?;
    Ok(if result.list_error.is_some()
        || !read_mod_list_ini(list)?
            .active_mods
            .contains(&result.package_folder)
    {
        "exists"
    } else {
        "covered"
    }
    .into())
}

#[tauri::command]
pub fn vio_check_cmd(profile: String, apply: bool, only: Option<bool>) -> Result<String, String> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _lock = LOCK.lock().map_err(|_| "busy")?;
    check(profile, apply, only.unwrap_or(false))
}

#[test]
fn changed_files_are_never_rewritten() {
    for i in 0..3 {
        assert!(transform(i, "updated").is_none());
    }
}

#[test]
#[ignore]
fn verify_local_vio() {
    if let Ok(path) = std::env::var("PZMS_INTERACTION_LOG") {
        let log = read_tail(fs::File::open(path).unwrap(), SAVED_LIMIT).unwrap();
        assert_eq!(interaction_errors(&log), (true, true));
    }
    let root = std::env::var("PZMS_VIO_ROOT").unwrap();
    for (i, path) in FILES.iter().enumerate() {
        let src = if i == 2 {
            fs::read_to_string(Path::new(&std::env::var("PZMS_ONLY_ROOT").unwrap()).join(path))
                .unwrap()
        } else {
            fs::read_to_string(Path::new(&root).join(path)).unwrap()
        };
        let output = transform(i, &src).unwrap();
        assert!(full_moon::parse(&output).is_ok());
        if i == 0 {
            assert!(output.contains("if not sq then return nil end"));
        }
        if i == 2 {
            assert!(output.contains("(c:getParent() and c:getCustomName())"));
        }
    }
}

fn limits(log: &str) -> Vec<String> {
    let mut files = std::collections::BTreeSet::new();
    let mut lines = log.lines();
    while let Some(line) = lines.next() {
        let Some((_, path)) = line.split_once("Error found in LUA file: ") else {
            continue;
        };
        let mut next = lines.clone();
        if next
            .next()
            .is_some_and(|s| s.contains("LuaManager.RunLuaInternal"))
            && next.next().is_some_and(|s| {
                s.contains("Index 200 out of bounds for length 200 at LexState.new_localvar(")
            })
        {
            if let Some(name) = path
                .trim()
                .rsplit(['/', '\\'])
                .next()
                .filter(|n| n.ends_with(".lua"))
            {
                files.insert(name.to_owned());
            }
        }
    }
    files.into_iter().collect()
}

const MARKER: &str = "PZModStudio LivingProps workaround v1\n";
const SWITCH: &str = "Lua/ViewpointLivingProps_mannequins_off.txt";

fn both_panels(options: &str) -> bool {
    let option = |key: &str| {
        options
            .lines()
            .rev()
            .find_map(|line| line.strip_prefix(key))
            .map(str::trim)
    };
    option("tickbox|VPInteractionOnly|enabled|") != Some("false")
        && !(option("combobox|ViewpointInteractionOverhaul|featureMode|") == Some("3")
            && matches!(
                option("combobox|ViewpointInteractionOverhaul|lookPanel|"),
                Some("2" | "3")
            ))
}

fn interaction_errors(log: &str) -> (bool, bool) {
    let mut square = false;
    let mut container = false;
    let mut pending = (0, 0);
    for line in log.lines() {
        if line.contains("attempted index: getX of non-table: null") {
            pending = (1, 10);
        } else if line.contains("ItemContainer.getParent()")
            && line.contains("is null")
            && line.contains("ItemContainer.getCustomName")
        {
            pending = (2, 10);
        } else if line.contains("Exception thrown") || line.trim_start().starts_with("ERROR:") {
            pending = (0, 0);
        } else if pending.1 > 0 {
            pending.1 -= 1;
            square |= pending.0 == 1 && line.contains("VIO_Panel.lua:494");
            container |= pending.0 == 2
                && line.contains("Main.lua:150")
                && (line.contains("Viewpoint - Interaction Only")
                    || line.contains("Z_PZModStudio_VPIO_"));
        }
    }
    (square, container)
}

#[test]
fn interaction_evidence_and_options() {
    let opts = "tickbox|VPInteractionOnly|enabled|";
    assert!(both_panels(""));
    assert!(!both_panels(&format!("{opts}true\n{opts}false")));
    assert!(!both_panels("combobox|ViewpointInteractionOverhaul|featureMode|3\ncombobox|ViewpointInteractionOverhaul|lookPanel|2"));
    let log = "attempted index: getX of non-table: null\nStack trace:\nVIO_Panel.lua:494\nItemContainer.getParent() is null at ItemContainer.getCustomName\nLua((MOD:Viewpoint - Interaction Only)).tick(Main.lua:150)";
    assert_eq!(interaction_errors(log), (true, true));
    assert_eq!(
        interaction_errors(
            &log.replace("Stack trace:", "ERROR: next")
                .replace("Viewpoint - Interaction Only", "Other")
        ),
        (false, false)
    );
}

fn runtime(log: &str, path: &Path) -> serde_json::Value {
    let mut weather = std::collections::BTreeSet::new();
    let mut living = false;
    let mut fish = false;
    for line in log.lines() {
        living |= line.contains("[ViewpointLivingProps] Mannequins: mannequin failed (java.lang.IncompatibleClassChangeError: Found interface java.util.List, but class was expected)");
        fish |= line.contains("[FishingView][java] wider fish spots switched off: java.lang.NoSuchFieldException: fboRenderChunk");
        if line.contains("[TrueWeathers][warn]") {
            if let Some((_, tail)) = line.split_once("Viewpoint's ") {
                if let Some((file, _)) = tail.split_once(" is not the one this version knows") {
                    if file.len() < 80
                        && file
                            .bytes()
                            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
                        && (file.ends_with(".frag") || file.ends_with(".vert"))
                    {
                        weather.insert(file);
                    }
                }
            }
        }
    }
    let (square, container) = interaction_errors(log);
    serde_json::json!({"square":square,"container":container,"files":limits(log),"living":living,"fish":fish,"weather":weather,"owned":owned(path),"present":path.symlink_metadata().is_ok()})
}

fn owned(path: &Path) -> bool {
    path.symlink_metadata()
        .is_ok_and(|m| m.is_file() && m.len() == MARKER.len() as u64)
        && fs::read(path).is_ok_and(|data| data == MARKER.as_bytes())
}

fn toggle(path: &Path, skip: bool) -> Result<(), String> {
    use std::io::Write;
    if skip {
        let mut f = fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(path)
            .map_err(|_| "create")?;
        f.write_all(MARKER.as_bytes())
            .map_err(|_| "write".to_owned())
    } else if owned(path) {
        fs::remove_file(path).map_err(|_| "remove".to_owned())
    } else {
        Err("external".into())
    }
}

#[tauri::command]
pub fn living_switch_cmd(skip: bool) -> Result<(), String> {
    refuse_package_change_while_game_runs()?;
    let dir = crate::zomboid_folder::chosen().map_err(|_| "folder")?;
    let path = dir.join(SWITCH);
    if skip {
        let log = game_log(&dir);
        if runtime(&log, &path)["living"] != true {
            return Err("changed".into());
        }
    }
    toggle(&path, skip)
}

#[tauri::command]
pub fn lua_limits_cmd(saved: Option<bool>) -> Result<serde_json::Value, String> {
    let dir = crate::zomboid_folder::chosen().map_err(|_| "folder")?;
    if saved == Some(true) {
        let Some(path) = rfd::FileDialog::new()
            .add_filter("Log", &["txt", "log"])
            .pick_file()
        else {
            return Ok(serde_json::Value::Null);
        };
        let log = read_tail(fs::File::open(&path).map_err(|_| "open")?, SAVED_LIMIT)?;
        let mut result = runtime(&log, &dir.join(SWITCH));
        result["name"] = serde_json::json!(path.file_name().unwrap_or_default().to_string_lossy());
        return Ok(result);
    }
    let mut result = runtime(&game_log(&dir), &dir.join(SWITCH));
    let options = fs::read_to_string(dir.join("Lua/ModOptions.ini")).unwrap_or_default();
    result["panels"] = serde_json::json!(both_panels(&options));
    Ok(result)
}

#[test]
fn view_runtime_switch_and_evidence() {
    let temp = std::env::temp_dir();
    let path = temp.join(format!(
        "pz-living-{}-{:?}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    let s="[TrueWeathers][warn] shadows: Viewpoint's light.frag is not the one this version knows; fallback\n[FishingView][java] wider fish spots switched off: java.lang.NoSuchFieldException: fboRenderChunk\n[ViewpointLivingProps] Mannequins: mannequin failed (java.lang.IncompatibleClassChangeError: Found interface java.util.List, but class was expected)\n";
    let r = runtime(&s.repeat(3), &path);
    assert_eq!(r["weather"], serde_json::json!(["light.frag"]));
    assert!(r["living"] == true && r["fish"] == true);
    assert!(runtime("Other: NoSuchFieldException: fboRenderChunk", &path)["fish"] == false);
    toggle(&path, true).unwrap();
    assert!(owned(&path));
    toggle(&path, false).unwrap();
    fs::write(&path, b"user").unwrap();
    assert!(toggle(&path, true).is_err() && toggle(&path, false).is_err());
    assert_eq!(fs::read(&path).unwrap(), b"user");
    fs::remove_file(path).unwrap();
}

fn game_log(dir: &Path) -> String {
    fs::File::open(dir.join("console.txt"))
        .ok()
        .and_then(|file| read_tail(file, 4 * 1024 * 1024).ok())
        .unwrap_or_default()
}

const SAVED_LIMIT: u64 = 32 * 1024 * 1024;

fn read_tail(mut file: fs::File, size: u64) -> Result<String, String> {
    use std::io::{Read, Seek, SeekFrom};
    let mut buf = Vec::new();
    if let Ok(meta) = file.metadata() {
        let _ = file.seek(SeekFrom::Start(meta.len().saturating_sub(size)));
    }
    file.take(size).read_to_end(&mut buf).map_err(|_| "read")?;
    Ok(String::from_utf8_lossy(&buf).into_owned())
}

#[test]
fn only_identifies_compiler_overflow_in_the_same_block() {
    let log = "SEVERE: Error found in LUA file: mods/Test/Panel.lua\nERROR: LuaManager.RunLuaInternal> Exception thrown\nIndex 200 out of bounds for length 200 at LexState.new_localvar(LexState.java:743)\n";
    assert_eq!(limits(&log.repeat(4)), ["Panel.lua"]);
    assert!(limits(&log.replace("new_localvar", "other")).is_empty());
}
