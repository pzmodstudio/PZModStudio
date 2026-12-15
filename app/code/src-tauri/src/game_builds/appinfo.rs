//! The game's Steam branches from the Steam client's own cache, `<Steam>/appcache/appinfo.vdf`
//! (binary KeyValues, formats 27 to 29): offline, no login, the names Steam shows under Betas.

use crate::game_news::branches::Branch;
use std::collections::BTreeMap;
use std::path::Path;

const APP_ID: u32 = 108600;

#[derive(Debug, Clone, PartialEq)]
pub enum Kv {
    Str(String),
    Map(BTreeMap<String, Kv>),
}

impl Kv {
    fn get(&self, key: &str) -> Option<&Kv> {
        match self {
            Kv::Map(m) => m.get(key).or_else(|| m.iter().find(|(k, _)| k.eq_ignore_ascii_case(key)).map(|(_, v)| v)),
            Kv::Str(_) => None,
        }
    }
    fn str(&self, key: &str) -> Option<&str> {
        match self.get(key)? {
            Kv::Str(s) => Some(s),
            Kv::Map(_) => None,
        }
    }
}

struct Reader<'a> {
    d: &'a [u8],
    p: usize,
    strings: Option<Vec<String>>,
}

impl Reader<'_> {
    fn take(&mut self, n: usize) -> Option<&[u8]> {
        let s = self.d.get(self.p..self.p.checked_add(n)?)?;
        self.p += n;
        Some(s)
    }
    fn u8(&mut self) -> Option<u8> {
        self.take(1).map(|b| b[0])
    }
    fn u32(&mut self) -> Option<u32> {
        self.take(4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }
    fn u64(&mut self) -> Option<u64> {
        self.take(8).map(|b| u64::from_le_bytes(b.try_into().unwrap_or([0; 8])))
    }
    fn cstr(&mut self) -> Option<String> {
        let end = self.d.get(self.p..)?.iter().position(|&b| b == 0)?;
        let s = String::from_utf8_lossy(&self.d[self.p..self.p + end]).to_string();
        self.p += end + 1;
        Some(s)
    }
    fn key(&mut self) -> Option<String> {
        match &self.strings {
            Some(_) => {
                let i = self.u32()? as usize;
                self.strings.as_ref()?.get(i).cloned()
            }
            None => self.cstr(),
        }
    }
    fn map(&mut self, depth: u32) -> Option<BTreeMap<String, Kv>> {
        if depth > 32 {
            return None;
        }
        let mut out = BTreeMap::new();
        loop {
            let t = self.u8()?;
            if t == 8 {
                return Some(out);
            }
            let k = self.key()?;
            let v = match t {
                0 => Kv::Map(self.map(depth + 1)?),
                1 => Kv::Str(self.cstr()?),
                2 | 3 | 4 | 6 => Kv::Str(self.u32()?.to_string()),
                7 | 10 => Kv::Str(self.u64()?.to_string()),
                _ => return None,
            };
            out.insert(k, v);
        }
    }
}

/// The KeyValues record of one app, or None when the file has no such app or another format.
pub fn app_record(d: &[u8], app: u32) -> Option<Kv> {
    let mut r = Reader { d, p: 0, strings: None };
    let magic = r.u32()?;
    let _universe = r.u32()?;
    let (header, bin_sha) = match magic {
        0x0756_4427 => (8usize, false),
        0x0756_4428 => (8, true),
        0x0756_4429 => {
            let off = r.u64()? as usize;
            let mut s = Reader { d, p: off, strings: None };
            let n = s.u32()?;
            let mut table = Vec::with_capacity(n.min(1 << 20) as usize);
            for _ in 0..n {
                table.push(s.cstr()?);
            }
            r.strings = Some(table);
            (16, true)
        }
        _ => return None,
    };
    r.p = header;
    loop {
        let id = r.u32()?;
        if id == 0 {
            return None;
        }
        let size = r.u32()? as usize;
        let body = r.p;
        if id == app {
            // info_state, last_updated, pics token, sha1, change number, binary sha1
            r.p = body + 4 + 4 + 8 + 20 + 4 + if bin_sha { 20 } else { 0 };
            if r.u8()? != 0 {
                return None;
            }
            let _root = r.key()?;
            return r.map(0).map(Kv::Map);
        }
        r.p = body.checked_add(size)?;
    }
}

/// Every branch of the game Steam lists, newest change first; branches behind a password are left out.
pub fn branches_from(d: &[u8]) -> Vec<Branch> {
    let Some(rec) = app_record(d, APP_ID) else { return Vec::new() };
    let Some(Kv::Map(list)) = rec.get("depots").and_then(|d| d.get("branches")) else { return Vec::new() };
    let mut out: Vec<Branch> = list
        .iter()
        .filter(|(_, b)| b.str("pwdrequired").is_none_or(|p| p == "0"))
        .filter_map(|(name, b)| {
            Some(Branch {
                name: name.clone(),
                build_id: b.str("buildid")?.to_string(),
                time_updated: b.str("timeupdated").and_then(|t| t.parse().ok()).unwrap_or(0),
                description: b.str("description").unwrap_or("").to_string(),
            })
        })
        .collect();
    out.sort_by(|a, b| b.time_updated.cmp(&a.time_updated));
    out
}

