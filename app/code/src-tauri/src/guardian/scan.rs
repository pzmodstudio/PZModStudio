use super::*;
use crate::catalog::CatalogMod;
use std::path::Component;

#[derive(Default)]
pub(super) struct Inventory {
    pub(super) files: BTreeMap<(String, String, String), Item>,
    bytes: u64,
}

fn relative(base: &Path, s: &str) -> Option<PathBuf> {
    let mut rel = base.to_owned();
    let name = s.replace('\\', "/");
    if name.contains(':') {
        return None;
    }
    for part in Path::new(&name).components() {
        match part {
            Component::Normal(n) => rel.push(n),
            Component::CurDir => (),
            Component::ParentDir if rel.pop() => (),
            _ => return None,
        }
    }
    (!rel.as_os_str().is_empty()).then_some(rel)
}

fn inspect(root: &Path, rel: &Path) -> Result<Option<fs::Metadata>, ()> {
    let mut p = root.to_owned();
    let mut last = None;
    for component in rel.components() {
        let Component::Normal(s) = component else {
            return Err(());
        };
        p.push(s);
        match p.symlink_metadata() {
            Ok(m) if !is_reparse_meta(&m) => last = Some(m),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            _ => return Err(()),
        }
    }
    Ok(last)
}

fn hash_file(root: &Path, rel: &Path, bytes: &mut u64) -> Option<String> {
    let meta = inspect(root, rel).ok()??;
    if !meta.is_file() || meta.len() > 512 * 1024 * 1024 {
        return None;
    }
    *bytes = bytes.saturating_add(meta.len());
    if *bytes > 2_147_483_648 {
        return None;
    }
    let mut reader = fs::File::open(root.join(rel)).ok()?.take(meta.len() + 1);
    let mut h = Sha256::new();
    let mut buf = [0; 65536];
    let mut count = 0;
    loop {
        let n = reader.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
        count += n as u64;
    }
    let after = inspect(root, rel).ok()??;
    (count == meta.len() && count == after.len() && meta.modified().ok() == after.modified().ok())
        .then(|| format!("{:x}", h.finalize()))
}

struct Owner<'a> {
    id: &'a str,
    name: &'a str,
    chain: &'a [String],
    root: &'a Path,
}

