use super::MapFolder;
use serde::Serialize;
use std::{collections::{BTreeMap, BTreeSet}, fs, io::Read, path::Path};

#[derive(Serialize)]
pub struct Report {
    id: String,
    folder: String,
    cells: usize,
    errors: usize,
    warnings: usize,
    issues: Vec<(bool, String, String)>,
}

impl Report {
    fn issue(&mut self, error: bool, code: &str, detail: &str) {
        if error { self.errors += 1 } else { self.warnings += 1 }
        if self.issues.len() < 100 {
            self.issues.push((error, code.to_string(), detail.to_string()));
        }
    }
}

fn part(name: &str) -> Option<(u8, &str)> {
    if let Some(s) = name.strip_suffix(".lotheader") { return Some((1, s)); }
    if let Some(s) = name.strip_suffix(".lotpack") { return Some((2, s.strip_prefix("world_").unwrap_or(""))); }
    name.strip_prefix("chunkdata_")?.strip_suffix(".bin").map(|s| (4, s))
}

pub fn has_parts(dir: &Path) -> bool {
    fs::read_dir(dir).into_iter().flatten().flatten().any(|e| part(&e.file_name().to_string_lossy().to_ascii_lowercase()).is_some())
}

fn coords(stem: &str) -> Option<[i32; 2]> {
    let (x,y) = stem.split_once('_')?;
    let xy = [x.parse().ok()?, y.parse().ok()?];
    (format!("{}_{}", xy[0], xy[1]) == stem).then_some(xy)
}

fn spawn_range(text: &str, side: i32, report: &mut Report) {
    for (line, raw) in text.lines().enumerate() {
        let raw = raw.split("--").next().unwrap_or_default();
        for field in raw.split([',', '{', '}', ';']) {
            let Some((k, v)) = field.split_once('=') else { continue };
            if matches!(k.trim(), "posX" | "posY") {
                if let Ok(n) = v.trim().parse::<i32>() {
                    if !(0..side).contains(&n) {
                        report.issue(false, "range", &format!("spawnpoints.lua:{} · {}={} (0–{})", line+1, k.trim(), n, side-1));
                    }
                }
            }
        }
    }
}

fn identical_header(path: &Path, original: &Path, len: u64) -> bool {
    if !fs::symlink_metadata(original).is_ok_and(|m| m.is_file() && m.len()==len) { return false; }
    let (Ok(mut a),Ok(mut b))=(fs::File::open(path),fs::File::open(original)) else {return false};
    let (mut left,mut right)=([0;8192],[0;8192]);
    let mut remaining=len;
    while remaining>0 {
        let n=remaining.min(8192) as usize;
        if a.read_exact(&mut left[..n]).is_err() || b.read_exact(&mut right[..n]).is_err() || left[..n]!=right[..n] {return false;}
        remaining-=n as u64;
    }
    true
}

