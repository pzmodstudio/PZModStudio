//! One update cycle for the game and the mods: a new pre-release, the pre-release turning stable,
//! a game update, each followed step by step from what is on disk (Novedades shows it). What the
//! cycle itself keeps (readiness seen, the Doctor's runs, steps the player closed) is
//! `Zomboid/PZModStudio_UpdateCycle.json`.

pub mod after;
pub mod cleanup;
pub mod code_diff;
pub mod commands;
pub mod delta;
pub mod stages;

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

pub const FILE: &str = "PZModStudio_UpdateCycle.json";

/// What the Doctor found when it was brought up to a build.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct DoctorRun {
    pub at: u64,
    /// The archived build before (the one compared against); None when none was kept.
    pub from: Option<String>,
    pub to: String,
    pub code: Option<code_diff::CodeDiff>,
    /// Active mods that ship their own copy of a game file the update changed or removed.
    pub mod_copies: Vec<code_diff::ModCopy>,
    /// Mod id -> calls the installed build does not have.
    pub api: BTreeMap<String, usize>,
    pub api_error: Option<String>,
    /// Known issues of the index (mod id, title) limited to earlier builds: no longer applied.
    pub rules_stopped: Vec<(String, String)>,
    /// Sessions the brain read on the new build (its learning starts there, apart from the old one).
    pub sessions_new: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(default)]
pub struct CycleFile {
    /// Target build ("42.24") -> what was ready the last two times it changed.
    pub readiness: BTreeMap<String, delta::ReadySnap>,
    /// Build ("42.24") -> the Doctor's last run for it.
    pub doctor: BTreeMap<String, DoctorRun>,
    /// Cycle or event key -> what the player marked ("clean", "close", "try", "not_now", "skip:<step>").
    pub marks: BTreeMap<String, Vec<String>>,
    /// Target build ("42.24") -> the protective steps seen done while its pre-release was out.
    pub protected: BTreeMap<String, Vec<String>>,
}

pub fn load(zomboid: &Path) -> CycleFile {
    std::fs::read_to_string(zomboid.join(FILE)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

pub fn save(zomboid: &Path, file: &CycleFile) -> Result<(), String> {
    let text = serde_json::to_string_pretty(file).map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(zomboid.join(FILE), text).map_err(|e| e.to_string())
}

/// "42.24.0-RC2" -> "42.24".
pub fn major_minor(v: &str) -> Option<String> {
    crate::load_order::mod_info::version_dir_int(v).map(crate::catalog::modinfo::format_game_version)
}

pub fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}
