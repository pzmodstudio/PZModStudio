use super::{project, ProjectFile};
use crate::platform::is_reparse_meta;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, Write};
use std::path::{Path, PathBuf};

type Lab<T> = Result<T, String>;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Backup {
    nonce: u64,
    root: PathBuf,
    before: Vec<ProjectFile>,
    after: Vec<ProjectFile>,
}

fn folder(path: &Path) -> Lab<PathBuf> {
    let meta = path.symlink_metadata().map_err(|_| "path")?;
    if !meta.is_dir() || is_reparse_meta(&meta) {
        return Err("path".into());
    }
    path.canonicalize().map_err(|_| "path".into())
}

fn file_path(root: &Path, relative: &str) -> Lab<PathBuf> {
    let mut path = root.to_path_buf();
    for part in relative.split('/') {
        path.push(part);
        if crate::platform::is_reparse_point_or_unreadable(&path) {
            return Err("path".into());
        }
    }
    if !path.is_file() || path.canonicalize().map_err(|_| "path")? != path {
        return Err("path".into());
    }
    Ok(path)
}

#[cfg(windows)]
fn single_link(file: &File) -> bool {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
    };
    let mut info: BY_HANDLE_FILE_INFORMATION = unsafe { std::mem::zeroed() };
    let ok = unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut info) };
    ok != 0 && info.nNumberOfLinks == 1
}

#[cfg(unix)]
fn single_link(file: &File) -> bool {
    use std::os::unix::fs::MetadataExt;
    file.metadata().is_ok_and(|m| m.nlink() == 1)
}

fn open(path: &Path, write: bool) -> Lab<File> {
    access(path, write, false, false)
}

fn access(path: &Path, write: bool, create: bool, delete: bool) -> Lab<File> {
    let mut options = OpenOptions::new();
    options.read(true).write(write).create_new(create);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        use windows_sys::Win32::Foundation::{GENERIC_READ, GENERIC_WRITE};
        use windows_sys::Win32::Storage::FileSystem::{DELETE, FILE_FLAG_OPEN_REPARSE_POINT};
        if delete {
            options.access_mode(GENERIC_READ | GENERIC_WRITE | DELETE);
        }
        options
            .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT)
            .share_mode(if write { 0 } else { 1 });
    }
    #[cfg(not(windows))]
    let _ = delete;
    #[cfg(target_os = "linux")]
    {
        use std::os::unix::fs::OpenOptionsExt;
        const O_NOFOLLOW: i32 = 0o400000;
        options.custom_flags(O_NOFOLLOW);
    }
    let file = options.open(path).map_err(|e| match e.kind() {
        std::io::ErrorKind::AlreadyExists => "changed",
        _ => "busy",
    })?;
    let meta = file.metadata().map_err(|_| "io")?;
    if !meta.is_file() || is_reparse_meta(&meta) || !single_link(&file) {
        return Err("path".into());
    }
    #[cfg(unix)]
    if write {
        file.try_lock().map_err(|_| "busy")?;
    }
    Ok(file)
}

fn text(file: &mut File, limit: u64) -> Lab<String> {
    let mut s = String::new();
    file.rewind().map_err(|_| "io")?;
    file.take(limit + 1)
        .read_to_string(&mut s)
        .map_err(|_| "content")?;
    if s.len() as u64 > limit || s.contains('\0') {
        return Err("content".into());
    }
    Ok(s)
}

fn paths_ok(paths: &[String]) -> Lab<()> {
    if !(1..=16).contains(&paths.len()) {
        return Err("count".into());
    }
    if paths.iter().any(|p| p.len() > 240) {
        return Err("path".into());
    }
    let probes: Vec<_> = paths
        .iter()
        .map(|path| ProjectFile {
            path: path.clone(),
            content: String::new(),
        })
        .collect();
    for verdict in project::check(&probes)? {
        if verdict != "content" {
            return Err(verdict);
        }
    }
    Ok(())
}

fn bounded(files: &[ProjectFile]) -> Lab<()> {
    let mut total = 0;
    for file in files {
        let n = file.content.encode_utf16().take(16001).count();
        total += n;
        if n > 16000 || total > 64000 || file.content.contains('\0') {
            return Err("content".into());
        }
    }
    Ok(())
}

