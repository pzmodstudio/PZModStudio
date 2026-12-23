use crate::zomboid_folder::{resolve, FolderError};
use std::path::PathBuf;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConsoleWait {
    Folder(FolderError),
    NoLogYet(PathBuf),
}

impl ConsoleWait {
    pub fn stops_following(&self, watching: &mut Option<PathBuf>) -> bool {
        let Some(log) = watching.as_ref() else { return false };
        let stops = match self {
            ConsoleWait::Folder(_) => true,
            ConsoleWait::NoLogYet(dir) => log.parent() != Some(dir.as_path()),
        };
        if stops {
            *watching = None;
        }
        stops
    }

    pub fn monitor_line(&self) -> String {
        match self {
            ConsoleWait::Folder(FolderError::NotChosen) => {
                "[PZ Monitor Center] No Zomboid folder is chosen. Choose it in Settings and its console.txt appears here.".to_string()
            }
            ConsoleWait::Folder(FolderError::Missing(dir)) => format!(
                "[PZ Monitor Center] The chosen Zomboid folder {} is not there. Nothing is followed until it is back or another is chosen.",
                dir.display()
            ),
            ConsoleWait::NoLogYet(dir) => format!(
                "[PZ Monitor Center] No console.txt yet in {}. Start Project Zomboid once and its log appears here.",
                dir.display()
            ),
        }
    }
}

pub fn console_to_follow(chosen: &str) -> Result<PathBuf, ConsoleWait> {
    let dir = resolve(chosen).map_err(ConsoleWait::Folder)?;
    let log = dir.join("console.txt");
    if log.is_file() {
        Ok(log)
    } else {
        Err(ConsoleWait::NoLogYet(dir))
    }
}

pub struct ChoiceReader {
    chosen: String,
    read_at: Option<Instant>,
}

impl ChoiceReader {
    pub fn new() -> Self {
        ChoiceReader { chosen: String::new(), read_at: None }
    }

    pub fn chosen(&mut self, now: Instant, read: impl FnOnce() -> String) -> &str {
        if self.read_at.map_or(true, |at| now.duration_since(at) >= Duration::from_secs(1)) {
            self.chosen = read();
            self.read_at = Some(now);
        }
        &self.chosen
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-follow-{}-{}", name, std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn only_the_chosen_folders_console_is_followed() {
        let t = temp("chosen");
        let home = t.join("home");
        let a = t.join("A");
        let b = home.join("Zomboid");
        std::fs::create_dir_all(&a).unwrap();
        std::fs::create_dir_all(&b).unwrap();
        std::fs::write(a.join("console.txt"), "a\n").unwrap();
        std::fs::write(b.join("console.txt"), "b\n").unwrap();
        let _home = crate::zomboid_folder::test_home(&home);

        assert_eq!(console_to_follow(&a.to_string_lossy()), Ok(a.join("console.txt")));
        std::fs::remove_file(a.join("console.txt")).unwrap();
        assert_eq!(console_to_follow(&a.to_string_lossy()), Err(ConsoleWait::NoLogYet(a.clone())));
        assert_eq!(console_to_follow(&b.to_string_lossy()), Ok(b.join("console.txt")));
        let gone = t.join("Gone");
        assert_eq!(console_to_follow(&gone.to_string_lossy()), Err(ConsoleWait::Folder(FolderError::Missing(gone.clone()))));
        assert!(!gone.exists());
        assert_eq!(console_to_follow(""), Err(ConsoleWait::Folder(FolderError::NotChosen)));
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn a_folder_no_longer_followed_drops_its_cards_once() {
        let a = PathBuf::from("D:/A/Zomboid");
        let log = a.join("console.txt");
        let gone = ConsoleWait::Folder(FolderError::Missing(a.clone()));
        let mut watching = Some(log.clone());
        assert!(gone.stops_following(&mut watching));
        assert_eq!(watching, None);
        assert!(!gone.stops_following(&mut watching), "already dropped");
        let mut watching = Some(log.clone());
        assert!(ConsoleWait::Folder(FolderError::NotChosen).stops_following(&mut watching));
        let mut watching = Some(log.clone());
        assert!(ConsoleWait::NoLogYet(PathBuf::from("D:/B/Zomboid")).stops_following(&mut watching), "another folder was chosen");
        assert_eq!(watching, None);
        let mut watching = Some(log.clone());
        assert!(!ConsoleWait::NoLogYet(a.clone()).stops_following(&mut watching), "the same folder's log is only between sessions");
        assert_eq!(watching, Some(log));
    }

    #[test]
    fn each_wait_says_what_to_do() {
        assert!(ConsoleWait::Folder(FolderError::NotChosen).monitor_line().contains("Settings"));
        let gone = PathBuf::from("D:/Gone/Zomboid");
        assert!(ConsoleWait::Folder(FolderError::Missing(gone.clone())).monitor_line().contains(&gone.display().to_string()));
        assert!(ConsoleWait::NoLogYet(gone.clone()).monitor_line().contains("Start Project Zomboid"));
    }

    #[test]
    fn the_choice_is_read_at_most_once_a_second() {
        let mut reader = ChoiceReader::new();
        let start = Instant::now();
        let mut reads = 0;
        let mut read = |v: &str| {
            reads += 1;
            v.to_string()
        };
        assert_eq!(reader.chosen(start, || read("A")), "A");
        assert_eq!(reader.chosen(start + Duration::from_millis(250), || read("B")), "A");
        assert_eq!(reader.chosen(start + Duration::from_millis(999), || read("B")), "A");
        assert_eq!(reader.chosen(start + Duration::from_millis(1000), || read("B")), "B");
        assert_eq!(reads, 2);
    }
}
