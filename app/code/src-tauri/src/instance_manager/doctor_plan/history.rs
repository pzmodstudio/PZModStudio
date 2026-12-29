use super::*;
use crate::mod_meta::{LINK_META_FILE, META_FILE};

const INVALID: &str = "doctor_history_invalid";
type Hash = [u8; 32];

#[derive(Serialize, Deserialize)]
struct Receipt {
    version: u8,
    profile: String,
    stamp: String,
    label: String,
    metadata: bool,
    files: Vec<(Option<Hash>, Hash)>,
    previous: Option<Hash>,
}

#[derive(Serialize)]
pub struct Ticket {
    pub(super) folder: String,
    pub(super) label: String,
    pub(super) metadata: bool,
}

fn digest(bytes: &[u8]) -> Hash {
    use sha2::{Digest, Sha256};
    Sha256::digest(bytes).into()
}

fn root(z: &Path) -> PathBuf {
    z.studio("PZModStudio_Backups").join("DoctorPlans")
}

fn head(z: &Path, profile: &str) -> Result<PathBuf, String> {
    instance_file_path(&root(z), profile)?;
    Ok(root(z).join(format!("history-{profile}.json")))
}

fn parse(bytes: &[u8], profile: &str) -> Result<Receipt, String> {
    let receipt: Receipt = serde_json::from_slice(bytes).map_err(|_| INVALID)?;
    if receipt.version != 1
        || receipt.profile != profile
        || receipt.label.trim().is_empty()
        || receipt
            .stamp
            .parse::<u128>()
            .map(|n| n.to_string())
            .ok()
            .as_ref()
            != Some(&receipt.stamp)
        || receipt.files.len() != if receipt.metadata { 2 } else { 4 }
        || (!receipt.metadata && receipt.files.iter().any(|(old, _)| old.is_none()))
    {
        return Err(INVALID.into());
    }
    Ok(receipt)
}

pub(super) fn latest(z: &Path, profile: &str) -> Result<Option<Ticket>, String> {
    let Some(bytes) = maybe_read(&head(z, profile)?)? else {
        return Ok(None);
    };
    let receipt = parse(&bytes, profile)?;
    Ok(Some(Ticket {
        folder: root(z).join(receipt.stamp).display().to_string(),
        label: receipt.label,
        metadata: receipt.metadata,
    }))
}

fn targets(z: &Path, profile: &str, metadata: bool) -> Result<Vec<PathBuf>, String> {
    Ok(if metadata {
        vec![z.studio(META_FILE), z.join("Lua").join(LINK_META_FILE)]
    } else {
        vec![
            instance_file_path(&z.studio("PZModStudio_Instances"), profile)?,
            z.studio("PZModStudio_MasterLoadOrder.json"),
            z.join("Lua").join(crate::studio_link::LINK_FILE),
            z.join("mods/default.txt"),
        ]
    })
}

pub(super) fn remember(
    z: &Path,
    profile: &str,
    label: &str,
    mut changes: Vec<Change>,
    ready: impl Fn() -> bool,
) -> Result<String, String> {
    let path = head(z, profile)?;
    let old = maybe_read(&path)?;
    if let Some(bytes) = &old {
        parse(bytes, profile)?;
    }
    let metadata = changes.len() == 2;
    require(
        !label.trim().is_empty()
            && changes
                .iter()
                .map(|c| &c.path)
                .eq(targets(z, profile, metadata)?.iter()),
    )?;
    let stamp = timestamp()?;
    let receipt = Receipt {
        version: 1,
        profile: profile.into(),
        stamp: stamp.clone(),
        label: label.into(),
        metadata,
        files: changes
            .iter()
            .map(|c| {
                (
                    c.old.as_deref().map(digest),
                    digest(c.new.as_deref().unwrap_or_default()),
                )
            })
            .collect(),
        previous: old.as_deref().map(digest),
    };
    changes.push(Change {
        path,
        old,
        new: Some(serde_json::to_vec(&receipt).map_err(|_| INVALID)?),
    });
    commit_at(&root(z), &stamp, &changes, ready)
}

fn original(folder: &Path, path: &Path, hash: Option<Hash>) -> Result<Option<Vec<u8>>, String> {
    let file = folder.join(path.file_name().ok_or(INVALID)?);
    if let Some(hash) = hash {
        let bytes = read(&file).map_err(|_| INVALID)?;
        if digest(&bytes) != hash {
            return Err(INVALID.into());
        }
        Ok(Some(bytes))
    } else {
        if read(&file.with_extension("absent")).map_err(|_| INVALID)? != b"absent" {
            return Err(INVALID.into());
        }
        Ok(None)
    }
}

pub(super) fn restore(
    z: &Path,
    profile: &str,
    folder: &str,
    ready: impl Fn() -> bool,
) -> Result<String, String> {
    let _held = lock_profiles(z)?;
    let _list = crate::file_lock::hold_store(z, "mod_list.lock")?;
    let _meta = crate::file_lock::hold_store(z, "mod_meta.lock")?;
    let (active, inst) = find_active(&z.studio("PZModStudio_Instances")).ok_or(STALE)?;
    require(
        inst.id == profile
            && !hunt_running(z)
            && active == instance_file_path(&z.studio("PZModStudio_Instances"), profile)?,
    )?;
    let path = head(z, profile)?;
    let old = read(&path).map_err(|_| INVALID)?;
    let ticket = parse(&old, profile)?;
    let source = root(z).join(ticket.stamp);
    require(source.display().to_string() == folder)?;
    let mut changes = Vec::new();
    for (file, (before, after)) in targets(z, profile, ticket.metadata)?
        .into_iter()
        .zip(ticket.files)
    {
        let current = read(&file)?;
        require(digest(&current) == after)?;
        changes.push(Change {
            new: original(&source, &file, before)?,
            path: file,
            old: Some(current),
        });
    }
    let previous = original(&source, &path, ticket.previous)?;
    if let Some(bytes) = &previous {
        parse(bytes, profile)?;
    }
    changes.push(Change {
        path,
        old: Some(old),
        new: previous,
    });
    commit(&root(z), &changes, ready)
}