pub(super) fn read(root: &Path, paths: &[String]) -> Lab<Vec<ProjectFile>> {
    paths_ok(paths)?;
    let base = folder(root)?;
    let mut files = Vec::new();
    for path in paths {
        let mut file = open(&file_path(&base, path)?, false)?;
        files.push(ProjectFile {
            path: path.clone(),
            content: text(&mut file, 64000)?,
        });
    }
    bounded(&files)?;
    Ok(files)
}

fn checked(before: &[ProjectFile], after: &[ProjectFile]) -> Lab<()> {
    for files in [before, after] {
        paths_ok(&paths(files))?;
        bounded(files)?;
    }
    if before.iter().any(|a| {
        after
            .iter()
            .any(|b| a.path != b.path && a.path.eq_ignore_ascii_case(&b.path))
    }) {
        return Err("path".into());
    }
    if before.len() == after.len()
        && before
            .iter()
            .all(|a| at(after, a).is_some_and(|b| a.content == b.content))
    {
        return Err("changed".into());
    }
    for err in project::check(after)? {
        if !err.is_empty() {
            return Err(if err == "content" {
                err
            } else {
                "invalid".into()
            });
        }
    }
    Ok(())
}

fn paths(files: &[ProjectFile]) -> Vec<String> {
    files.iter().map(|f| f.path.clone()).collect()
}

fn at<'a>(files: &'a [ProjectFile], item: &ProjectFile) -> Option<&'a ProjectFile> {
    files.iter().find(|f| f.path == item.path)
}

fn files_for_change(root: &Path, from: &[ProjectFile], to: &[ProjectFile]) -> Lab<Vec<File>> {
    let mut handles = Vec::new();
    for item in from {
        let mut file = access(
            &file_path(root, &item.path)?,
            true,
            false,
            at(to, item).is_none(),
        )?;
        if text(&mut file, 64000)? != item.content {
            return Err("changed".into());
        }
        handles.push(file);
    }
    Ok(handles)
}

fn write_text(file: &mut File, data: &str) -> Lab<()> {
    file.rewind()
        .and_then(|_| file.write_all(data.as_bytes()))
        .and_then(|_| file.set_len(data.len() as u64))
        .and_then(|_| file.sync_all())
        .map_err(|_| "io".into())
}

fn still_ours(root: &Path, handle: &File, expected: &ProjectFile) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        let Ok(path) = file_path(root, &expected.path) else {
            return false;
        };
        let Ok(disk) = path.symlink_metadata() else {
            return false;
        };
        let Ok(current) = handle.metadata() else {
            return false;
        };
        if current.dev() != disk.dev() || current.ino() != disk.ino() {
            return false;
        }
    }
    #[cfg(windows)]
    let _ = (root, expected);
    single_link(handle)
}

fn matches_file(root: &Path, handle: &mut File, expected: &ProjectFile) -> bool {
    still_ours(root, handle, expected) && text(handle, 64000).is_ok_and(|s| s == expected.content)
}

fn create(root: &Path, item: &ProjectFile) -> Lab<File> {
    let (dirs, name) = item.path.rsplit_once('/').ok_or("path")?;
    let mut dir = root.to_path_buf();
    for part in dirs.split('/') {
        dir.push(part);
        match dir.symlink_metadata() {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                fs::create_dir(&dir).map_err(|_| "io")?;
            }
            Err(_) => return Err("path".into()),
            Ok(_) => {}
        }
        if folder(&dir)? != dir {
            return Err("path".into());
        }
    }
    let path = dir.join(name);
    if path.symlink_metadata().is_ok() {
        return Err("changed".into());
    }
    access(&path, true, true, true)
}

#[cfg(windows)]
fn mark_deleted(handle: &File, delete: bool) -> Lab<()> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{
        FileDispositionInfo, SetFileInformationByHandle, FILE_DISPOSITION_INFO,
    };
    let info = FILE_DISPOSITION_INFO {
        DeleteFile: delete.into(),
    };
    let ok = unsafe {
        SetFileInformationByHandle(
            handle.as_raw_handle(),
            FileDispositionInfo,
            std::ptr::from_ref(&info).cast(),
            std::mem::size_of_val(&info) as u32,
        )
    };
    if ok == 0 {
        return Err("busy".into());
    }
    Ok(())
}

fn remove(root: &Path, handle: &File, item: &ProjectFile) -> Lab<()> {
    if !still_ours(root, handle, item) {
        return Err("changed".into());
    }
    #[cfg(windows)]
    {
        mark_deleted(handle, true)
    }
    #[cfg(unix)]
    {
        fs::remove_file(root.join(&item.path)).map_err(|_| "io".into())
    }
}

