use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{collections::{BTreeMap, BTreeSet}, io::Read, path::Path};

const RULES: &[(&str, &[&str])] = &[
    ("invalid_mod_info require_spaced outside_version_range not_for_build", &["gameStates/ChooseGameInfo", "core/GameVersion", "ZomboidFileSystem"]),
    ("require_cycle missing_dependency dependency_unavailable load_before_order load_after_order", &["ZomboidFileSystem","gameStates/ChooseGameInfo","modding/ActiveMods"]),
    ("file_conflict_on_purpose shadowed_copy", &["ZomboidFileSystem","modding/ActiveMods"]),
    ("mod_storage_name", &["Lua/LuaManager$GlobalObject","ZomboidFileSystem","util/StringUtils","FileRoot","Lua/GameFile","Lua/ModStorage"]),
    ("api_missing", &["Lua/LuaManager","Lua/LuaEventManager","@methods","@lua"]),
    ("java_link_broken", &["@methods"]),
    ("java_patch_overlap", &["@classes"]),
    ("translation_conflict", &["core/Translator","@translations"]),
    ("script_definition_conflict script_definition_stale", &["scripting/ScriptManager","@scripts"]),
    ("function_overridden", &["Lua/LuaManager","@lua"]),
];

#[derive(Default)]
struct Snapshot {
    files: BTreeMap<String, [u8;32]>,
    methods: BTreeSet<String>,
}

fn digest(mut reader: impl Read, left: &mut u64) -> Option<Vec<u8>> {
    let mut data=Vec::new();
    let limit=(*left).min(16*1024*1024);
    (&mut reader).take(limit+1).read_to_end(&mut data).ok()?;
    if data.len() as u64>limit {return None}
    *left-=data.len() as u64;
    Some(data)
}

fn snapshot(dir:&Path) -> Option<Snapshot> {
    let mut result=Snapshot::default();
    let jar=dir.join("projectzomboid.jar");
    let file=std::fs::File::open(&jar).ok()?;
    let before=file.metadata().ok()?;
    let mut zip=zip::ZipArchive::new(std::io::BufReader::new(file)).ok()?;
    let mut left=512*1024*1024;
    for i in 0..zip.len() {
        let f=zip.by_index(i).ok()?;
        let name=f.name().to_owned();
        if !name.starts_with("zombie/") || !name.ends_with(".class") {continue}
        let data=digest(f,&mut left)?;
        let class=name.strip_suffix(".class")?;
        for method in crate::java_links::declared_methods(&data)? {
            result.methods.insert(format!("{class}#{method}"));
        }
        if result.files.insert(name,Sha256::digest(data).into()).is_some(){return None}
    }
    if !result.files.contains_key("zombie/ZomboidFileSystem.class"){return None}
    for (folder,ext) in [("media/lua","lua"),("media/scripts","txt")] {
        let mut count=0;
        for entry in walkdir::WalkDir::new(dir.join(folder)).follow_root_links(false) {
            let e=entry.ok()?;
            if e.path_is_symlink(){return None}
            if !e.file_type().is_file(){continue}
            let rel=e.path().strip_prefix(dir).ok()?.to_str()?.replace('\\',"/");
            if !rel.to_ascii_lowercase().ends_with(&format!(".{ext}")) && !rel.contains("/Translate/"){continue}
            let bytes=digest(std::fs::File::open(e.path()).ok()?,&mut left)?;
            result.files.insert(rel,Sha256::digest(bytes).into());
            count+=1;
        }
        if count==0 {return None}
    }
    let after=std::fs::metadata(jar).ok()?;
    (before.len()==after.len() && before.modified().ok()?==after.modified().ok()?).then_some(result)
}

#[derive(Serialize,Debug)]
struct Delta {
    added:Vec<String>,
    removed:Vec<String>,
    changed:Vec<String>,
}
#[derive(Serialize,Debug)]
struct Review {
    rules:String,
    sources:Vec<String>,
}
#[derive(Serialize,Debug)]
pub struct Report {
    classes:Delta,
    media:Delta,
    added_methods:Vec<String>,
    removed_methods:Vec<String>,
    review:Vec<Review>,
    unmapped:Vec<String>,
}

