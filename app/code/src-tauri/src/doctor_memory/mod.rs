pub mod away;
pub mod checks;
pub mod commands;
pub mod diary;
pub mod feedback;
pub mod followup;
pub mod lessons;
pub mod mcp;
#[cfg(test)]
mod tests;

use serde::{de::DeserializeOwned, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

pub const FEEDBACK: &str = "PZModStudio_BrainFeedback.jsonl";
pub const ASKED: &str = "PZModStudio_BrainAsked.json";
pub const CHECKS: &str = "PZModStudio_DidItWork.json";
pub const LESSONS: &str = "PZModStudio_DiaryLessons.json";
pub const JOURNAL: &str = "PZModStudio_DiaryJournal.jsonl";
pub const EDITS: &str = "PZModStudio_DiaryEdits.json";
pub const LAST_OPEN: &str = "PZModStudio_LastOpen.json";

pub fn file(zomboid: &Path, name: &str) -> PathBuf {
    crate::studio_home::zfile(zomboid, name)
}

pub fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

pub fn read_json<T: DeserializeOwned + Default>(path: &Path) -> T {
    std::fs::read_to_string(path).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn parent_dir(path: &Path) -> Result<(), String> {
    match path.parent() {
        Some(p) => std::fs::create_dir_all(p).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

pub fn write_json<T: Serialize + DeserializeOwned>(path: &Path, value: &T) -> Result<(), String> {
    parent_dir(path)?;
    crate::load_order::ini_parser::guard_overwrite::<T>(path)?;
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(path, text).map_err(|e| e.to_string())
}

pub fn read_lines<T: DeserializeOwned>(path: &Path) -> Vec<T> {
    std::fs::read_to_string(path).map(|t| t.lines().filter_map(|l| serde_json::from_str(l.trim()).ok()).collect()).unwrap_or_default()
}

pub fn append_lines<T: Serialize>(path: &Path, items: &[T]) -> Result<(), String> {
    if items.is_empty() {
        return Ok(());
    }
    parent_dir(path)?;
    let mut text = String::new();
    for item in items {
        text.push_str(&serde_json::to_string(item).map_err(|e| e.to_string())?);
        text.push('\n');
    }
    let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path).map_err(|e| e.to_string())?;
    f.write_all(text.as_bytes()).map_err(|e| e.to_string())
}

pub fn zomboid_of(paths: &crate::vfs::StudioPaths) -> Result<PathBuf, String> {
    crate::load_order::mod_info::get_existing_user_zomboid_dirs(&paths.user_zomboid_dir)
        .into_iter()
        .next()
        .ok_or_else(|| "The Zomboid folder was not found.".to_string())
}