impl Inventory {
    fn add(&mut self, owner: &Owner<'_>, file: &str, kind: &str, hash: Option<String>) {
        let id = owner.id.to_string();
        let item = Item {
            id: id.clone(),
            name: owner.name.into(),
            file: file.into(),
            kind: kind.into(),
            chain: owner.chain.into(),
            hash,
        };
        self.files.insert((id, kind.into(), file.into()), item);
    }
    fn file(&mut self, o: &Owner<'_>, rel: &Path, kind: &str) {
        let file = rel.to_string_lossy().replace('\\', "/");
        if self
            .files
            .contains_key(&(o.id.into(), kind.into(), file.clone()))
        {
            return;
        }
        let hash = hash_file(o.root, rel, &mut self.bytes);
        self.add(o, &file, kind, hash);
    }
    pub(super) fn missing(&mut self, id: String, chain: Vec<String>) {
        self.add(
            &Owner {
                id: &id,
                name: &id,
                chain: &chain,
                root: Path::new(""),
            },
            "mod.info",
            "missing",
            None,
        );
    }
    pub(super) fn install(&mut self, root: &Path) {
        let o = Owner {
            id: "@game",
            name: "Project Zomboid",
            chain: &[],
            root,
        };
        let config = "ProjectZomboid64.json";
        if !root.is_absolute() || !root.is_dir() {
            self.add(&o, config, "loader", None);
            return;
        }
        let rel = Path::new(config);
        if cfg!(windows) || !matches!(inspect(root, rel), Ok(None)) {
            let flags = (|| {
                let doc: Value =
                    serde_json::from_slice(&bounded(&root.join(config), 1024 * 1024)?).ok()?;
                let mut found = Vec::new();
                for arg in doc.get("vmArgs")?.as_array()? {
                    let text = arg.as_str()?.trim();
                    if ["-agentlib:", "-javaagent:", "-agentpath:", "-Xrun"]
                        .iter()
                        .any(|prefix| text.starts_with(prefix))
                    {
                        found.push(text);
                    }
                }
                Some(digest(serde_json::to_vec(&found).ok()?))
            })();
            self.add(&o, config, "loader", flags);
        }
        for file in [
            "ZombieBuddy.jar",
            "zbNative.dll",
            "libzbNative.so",
            "libzbNative.dylib",
        ] {
            let rel = Path::new(file);
            if !matches!(inspect(root, rel), Ok(None)) {
                self.file(&o, rel, "loader")
            }
        }
    }
    pub(super) fn active(&mut self, m: &CatalogMod, chain: &[String]) {
        let root = Path::new(&m.root_dir);
        let o = Owner {
            id: &m.id,
            name: &m.name,
            chain,
            root,
        };
        let Some(info) = m
            .mod_info_path
            .as_deref()
            .and_then(|s| Path::new(s).strip_prefix(root).ok())
        else {
            self.add(&o, "mod.info", "missing", None);
            return;
        };
        let layer = info.parent().unwrap_or(Path::new(""));
        let text = inspect(root, info)
            .ok()
            .flatten()
            .and_then(|_| bounded(&root.join(info), 2 * 1024 * 1024))
            .map(|b| String::from_utf8_lossy(&b).into_owned());
        if let Some(text) = text {
            for line in text.lines() {
                let Some((key, raw)) = line.trim_start_matches('\u{feff}').split_once('=') else {
                    continue;
                };
                if !key.trim().eq_ignore_ascii_case("javaJarFile") {
                    continue;
                }
                for value in raw
                    .split([',', ';'])
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    if self.files.len() >= 4096 {
                        self.add(&o, "mod.info", "missing", None);
                        return;
                    }
                    let Some(rel) = relative(layer, value).filter(|p| {
                        p.extension()
                            .is_some_and(|ext| ext.eq_ignore_ascii_case("jar"))
                    }) else {
                        self.add(&o, "mod.info", "jar", None);
                        continue;
                    };
                    let mut target = rel;
                    if matches!(inspect(root, &target), Ok(None)) {
                        let mut versions = m.version_folders.clone();
                        versions.sort_by(|a, b| b.cmp(a));
                        for d in versions.iter().map(String::as_str).chain(["common", ""]) {
                            let Some(candidate) = relative(Path::new(d), value) else {
                                continue;
                            };
                            if !matches!(inspect(root, &candidate), Ok(None)) {
                                target = candidate;
                                break;
                            }
                        }
                    }
                    self.file(&o, &target, "jar");
                }
            }
        } else {
            self.add(&o, "mod.info", "missing", None)
        }
        let mut dirs = BTreeSet::from([PathBuf::new(), layer.to_owned()]);
        if m.has_common {
            dirs.insert(PathBuf::from("common"));
        }
        for dir in dirs {
            self.scan(&o, &dir, false);
            self.scan(&o, &dir.join("media/java"), true);
        }
    }
    fn scan(&mut self, o: &Owner<'_>, rel: &Path, recurse: bool) {
        let unknown = |s: &mut Self| {
            s.add(
                o,
                &rel.to_string_lossy().replace('\\', "/"),
                "missing",
                None,
            )
        };
        if !rel.as_os_str().is_empty() {
            match inspect(o.root, rel) {
                Ok(None) => return,
                Ok(Some(m)) if m.is_dir() => (),
                _ => {
                    unknown(self);
                    return;
                }
            }
        }
        let Ok(entries) = fs::read_dir(o.root.join(rel)) else {
            unknown(self);
            return;
        };
        for (i, entry) in entries.enumerate() {
            if i >= 8192 || self.files.len() >= 4096 {
                unknown(self);
                return;
            }
            let Ok(entry) = entry else {
                unknown(self);
                continue;
            };
            let file = rel.join(entry.file_name());
            if recurse {
                let Ok(ty) = entry.file_type() else {
                    unknown(self);
                    continue;
                };
                if ty.is_dir() {
                    if file.components().count() >= 16 {
                        unknown(self)
                    } else {
                        self.scan(o, &file, true)
                    }
                    continue;
                }
                if ty.is_symlink() {
                    unknown(self);
                    continue;
                }
            }
            let ext = file
                .extension()
                .unwrap_or_default()
                .to_string_lossy()
                .to_ascii_lowercase();
            match ext.as_str() {
                "jar" => self.file(o, &file, "jar"),
                "dll" | "so" | "dylib" | "exe" | "com" | "scr" | "msi" => {
                    self.file(o, &file, "native")
                }
                _ => (),
            }
        }
    }
}
