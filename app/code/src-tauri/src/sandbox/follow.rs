use super::*;

static LOG_WATCHER_STARTED: AtomicBool = AtomicBool::new(false);

pub fn watch_console_log<R: tauri::Runtime>(app: tauri::AppHandle<R>) {
    if LOG_WATCHER_STARTED.swap(true, Ordering::Relaxed) {
        return;
    }
    crate::watcher::spawn_watcher("console watcher", move || {
        let mut file_offset: Option<u64> = None;
        let mut announced_wait: Option<console_follow::ConsoleWait> = None;
        let mut watching: Option<std::path::PathBuf> = None;
        let mut choice = console_follow::ChoiceReader::new();
        let mut cards = CardMaker::new();
        cards.repeats = true;
        let mut history: Option<history::Tracker> = None;

        loop {
            let chosen = choice.chosen(std::time::Instant::now(), crate::vfs::saved_choice).to_string();
            let console_txt_path = match console_follow::console_to_follow(&chosen) {
                Ok(path) => {
                    announced_wait = None;
                    path
                }
                Err(wait) => {
                    if wait.stops_following(&mut watching) {
                        catch_up::forget_log(None);
                    }
                    if announced_wait.as_ref() != Some(&wait) {
                        let _ = app.emit("sandbox-log", LogLinePayload { line: wait.monitor_line(), is_error: false });
                        announced_wait = Some(wait);
                    }
                    thread::sleep(Duration::from_millis(1000));
                    continue;
                }
            };

            if watching.as_deref() != Some(console_txt_path.as_path()) {
                let _ = app.emit(
                    "sandbox-log",
                    LogLinePayload {
                        line: format!("[PZ Monitor Center] Following {}", console_txt_path.display()),
                        is_error: false,
                    },
                );
                watching = Some(console_txt_path.clone());
                catch_up::forget_log(None);
                file_offset = std::fs::metadata(&console_txt_path).map(|m| m.len()).ok();
                let dir = console_txt_path.parent().map(|d| d.to_path_buf()).unwrap_or_default();
                let bytes = std::fs::read(&console_txt_path).unwrap_or_default();
                if !bytes.is_empty() && catch_up::session_is_live(&console_txt_path) {
                    let caught = catch_up::session_so_far(&bytes, &mut cards);
                    catch_up::send_read_line(&app, format!("[PZ Monitor Center] Read this session from its start: {} cards", caught.cards.len()));
                    for mut card in caught.cards {
                        mark_own_mod_installed(&mut card);
                        catch_up::send_card(&app, card);
                    }
                    file_offset = Some(caught.offset);
                }
                let seed: Vec<String> = String::from_utf8_lossy(&bytes).lines().map(|l| l.trim_end().to_string()).collect();
                let mut tracker = history::Tracker::load(&dir);
                tracker.start_session(&seed);
                history = Some(tracker);
            }

            if let Ok(file) = File::open(&console_txt_path) {
                let mut offset = file_offset.unwrap_or(0);
                if let Ok(metadata) = file.metadata() {
                    if metadata.len() < offset {
                        offset = 0;
                        cards.new_session();
                        catch_up::forget_log(None);
                        if let Some(h) = history.as_mut() {
                            h.start_session(&[]);
                        }
                        let _ = app.emit("sandbox-session-started", ());
                    }
                }
                let mut reader = BufReader::new(file);
                if reader.seek(SeekFrom::Start(offset)).is_ok() {
                    let mut line_buf: Vec<u8> = Vec::new();
                    let mut read_any = false;
                    while reader.read_until(b'\n', &mut line_buf).unwrap_or(0) > 0 {
                        if !line_buf.ends_with(b"\n") {
                            let _ = reader.seek(SeekFrom::Current(-(line_buf.len() as i64)));
                            line_buf.clear();
                            break;
                        }
                        read_any = true;
                        let trimmed = String::from_utf8_lossy(&line_buf).trim_end().to_string();
                        let is_error = trimmed.contains("ERROR")
                            || trimmed.contains("Exception")
                            || trimmed.contains("KahluaThreadException");

                        let _ = app.emit("sandbox-log", LogLinePayload { line: trimmed.clone(), is_error });
                        if let Some(h) = history.as_mut() {
                            h.see(&trimmed);
                        }
                        for mut card in cards.line(&trimmed) {
                            mark_own_mod_installed(&mut card);
                            catch_up::send_card(&app, card);
                        }
                        line_buf.clear();
                    }
                    if !read_any {
                        if let Some(mut card) = cards.flush() {
                            mark_own_mod_installed(&mut card);
                            catch_up::send_card(&app, card);
                        }
                    }
                    file_offset = reader.stream_position().ok();
                }
            }
            if let Some(h) = history.as_mut() {
                h.flush_if_due();
            }
            thread::sleep(Duration::from_millis(250));
        }
    });
}

