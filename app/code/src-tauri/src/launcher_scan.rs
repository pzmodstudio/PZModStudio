use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Default)]
pub struct LauncherReport {
    pub path: String,
    pub sha256: String,
    pub signature: String,
    pub publisher: Option<String>,
    pub defender: String,
    pub jars: u32,
    pub dlls: u32,
    pub flags: Vec<String>,
    pub partial: bool,
    pub incomplete_hashes: bool,
    pub fingerprint: String,
}

impl LauncherReport {
    pub fn allowed(&self) -> bool {
        matches!(self.defender.as_str(), "skipped" | "clear")
            && matches!(self.signature.as_str(), "valid" | "unsigned" | "unknown")
    }
}

fn absolute_exe(path: &str) -> bool {
    let b = path.as_bytes();
    b.len() > 6
        && b[0].is_ascii_alphabetic()
        && b[1] == b':'
        && matches!(b[2], b'/' | b'\\')
        && path.to_ascii_lowercase().ends_with(".exe")
        && !path.chars().any(char::is_control)
        && !path[3..].contains(['*', '?', '"', '<', '>', '|', ':'])
        && path[3..]
            .split(['/', '\\'])
            .all(|s| !s.is_empty() && !s.ends_with(['.', ' ']))
}

#[cfg(windows)]
fn fixed_disk(path: &str) -> bool {
    let root = [u16::from(path.as_bytes()[0]), 58, 92, 0];
    unsafe { windows_sys::Win32::Storage::FileSystem::GetDriveTypeW(root.as_ptr()) == 3 }
}

#[cfg(not(windows))]
fn fixed_disk(_: &str) -> bool {
    false
}

fn regular_file(path: &Path) -> Option<File> {
    let meta = path.symlink_metadata().ok()?;
    if !meta.is_file() || crate::platform::is_reparse_meta(&meta) {
        return None;
    }
    let mut opts = File::options();
    opts.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        use windows_sys::Win32::Storage::FileSystem::{
            FILE_FLAG_OPEN_REPARSE_POINT, FILE_SHARE_READ,
        };
        opts.share_mode(FILE_SHARE_READ)
            .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT);
    }
    let file = opts.open(path).ok()?;
    let now = file.metadata().ok()?;
    (now.is_file() && !crate::platform::is_reparse_meta(&now)).then_some(file)
}

fn pe_header(file: &mut (impl Read + Seek)) -> Option<()> {
    let mut header = [0; 64];
    file.read_exact(&mut header).ok()?;
    if &header[..2] != b"MZ" {
        return None;
    }
    let offset = u32::from_le_bytes(header[60..].try_into().ok()?);
    if !(64..=1_048_576).contains(&offset) {
        return None;
    }
    file.seek(SeekFrom::Start(offset.into())).ok()?;
    file.read_exact(&mut header).ok()?;
    let characteristics = u16::from_le_bytes([header[22], header[23]]);
    file.rewind().ok()?;
    (&header[..4] == b"PE\0\0" && characteristics & 0x2002 == 2).then_some(())
}

pub fn lock(path: &str) -> Result<File, String> {
    if !cfg!(windows) {
        return Err("unsupported".into());
    }
    if !absolute_exe(path) || !fixed_disk(path) {
        return Err("path".into());
    }
    let exe = Path::new(path);
    let mut part = std::path::PathBuf::new();
    for c in exe.components() {
        part.push(c);
        if matches!(c, std::path::Component::Normal(_))
            && crate::platform::is_reparse_point_or_unreadable(&part)
        {
            return Err("path".into());
        }
    }
    let mut file = regular_file(exe).ok_or("read")?;
    pe_header(&mut file).ok_or("path")?;
    Ok(file)
}

fn digest(mut file: File, limit: u64) -> Option<(String, u64)> {
    let size = file.metadata().ok()?.len();
    if size > limit {
        return None;
    }
    let mut hash = Sha256::new();
    let count = std::io::copy(&mut (&mut file).take(size + 1), &mut hash).ok()?;
    (count == size).then(|| (format!("{:x}", hash.finalize()), count))
}

fn classes(
    file: impl Read + Seek,
    flags: &mut BTreeSet<String>,
    left: &mut u64,
    entries: &mut usize,
) -> Option<()> {
    let mut jar = zip::ZipArchive::new(file).ok()?;
    *entries = entries.checked_sub(jar.len())?;
    let mut complete = true;
    for i in 0..jar.len() {
        let entry = jar.by_index(i).ok()?;
        let ext = entry
            .name()
            .rsplit_once('.')
            .map(|(_, e)| e.to_ascii_lowercase())
            .unwrap_or_default();
        if matches!(ext.as_str(), "jar" | "exe" | "dll" | "so" | "dylib") {
            complete = false;
        }
        if ext != "class" {
            continue;
        }
        let size = entry.size();
        if size > 2_097_152 || size > *left {
            return None;
        }
        *left -= size;
        let mut bytes = Vec::new();
        entry.take(size + 1).read_to_end(&mut bytes).ok()?;
        if bytes.len() as u64 != size {
            return None;
        }
        if let Some(strings) = crate::security::class_strings(&bytes) {
            flags.extend(
                crate::security::scan_class("", &strings)
                    .into_iter()
                    .map(|f| f.rule),
            );
        } else {
            complete = false;
        }
    }
    complete.then_some(())
}

