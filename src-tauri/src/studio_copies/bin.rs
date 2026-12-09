//! The Studio's own bin, for a copy the Recycle Bin cannot take: the folder is moved (a rename on
//! the same drive, nothing copied or deleted) into `Zomboid/PZModStudio_Bin`, or a
//! `PZModStudio_Bin` beside it when it is on another drive. It still takes its room until the
//! player deletes it there; "Put back" returns it. The list is `Zomboid/PZModStudio_Bin.json`.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(default)]
pub struct BinEntry {
    pub id: String,
    /// The place's kind when it went (frozen, versions...).
    pub kind: String,
    pub label: String,
    /// Its folder in a bin.
    pub folder: String,
    /// (name inside `folder`, where it was).
    pub parts: Vec<(String, String)>,
    pub at: u64,
}

pub fn bin_root(zomboid: &Path) -> PathBuf {
    zomboid.join("PZModStudio_Bin")
}

fn record(zomboid: &Path) -> PathBuf {
    zomboid.join("PZModStudio_Bin.json")
}

fn read(zomboid: &Path) -> Vec<BinEntry> {
    std::fs::read_to_string(record(zomboid)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn write(zomboid: &Path, list: &[BinEntry]) -> Result<(), String> {
    crate::load_order::ini_parser::atomic_write(record(zomboid), serde_json::to_string_pretty(list).unwrap_or_default()).map_err(|e| e.to_string())
}

/// What is in the bins now (an entry whose folder the player deleted is gone).
pub fn entries(zomboid: &Path) -> Vec<BinEntry> {
    read(zomboid).into_iter().filter(|e| Path::new(&e.folder).is_dir()).collect()
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn plain(label: &str) -> String {
    let s: String = label.chars().map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' { c } else { '_' }).take(40).collect();
    if s.is_empty() { "copy".into() } else { s }
}

/// Moves the parts into one folder of a bin on their drive. Never copies: when no bin is on the
/// same drive the parts stay where they are and the reason comes back.
pub fn move_in(zomboid: &Path, kind: &str, label: &str, parts: &[PathBuf]) -> Result<BinEntry, String> {
    let first = parts.first().ok_or("Nothing to move.")?;
    let id = format!("{}-{}", now(), std::process::id() % 1000);
    let name = format!("{}-{}-{}", kind, plain(label), id);
    let beside = first.parent().map(|p| p.join("PZModStudio_Bin"));
    let mut last_err = String::new();
    for root in [Some(bin_root(zomboid)), beside].into_iter().flatten() {
        let folder = root.join(&name);
        if std::fs::create_dir_all(&folder).is_err() {
            continue;
        }
        let mut moved: Vec<(PathBuf, PathBuf)> = Vec::new();
        let mut failed = None;
        for part in parts {
            let to = folder.join(part.file_name().unwrap_or_default());
            match std::fs::rename(part, &to) {
                Ok(()) => moved.push((part.clone(), to)),
                Err(e) => {
                    failed = Some(e.to_string());
                    break;
                }
            }
        }
        match failed {
            None => {
                let entry = BinEntry {
                    id: id.clone(),
                    kind: kind.into(),
                    label: label.into(),
                    folder: folder.to_string_lossy().to_string(),
                    parts: moved.iter().map(|(from, to)| (to.file_name().unwrap_or_default().to_string_lossy().to_string(), from.to_string_lossy().to_string())).collect(),
                    at: now(),
                };
                let mut list = read(zomboid);
                list.push(entry.clone());
                write(zomboid, &list)?;
                return Ok(entry);
            }
            Some(e) => {
                for (from, to) in moved.iter().rev() {
                    let _ = std::fs::rename(to, from);
                }
                let _ = std::fs::remove_dir(&folder);
                last_err = e;
            }
        }
    }
    Err(format!("other_drive: It could not be moved to the Studio's bin without copying it ({}). Nothing was moved.", last_err))
}

/// Returns an entry to where it was. Refused when something is there now.
pub fn put_back(zomboid: &Path, id: &str) -> Result<BinEntry, String> {
    let mut list = read(zomboid);
    let at = list.iter().position(|e| e.id == id).ok_or("not_found: That is not in the Studio's bin.")?;
    let entry = list[at].clone();
    if let Some((_, taken)) = entry.parts.iter().find(|(_, original)| Path::new(original).exists()) {
        return Err(format!("taken: {} exists again: move or rename it first.", taken));
    }
    for (name, original) in &entry.parts {
        if let Some(dir) = Path::new(original).parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        std::fs::rename(Path::new(&entry.folder).join(name), original).map_err(|e| format!("Could not put {} back: {}", original, e))?;
    }
    let _ = std::fs::remove_dir(&entry.folder);
    list.remove(at);
    write(zomboid, &list)?;
    Ok(entry)
}
