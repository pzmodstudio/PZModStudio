use super::*;
use crate::catalog::CatalogMod;
use crate::platform::is_reparse_meta;
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, fs};

mod literals;
#[cfg(test)]
mod tests;

const MAX_FILES: usize = 100_000;
const MAX_TOTAL: u64 = 256 * 1024 * 1024;
const MAX_CLASS: u64 = 4 * 1024 * 1024;
const MAX_EVIDENCE: usize = 256;

#[derive(Debug, Serialize, Clone)]
pub(crate) struct Evidence {
    rule: String,
    capability: String,
    risk: Risk,
    file: String,
    line: Option<u32>,
}

#[derive(Debug, Default, Clone)]
pub(crate) struct Scan {
    pub complete: bool,
    pub truncated: bool,
    pub files: usize,
    pub hash: String,
    pub capabilities: BTreeSet<String>,
    pub hosts: BTreeSet<String>,
    pub evidence: Vec<Evidence>,
    bytes: u64,
    expanded: u64,
}

pub(crate) fn engine(game: Option<u32>) -> String {
    format!("{ENGINE}-guardian-1-{}", game.unwrap_or_default())
}

impl Scan {
    fn record(&mut self, rule: &str, risk: Risk, file: &str, line: Option<u32>) {
        if !matches!(rule, "java_code" | "java_unreadable" | "suspect_name") {
            self.capabilities.insert(rule.into());
        }
        if self.evidence.len() >= MAX_EVIDENCE {
            self.truncated = true;
            if let Some(i) = self.evidence.iter().position(|e| e.risk < risk) {
                self.evidence.swap_remove(i);
            } else {
                return;
            }
        }
        self.evidence.push(Evidence {
            rule: rule.into(),
            capability: rule.into(),
            file: file.into(),
            line,
            risk,
        })
    }
    fn findings(&mut self, findings: Vec<Finding>, library: bool) {
        for f in findings {
            self.record(
                &f.rule,
                if library { Risk::Info } else { f.risk },
                &f.file,
                f.line,
            )
        }
    }
    fn class(&mut self, rel: &str, bytes: &[u8], library: bool) -> bool {
        let Some(strings) = class_strings(bytes) else {
            return false;
        };
        for s in &strings {
            literals::url(s, &mut self.hosts);
        }
        self.findings(scan_class(rel, &strings), library);
        true
    }
    fn jar(&mut self, id: &str, rel: &str, bytes: &[u8]) -> bool {
        let Ok(mut archive) = zip::ZipArchive::new(std::io::Cursor::new(bytes)) else {
            return false;
        };
        if archive.len() > 32_768 {
            return false;
        }
        let mut covered = true;
        for i in 0..archive.len() {
            let Ok(entry) = archive.by_index(i) else {
                covered = false;
                continue;
            };
            let name = entry.name();
            let Some((_, ext)) = name.rsplit_once('.') else {
                continue;
            };
            let ext = ext.to_ascii_lowercase();
            if ext == "jar" || BINARY_EXT.contains(&ext.as_str()) {
                covered = false;
                if ext != "jar" {
                    self.record("executable", Risk::High, rel, None)
                }
                continue;
            }
            if ext != "class" {
                continue;
            }
            let size = entry.size();
            if size > MAX_CLASS
                || entry.enclosed_name().is_none()
                || name.len() > 512
                || name.contains(['?', '#', '@', ':'])
                || name.chars().any(char::is_control)
            {
                covered = false;
                continue;
            }
            self.expanded = self.expanded.saturating_add(size);
            if self.expanded > MAX_TOTAL {
                return false;
            }
            let label = format!("{rel}!{name}");
            let library = library_prefix(name).is_some() || known_framework_class(id, name);
            let mut data = Vec::new();
            if entry.take(size + 1).read_to_end(&mut data).is_err()
                || data.len() as u64 != size
                || !self.class(&label, &data, library)
            {
                covered = false
            }
        }
        covered
    }
    fn examine(&mut self, id: &str, rel: &str, ext: &str, bytes: &[u8]) {
        if ext != "lua" && name_has_token(rel.rsplit('/').next().unwrap_or_default()).is_some() {
            self.record("suspect_name", Risk::Medium, rel, None);
        }
        match ext {
            "lua" => {
                let text = String::from_utf8_lossy(bytes);
                if text.lines().any(|l| l.len() > 65536)
                    || text.matches('(').take(8193).count() > 8192
                {
                    self.complete = false;
                    return;
                }
                let plain = literals::lua(&text, &mut self.hosts);
                self.findings(scan_lua(rel, &plain), false);
            }
            "jar" | "class" => {
                let ok = if ext == "jar" {
                    self.jar(id, rel, bytes)
                } else {
                    self.class(rel, bytes, false)
                };
                if ok {
                    self.record("java_code", Risk::Info, rel, None)
                } else {
                    self.record("java_unreadable", Risk::Low, rel, None);
                    self.complete = false
                }
            }
            e if BINARY_EXT.contains(&e) => {
                let name = rel.rsplit('/').next().unwrap_or_default();
                if KNOWN_NATIVE
                    .iter()
                    .any(|(n, _)| name.eq_ignore_ascii_case(n))
                {
                    self.record("known_native", Risk::Info, rel, None)
                } else {
                    self.record("executable", Risk::High, rel, None)
                }
            }
            e if SCRIPT_EXT.contains(&e) => self.record("script", Risk::Medium, rel, None),
            _ => (),
        }
    }
    fn read(&mut self, path: &Path, ext: &str) -> Option<Vec<u8>> {
        let meta = path.symlink_metadata().ok()?;
        let limit = match ext {
            "jar" => MAX_JAR_BYTES,
            "class" => MAX_CLASS,
            "lua" | "info" => MAX_TEXT_BYTES,
            _ => MAX_JAR_BYTES,
        };
        if is_reparse_meta(&meta)
            || !meta.is_file()
            || meta.len() > limit
            || meta.len() > MAX_TOTAL.saturating_sub(self.bytes)
        {
            return None;
        }
        self.bytes += meta.len();
        let mut buf = Vec::new();
        fs::File::open(path)
            .ok()?
            .take(meta.len() + 1)
            .read_to_end(&mut buf)
            .ok()?;
        let after = path.symlink_metadata().ok()?;
        if is_reparse_meta(&after)
            || buf.len() as u64 != meta.len()
            || meta.len() != after.len()
            || after.modified().ok() != meta.modified().ok()
        {
            return None;
        }
        Some(buf)
    }
}

