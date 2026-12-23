use std::fmt;
use std::path::PathBuf;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FolderError {
    NotChosen,
    Missing(PathBuf),
}

impl fmt::Display for FolderError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            FolderError::NotChosen => write!(f, "zomboid_not_chosen: No Zomboid folder is chosen. Choose it in Settings."),
            FolderError::Missing(path) => write!(f, "zomboid_missing: The chosen Zomboid folder {} is not there.", path.display()),
        }
    }
}

impl From<FolderError> for String {
    fn from(e: FolderError) -> String {
        e.to_string()
    }
}

pub fn resolve(given: &str) -> Result<PathBuf, FolderError> {
    let clean = given.trim();
    if clean.is_empty() {
        return Err(FolderError::NotChosen);
    }
    let path = PathBuf::from(clean);
    if path.is_absolute() && path.is_dir() {
        Ok(path)
    } else {
        Err(FolderError::Missing(path))
    }
}

pub fn chosen() -> Result<PathBuf, FolderError> {
    resolve(&saved_choice())
}

#[cfg(not(test))]
pub fn saved_choice() -> String {
    crate::vfs::saved_choice()
}

#[cfg(test)]
thread_local! {
    static TEST_CHOSEN: std::cell::RefCell<Option<String>> = const { std::cell::RefCell::new(None) };
}

#[cfg(test)]
pub fn saved_choice() -> String {
    TEST_CHOSEN.with(|c| c.borrow().clone()).unwrap_or_default()
}

#[cfg(test)]
pub struct TestChosen {
    previous: Option<String>,
}

#[cfg(test)]
pub fn test_chosen(saved: &str) -> TestChosen {
    TestChosen { previous: TEST_CHOSEN.with(|c| c.replace(Some(saved.to_string()))) }
}

#[cfg(test)]
impl Drop for TestChosen {
    fn drop(&mut self) {
        let previous = self.previous.take();
        TEST_CHOSEN.with(|c| *c.borrow_mut() = previous);
    }
}

#[cfg(not(test))]
pub fn home() -> Option<PathBuf> {
    dirs_next::home_dir()
}

#[cfg(not(test))]
fn profile_dir() -> Option<PathBuf> {
    std::env::var("USERPROFILE").ok().map(PathBuf::from)
}

#[cfg(test)]
thread_local! {
    static TEST_HOME: std::cell::RefCell<Option<PathBuf>> = const { std::cell::RefCell::new(None) };
}

#[cfg(test)]
pub fn home() -> Option<PathBuf> {
    match TEST_HOME.with(|h| h.borrow().clone()) {
        Some(home) => Some(home),
        None => panic!("zomboid_folder: a test reached the home folder with no test home set; use zomboid_folder::test_home"),
    }
}

#[cfg(test)]
fn profile_dir() -> Option<PathBuf> {
    None
}

#[cfg(test)]
pub struct TestHome {
    previous: Option<PathBuf>,
    owned: Option<PathBuf>,
}

#[cfg(test)]
pub fn test_home(home: &std::path::Path) -> TestHome {
    let previous = TEST_HOME.with(|h| h.replace(Some(home.to_path_buf())));
    TestHome { previous, owned: None }
}

#[cfg(test)]
pub fn empty_test_home() -> TestHome {
    static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let n = NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let home = std::env::temp_dir().join(format!("pzms-home-{}-{}", std::process::id(), n));
    let _ = std::fs::remove_dir_all(&home);
    std::fs::create_dir_all(&home).unwrap();
    let mut guard = test_home(&home);
    guard.owned = Some(home);
    guard
}

#[cfg(test)]
impl Drop for TestHome {
    fn drop(&mut self) {
        let previous = self.previous.take();
        TEST_HOME.with(|h| *h.borrow_mut() = previous);
        if let Some(home) = self.owned.take() {
            let _ = std::fs::remove_dir_all(home);
        }
    }
}