fn neighbors(root: &Path, report: &mut LauncherReport) {
    let mut files = Vec::new();
    let mut flags = BTreeSet::new();
    let mut budget = 384 * 1024 * 1024u64;
    let mut expanded = 64 * 1024 * 1024u64;
    let mut entries = 16_384usize;
    if let Ok(dir) = fs::read_dir(root) {
        for (index, item) in dir.enumerate() {
            if index >= 4096 || files.len() >= 96 {
                report.incomplete_hashes = true;
                break;
            }
            let Ok(item) = item else {
                report.incomplete_hashes = true;
                continue;
            };
            let path = item.path();
            let jar = match path.extension().and_then(|e| e.to_str()) {
                Some(e) if e.eq_ignore_ascii_case("jar") => true,
                Some(e) if e.eq_ignore_ascii_case("dll") => false,
                _ => continue,
            };
            if jar {
                report.jars += 1;
            } else {
                report.dlls += 1;
            }
            let Ok(name) = item.file_name().into_string() else {
                report.incomplete_hashes = true;
                continue;
            };
            let Some(mut file) = regular_file(&path) else {
                report.incomplete_hashes = true;
                continue;
            };
            let Some((sha, size)) = file
                .try_clone()
                .ok()
                .and_then(|f| digest(f, budget.min(128 * 1024 * 1024)))
            else {
                report.incomplete_hashes = true;
                continue;
            };
            budget -= size;
            files.push((name, sha));
            if jar
                && (size > 48 * 1024 * 1024
                    || file.rewind().is_err()
                    || classes(file, &mut flags, &mut expanded, &mut entries).is_none())
            {
                report.partial = true;
            }
        }
    } else {
        report.incomplete_hashes = true;
    }
    report.partial |= report.incomplete_hashes;
    report.flags = flags.into_iter().collect();
    files.sort_unstable();
    let mut hash = Sha256::new();
    hash.update(report.sha256.as_bytes());
    hash.update([u8::from(report.partial), u8::from(report.incomplete_hashes)]);
    for (name, sha) in files {
        hash.update((name.len() as u64).to_be_bytes());
        hash.update(name.as_bytes());
        hash.update(sha.as_bytes());
    }
    report.fingerprint = format!("{:x}", hash.finalize());
}

#[cfg(windows)]
fn system_dir() -> Option<std::path::PathBuf> {
    let mut path = [0u16; 512];
    let n = unsafe {
        windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW(
            path.as_mut_ptr(),
            path.len() as u32,
        )
    } as usize;
    if n == 0 || n >= path.len() {
        return None;
    }
    Some(String::from_utf16(&path[..n]).ok()?.into())
}

#[cfg(windows)]
fn signature(path: &str) -> Option<(&'static str, Option<String>)> {
    let system = system_dir()?;
    let mut cmd = std::process::Command::new(system.join(r"WindowsPowerShell\v1.0\powershell.exe"));
    crate::platform::no_window(&mut cmd);
    cmd.current_dir(&system).env("PZMS_SIGNED_FILE",path)
        .args(["-NoProfile","-NonInteractive","-Command",r#"$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $s=Get-AuthenticodeSignature -LiteralPath $env:PZMS_SIGNED_FILE; @([string]$s.Status,[string]$s.SignerCertificate.Subject) | ConvertTo-Json -Compress"#]);
    let out =
        crate::child_process::run_with_deadline(&mut cmd, crate::child_process::QUICK_TOOL).ok()?;
    if !out.status.success() {
        return None;
    }
    let [status, subject]: [String; 2] = serde_json::from_slice(&out.stdout).ok()?;
    Some(match status.as_str() {
        "Valid" => (
            "valid",
            (!subject.is_empty()).then(|| {
                subject
                    .chars()
                    .filter(|c| !c.is_control())
                    .take(256)
                    .collect()
            }),
        ),
        "NotSigned" => ("unsigned", None),
        "HashMismatch" | "NotTrusted" | "Incompatible" => ("invalid", None),
        _ => ("unknown", None),
    })
}

#[cfg(not(windows))]
fn signature(_: &str) -> Option<(&'static str, Option<String>)> {
    None
}

#[cfg(windows)]
fn defender_check(path: &str) -> Option<&'static str> {
    let program_files = std::path::PathBuf::from(std::env::var_os("ProgramFiles")?);
    let bin = program_files.join(r"Windows Defender\MpCmdRun.exe");
    let tool = bin.to_str()?;
    let _lock = lock(tool).ok()?;
    let ("valid", Some(signer)) = signature(tool)? else {
        return None;
    };
    if !signer.split(", ").any(|s| s == "O=Microsoft Corporation") {
        return None;
    }
    let mut cmd = std::process::Command::new(&bin);
    crate::platform::no_window(&mut cmd);
    cmd.current_dir(bin.parent()?).args([
        "-Scan",
        "-ScanType",
        "3",
        "-DisableRemediation",
        "-File",
        path,
    ]);
    let out =
        crate::child_process::run_with_deadline(&mut cmd, crate::child_process::SLOW_TOOL).ok()?;
    match out.status.code()? as u32 {
        0 => Some("clear"),
        0x800700e1 | 0x800700e2 => Some("detected"),
        _ => None,
    }
}

#[cfg(not(windows))]
fn defender_check(_: &str) -> Option<&'static str> {
    None
}

