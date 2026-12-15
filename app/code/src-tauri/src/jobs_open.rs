use std::path::{Path, PathBuf};

pub fn folder_of(to: &str) -> Option<PathBuf> {
    let to = to.trim();
    if to.is_empty() {
        return None;
    }
    let path = Path::new(to);
    if path.is_dir() {
        return Some(path.to_path_buf());
    }
    path.parent().filter(|d| !d.as_os_str().is_empty() && d.is_dir()).map(Path::to_path_buf)
}

pub fn open(id: &str) -> Result<(), String> {
    let job = crate::jobs::list().into_iter().find(|j| j.id == id).ok_or("That copy is no longer listed.")?;
    let dir = folder_of(&job.to).ok_or_else(|| format!("{} is not there any more.", job.to))?;
    open::that(&dir).map_err(|e| format!("Could not open {}: {}", dir.display(), e))
}

#[cfg(test)]
mod tests {
    use super::folder_of;

    #[test]
    fn a_folder_opens_itself_a_file_its_folder_and_a_gone_place_nothing() {
        let dir = std::env::temp_dir().join(format!("pzms-jobs-open-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("copy.zip");
        std::fs::write(&file, b"x").unwrap();
        assert_eq!(folder_of(dir.to_str().unwrap()), Some(dir.clone()));
        assert_eq!(folder_of(file.to_str().unwrap()), Some(dir.clone()));
        assert_eq!(folder_of(dir.join("gone").join("deeper").to_str().unwrap()), None);
        assert_eq!(folder_of("  "), None);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