pub fn candidate_locations() -> Vec<PathBuf> {
    let mut found = Vec::new();
    for base in home().into_iter().chain(profile_dir()) {
        for place in [base.join("Zomboid"), base.join("Documents").join("Zomboid")] {
            if !found.contains(&place) {
                found.push(place);
            }
        }
    }
    found
}

pub fn detect_candidates() -> Vec<PathBuf> {
    candidate_locations().into_iter().filter(|d| d.is_dir()).collect()
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct FolderState {
    pub state: &'static str,
    pub path: String,
    pub candidates: Vec<String>,
}

pub fn state_of(saved: &str) -> FolderState {
    match resolve(saved) {
        Ok(path) => FolderState { state: "chosen", path: path.to_string_lossy().to_string(), candidates: Vec::new() },
        Err(FolderError::Missing(path)) => FolderState { state: "missing", path: path.to_string_lossy().to_string(), candidates: Vec::new() },
        Err(FolderError::NotChosen) => FolderState {
            state: "not_chosen",
            path: String::new(),
            candidates: detect_candidates().iter().map(|p| p.to_string_lossy().to_string()).collect(),
        },
    }
}

pub fn shown_choice<'a>(saved: &'a str, window: &'a str) -> &'a str {
    if saved.trim().is_empty() {
        window
    } else {
        saved
    }
}

pub fn zomboid_dir_of(paths: &crate::vfs::StudioPaths) -> Result<PathBuf, String> {
    Ok(resolve(&paths.user_zomboid_dir)?)
}

#[cfg(test)]
mod writers;

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pzms-zf-{}-{}", name, std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn nothing_given_is_not_chosen() {
        assert_eq!(resolve(""), Err(FolderError::NotChosen));
        assert_eq!(resolve("   \t"), Err(FolderError::NotChosen));
    }

    #[test]
    fn a_relative_path_is_missing_never_read() {
        assert_eq!(resolve("Zomboid"), Err(FolderError::Missing(PathBuf::from("Zomboid"))));
    }

    #[test]
    fn a_chosen_folder_that_is_there_is_used_trimmed() {
        let t = temp("there");
        let z = t.join("Zomboid");
        std::fs::create_dir_all(&z).unwrap();
        assert_eq!(resolve(&format!("  {}  ", z.display())), Ok(z));
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn a_chosen_folder_that_is_gone_is_said_never_created_never_guessed() {
        let t = temp("gone");
        let home = t.join("home");
        std::fs::create_dir_all(home.join("Zomboid").join("mods")).unwrap();
        let _home = test_home(&home);
        let gone = t.join("Gone");
        assert_eq!(resolve(&gone.to_string_lossy()), Err(FolderError::Missing(gone.clone())));
        assert!(!gone.exists());
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn a_file_where_the_folder_should_be_is_missing() {
        let t = temp("file");
        let f = t.join("Zomboid");
        std::fs::write(&f, "x").unwrap();
        assert_eq!(resolve(&f.to_string_lossy()), Err(FolderError::Missing(f)));
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn errors_carry_the_codes_the_window_reads() {
        assert!(FolderError::NotChosen.to_string().starts_with("zomboid_not_chosen: "));
        let gone = Path::new("D:/Nowhere/Zomboid").to_path_buf();
        let text: String = FolderError::Missing(gone.clone()).into();
        assert!(text.starts_with("zomboid_missing: "));
        assert!(text.contains(&gone.display().to_string()));
    }

    #[test]
    fn detection_looks_only_in_the_test_home() {
        let t = temp("detect");
        let home = t.join("home");
        std::fs::create_dir_all(home.join("Documents").join("Zomboid")).unwrap();
        let _home = test_home(&home);
        assert_eq!(candidate_locations(), vec![home.join("Zomboid"), home.join("Documents").join("Zomboid")]);
        assert_eq!(detect_candidates(), vec![home.join("Documents").join("Zomboid")]);
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    #[should_panic(expected = "no test home set")]
    fn detection_with_no_test_home_refuses() {
        detect_candidates();
    }

    #[test]
    fn the_opening_state_says_chosen_missing_or_which() {
        let t = temp("state");
        let home = t.join("home");
        std::fs::create_dir_all(home.join("Zomboid")).unwrap();
        std::fs::create_dir_all(home.join("Documents").join("Zomboid")).unwrap();
        let _home = test_home(&home);
        let z = home.join("Zomboid");
        assert_eq!(state_of(&z.to_string_lossy()), FolderState { state: "chosen", path: z.to_string_lossy().to_string(), candidates: vec![] });
        let gone = t.join("Gone");
        assert_eq!(state_of(&gone.to_string_lossy()), FolderState { state: "missing", path: gone.to_string_lossy().to_string(), candidates: vec![] });
        assert!(!gone.exists());
        let first_run = state_of("");
        assert_eq!(first_run.state, "not_chosen");
        assert_eq!(first_run.candidates, vec![z.to_string_lossy().to_string(), home.join("Documents").join("Zomboid").to_string_lossy().to_string()]);
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn a_choice_kept_only_by_the_window_is_said_when_gone() {
        let t = temp("window");
        let home = t.join("home");
        std::fs::create_dir_all(home.join("Zomboid")).unwrap();
        let _home = test_home(&home);
        let gone = t.join("Gone").to_string_lossy().to_string();
        let z = home.join("Zomboid").to_string_lossy().to_string();
        assert_eq!(state_of(shown_choice("", &gone)).state, "missing");
        assert_eq!(state_of(shown_choice("  ", &z)).state, "chosen");
        assert_eq!(shown_choice(&gone, &z), gone, "the saved choice comes first");
        assert_eq!(state_of(shown_choice("", "")).state, "not_chosen");
        assert!(!t.join("Gone").exists());
        let _ = std::fs::remove_dir_all(&t);
    }

    #[test]
    fn the_test_home_is_restored_when_dropped() {
        let t = temp("restore");
        {
            let _home = test_home(&t);
            assert_eq!(home(), Some(t.clone()));
        }
        assert!(std::panic::catch_unwind(home).is_err());
        let _ = std::fs::remove_dir_all(&t);
    }

    const OLD_FUNCTIONS: [&str; 2] = ["get_all_user_zomboid_dirs", "get_existing_user_zomboid_dirs"];

    fn is_ident(c: char) -> bool {
        c.is_ascii_alphanumeric() || c == '_'
    }

    fn old_calls(line: &str) -> usize {
        OLD_FUNCTIONS
            .iter()
            .map(|name| {
                line.match_indices(name)
                    .filter(|(at, _)| {
                        let before = &line[..*at];
                        let after = &line[at + name.len()..];
                        !before.ends_with(|c: char| is_ident(c))
                            && !before.trim_end().ends_with("fn")
                            && !after.starts_with(|c: char| is_ident(c))
                    })
                    .count()
            })
            .sum()
    }

    fn raw_paths(line: &str) -> usize {
        ["Path::new(", "PathBuf::from("]
            .iter()
            .map(|open| {
                line.match_indices(open)
                    .filter(|(at, _)| {
                        let rest = line[at + open.len()..].trim_start().trim_start_matches('&');
                        let token: String = rest
                            .chars()
                            .scan(0i32, |depth, c| {
                                match c {
                                    '(' => *depth += 1,
                                    ')' if *depth == 0 => return None,
                                    ')' => *depth -= 1,
                                    c if is_ident(c) || c == '.' || c == ':' => {}
                                    _ => return None,
                                }
                                Some(c)
                            })
                            .collect();
                        token.split('.').any(|segment| segment == "user_zomboid_dir")
                    })
                    .count()
            })
            .sum()
    }

    fn old_uses(text: &str) -> usize {
        text.lines()
            .filter(|l| !l.trim_start().starts_with("//"))
            .map(|l| old_calls(l) + raw_paths(l))
            .sum()
    }

    #[test]
    fn the_counter_sees_raw_uses_and_old_calls() {
        assert_eq!(old_uses("let p = Path::new(&paths.user_zomboid_dir).join(\"x\");"), 1);
        assert_eq!(old_uses("PathBuf::from(user_zomboid_dir.trim())"), 1);
        assert_eq!(old_uses("Path::new( &crate::vfs::studio_paths().user_zomboid_dir)"), 1);
        assert_eq!(old_uses("Path::new(&paths.workshop_dir), user_zomboid_dir"), 0);
        assert_eq!(old_uses("PathBuf::from(saved_user_zomboid_dir())"), 0);
        assert_eq!(old_uses("mod_info::get_existing_user_zomboid_dirs(&p).into_iter().chain(get_all_user_zomboid_dirs(\"\"))"), 2);
        assert_eq!(old_uses("pub fn get_all_user_zomboid_dirs(user_zomboid_dir: &str) -> Vec<PathBuf> {"), 0);
        assert_eq!(old_uses("/// use `get_all_user_zomboid_dirs` here"), 0);
    }

    fn src_root() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("src")
    }

    fn walk(dir: &Path, prefix: &str, out: &mut std::collections::BTreeMap<String, usize>) {
        let mut entries: Vec<_> = std::fs::read_dir(dir).unwrap().flatten().collect();
        entries.sort_by_key(|e| e.file_name());
        for e in entries {
            let name = e.file_name().to_string_lossy().to_string();
            let path = e.path();
            if path.is_dir() {
                walk(&path, &format!("{}{}/", prefix, name), out);
            } else if name.ends_with(".rs") && !(prefix.is_empty() && name == "zomboid_folder.rs") {
                let n = old_uses(&std::fs::read_to_string(&path).unwrap());
                if n > 0 {
                    out.insert(format!("{}{}", prefix, name), n);
                }
            }
        }
    }

    const HOME_LOOKUPS_NOT_FOR_ZOMBOID: [(&str, usize); 7] = [
        ("diagnostics/mod.rs", 1),
        ("disk_usage.rs", 1),
        ("integrity.rs", 1),
        ("server_manager/dedicated.rs", 2),
        ("server_manager/java_mods.rs", 1),
        ("studio_home/app.rs", 1),
        ("vfs/mod.rs", 1),
    ];

    fn home_lookups(dir: &Path, prefix: &str, out: &mut std::collections::BTreeMap<String, usize>) {
        for e in std::fs::read_dir(dir).unwrap().flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let path = e.path();
            if path.is_dir() {
                home_lookups(&path, &format!("{}{}/", prefix, name), out);
            } else if name.ends_with(".rs") && !(prefix.is_empty() && name == "zomboid_folder.rs") {
                let n = std::fs::read_to_string(&path).unwrap().matches("dirs_next::home_dir()").count();
                if n > 0 {
                    out.insert(format!("{}{}", prefix, name), n);
                }
            }
        }
    }

    #[test]
    fn every_zomboid_home_lookup_goes_through_this_module() {
        let mut now = std::collections::BTreeMap::new();
        home_lookups(&src_root(), "", &mut now);
        let allowed: std::collections::BTreeMap<String, usize> =
            HOME_LOOKUPS_NOT_FOR_ZOMBOID.iter().map(|(f, n)| (f.to_string(), *n)).collect();
        assert_eq!(now, allowed, "look up the home folder with zomboid_folder::home, which tests point at a temp folder");
    }

    #[test]
    fn no_raw_zomboid_folder_use_is_left() {
        let mut now = std::collections::BTreeMap::new();
        walk(&src_root(), "", &mut now);
        assert!(now.is_empty(), "go through zomboid_folder::resolve or chosen instead: {:?}", now);
    }
}
