use super::{Env, Pointer, FALLBACK_FILE, POINTER_FILE, pointed, read_pointer};
use crate::load_order::ini_parser::atomic_write;
use crate::snapshots::place::same_path;
use std::{fs, path::{Path, PathBuf}};

fn inspect(dir: Option<&Path>, file: &str, portable: bool) -> Result<Option<PathBuf>, &'static str> {
    let Some(dir) = dir else { return Ok(None) };
    let path = dir.join(file);
    if !path.try_exists().map_err(|_| "invalid")? {
        return Ok(None);
    }
    let p = read_pointer(&path).ok_or("invalid")?;
    let target = pointed(&p, portable.then_some(dir));
    if !p.home.is_empty() && target.is_none() {
        return Err("invalid");
    }
    Ok(target)
}

fn check(env: &Env) -> Result<(), &'static str> {
    let primary = inspect(env.exe_dir.as_deref(), POINTER_FILE, true)?;
    let fallback = inspect(env.config_dir.as_deref(), FALLBACK_FILE, false)?;
    if let (Some(a), Some(b)) = (&primary, &fallback) {
        if !same_path(a,b) {
            return Err("conflict");
        }
    }
    if let Some(root) = primary.or(fallback) {
        fs::read_dir(&root).map_err(|_| "missing")?;
        for name in ["settings", "zomboid"] {
            let p = root.join(name);
            if p.try_exists().map_err(|_| "missing")? {
                fs::read_dir(&p).map_err(|_| "missing")?;
            }
        }
    }
    Ok(())
}

pub(super) fn problem(env: &Env) -> Option<String> {
    check(env).err().map(str::to_string)
}

pub(super) fn require(env: &Env) -> Result<(), String> {
    check(env).map_err(|id| format!("recovery: {id}"))
}

fn saved(file: &Path) -> Result<Option<Vec<u8>>, String> {
    match fs::read(file) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(_) => Err("recovery: invalid".into()),
    }
}

fn restore(file: &Path, previous: Option<Vec<u8>>) -> Result<(), String> {
    if saved(file)? == previous {
        return Ok(());
    }
    match previous {
        Some(data) => atomic_write(file,data),
        None => fs::remove_file(file),
    }.map_err(|_| "recovery: invalid".to_string())
}

fn commit(env: &Env, home: Option<&Path>, write: impl FnOnce(&Env,&Pointer) -> Result<(),String>) -> Result<String,String> {
    let fallback = env.config_dir.as_ref().ok_or("recovery: invalid")?.join(FALLBACK_FILE);
    let backup = saved(&fallback)?;
    let primary = env.exe_dir.as_ref().map(|d| d.join(POINTER_FILE));
    let original = primary.as_deref().map(saved).transpose()?.flatten();
    let mut answer = super::answer(env);
    answer.moving_to.clear();
    answer.declined = home.is_none();
    answer.home = home.map(super::s).unwrap_or_default();
    let change = || {
        let location = if let Some(root) = home {
            super::moving::write_pointer(env, root)?
        } else {
            if let Some(file) = primary.as_ref().filter(|_| original.is_some()) {
                fs::remove_file(file).or_else(|_| atomic_write(file, "{}")).map_err(|_| "recovery: invalid")?;
            }
            super::s(&fallback)
        };
        write(env,&answer)?;
        require(env)?;
        if read_pointer(&fallback).as_ref() != Some(&answer) || super::resolve(env).home.as_deref() != home {
            return Err("recovery: invalid".into());
        }
        Ok(location)
    };
    let result = change();
    if result.is_err() {
        let a = primary.as_ref().map(|p| restore(p,original)).transpose();
        let b = restore(&fallback,backup);
        super::reload();
        a?;
        b?;
    }
    result
}

pub(super) fn switch(env: &Env, home: Option<&Path>) -> Result<String,String> {
    commit(env, home, super::write_answer)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio_home::tests::{put,tmp};

    #[test]
    fn missing_and_conflicting_locations_need_recovery() {
        let t=tmp("root-health");
        let env=Env{exe_dir:Some(t.0.join("exe")),config_dir:Some(t.0.join("cfg")),..Default::default()};
        assert_eq!(problem(&env),None);
        let a=t.0.join("a");
        let file=t.0.join("exe").join(POINTER_FILE);
        put(&file,&serde_json::json!({"home":a}).to_string());
        assert_eq!(problem(&env).as_deref(),Some("missing"));
        assert!(!a.exists());
        fs::create_dir_all(&a).unwrap();
        assert_eq!(problem(&env),None);
        put(&t.0.join("cfg").join(FALLBACK_FILE),&serde_json::json!({"home":t.0.join("b")}).to_string());
        assert_eq!(problem(&env).as_deref(),Some("conflict"));
        put(&file,"{");
        assert_eq!(problem(&env).as_deref(),Some("invalid"));
    }

    #[test]
    fn both_pointers_roll_back_if_the_second_write_fails() {
        let t=tmp("rollback-pointers");
        let env=Env{exe_dir:Some(t.0.join("exe")),config_dir:Some(t.0.join("cfg")),..Default::default()};
        let a=t.0.join("a");
        let b=t.0.join("b");
        fs::create_dir_all(&a).unwrap();
        fs::create_dir_all(&b).unwrap();
        fs::create_dir_all(t.0.join("exe")).unwrap();
        switch(&env,Some(&a)).unwrap();
        let files=[t.0.join("exe").join(POINTER_FILE),t.0.join("cfg").join(FALLBACK_FILE)];
        let before=files.each_ref().map(|p|fs::read(p).unwrap());
        for target in [None,Some(b.as_path())] {
            assert!(commit(&env,target,|e,p| {
                super::super::write_answer(e,p)?;
                Err("failed".into())
            }).is_err());
            assert_eq!(files.each_ref().map(|p|fs::read(p).unwrap()),before);
            assert_eq!(problem(&env),None);
        }
    }
}
