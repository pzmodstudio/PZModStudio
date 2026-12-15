use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
pub struct Size {
    pub bytes: u64,
    pub files: u64,
    pub links: Vec<Link>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Link {
    pub path: String,
    pub target: String,
}

pub fn is_link(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|m| {
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            m.file_type().is_symlink() || m.file_attributes() & 0x400 != 0
        }
        #[cfg(not(windows))]
        {
            m.file_type().is_symlink()
        }
    })
}

fn plain(text: &str) -> PathBuf {
    let t = text.trim_start_matches(r"\\?\").trim_start_matches(r"\??\");
    PathBuf::from(t.strip_prefix("UNC\\").map(|u| format!(r"\\{}", u)).unwrap_or_else(|| t.to_string()))
}

pub fn link_target(path: &Path) -> Option<PathBuf> {
    if !is_link(path) {
        return None;
    }
    let t = plain(&fs::read_link(path).ok()?.to_string_lossy());
    Some(if t.is_absolute() { t } else { path.parent().map(|p| p.join(&t)).unwrap_or(t) })
}

pub fn remove_link(path: &Path) -> Result<(), String> {
    if !is_link(path) {
        return Err(format!("{} is not a link.", path.display()));
    }
    fs::remove_dir(path).or_else(|_| fs::remove_file(path)).map_err(|e| format!("Cannot remove the link {}: {}", path.display(), e))
}

fn native(p: &Path) -> PathBuf {
    if cfg!(windows) {
        PathBuf::from(p.to_string_lossy().replace('/', "\\"))
    } else {
        p.to_path_buf()
    }
}

pub fn make_link(link: &Path, target: &Path) -> Result<(), String> {
    crate::platform::link_dir(&native(link), &native(target)).map_err(|e| format!("Cannot make the link {} -> {}: {}", link.display(), target.display(), e))
}

fn writable(path: &Path) {
    let Ok(m) = fs::symlink_metadata(path) else { return };
    if m.file_type().is_symlink() {
        return;
    }
    let mut p = m.permissions();
    if p.readonly() {
        #[allow(clippy::permissions_set_readonly_false)]
        p.set_readonly(false);
        let _ = fs::set_permissions(path, p);
    }
}

fn entries(dir: &Path) -> Result<Vec<PathBuf>, String> {
    let mut out: Vec<PathBuf> = fs::read_dir(dir).map_err(|e| format!("Cannot read {}: {}", dir.display(), e))?.flatten().map(|e| e.path()).collect();
    out.sort();
    Ok(out)
}

pub fn measure(root: &Path) -> Size {
    let mut size = Size::default();
    walk_size(root, &mut size);
    size
}

fn walk_size(dir: &Path, size: &mut Size) {
    for p in entries(dir).unwrap_or_default() {
        if is_link(&p) {
            let target = link_target(&p).map(|t| t.to_string_lossy().to_string()).unwrap_or_default();
            size.links.push(Link { path: p.to_string_lossy().to_string(), target });
        } else if p.is_dir() {
            walk_size(&p, size);
        } else if let Ok(m) = fs::metadata(&p) {
            size.bytes += m.len();
            size.files += 1;
        }
    }
}

fn inside(path: &Path, dir: &Path) -> Option<PathBuf> {
    path.strip_prefix(dir).ok().map(Path::to_path_buf)
}

pub fn relink_target(target: &Path, from_root: &Path, to_root: &Path) -> PathBuf {
    inside(target, from_root).map(|rest| to_root.join(rest)).unwrap_or_else(|| target.to_path_buf())
}

pub struct Copy<'a> {
    pub from_root: &'a Path,
    pub to_root: &'a Path,
    pub link_root: &'a Path,
    pub tick: &'a dyn Fn(u64, u64),
    pub stop: &'a dyn Fn() -> bool,
}

pub const STOPPED: &str = "stopped: The move was stopped. Nothing was removed; the game's folder is where it was.";

fn copy_file(from: &Path, to: &Path) -> Result<u64, String> {
    if to.exists() {
        writable(to);
    }
    fs::copy(from, to).map_err(|e| format!("Cannot copy {}: {}", from.display(), e))
}

fn copy_link(c: &Copy, link: &Path, to: &Path) -> Result<(), String> {
    let target = link_target(link).ok_or_else(|| format!("Cannot read the link {}.", link.display()))?;
    let target = relink_target(&target, c.from_root, c.link_root);
    if is_link(to) {
        if link_target(to).as_deref() == Some(target.as_path()) {
            return Ok(());
        }
        remove_link(to)?;
    }
    make_link(to, &target)
}

pub fn copy_tree(c: &Copy, from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|e| format!("Cannot create {}: {}", to.display(), e))?;
    for p in entries(from)? {
        if (c.stop)() {
            return Err(STOPPED.into());
        }
        let Some(name) = p.file_name() else { continue };
        let d = to.join(name);
        if is_link(&p) {
            copy_link(c, &p, &d)?;
        } else if p.is_dir() {
            copy_tree(c, &p, &d)?;
        } else {
            let n = copy_file(&p, &d)?;
            (c.tick)(n, 1);
        }
    }
    Ok(())
}

fn modified(p: &Path) -> Option<SystemTime> {
    fs::metadata(p).and_then(|m| m.modified()).ok()
}

pub fn differences(from: &Path, to: &Path, since: SystemTime, out: &mut Vec<PathBuf>) {
    for p in entries(from).unwrap_or_default() {
        let Some(name) = p.file_name() else { continue };
        let d = to.join(name);
        if is_link(&p) {
            if !is_link(&d) {
                out.push(p);
            }
        } else if p.is_dir() {
            if d.is_dir() && !is_link(&d) {
                differences(&p, &d, since, out);
            } else {
                out.push(p);
            }
        } else {
            let same = fs::metadata(&d).ok().zip(fs::metadata(&p).ok()).is_some_and(|(a, b)| a.is_file() && a.len() == b.len());
            if !same || modified(&p).is_some_and(|m| m > since) {
                out.push(p);
            }
        }
    }
}

pub fn copy_verified(c: &Copy) -> Result<(), String> {
    let mut since = SystemTime::now();
    copy_tree(c, c.from_root, c.to_root)?;
    for _ in 0..4 {
        let mut diff = Vec::new();
        differences(c.from_root, c.to_root, since, &mut diff);
        if diff.is_empty() {
            return Ok(());
        }
        since = SystemTime::now();
        for p in diff {
            let Some(rest) = inside(&p, c.from_root) else { continue };
            let d = c.to_root.join(rest);
            if is_link(&p) {
                copy_link(c, &p, &d)?;
            } else if p.is_dir() {
                copy_tree(c, &p, &d)?;
            } else {
                copy_file(&p, &d)?;
            }
        }
    }
    Err("busy: Files kept changing while they were copied. Close what uses the game's folder and try again.".into())
}

pub fn remove_tree(root: &Path) -> Result<(), String> {
    if is_link(root) {
        return remove_link(root);
    }
    if !root.exists() {
        return Ok(());
    }
    for p in entries(root)? {
        if is_link(&p) {
            remove_link(&p)?;
        } else if p.is_dir() {
            remove_tree(&p)?;
        } else {
            writable(&p);
            fs::remove_file(&p).map_err(|e| format!("Cannot remove {}: {}", p.display(), e))?;
        }
    }
    writable(root);
    fs::remove_dir(root).map_err(|e| format!("Cannot remove {}: {}", root.display(), e))
}
