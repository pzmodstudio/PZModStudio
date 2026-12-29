use super::*;

pub(super) struct Fixture(pub(super) PathBuf);

impl Fixture {
    pub(super) fn fresh() -> Self {
        let dir =
            std::env::temp_dir().join(format!("pzms-guardian-{:x}", getrandom::u64().unwrap()));
        fs::create_dir(&dir).unwrap();
        fs::write(
            dir.join("ProjectZomboid64.json"),
            r#"{"vmArgs":["-Xmx4g","-javaagent:personal.jar=do-not-show"]}"#,
        )
        .unwrap();
        Self(dir)
    }
    pub(super) fn add(&self, id: &str, extra: &str) -> PathBuf {
        let root = self.0.join("mods").join(id).join("42");
        fs::create_dir_all(&root).unwrap();
        fs::write(
            root.join("mod.info"),
            format!("id={id}\nname={id}\n{extra}\n"),
        )
        .unwrap();
        root
    }
    fn review(&self, expected: Option<&str>) -> Result<Value, String> {
        let catalog = crate::catalog::build_catalog_readonly("", &self.0.to_string_lossy(), None);
        let mods = ["Main".to_string()];
        let files = collect(&catalog, &mods, &self.0)?;
        compare(
            "profile",
            &mods,
            files,
            &self.0.join("state/one.json"),
            if expected.is_some() {
                "remember"
            } else {
                "review"
            },
            expected,
        )
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn row<'a>(data: &'a Value, kind: &str) -> &'a Value {
    data["rows"]
        .as_array()
        .unwrap()
        .iter()
        .find(|r| r["kind"] == kind)
        .unwrap()
}

#[test]
fn preflight_leaves_an_untracked_profile_alone() {
    let _home = crate::zomboid_folder::empty_test_home();
    let f = Fixture::fresh();
    let report = guardian_review_cmd(
        f.0.to_string_lossy().into_owned(),
        "untouched".into(),
        vec!["Missing".into()],
        "preflight".into(),
        None,
    )
    .unwrap();
    assert!(report.is_null());
    assert!(!f.0.join("PZModStudio_Guardian").exists());
}

#[test]
fn remembers_only_observed_hashes_and_compares_profile_scope() {
    let _home = crate::zomboid_folder::empty_test_home();
    let f = Fixture::fresh();
    let main = f.add("Main", "require=Middle");
    f.add("Middle", "require=Support");
    let lib = f.add("Support", "javaJarFile=../libs/sample.jar");
    fs::create_dir(lib.parent().unwrap().join("libs")).unwrap();
    let jar = lib.parent().unwrap().join("libs/sample.jar");
    fs::write(&jar, "first").unwrap();
    fs::write(f.add("Inactive", "").join("ignore.dll"), "unrelated").unwrap();
    let initial = f.review(None).unwrap();
    assert!(!f.0.join("state").exists());
    assert_eq!(initial["rows"].as_array().unwrap().len(), 2);
    assert_eq!(
        row(&initial, "jar")["chain"],
        json!(["Main", "Middle", "Support"])
    );
    assert_eq!(row(&initial, "jar")["state"], "initial");
    assert!(!initial.to_string().contains("do-not-show"));
    let token = initial["fingerprint"].as_str();
    let saved = f.review(token).unwrap();
    assert_eq!(row(&saved, "jar")["state"], "same");
    assert_eq!(f.review(token).unwrap_err(), "changed");
    assert_eq!(
        read(&f.0.join("state/one.json"), "other").err().unwrap(),
        "storage"
    );
    fs::write(&jar, "other").unwrap();
    assert_eq!(
        f.review(saved["fingerprint"].as_str()).unwrap_err(),
        "changed"
    );
    fs::write(main.join("new.dll"), "new").unwrap();
    fs::write(
        f.0.join("ProjectZomboid64.json"),
        r#"{"vmArgs":["-Xmx8g","-javaagent:personal.jar=do-not-show"]}"#,
    )
    .unwrap();
    let diff = f.review(None).unwrap();
    assert_eq!(row(&diff, "jar")["state"], "changed");
    assert_eq!(row(&diff, "native")["state"], "new");
    assert_eq!(row(&diff, "loader")["state"], "same");
    fs::write(
        f.0.join("ProjectZomboid64.json"),
        r#"{"vmArgs":["-Xmx8g"]}"#,
    )
    .unwrap();
    fs::write(main.join("mod.info"), "id=Main\nname=Main\n").unwrap();
    let gone = f.review(None).unwrap();
    assert_eq!(row(&gone, "loader")["state"], "changed");
    assert_eq!(row(&gone, "jar")["state"], "removed");
    assert!(row(&gone, "jar")["hash"].is_null());
}

#[test]
fn forgetting_requires_current_review_and_only_removes_this_profile_reference() {
    let f = Fixture::fresh();
    let p = f.0.join("state/one.json");
    let run = |action: &str, token: Option<&str>| compare("one", &[], vec![], &p, action, token);
    let first = run("review", None).unwrap();
    let saved = run("remember", first["fingerprint"].as_str()).unwrap();
    assert_eq!(run("forget", first["fingerprint"].as_str()).unwrap_err(), "changed");
    assert!(p.exists());
    let other = p.with_file_name("two.json");
    fs::write(&other, b"unchanged").unwrap();
    let cleared = run("forget", saved["fingerprint"].as_str()).unwrap();
    assert!(cleared["baseline"].is_null());
    assert!(!p.exists());
    assert_eq!(fs::read(other).unwrap(), b"unchanged");
}

#[test]
fn refuses_partial_records_and_corrupt_baselines() {
    let _home = crate::zomboid_folder::empty_test_home();
    let f = Fixture::fresh();
    f.add("Main", "require=Missing\njavaJarFile=../../outside.jar");
    fs::write(f.0.join("mods/outside.jar"), "not inspected").unwrap();
    let report = f.review(None).unwrap();
    assert_eq!(report["complete"], false);
    assert_eq!(row(&report, "missing")["id"], "Missing");
    assert_eq!(row(&report, "jar")["state"], "unreadable");
    assert_eq!(
        f.review(report["fingerprint"].as_str()).unwrap_err(),
        "incomplete"
    );
    assert!(!f.0.join("state").exists());
    fs::create_dir(f.0.join("state")).unwrap();
    fs::write(f.0.join("state/one.json"), b"bad").unwrap();
    assert_eq!(f.review(None).unwrap_err(), "storage");
}

#[cfg(unix)]
#[test]
fn does_not_follow_nested_links() {
    let _home = crate::zomboid_folder::empty_test_home();
    let f = Fixture::fresh();
    let dir = f.add("Main", "javaJarFile=media/java/x.jar");
    fs::create_dir(dir.join("media")).unwrap();
    fs::write(f.0.join("x.jar"), "not inspected").unwrap();
    std::os::unix::fs::symlink(&f.0, dir.join("media/java")).unwrap();
    let report = f.review(None).unwrap();
    assert_eq!(report["complete"], false);
    assert_eq!(row(&report, "jar")["state"], "unreadable");
}
