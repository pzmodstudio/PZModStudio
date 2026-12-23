use super::pace::Pace;
use std::fs::OpenOptions;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;
use std::time::{Duration, Instant};

const LOCK_PATIENCE: Duration = Duration::from_secs(2);

fn locked(path: &Path) -> Option<std::fs::File> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).ok()?;
    }
    let file = OpenOptions::new().read(true).write(true).create(true).truncate(false).open(path).ok()?;
    let started = Instant::now();
    loop {
        match file.try_lock() {
            Ok(()) => return Some(file),
            Err(_) if started.elapsed() < LOCK_PATIENCE => std::thread::sleep(Duration::from_millis(15)),
            Err(_) => return None,
        }
    }
}

fn shared_update<R>(path: &Path, local: &mut Pace, f: &mut Option<impl FnOnce(&mut Pace) -> R>) -> Option<R> {
    let mut file = locked(path)?;
    let mut text = String::new();
    file.read_to_string(&mut text).ok()?;
    if let Ok(seen) = serde_json::from_str::<Pace>(&text) {
        *local = seen;
    }
    let out = (f.take()?)(local);
    if let Ok(json) = serde_json::to_string(local) {
        let _ = file.seek(SeekFrom::Start(0)).and_then(|_| file.set_len(0)).and_then(|_| file.write_all(json.as_bytes()));
    }
    Some(out)
}

pub fn update<R>(path: Option<&Path>, local: &mut Pace, f: impl FnOnce(&mut Pace) -> R) -> R {
    let mut f = Some(f);
    if let Some(path) = path {
        if let Some(out) = shared_update(path, local, &mut f) {
            return out;
        }
    }
    (f.take().expect("not yet run"))(local)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::workshop::pace::Lane;

    #[test]
    fn two_processes_share_one_cool_down_and_spacing() {
        let dir = std::env::temp_dir().join(format!("pzms-pace-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let path = dir.join("pace.json");
        let (mut app, mut mcp) = (Pace::default(), Pace::default());
        let t0 = 5_000_000;
        update(Some(&path), &mut app, |p| p.before_send(Lane::Community, t0)).unwrap();
        let w = update(Some(&path), &mut mcp, |p| p.before_send(Lane::Community, t0)).unwrap();
        assert_eq!(w, Duration::from_millis(700));
        update(Some(&path), &mut app, |p| p.blocked(Lane::Community, t0));
        assert!(update(Some(&path), &mut mcp, |p| p.before_send(Lane::Community, t0 + 1000)).is_err());
        assert!(update(Some(&path), &mut mcp, |p| p.before_send(Lane::Api, t0 + 1000)).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn an_unusable_file_falls_back_to_the_pace_in_this_process() {
        let dir = std::env::temp_dir().join(format!("pzms-pace-bad-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut local = Pace::default();
        update(Some(&dir), &mut local, |p| p.blocked(Lane::Community, 1000));
        assert!(update(None, &mut local, |p| p.before_send(Lane::Community, 2000)).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