fn restore_removed(root: &Path, handle: &File, item: &ProjectFile) -> Lab<()> {
    #[cfg(windows)]
    {
        let _ = (root, item);
        mark_deleted(handle, false)
    }
    #[cfg(unix)]
    {
        let _ = handle;
        let mut file = create(root, item)?;
        write_text(&mut file, &item.content)
    }
}

fn apply(root: &Path, handles: &mut [File], from: &[ProjectFile], to: &[ProjectFile]) -> Lab<()> {
    let mut written = Vec::new();
    let mut added = Vec::new();
    let mut removed = Vec::new();
    let mut damaged = None;
    let result = (|| {
        for item in to.iter().filter(|item| at(from, item).is_none()) {
            let mut file = create(root, item)?;
            if write_text(&mut file, &item.content).is_err() {
                remove(root, &file, item).map_err(|_| "rollback")?;
                return Err("io".into());
            }
            added.push((item, file));
        }
        for (i, file) in handles.iter_mut().enumerate() {
            if !matches_file(root, file, &from[i]) {
                return Err("changed".into());
            }
            let Some(next) = at(to, &from[i]) else {
                continue;
            };
            if from[i].content == next.content {
                continue;
            }
            written.push((i, next));
            damaged = Some(i);
            write_text(file, &next.content)?;
            damaged = None;
        }
        if added
            .iter_mut()
            .any(|(item, file)| !matches_file(root, file, item))
        {
            return Err("changed".into());
        }
        for (i, file) in handles.iter_mut().enumerate() {
            let next = at(to, &from[i]);
            if !matches_file(root, file, next.unwrap_or(&from[i])) {
                return Err("changed".into());
            }
            if next.is_none() {
                remove(root, file, &from[i])?;
                removed.push(i);
            }
        }
        Ok(())
    })();
    if result.is_err() {
        let mut failed = false;
        for i in removed.into_iter().rev() {
            failed |= restore_removed(root, &handles[i], &from[i]).is_err();
        }
        for (i, next) in written.into_iter().rev() {
            if damaged != Some(i) && !matches_file(root, &mut handles[i], next) {
                failed = true;
                continue;
            }
            failed |= write_text(&mut handles[i], &from[i].content).is_err();
        }
        for (item, mut file) in added.into_iter().rev() {
            failed |= !matches_file(root, &mut file, item) || remove(root, &file, item).is_err();
        }
        if failed {
            return Err("rollback".into());
        }
    }
    result
}

fn backup_id(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))[..32].to_owned()
}

pub(super) fn replace(
    root: &Path,
    backup_dir: &Path,
    before: &[ProjectFile],
    after: &[ProjectFile],
) -> Lab<String> {
    checked(before, after)?;
    let root = folder(root)?;
    let mut handles = files_for_change(&root, before, after)?;
    let mut ancestor = backup_dir;
    while !ancestor.try_exists().map_err(|_| "backup")? {
        ancestor = ancestor.parent().ok_or("backup")?;
    }
    if folder(ancestor)?.starts_with(&root) {
        return Err("backup".into());
    }
    fs::create_dir_all(backup_dir).map_err(|_| "backup")?;
    let dir = folder(backup_dir)?;
    if dir.starts_with(&root) {
        return Err("backup".into());
    }
    let snapshot = Backup {
        nonce: getrandom::u64().map_err(|_| "backup")?,
        root: root.clone(),
        before: before.to_vec(),
        after: after.to_vec(),
    };
    let bytes = serde_json::to_vec(&snapshot).map_err(|_| "backup")?;
    let id = backup_id(&bytes);
    let path = dir.join(format!("{id}.json"));
    let mut saved = File::create_new(&path).map_err(|_| "backup")?;
    saved
        .write_all(&bytes)
        .and_then(|_| saved.sync_all())
        .map_err(|_| "backup")?;
    drop(saved);
    if text(&mut open(&path, false)?, 1_000_000)?.as_bytes() != bytes {
        return Err("backup".into());
    }
    apply(&root, &mut handles, before, after)?;
    Ok(id)
}

fn load_backup(backup_dir: &Path, id: &str) -> Lab<Backup> {
    if id.len() != 32 || !id.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("backup".into());
    }
    let dir = folder(backup_dir)?;
    let path = file_path(&dir, &format!("{id}.json"))?;
    let data = text(&mut open(&path, false)?, 1_000_000)?;
    if backup_id(data.as_bytes()) != id {
        return Err("backup".into());
    }
    let snapshot: Backup = serde_json::from_str(&data).map_err(|_| "backup")?;
    if dir.starts_with(&snapshot.root) {
        return Err("backup".into());
    }
    checked(&snapshot.before, &snapshot.after)?;
    Ok(snapshot)
}

