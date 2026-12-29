use std::{
    fs,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};
use tauri::http::{Request, Response};

const VIDEO: &[&str] = &["webm", "mp4"];
const AUDIO: &[&str] = &["mp3", "wav", "ogg"];
fn folder() -> Result<PathBuf, String> {
    let root = crate::media::root()?.join("intro");
    if root.exists() && !plain(&root) {
        return Err("folder".into());
    }
    Ok(root)
}
fn plain(path: &Path) -> bool {
    let Ok(m) = fs::symlink_metadata(path) else {
        return false;
    };
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if m.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    !m.is_symlink()
}
fn valid(name: &str) -> bool {
    name.len() > 4
        && name.len() < 170
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"-_.".contains(&c))
        && !name.starts_with('.')
        && !name.contains("..")
        && name
            .rsplit_once('.')
            .is_some_and(|(_, ext)| VIDEO.contains(&ext) || AUDIO.contains(&ext))
}

#[tauri::command]
pub fn intro_library_cmd(import: Option<String>) -> Result<serde_json::Value, String> {
    let root = folder()?;
    let mut selected = None;
    if let Some(kind) = import {
        let types = match kind.as_str() {
            "video" => VIDEO,
            "audio" => AUDIO,
            _ => return Err("kind".into()),
        };
        if let Some(path) = rfd::FileDialog::new()
            .add_filter(types.join(", "), types)
            .pick_file()
        {
            let ext = path
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if !types.contains(&ext.as_str()) || !plain(&path) || !path.is_file() {
                return Err("format".into());
            }
            let size = path.metadata().map_err(|_| "io")?.len();
            if size == 0
                || size > 1024 * 1024 * 1024
                || crate::save_backup::disk_space(&root).is_none_or(|s| s.0 < size + (1 << 30))
            {
                return Err("space".into());
            }
            fs::create_dir_all(&root).map_err(|_| "io")?;
            let stem: String = path
                .file_stem()
                .unwrap_or_default()
                .to_string_lossy()
                .chars()
                .take(72)
                .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
                .collect();
            let time = std::time::UNIX_EPOCH
                .elapsed()
                .unwrap_or_default()
                .as_millis();
            let name = format!("{stem}-{time}.{ext}");
            let dst = root.join(&name);
            let mut input = fs::File::open(path).map_err(|_| "io")?;
            let tmp = root.join(format!("{name}.part"));
            let mut output = fs::File::create_new(&tmp).map_err(|_| "io")?;
            let ok =
                std::io::copy(&mut input.by_ref().take(size + 1), &mut output).ok() == Some(size);
            drop(output);
            if !ok || dst.exists() || fs::rename(&tmp, &dst).is_err() {
                let _ = fs::remove_file(tmp);
                return Err("io".into());
            }
            selected = Some(name);
        }
    }
    let mut files = Vec::new();
    if root.exists() {
        for e in fs::read_dir(&root).map_err(|_| "io")?.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if valid(&name) && plain(&e.path()) && e.path().is_file() {
                files.push(name);
            }
        }
    }
    files.sort();
    Ok(serde_json::json!({"folder":root,"files":files,"selected":selected}))
}
fn stream(req: Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    let name = req.uri().path().strip_prefix('/')?;
    if !valid(name) {
        return None;
    }
    let path = folder().ok()?.join(name);
    if !plain(&path) || !path.is_file() {
        return None;
    }
    let mut file = fs::File::open(path).ok()?;
    let size = file.metadata().ok()?.len();
    if size == 0 || size > 1 << 30 {
        return None;
    }
    let mime = match name.rsplit_once('.')?.1 {
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        _ => return None,
    };
    let mut res = Response::builder()
        .header("Content-Type", mime)
        .header("Accept-Ranges", "bytes")
        .header("X-Content-Type-Options", "nosniff");
    let mut count = size;
    if let Some(range) = req.headers().get("range") {
        let (start, end) = range
            .to_str()
            .ok()?
            .strip_prefix("bytes=")?
            .split_once('-')?;
        let start = start.parse::<u64>().ok()?;
        let end = end
            .parse::<u64>()
            .unwrap_or(size - 1)
            .min(size - 1)
            .min(start.saturating_add(2097151));
        if start > end {
            return res
                .status(416)
                .header("Content-Range", format!("bytes */{size}"))
                .body(vec![])
                .ok();
        }
        file.seek(SeekFrom::Start(start)).ok()?;
        count = end - start + 1;
        res = res
            .status(206)
            .header("Content-Range", format!("bytes {start}-{end}/{size}"));
    }
    let mut bytes = Vec::new();
    if req.method() != "HEAD" {
        file.take(count).read_to_end(&mut bytes).ok()?;
    }
    res.header("Content-Length", count.to_string())
        .body(bytes)
        .ok()
}
pub fn serve(req: Request<Vec<u8>>) -> Response<Vec<u8>> {
    stream(req).unwrap_or_else(|| Response::builder().status(404).body(Vec::new()).unwrap())
}
#[cfg(test)]
mod tests {
    #[test]
    fn only_local_media_names() {
        for n in [
            "../a.mp4",
            "a/b.wav",
            "C:bad.mp3",
            "foo.exe",
            "test.svg",
            "..%2fbar.ogg",
        ] {
            assert!(!super::valid(n));
        }
        assert!(super::valid("my_video-123.webm"));
    }
}