/// What Steam's depot for Windows says a full build takes, in bytes.
pub fn depot_size(d: &[u8]) -> Option<u64> {
    app_record(d, APP_ID)?.get("depots")?.get("108604")?.str("maxsize")?.parse().ok()
}

pub fn appinfo_path() -> Option<std::path::PathBuf> {
    Some(crate::vfs::steam_path()?.join("appcache").join("appinfo.vdf"))
}

type Cached = (std::path::PathBuf, u64, Option<std::time::SystemTime>, Vec<Branch>);
static CACHE: std::sync::Mutex<Option<Cached>> = std::sync::Mutex::new(None);

/// The branches in this PC's Steam cache (empty when Steam or the file is not there); read again
/// only when the file changed (it can be large on a PC with many games).
pub fn read_branches() -> Vec<Branch> {
    let Some(path) = appinfo_path() else { return Vec::new() };
    let Ok(meta) = std::fs::metadata(&path) else { return Vec::new() };
    let (len, modified) = (meta.len(), meta.modified().ok());
    if let Ok(g) = CACHE.lock() {
        if let Some((p, l, m, b)) = g.as_ref() {
            if *p == path && *l == len && *m == modified {
                return b.clone();
            }
        }
    }
    let branches = read_file(&path).map(|d| branches_from(&d)).unwrap_or_default();
    if let Ok(mut g) = CACHE.lock() {
        *g = Some((path, len, modified, branches.clone()));
    }
    branches
}

pub fn read_file(path: &Path) -> Option<Vec<u8>> {
    if cfg!(test) || path.as_os_str().is_empty() {
        return None;
    }
    std::fs::read(path).ok()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// A v29 appinfo.vdf with one app; `kv` is written with string-table keys.
    pub fn v29(app: u32, branches: &[(&str, &str, u32, Option<&str>)]) -> Vec<u8> {
        let mut strings: Vec<String> = Vec::new();
        let key = |s: &str, strings: &mut Vec<String>| -> [u8; 4] {
            let i = strings.iter().position(|x| x == s).unwrap_or_else(|| {
                strings.push(s.to_string());
                strings.len() - 1
            });
            (i as u32).to_le_bytes()
        };
        let mut kv: Vec<u8> = vec![0];
        kv.extend(key("appinfo", &mut strings));
        kv.push(0);
        kv.extend(key("depots", &mut strings));
        kv.push(0);
        kv.extend(key("108604", &mut strings));
        kv.push(1);
        kv.extend(key("maxsize", &mut strings));
        kv.extend(b"10230000000\0");
        kv.push(8);
        kv.push(0);
        kv.extend(key("branches", &mut strings));
        for (name, build, t, desc) in branches {
            kv.push(0);
            kv.extend(key(name, &mut strings));
            kv.push(1);
            kv.extend(key("buildid", &mut strings));
            kv.extend(format!("{}\0", build).as_bytes());
            kv.push(2);
            kv.extend(key("timeupdated", &mut strings));
            kv.extend(t.to_le_bytes());
            if let Some(d) = desc {
                kv.push(1);
                kv.extend(key("description", &mut strings));
                kv.extend(format!("{}\0", d).as_bytes());
            }
            if *name == "secret" {
                kv.push(2);
                kv.extend(key("pwdrequired", &mut strings));
                kv.extend(1u32.to_le_bytes());
            }
            kv.push(8);
        }
        kv.extend([8, 8, 8, 8]);
        let mut entry = Vec::new();
        entry.extend([0u8; 4 + 4 + 8 + 20 + 4 + 20]);
        entry.extend(&kv);
        let mut d = Vec::new();
        d.extend(0x0756_4429u32.to_le_bytes());
        d.extend(1u32.to_le_bytes());
        d.extend(0u64.to_le_bytes());
        // another app first, skipped by its size
        d.extend(7u32.to_le_bytes());
        d.extend(3u32.to_le_bytes());
        d.extend([1, 2, 3]);
        d.extend(app.to_le_bytes());
        d.extend((entry.len() as u32).to_le_bytes());
        d.extend(entry);
        d.extend(0u32.to_le_bytes());
        let table_at = d.len() as u64;
        d[8..16].copy_from_slice(&table_at.to_le_bytes());
        d.extend((strings.len() as u32).to_le_bytes());
        for s in strings {
            d.extend(s.as_bytes());
            d.push(0);
        }
        d
    }

    #[test]
    fn branches_come_from_the_binary_cache_without_password_ones() {
        let d = v29(108600, &[("public", "26486631", 1794233005, None), ("pre-release", "27118762", 1796300000, Some("Pre-release testing")), ("secret", "1", 5, None)]);
        let b = branches_from(&d);
        assert_eq!(b.iter().map(|b| b.name.as_str()).collect::<Vec<_>>(), ["pre-release", "public"]);
        assert_eq!((b[0].build_id.as_str(), b[0].description.as_str()), ("27118762", "Pre-release testing"));
        assert_eq!(depot_size(&d), Some(10_230_000_000));
        assert!(branches_from(&v29(380870, &[("public", "1", 1, None)])).is_empty());
        assert!(branches_from(b"not a cache").is_empty());
    }
}