pub(super) fn before_paths(backup_dir: &Path, id: &str) -> Lab<Vec<String>> {
    Ok(paths(&load_backup(backup_dir, id)?.before))
}

pub(super) fn undo(root: &Path, backup_dir: &Path, id: &str) -> Lab<()> {
    let root = folder(root)?;
    let snapshot = load_backup(backup_dir, id)?;
    if snapshot.root != root {
        return Err("backup".into());
    }
    let mut handles = files_for_change(&root, &snapshot.after, &snapshot.before)?;
    apply(&root, &mut handles, &snapshot.after, &snapshot.before)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixture(PathBuf);

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn fixture() -> (
        Fixture,
        PathBuf,
        PathBuf,
        Vec<ProjectFile>,
        Vec<ProjectFile>,
    ) {
        let tmp =
            Fixture(std::env::temp_dir().join(format!("studio-lab-{}", getrandom::u64().unwrap())));
        fs::create_dir(&tmp.0).unwrap();
        let root = tmp.0.join("mod");
        let backup = tmp.0.join("backup");
        let paths = vec![
            "42/media/lua/client/a.lua".to_owned(),
            "42/media/lua/shared/core.lua".to_owned(),
        ];
        for (path, data) in paths.iter().zip(["local =", "return 2\r\n"]) {
            let p = root.join(path);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(p, data).unwrap();
        }
        let before = read(&root, &paths).unwrap();
        let mut after = before.clone();
        after[0].content = "return 1".into();
        after[1].content = "return 3".into();
        (tmp, root, backup, before, after)
    }

    #[test]
    fn repairs_invalid_source_and_restores_exact_original() {
        let (_tmp, root, backup, before, after) = fixture();
        let id = replace(&root, &backup, &before, &after).unwrap();
        assert_eq!(id.len(), 32);
        assert!(backup.join(format!("{id}.json")).is_file());
        for item in &after {
            assert_eq!(
                fs::read_to_string(root.join(&item.path)).unwrap(),
                item.content
            );
        }
        undo(&root, &backup, &id).unwrap();
        for item in &before {
            assert_eq!(
                fs::read_to_string(root.join(&item.path)).unwrap(),
                item.content
            );
        }
        assert_eq!(undo(&root, &backup, &id).unwrap_err(), "changed");
    }

    #[test]
    fn rejects_stale_input_and_preserves_later_user_changes() {
        let (_tmp, root, backup, before, after) = fixture();
        let second = root.join(&before[1].path);
        fs::write(&second, "return 7").unwrap();
        assert_eq!(
            replace(&root, &backup, &before, &after).unwrap_err(),
            "changed"
        );
        assert!(!backup.exists());
        fs::write(&second, &before[1].content).unwrap();
        let id = replace(&root, &backup, &before, &after).unwrap();
        fs::write(&second, "return 9").unwrap();
        assert_eq!(undo(&root, &backup, &id).unwrap_err(), "changed");
        assert_eq!(fs::read_to_string(second).unwrap(), "return 9");
        assert_eq!(
            fs::read_to_string(root.join(&after[0].path)).unwrap(),
            "return 1"
        );
    }

    #[test]
    fn rolls_back_previous_writes_if_next_file_changed() {
        let (_tmp, root, _, before, after) = fixture();
        let base = folder(&root).unwrap();
        let mut files = files_for_change(&base, &before, &after).unwrap();
        write_text(&mut files[1], "return 55").unwrap();
        assert_eq!(
            apply(&base, &mut files, &before, &after).unwrap_err(),
            "changed"
        );
        drop(files);
        assert_eq!(
            fs::read_to_string(root.join(&before[0].path)).unwrap(),
            "local ="
        );
        assert_eq!(
            fs::read_to_string(root.join(&before[1].path)).unwrap(),
            "return 55"
        );
    }

    #[test]
    fn rejects_unsafe_paths_invalid_code_and_links() {
        let (tmp, root, backup, before, mut after) = fixture();
        assert!(read(&root, &["../file.lua".into()]).is_err());
        assert!(read(&root, &["42/media/lua/client/absent.lua".into()]).is_err());
        assert_eq!(
            read(&root, &[before[0].path.clone(), before[0].path.clone()]).unwrap_err(),
            "duplicate"
        );
        assert!(replace(&root, &root.join("bad"), &before, &after).is_err());
        assert!(!root.join("bad").exists());
        after[0].content = "local =".into();
        assert_eq!(
            replace(&root, &backup, &before, &after).unwrap_err(),
            "invalid"
        );
        after[0].path = "42/media/lua/client/../x.lua".into();
        assert_eq!(
            replace(&root, &backup, &before, &after).unwrap_err(),
            "path"
        );
        fs::hard_link(root.join(&before[0].path), tmp.0.join("link")).unwrap();
        assert_eq!(read(&root, &[before[0].path.clone()]).unwrap_err(), "path");
    }

    #[test]
    fn add_rename_edit_and_undo_restore_manifest_and_bytes() {
        let (_tmp, root, backup, before, mut after) = fixture();
        after[0].path = "42/media/lua/client/ui/new.lua".into();
        after.push(ProjectFile {
            path: "42/media/lua/server/main.lua".into(),
            content: "return 8".into(),
        });
        after.swap(0, 1);
        let id = replace(&root, &backup, &before, &after).unwrap();
        assert_eq!(before_paths(&backup, &id).unwrap(), paths(&before));
        assert!(!root.join(&before[0].path).exists());
        for item in &after {
            assert_eq!(
                fs::read_to_string(root.join(&item.path)).unwrap(),
                item.content
            );
        }
        undo(&root, &backup, &id).unwrap();
        assert!(!root.join(&after[1].path).exists());
        assert!(!root.join(&after[2].path).exists());
        for item in &before {
            assert_eq!(
                fs::read_to_string(root.join(&item.path)).unwrap(),
                item.content
            );
        }
    }

    #[test]
    fn removing_a_file_never_overwrites_a_later_replacement_during_undo() {
        let (_tmp, root, backup, before, mut after) = fixture();
        after.remove(0);
        let id = replace(&root, &backup, &before, &after).unwrap();
        let old = root.join(&before[0].path);
        assert!(!old.exists());
        fs::write(&old, "someone else's data").unwrap();
        assert_eq!(undo(&root, &backup, &id).unwrap_err(), "changed");
        assert_eq!(fs::read_to_string(&old).unwrap(), "someone else's data");
        assert_eq!(
            fs::read_to_string(root.join(&after[0].path)).unwrap(),
            after[0].content
        );
    }

    #[test]
    fn a_collision_rolls_back_new_files_and_keeps_originals() {
        let (_tmp, root, backup, before, mut after) = fixture();
        after[0].path = "42/media/lua/client/new.lua".into();
        after[1].path = "42/media/lua/shared/not_mine.lua".into();
        fs::write(root.join(&after[1].path), "return 88").unwrap();
        assert_eq!(
            replace(&root, &backup, &before, &after).unwrap_err(),
            "changed"
        );
        assert!(!root.join(&after[0].path).exists());
        assert_eq!(
            fs::read_to_string(root.join(&after[1].path)).unwrap(),
            "return 88"
        );
        assert_eq!(
            fs::read_to_string(root.join(&before[0].path)).unwrap(),
            before[0].content
        );
        assert_eq!(
            fs::read_to_string(root.join(&before[1].path)).unwrap(),
            before[1].content
        );
    }

    #[cfg(unix)]
    #[test]
    fn never_makes_directories_through_symlinks() {
        let (tmp, root, backup, before, mut after) = fixture();
        std::os::unix::fs::symlink(&tmp.0, root.join("42/media/lua/client/link")).unwrap();
        after[0].path = "42/media/lua/client/link/sub/mod.lua".into();
        assert_eq!(
            replace(&root, &backup, &before, &after).unwrap_err(),
            "path"
        );
        assert!(!tmp.0.join("sub").exists());
    }

    #[test]
    fn refuses_tampered_backup() {
        let (_tmp, root, backup, before, after) = fixture();
        let id = replace(&root, &backup, &before, &after).unwrap();
        fs::write(backup.join(format!("{id}.json")), b"{}").unwrap();
        assert_eq!(before_paths(&backup, &id).unwrap_err(), "backup");
        assert_eq!(undo(&root, &backup, &id).unwrap_err(), "backup");
        assert_eq!(undo(&root, &backup, "../other").unwrap_err(), "backup");
        assert_eq!(
            fs::read_to_string(root.join(&after[0].path)).unwrap(),
            "return 1"
        );
    }
}