static OTHER_LOGS_WATCHER_STARTED: AtomicBool = AtomicBool::new(false);

pub(super) struct OtherLog {
    pub(super) kind: &'static str,
    pub(super) offset: Option<u64>,
    pub(super) cards: CardMaker,
}

pub fn watch_other_logs<R: tauri::Runtime>(app: tauri::AppHandle<R>) {
    if OTHER_LOGS_WATCHER_STARTED.swap(true, Ordering::Relaxed) {
        return;
    }
    crate::watcher::spawn_watcher("server and player 2 log watcher", move || {
        let mut logs = [
            OtherLog { kind: "server", offset: None, cards: CardMaker { repeats: true, ..CardMaker::new() } },
            OtherLog { kind: "player2", offset: None, cards: CardMaker { repeats: true, ..CardMaker::new() } },
            OtherLog { kind: "prerelease", offset: None, cards: CardMaker { repeats: true, ..CardMaker::new() } },
        ];
        loop {
            let Ok(primary) = crate::zomboid_folder::chosen() else {
                thread::sleep(Duration::from_millis(2000));
                continue;
            };
            for log in logs.iter_mut() {
                let path = match log.kind {
                    "server" => primary.join("server-console.txt"),
                    "prerelease" => crate::game_builds::prerelease_dir(&crate::game_builds::load_config(), &primary).join("console.txt"),
                    _ => crate::server_manager::mp_test::second_dir(&primary).join("console.txt"),
                };
                let kind = log.kind;
                let name = || match kind {
                    "server" => crate::server_manager::get_dedicated_server_status(primary.to_string_lossy().into_owned()).ok().and_then(|s| s.server_name),
                    _ => None,
                };
                let (cards, restarted) = follow_other_log(log, &path);
                if restarted {
                    catch_up::forget_log(Some(kind));
                    let _ = app.emit("sandbox-log-session-started", kind);
                }
                for mut card in cards {
                    card.id = format!("{}-{}", kind, card.id);
                    card.log = Some(kind.to_string());
                    card.log_name = name();
                    mark_own_mod_installed(&mut card);
                    catch_up::send_card(&app, card);
                }
            }
            thread::sleep(Duration::from_millis(500));
        }
    });
}