pub fn inspect(path: &str, defender: bool) -> Result<LauncherReport, String> {
    let guard = lock(path)?;
    let (sha256, _) =
        digest(guard.try_clone().map_err(|_| "read")?, 512 * 1024 * 1024).ok_or("read")?;
    let (signature, publisher) = signature(path).unwrap_or(("unknown", None));
    let mut report = LauncherReport {
        path: path.into(),
        sha256,
        signature: signature.into(),
        publisher,
        defender: if defender {
            defender_check(path).unwrap_or("unknown")
        } else {
            "skipped"
        }
        .into(),
        ..Default::default()
    };
    neighbors(Path::new(path).parent().ok_or("path")?, &mut report);
    Ok(report)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Cursor, Write};

    #[test]
    fn exe_must_be_an_absolute_windows_path_without_aliases() {
        assert!(absolute_exe(r"F:\Aplicaciones\Mi juego.EXE"));
        assert!(absolute_exe("D:/bin/juego.exe"));
        for bad in [
            r"X:juego.exe",
            r"\\servidor\juego.exe",
            r"\\?\C:\juego.exe",
            r"X:\juego:alt.exe",
            r"C:\..\juego.exe",
            r"Y:\test.exe.bat",
            r"X:\a.\juego.exe",
            r"C:\*.exe",
            "",
        ] {
            assert!(!absolute_exe(bad), "{bad}");
        }
    }

    #[test]
    fn signed_status_does_not_override_scan_results() {
        let mut r = LauncherReport {
            signature: "valid".into(),
            defender: "detected".into(),
            ..Default::default()
        };
        assert!(!r.allowed());
        r.defender = "unknown".into();
        assert!(!r.allowed());
        r.defender = "clear".into();
        assert!(r.allowed());
        r.signature = "invalid".into();
        assert!(!r.allowed());
    }

    #[test]
    fn dll_renamed_exe_does_not_pass() {
        let mut bytes = [0u8; 128];
        bytes[..2].copy_from_slice(b"MZ");
        bytes[60] = 64;
        bytes[64..66].copy_from_slice(b"PE");
        bytes[86] = 2;
        assert!(pe_header(&mut Cursor::new(bytes)).is_some());
        bytes[87] = 32;
        assert!(pe_header(&mut Cursor::new(bytes)).is_none());
        assert!(pe_header(&mut Cursor::new(b"MZ")).is_none());
    }

    #[test]
    fn jar_analysis_observes_budgets_and_reports_only_capabilities() {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file("Main.class", zip::write::SimpleFileOptions::default())
            .unwrap();
        let name = b"java/net/Socket";
        zip.write_all(&[
            0xca,
            0xfe,
            0xba,
            0xbe,
            0,
            0,
            0,
            55,
            0,
            2,
            1,
            0,
            name.len() as u8,
        ])
        .unwrap();
        zip.write_all(name).unwrap();
        let mut archive = zip.finish().unwrap();
        archive.rewind().unwrap();
        let mut flags = BTreeSet::new();
        let mut left = 1024;
        let mut entries = 1;
        assert!(classes(archive.clone(), &mut flags, &mut left, &mut entries).is_some());
        assert_eq!(flags, BTreeSet::from(["java_network".to_owned()]));
        assert!(classes(archive.clone(), &mut flags, &mut left, &mut entries).is_none());
        entries = 1;
        left = 2;
        assert!(classes(archive, &mut flags, &mut left, &mut entries).is_none());
    }

    #[test]
    fn sidecar_change_is_part_of_fingerprint() {
        let root = std::env::temp_dir().join(format!(
            "pz-launcher-scan-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&root).unwrap();
        let f = root.join("engine.dll");
        fs::write(&f, b"abcd").unwrap();
        let mut report = LauncherReport::default();
        neighbors(&root, &mut report);
        assert_eq!(report.dlls, 1);
        assert!(!report.partial);
        fs::write(&f, b"dcba").unwrap();
        let mut next = LauncherReport::default();
        neighbors(&root, &mut next);
        assert_ne!(report.fingerprint, next.fingerprint);
        fs::remove_file(&f).unwrap();
        fs::remove_dir(&root).unwrap();
    }
}