pub fn check(dir: &Path, id: String, folder: String, build: Option<u32>, maps: &[MapFolder], base: &Path) -> Report {
    let mut r = Report { id, folder, cells: 0, errors: 0, warnings: 0, issues: Vec::new() };
    let Ok(entries) = fs::read_dir(dir) else { r.issue(true,"unreadable","."); return r };
    let mut names = BTreeSet::new();
    for entry in entries {
        match entry {
            Ok(e) => { names.insert(e.file_name().to_string_lossy().into_owned()); }
            Err(_) => r.issue(true,"unreadable","."),
        }
    }
    let mut parts = BTreeMap::<[i32;2], u8>::new();
    let mut lots = BTreeSet::new();
    for name in ["map.info", "objects.lua", "spawnpoints.lua"] {
        if !names.contains(name) {
            if name != "spawnpoints.lua" { r.issue(name == "map.info","missing",name); }
            continue;
        }
        let p = dir.join(name);
        if !fs::symlink_metadata(&p).is_ok_and(|m| m.is_file()) { r.issue(true,"unreadable",name); continue; }
        if name == "objects.lua" {
            if fs::metadata(&p).is_ok_and(|m| m.len()==0) { r.issue(false,"empty",name); }
            continue;
        }
        let mut text = String::new();
        if fs::File::open(p).and_then(|f| f.take(1_048_577).read_to_string(&mut text)).is_err() {
            r.issue(false,"unreadable",name);
            continue;
        }
        if text.len() > 1_048_576 { r.issue(false,"large",name); continue; }
        let text = text.trim_start_matches('\u{feff}').trim();
        if text.is_empty() { r.issue(name=="map.info","empty",name); continue; }
        if name == "map.info" {
            let fields = || text.lines().filter_map(|l| l.trim().split_once('='));
            if !fields().any(|(k,v)| k.trim()=="title" && !v.trim().is_empty()) { r.issue(false,"title",name); }
            for (_,v) in fields().filter(|(k,_)| k.trim()=="lots") {
                lots.extend(v.split(';').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()));
            }
        } else if name == "spawnpoints.lua" {
            if !crate::diff_engine::lua::validate_lua_syntax(text).is_valid { r.issue(true,"syntax",name); }
            else if let Some(b) = build {
                spawn_range(text, if b >= 42000 {256} else {300}, &mut r);
            }
        }
    }
    for name in names {
        let lower = name.to_ascii_lowercase();
        let Some((flag,stem)) = part(&lower) else { continue };
        let Some(cell) = coords(stem) else { r.issue(true,"filename",&name); continue };
        if lower != name { r.issue(false,"case",&name); }
        let bits = parts.entry(cell).or_default();
        if *bits & flag != 0 { r.issue(true,"duplicate",&name); }
        *bits |= flag;
        let p = dir.join(&name);
        match fs::symlink_metadata(&p) {
            Ok(m) if m.is_file() && m.len()==0 => r.issue(true,"empty",&name),
            Ok(m) if m.is_file() => {
                if flag == 1 && dir != base && identical_header(&p, &base.join(&name), m.len()) { r.issue(false,"vanilla",&name); }
                if flag != 4 && build.is_some_and(|b| (42000..43000).contains(&b)) {
                    let mut magic = [0u8;4];
                    if fs::File::open(p).and_then(|mut f| f.read_exact(&mut magic)).is_err() { r.issue(true,"unreadable",&name); }
                    else if &magic != if flag==1 { b"LOTH" } else { b"LOTP" } { r.issue(false,"format",&name); }
                }
            }
            _ => r.issue(true,"unreadable",&name),
        }
    }
    if parts.is_empty() { r.issue(false,"noCells","."); return r; }
    for (&[x,y], bits) in &parts {
        if bits & 1 == 0 { r.issue(true,"missing",&format!("{x}_{y}.lotheader")); }
        if bits & 2 == 0 { r.issue(true,"missing",&format!("world_{x}_{y}.lotpack")); }
        if bits & 4 == 0 { r.issue(false,"missing",&format!("chunkdata_{x}_{y}.bin")); }
        if bits & 3 == 3 { r.cells += 1; }
    }
    for m in maps.iter().filter(|m| m.active) {
        if m.dir == dir || (!r.id.is_empty() && r.id == m.mod_id) || lots.contains(&m.folder) || m.lots.contains(&r.folder) { continue; }
        let common: Vec<_> = m.cells.iter().filter(|xy| parts.contains_key(*xy)).collect();
        if let Some([x,y]) = common.first() {
            r.issue(false,"overlap",&format!("{} · {} · {},{} (×{})", m.mod_id, m.folder, x,y,common.len()));
        }
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn export_checks_are_read_only_and_build_aware() {
        let root = std::env::temp_dir().join(format!("studio-map-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        fs::create_dir(&root).unwrap();
        let base = root.join("Vanilla");
        let inspect = |b| check(&root, "Example".into(), "Town".into(), Some(b), &[], &base);
        assert!(inspect(42023).issues.iter().any(|i| i.1=="noCells"));
        for (f,data) in [("map.info","title=Town"),("objects.lua","return {}"),("spawnpoints.lua","function SpawnPoints() return {{posX=256,posY=255}} end"),("42_40.lotheader","LOTH"),("world_42_40.lotpack","LOTP"),("chunkdata_42_40.bin","123")] {
            fs::write(root.join(f),data).unwrap();
        }
        assert!(inspect(41078).issues.is_empty());
        assert_eq!(inspect(42023).issues[0].1,"range");
        let mut other = MapFolder { folder:"Other".into(), mod_id:"Other".into(), mod_name:"Other".into(), workshop_id:None, title:String::new(),active:true, cells:vec![[42,40]],over_vanilla:0,dir:Default::default(),lots:vec![] };
        let over = |m| check(&root,"Example".into(),"Town".into(),Some(41078),&[m],&base).warnings;
        assert_eq!(over(other.clone()),1);
        other.lots.push("Town".into());
        assert_eq!(over(other),0);
        fs::create_dir(&base).unwrap();
        fs::write(base.join("42_40.lotheader"),"LOTH").unwrap();
        assert_eq!(inspect(41078).issues[0].1,"vanilla");
        fs::write(base.join("42_40.lotheader"),"LOTx").unwrap();
        assert!(inspect(41078).issues.is_empty());
        fs::remove_file(root.join("42_40.lotheader")).unwrap();
        fs::write(root.join("world_42_40.lotpack"),"").unwrap();
        fs::write(root.join("spawnpoints.lua"),"function (").unwrap();
        fs::write(root.join("wrong.lotheader"),"bad").unwrap();
        assert!(has_parts(&root));
        let r = inspect(42023);
        for kind in ["missing","empty","filename","syntax"] { assert!(r.issues.iter().any(|i| i.1==kind)); }
        assert!(!root.join("42_40.lotheader").exists());
        fs::remove_dir_all(root).unwrap();
    }
}
