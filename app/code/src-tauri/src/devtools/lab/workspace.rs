use super::*;

fn checked_info(root: &Path, id: &str) -> Result<String, String> {
    let f = root.join("42/mod.info");
    if !regular(root)
        || !regular(&root.join("42"))
        || !regular(&f)
        || f.metadata().map_err(|_| "path")?.len() > 65536
    {
        return Err("path".into());
    }
    let info = fs::read_to_string(f).map_err(|_| "path")?;
    let ids: Vec<_> = info
        .lines()
        .filter_map(|l| l.trim().strip_prefix("id="))
        .map(str::trim)
        .collect();
    if ids != [id] {
        return Err("path".into());
    }
    Ok(info)
}

fn inventory(root: &Path) -> Result<Vec<(PathBuf, PathBuf)>, String> {
    let mut entries = Vec::new();
    let mut bytes = 0u64;
    for (i, entry) in walkdir::WalkDir::new(root)
        .max_open(8)
        .follow_links(false)
        .into_iter()
        .enumerate()
    {
        if i >= 10000 {
            return Err("size".into());
        }
        let entry = entry.map_err(|_| "path")?;
        let file = entry.path();
        if !regular(file) || entry.depth() > 24 {
            return Err("path".into());
        }
        if file.is_dir() {
            continue;
        }
        let extension = file
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if matches!(
            extension.as_str(),
            "jar" | "exe" | "dll" | "so" | "class" | "dylib" | "bat" | "cmd" | "ps1" | "sh" | "com"
        ) {
            return Err("path".into());
        }
        let rel = file.strip_prefix(root).map_err(|_| "path")?;
        if !rel.starts_with("42") && !rel.starts_with("common") {
            continue;
        }
        bytes = bytes.saturating_add(file.metadata().map_err(|_| "io")?.len());
        if bytes > 256 * 1024 * 1024 || entries.len() >= 4096 {
            return Err("size".into());
        }
        entries.push((file.to_owned(), rel.to_owned()));
    }
    Ok(entries)
}

impl Lab {
    pub(super) fn cache(&self, deps: &[String]) -> Result<PathBuf, String> {
        if deps.len() > 12 {
            return Err("dependency".into());
        }
        let cache = if deps.is_empty() {
            self.dir.join("Zomboid")
        } else {
            let hash = format!("{:x}", Sha256::digest(serde_json::to_vec(deps).unwrap()));
            self.dir.join(format!("Zomboid-{}", &hash[..20]))
        };
        if cache.symlink_metadata().is_ok() && !regular(&cache) {
            return Err("path".into());
        }
        Ok(cache)
    }
    pub(super) fn dependencies(
        &self,
        z: &Path,
        deps: &[String],
        mods: &Path,
    ) -> Result<(), String> {
        let mut seen = std::collections::HashSet::from([self.id.to_ascii_lowercase()]);
        for id in deps {
            if !seen.insert(id.to_ascii_lowercase()) {
                return Err("dependency".into());
            }
            let source = Self::at(z, id)?.root;
            checked_info(&source, id)?;
            let entries = inventory(&source)?;
            let target = mods.join(id);
            if target.exists() && !regular(&target) {
                return Err("path".into());
            }
            if target.exists() {
                let prior = inventory(&target)?;
                if entries.len() == prior.len()
                    && entries.iter().all(|(from, rel)| {
                        let to = target.join(rel);
                        regular(&to)
                            && fs::read(from)
                                .is_ok_and(|data| fs::read(to).is_ok_and(|x| x == data))
                    })
                {
                    continue;
                }
            }
            let old = self.dir.join(format!(
                "dependency-{:016x}",
                getrandom::u64().map_err(|_| "io")?
            ));
            if target.exists() {
                fs::rename(&target, &old).map_err(|_| "io")?;
            }
            let result = project::stage(&target, |tmp| {
                for (from, rel) in entries {
                    let dest = tmp.join(rel);
                    fs::create_dir_all(dest.parent().ok_or("path")?).map_err(|_| "io")?;
                    fs::copy(from, dest).map_err(|_| "io")?;
                }
                Ok(())
            });
            if result.is_err() && old.exists() {
                let _ = fs::rename(old, &target);
            }
            result?;
        }
        Ok(())
    }
    pub(super) fn import_local(&mut self) -> Result<(), String> {
        checked_info(&self.root, &self.id)?;
        let mut paths = Vec::new();
        for (_, rel) in inventory(&self.root)? {
            let path = rel.to_str().ok_or("path")?.replace('\\', "/");
            if project::allowed(&path) {
                paths.push(path)
            } else if (path.starts_with("42/media/") || path.starts_with("common/media/"))
                && !path.ends_with("/README.txt")
            {
                return Err("path".into());
            }
        }
        paths.sort();
        let files = lab_files::read(&self.root, &paths)?;
        fs::create_dir_all(&self.dir).map_err(|_| "io")?;
        let work = self.dir.join("working");
        project::stage(&work, |dir| {
            fs::create_dir_all(dir.join("42")).map_err(|_| "io")?;
            fs::copy(self.root.join("42/mod.info"), dir.join("42/mod.info")).map_err(|_| "io")?;
            for f in &files {
                let path = dir.join(&f.path);
                fs::create_dir_all(path.parent().ok_or("path")?).map_err(|_| "io")?;
                write(&path, &f.content)?;
            }
            Ok(())
        })?;
        self.root = work;
        self.save(
            "project.json",
            json!({"paths":paths,"info":self.info()?,"sandbox":true,"backup":null}),
        )
    }
    pub(super) fn persist(&self, paths: Vec<String>, backup: Option<&str>) -> Result<(), String> {
        let mut reg = self.data("project.json");
        if reg["info"] != self.info()? {
            return Err("changed".into());
        }
        reg["paths"] = json!(paths);
        reg["backup"] = json!(backup);
        self.save("project.json", reg)
    }
}
