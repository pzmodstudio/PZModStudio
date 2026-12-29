use super::*;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::io::{Cursor, Read, Write};
const ID: &str = "ViewpointAtmospherics";
const JAR: &str = "42/media/java/ViewpointAtmospherics.jar";
const SOURCE: &str = "f2bad9e40f79c8c5d70012b1d91ea608269f9dd2da9f715be27e2ab4e610ac89";
const SHADER: &str = "atmospherics/ambient.frag";
const MARK: &str = ".pzms-paper-v1";
type Tree = BTreeMap<String, Vec<u8>>;

fn tree(root: &Path) -> Option<Tree> {
    let mut out = Tree::new();
    let mut budget = 4_000_000u64;
    for e in walkdir::WalkDir::new(root)
        .follow_root_links(false)
        .max_depth(12)
    {
        let e = e.ok()?;
        if e.file_type().is_dir() {
            if e.depth() == 12 {
                return None;
            }
            continue;
        }
        if !e.file_type().is_file() || out.len() >= 32 {
            return None;
        }
        budget = budget.checked_sub(e.metadata().ok()?.len())?;
        out.insert(
            e.path()
                .strip_prefix(root)
                .ok()?
                .to_str()?
                .replace('\\', "/"),
            fs::read(e.path()).ok()?,
        );
    }
    Some(out)
}
fn hash(t: &Tree) -> String {
    let mut h = Sha256::new();
    for (name, data) in t {
        h.update(name.as_bytes());
        h.update([0]);
        h.update(Sha256::digest(data));
    }
    format!("{:x}", h.finalize())
}
fn shader(s: &str) -> Option<String> {
    let line = "vec3 normal=normalize(cross(dFdx(vOffset),dFdy(vOffset)));";
    let start = s.find("void main(){")? + "void main(){".len();
    let i = s.find(line)?;
    if i <= start || !s[start..i].contains("if(vKind==40)") {
        return None;
    }
    let mut out = s.to_owned();
    out.replace_range(i..i + line.len(), "");
    out.insert_str(start, &format!("\n    {line}"));
    Some(out)
}
fn patch(bytes: &[u8]) -> Option<Vec<u8>> {
    let mut z = zip::ZipArchive::new(Cursor::new(bytes)).ok()?;
    let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let mut changed = false;
    for i in 0..z.len() {
        let mut file = z.by_index(i).ok()?;
        if file.name() == SHADER {
            let mut text = String::new();
            file.read_to_string(&mut text).ok()?;
            let options = zip::write::SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Stored)
                .last_modified_time(zip::DateTime::default());
            w.start_file(SHADER, options).ok()?;
            w.write_all(shader(&text)?.as_bytes()).ok()?;
            changed = true;
        } else {
            w.raw_copy_file(file).ok()?;
        }
    }
    if !changed {
        return None;
    }
    Some(w.finish().ok()?.into_inner())
}
fn state(src: &Path, dest: &Path) -> &'static str {
    let supported = tree(src).is_some_and(|t| hash(&t) == SOURCE);
    if dest.symlink_metadata().is_ok() {
        let Some(mut t) = tree(dest) else {
            return "conflict";
        };
        let mark = t.remove(MARK);
        if mark != Some(hash(&t).into_bytes()) {
            return "conflict";
        }
        return if supported { "installed" } else { "stale" };
    }
    if supported {
        "ready"
    } else {
        "unknown"
    }
}
fn install(src: &Path, dest: &Path, stage: &Path) -> Result<(), String> {
    let mut t = tree(src).filter(|t| hash(t) == SOURCE).ok_or("unknown")?;
    let jar = t.get_mut(JAR).ok_or("unknown")?;
    *jar = patch(jar).ok_or("failed")?;
    t.insert(MARK.into(), hash(&t).into_bytes());
    fs::create_dir(stage).map_err(|_| "failed")?;
    for (name, data) in &t {
        let path = stage.join(name);
        fs::create_dir_all(path.parent().ok_or("failed")?).map_err(|_| "failed")?;
        fs::File::create_new(path)
            .and_then(|mut f| f.write_all(data))
            .map_err(|_| "failed")?;
    }
    if tree(stage).as_ref() != Some(&t) || state(src, dest) != "ready" {
        return Err("conflict".into());
    }
    fs::rename(stage, dest).map_err(|_| "failed".into())
}
#[tauri::command]
pub fn paper_guard_cmd(profile: String, action: String) -> Result<String, String> {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _lock = LOCK.lock().map_err(|_| "failed")?;
    let paths = crate::vfs::studio_paths();
    let z = &paths.user_zomboid_dir;
    let src = Path::new(&paths.workshop_dir)
        .join("3843942344/mods")
        .join(ID);
    let dest = Path::new(z).join("mods").join(ID);
    let status = state(&src, &dest);
    if action == "check" {
        return Ok(status.into());
    }
    if refuse_package_change_while_game_runs().is_err() {
        return Err("running".into());
    }
    if profile.is_empty()
        || crate::instance_manager::active_profile(z).map(|p| p.0) != Some(profile)
    {
        return Err("failed".into());
    }
    let stage = Path::new(z).join("PZModStudio_Staging");
    fs::create_dir_all(&stage).map_err(|_| "failed")?;
    let path = stage.join(format!(
        "paper-{}",
        chrono::Utc::now().timestamp_nanos_opt().ok_or("failed")?
    ));
    match (action.as_str(), status) {
        ("install", "ready") => {
            let cat = crate::catalog::build_catalog(&paths.workshop_dir, z, None);
            if cat
                .get(ID)
                .and_then(|m| Path::new(&m.root_dir).canonicalize().ok())
                != Some(src.canonicalize().map_err(|_| "unknown")?)
            {
                return Err("conflict".into());
            }
            install(&src, &dest, &path)?;
        }
        ("undo", "installed" | "stale") => {
            if !src.join(JAR).is_file() || state(&src, &dest) != status {
                return Err("failed".into());
            }
            fs::rename(&dest, path).map_err(|_| "failed")?;
        }
        _ => return Err("failed".into()),
    }
    Ok(state(&src, &dest).into())
}
#[test]
fn paper_moves_only_the_first_normal() {
    let n = "vec3 normal=normalize(cross(dFdx(vOffset),dFdy(vOffset)));";
    let s = format!("void main(){{if(vKind==40){{discard;{n}}}else{{{n}}}}}");
    let result = shader(&s).unwrap();
    assert!(result.find(n) < result.find("discard"));
    assert!(result.contains(&format!("else{{{n}")));
    assert!(shader(&result).is_none());
}
#[test]
#[ignore]
fn paper_fixture() {
    let Ok(root) = std::env::var("PZMS_PAPER_FIXTURE") else {
        return;
    };
    let root = Path::new(&root);
    let src = root.join("original");
    let dest = root.join(ID);
    assert_eq!(state(&src, &dest), "ready");
    install(&src, &dest, &root.join("stage")).unwrap();
    assert_eq!(state(&src, &dest), "installed");
    assert!(install(&src, &dest, &root.join("stage2")).is_err());
    assert_eq!(hash(&tree(&src).unwrap()), SOURCE);
}
