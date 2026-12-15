//! What an update leaves behind that may go once it is no longer needed, each with the space it
//! frees: frozen builds older than the stable played now, the pre-release's data folder once no
//! pre-release is out, and kept mod versions nobody uses. Only listed here; removing asks first.

use crate::snapshots::KeptVersion;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct CleanupItem {
    /// "frozen", "data_folder", "kept".
    pub kind: String,
    /// What names it for removal: the frozen folder, the data folder, the kept version's path.
    pub id: String,
    pub label: String,
    pub bytes: u64,
    /// data_folder: saves in it (they go with it).
    pub saves: u32,
    /// kept: a version from the store shares files with others; the space is at most this.
    pub shared: bool,
}

/// Kept versions that may go: not the one installed, not in use, not kept by hand, and not the
/// newest earlier version of its mod (the one to go back to stays).
pub fn kept_to_offer(all: &[KeptVersion]) -> Vec<&KeptVersion> {
    let mut by_mod: BTreeMap<&str, Vec<&KeptVersion>> = BTreeMap::new();
    for v in all.iter().filter(|v| !v.current && !v.in_use && v.kind != "kept") {
        by_mod.entry(v.mod_id.as_str()).or_default().push(v);
    }
    let mut out = Vec::new();
    for (_, mut list) in by_mod {
        list.sort_by(|a, b| b.kept_at.cmp(&a.kept_at));
        out.extend(list.into_iter().skip(1));
    }
    out
}

/// Saves in a data folder (`Saves/<mode>/<world>`).
pub fn saves_in(dir: &Path) -> u32 {
    let Ok(modes) = std::fs::read_dir(dir.join("Saves")) else { return 0 };
    modes.flatten().filter(|m| m.path().is_dir()).map(|m| std::fs::read_dir(m.path()).map(|w| w.flatten().filter(|e| e.path().is_dir()).count() as u32).unwrap_or(0)).sum()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(id: &str, at: &str, kind: &str, current: bool, in_use: bool) -> KeptVersion {
        KeptVersion { mod_id: id.into(), mod_name: id.into(), folder: id.into(), kept_at: at.into(), version: None, workshop_id: None, source_dir: String::new(), path: format!("{}::{}", id, at), bytes: 10, kind: kind.into(), current, in_use, published: None }
    }

    #[test]
    fn the_version_to_go_back_to_and_hand_kept_ones_stay() {
        let all = vec![
            v("A", "2026-12-01 10:00", "auto", true, false),
            v("A", "2026-11-20 10:00", "auto", false, false),
            v("A", "2026-11-01 10:00", "auto", false, false),
            v("A", "2026-10-01 10:00", "kept", false, false),
            v("B", "2026-11-01 10:00", "auto", false, true),
            v("C", "2026-11-02 10:00", "copy", false, false),
        ];
        let offered: Vec<&str> = kept_to_offer(&all).iter().map(|k| k.path.as_str()).collect();
        assert_eq!(offered, ["A::2026-11-01 10:00"]);
    }

    #[test]
    fn saves_are_counted_per_world() {
        let t = std::env::temp_dir().join(format!("pzms_cleanup_{}", std::process::id()));
        for w in ["Sandbox/One", "Sandbox/Two", "Apocalypse/Three"] {
            std::fs::create_dir_all(t.join("Saves").join(w)).unwrap();
        }
        assert_eq!(saves_in(&t), 3);
        let _ = std::fs::remove_dir_all(&t);
    }
}