pub(super) fn follow_other_log(log: &mut OtherLog, path: &std::path::Path) -> (Vec<TranslatedErrorPayload>, bool) {
    let Ok(file) = File::open(path) else { return (Vec::new(), false) };
    let len = file.metadata().map(|m| m.len()).unwrap_or(0);
    let Some(mut offset) = log.offset else {
        log.offset = Some(len);
        return (Vec::new(), false);
    };
    let restarted = len < offset;
    if restarted {
        offset = 0;
        log.cards.new_session();
    }
    let mut out = Vec::new();
    let mut reader = BufReader::new(file);
    if reader.seek(SeekFrom::Start(offset)).is_err() {
        return (out, restarted);
    }
    let mut buf: Vec<u8> = Vec::new();
    let mut read_any = false;
    let mut at = offset;
    while reader.read_until(b'\n', &mut buf).unwrap_or(0) > 0 {
        if !buf.ends_with(b"\n") {
            break;
        }
        read_any = true;
        at += buf.len() as u64;
        out.extend(log.cards.line(String::from_utf8_lossy(&buf).trim_end()));
        buf.clear();
    }
    if !read_any {
        out.extend(log.cards.flush());
    }
    log.offset = Some(at);
    (out, restarted)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogFileInfo {
    pub file_name: String,
    pub absolute_path: String,
    pub size_bytes: u64,
    pub modified_timestamp: u64,
    pub is_active_console: bool,
}

pub fn list_available_log_files(user_zomboid_dir: &str) -> Vec<LogFileInfo> {
    let mut files = Vec::new();
    let mut seen = std::collections::HashSet::new();

    let user_dirs: Vec<std::path::PathBuf> = crate::zomboid_folder::resolve(user_zomboid_dir).into_iter().collect();
    for u_dir in user_dirs {
        let console_p = u_dir.join("console.txt");
        if console_p.exists() && seen.insert(console_p.clone()) {
            let meta = std::fs::metadata(&console_p).ok();
            let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let mod_time = meta.and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);

            files.push(LogFileInfo {
                file_name: "console.txt".to_string(),
                absolute_path: console_p.to_string_lossy().to_string(),
                size_bytes: size,
                modified_timestamp: mod_time,
                is_active_console: true,
            });
        }

        let server_p = u_dir.join("server-console.txt");
        if server_p.exists() && seen.insert(server_p.clone()) {
            let meta = std::fs::metadata(&server_p).ok();
            files.push(LogFileInfo {
                file_name: "server-console.txt".to_string(),
                absolute_path: server_p.to_string_lossy().to_string(),
                size_bytes: meta.as_ref().map(|m| m.len()).unwrap_or(0),
                modified_timestamp: meta.and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0),
                is_active_console: false,
            });
        }

        let logs_dir = u_dir.join("Logs");
        if logs_dir.exists() {
            if let Ok(entries) = std::fs::read_dir(logs_dir) {
                for entry in entries.flatten() {
                    let p = entry.path();
                    if p.is_file() && p.extension().map(|e| e == "txt").unwrap_or(false) {
                        if seen.insert(p.clone()) {
                            let meta = std::fs::metadata(&p).ok();
                            let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
                            let mod_time = meta.and_then(|m| m.modified().ok())
                                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                                .map(|d| d.as_secs())
                                .unwrap_or(0);

                            let fname = p.file_name().unwrap_or_default().to_string_lossy().to_string();
                            files.push(LogFileInfo {
                                file_name: fname,
                                absolute_path: p.to_string_lossy().to_string(),
                                size_bytes: size,
                                modified_timestamp: mod_time,
                                is_active_console: false,
                            });
                        }
                    }
                }
            }
        }
    }

    if let Ok(primary) = crate::zomboid_folder::resolve(user_zomboid_dir) {
        let pre =crate::game_builds::prerelease_dir(&crate::game_builds::load_config(), &primary);
        let log = pre.join("console.txt");
        if crate::game_builds::data_dir::is_prepared(&pre) && seen.insert(log.clone()) {
            if let Ok(meta) = std::fs::metadata(&log) {
                let name = pre.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                files.push(LogFileInfo {
                    file_name: format!("{}/console.txt", name),
                    absolute_path: log.to_string_lossy().to_string(),
                    size_bytes: meta.len(),
                    modified_timestamp: meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0),
                    is_active_console: false,
                });
            }
        }
    }

    files.sort_by(|a, b| b.modified_timestamp.cmp(&a.modified_timestamp));
    files
}

pub fn read_log_file(file_path: &str, max_lines: Option<usize>) -> Result<Vec<String>, String> {
    let path = Path::new(file_path);
    if !path.exists() {
        return Err(format!("File does not exist: {}", file_path));
    }

    if let Some(limit) = max_lines {
        return tail_lines(path, limit).map_err(|e| format!("Error opening file: {}", e));
    }
    let file = File::open(path).map_err(|e| format!("Error opening file: {}", e))?;
    Ok(lossy_lines(BufReader::new(file)).collect())
}