pub(crate) fn inspect(m: &CatalogMod, game: Option<u32>) -> Scan {
    let root = Path::new(&m.root_dir);
    let mut scan = Scan::default();
    if !root.is_absolute()
        || root
            .symlink_metadata()
            .map_or(true, |meta| !meta.is_dir() || is_reparse_meta(&meta))
    {
        return scan;
    }
    let lua_dirs: Vec<_> = crate::load_order::mod_info::media_layers_for_build(root, game)
        .into_iter()
        .filter_map(|d| {
            d.join("media/lua").strip_prefix(root).ok().map(|p| {
                format!(
                    "{}/",
                    p.to_string_lossy().replace('\\', "/").to_ascii_lowercase()
                )
            })
        })
        .collect();
    let mut candidates = BTreeMap::new();
    scan.complete = true;
    let mut blocked = false;
    let walk = walkdir::WalkDir::new(root)
        .follow_root_links(false)
        .into_iter()
        .filter_entry(|e| {
            if e.file_type().is_dir() && e.metadata().map_or(true, |m| is_reparse_meta(&m)) {
                blocked = true;
                return false;
            }
            scanned_entry(e, false)
        });
    for (i, e) in walk.enumerate() {
        if i >= MAX_FILES {
            scan.complete = false;
            break;
        }
        let Ok(e) = e else {
            scan.complete = false;
            continue;
        };
        if e.path_is_symlink() {
            scan.complete = false;
            continue;
        }
        if e.file_type().is_dir() {
            continue;
        }
        let path = e.path();
        let ext = path
            .extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_ascii_lowercase();
        if !CODE_EXT.contains(&ext.as_str()) && !e.file_name().eq_ignore_ascii_case("mod.info") {
            continue;
        }
        let Ok(rel) = path.strip_prefix(root) else {
            scan.complete = false;
            continue;
        };
        let Some(rel) = rel.to_str() else {
            scan.complete = false;
            continue;
        };
        if rel.len() > 1024
            || rel.chars().any(char::is_control)
            || rel.contains(['?', '#', '@', ':'])
            || !e.file_type().is_file()
        {
            scan.complete = false;
            continue;
        }
        let rel = rel.replace('\\', "/");
        if ext == "lua" {
            let lower = rel.to_ascii_lowercase();
            if !format!("/{lower}").contains("/media/lua/")
                || (!lua_dirs.is_empty() && !lua_dirs.iter().any(|d| lower.starts_with(d)))
            {
                continue;
            }
        }
        if candidates.insert(rel, (path.to_owned(), ext)).is_some() {
            scan.complete = false
        }
    }
    let mut h = Sha256::new();
    let mut has_info = false;
    for (rel, (path, ext)) in candidates {
        let Some(data) = scan.read(&path, &ext) else {
            scan.complete = false;
            if matches!(ext.as_str(), "jar" | "class") {
                scan.record("java_unreadable", Risk::Low, &rel, None)
            }
            continue;
        };
        has_info |= ext == "info";
        h.update((rel.len() as u64).to_be_bytes());
        h.update(rel.as_bytes());
        h.update((data.len() as u64).to_be_bytes());
        h.update(&data);
        scan.files += 1;
        scan.examine(&m.id, &rel, &ext, &data);
    }
    if scan.hosts.len() > 64 {
        scan.truncated = true;
        scan.hosts.pop_last();
    }
    scan.complete &= has_info && !blocked;
    scan.hash = format!("{:x}", h.finalize());
    scan.evidence.sort_by(|a, b| {
        b.risk
            .cmp(&a.risk)
            .then(a.file.cmp(&b.file))
            .then(a.line.cmp(&b.line))
    });
    scan
}