fn compare(a:&Snapshot,b:&Snapshot)->Report {
    let delta=|java:bool| {
        let select=|name:&str| name.starts_with("zombie/")==java;
        Delta {
            added:b.files.keys().filter(|k|select(k)&&!a.files.contains_key(*k)).cloned().collect(),
            removed:a.files.keys().filter(|k|select(k)&&!b.files.contains_key(*k)).cloned().collect(),
            changed:a.files.iter().filter(|(k,v)|select(k)&&b.files.get(*k).is_some_and(|x|x!=*v)).map(|(k,_)|k.clone()).collect(),
        }
    };
    let classes=delta(true);
    let media=delta(false);
    let added_methods:Vec<_>=b.methods.difference(&a.methods).cloned().collect();
    let removed_methods:Vec<_>=a.methods.difference(&b.methods).cloned().collect();
    let all=|d:&Delta|d.added.iter().chain(&d.removed).chain(&d.changed).cloned().collect::<Vec<_>>();
    let java=all(&classes);
    let files=all(&media);
    let mut review=Vec::new();
    let mut mapped=BTreeSet::new();
    for &(rules,triggers) in RULES {
        let mut sources=Vec::new();
        for &key in triggers {
            let affected=match key {
                "@methods"=>!added_methods.is_empty()||!removed_methods.is_empty(),
                "@classes"=>!java.is_empty(),
                "@lua"=>files.iter().any(|x|x.starts_with("media/lua/")&&!x.contains("/Translate/")),
                "@translations"=>files.iter().any(|x|x.contains("/Translate/")),
                "@scripts"=>files.iter().any(|x|x.starts_with("media/scripts/")),
                _=>{
                    let prefix=format!("zombie/{key}");
                    let mut found=false;
                    for path in &java {
                        if path.strip_prefix(&prefix).is_some_and(|s|s==".class"||s.starts_with('$')) {
                            mapped.insert(path.clone());
                            found=true;
                        }
                    }
                    found
                }
            };
            if affected {sources.push(key.to_owned())}
        }
        if !sources.is_empty(){review.push(Review{rules:rules.to_owned(),sources})}
    }
    let unmapped=java.into_iter().filter(|k|!mapped.contains(k)).collect();
    Report{classes,media,added_methods,removed_methods,review,unmapped}
}

#[tauri::command]
pub fn doctor_build_impact_cmd(frozen:String)->Result<Report, String>{
    static LOCK:std::sync::Mutex<()>=std::sync::Mutex::new(());
    let _lock=LOCK.try_lock().map_err(|_|"busy")?;
    let dir=Path::new(&frozen);
    let installed=crate::vfs::trusted_install_dir();
    if installed.is_empty() || !super::load_config().frozen.contains(&frozen) || super::freeze::read_record(dir).is_none(){return Err("source".into())}
    pair(dir,Path::new(&installed))
}

fn pair(dir:&Path,installed:&Path)->Result<Report,String>{
    let a=snapshot(dir).ok_or("source")?;
    let b=snapshot(installed).ok_or("target")?;
    Ok(compare(&a,&b))
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn method_and_body_changes_are_distinct(){
        let mut a=Snapshot::default();
        let mut b=Snapshot::default();
        let name="zombie/Lua/LuaManager$GlobalObject.class";
        a.files.insert(name.into(),[1;32]);
        b.files.insert(name.into(),[2;32]);
        assert!(compare(&a,&a).review.is_empty());
        let r=compare(&a,&b);
        assert!(r.review.iter().any(|x|x.rules=="mod_storage_name"));
        assert!(!r.review.iter().any(|x|x.rules=="java_link_broken"));
        a.methods.insert("zombie/Foo#test()I".into());
        b.methods.insert("zombie/Foo#test()V".into());
        b.files.insert("zombie/Other.class".into(),[0;32]);
        a.files.insert("media/scripts/file.txt".into(),[0;32]);
        let r=compare(&a,&b);
        assert_eq!(r.unmapped,["zombie/Other.class"]);
        assert_eq!(r.removed_methods,["zombie/Foo#test()I"]);
        assert_eq!(r.added_methods,["zombie/Foo#test()V"]);
        assert!(r.review.iter().any(|x|x.rules.contains("script_definition_conflict")));
    }

    #[test]
    #[ignore]
    fn local_profile_pair(){
        let root=std::env::var("STUDIO_PROFILE_TEST").unwrap();
        let workshop=std::env::var("STUDIO_WORKSHOP_TEST").unwrap();
        let mut lists=Vec::new();
        for (var,version,expected) in [("STUDIO_FROZEN","42.22.2",42022),("STUDIO_INSTALLED","42.23.0",42023)]{
            let install=std::env::var(var).unwrap();
            let jar=Path::new(&install).join("projectzomboid.jar");
            assert_eq!(crate::load_order::mod_info::jar_game_version(&jar),Some(expected));
            let dir=Path::new(&root).join(version);
            let active=crate::load_order::ini_parser::try_parse_default_txt(&dir.join("mods/default.txt")).unwrap();
            assert!(!active.is_empty());
            let cat=crate::catalog::build_catalog_readonly(&workshop,dir.to_str().unwrap(),Some(expected));
            let report=crate::catalog::health_report(&cat,&active);
            let mut counts=BTreeMap::new();
            for i in report.issues{*counts.entry(i.code).or_insert(0)+=1;}
            let scripts=crate::scripts::script_definition_conflicts_from(&cat,&active,&install);
            let translations=crate::translations::translation_conflicts(&cat,&active,Some("EN"));
            println!("{version} patch={:?} active={} scripts={} translations={} {counts:?}",cat.game_patch,active.len(),scripts.len(),translations.len());
            lists.push(active);
        }
        assert_eq!(lists[0],lists[1]);
    }

    #[test]
    #[ignore]
    fn local_pair(){
        let path=std::env::var("STUDIO_FROZEN").unwrap();
        let installed=std::env::var("STUDIO_INSTALLED").unwrap();
        assert!(super::super::freeze::read_record(Path::new(&path)).is_some());
        let report=pair(Path::new(&path),Path::new(&installed)).unwrap();
        println!("{}",serde_json::to_string(&report).unwrap());
    }
}
