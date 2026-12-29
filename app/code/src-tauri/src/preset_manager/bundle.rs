use super::*;
use crate::{
    instance_manager::{self, AppInstance},
    patch_generator as merger,
    studio_mods::is_package,
    vfs::StudioPaths,
};
use std::collections::HashSet;

#[derive(Debug, Serialize, Deserialize)]
pub struct Bundle {
    #[serde(flatten)]
    preset: ModPreset,
    #[serde(default)]
    packages: Vec<Attachment>,
}

#[derive(Debug, Serialize, Deserialize)]
struct Attachment {
    id: String,
    position: usize,
    sources: Vec<String>,
    files: Vec<merger::MergedFilePayload>,
}

fn validate(files: &[merger::MergedFilePayload]) -> Result<(), String> {
    let mut seen = HashSet::new();
    if files.is_empty() {
        return Err("bundle.invalid".into());
    }
    for file in files {
        let path = &file.relative_path;
        if !path.starts_with("media/")
            || path.contains('\\')
            || path.split('/').any(|part| {
                part.is_empty()
                    || part.ends_with([' ', '.'])
                    || part.contains(':')
                    || part.chars().any(char::is_control)
            })
            || !matches!(
                path.to_ascii_lowercase().rsplit('.').next(),
                Some("lua" | "txt" | "json" | "xml" | "tiles" | "properties" | "csv")
            )
            || !seen.insert(path.to_lowercase())
        {
            return Err("bundle.invalid".into());
        }
    }
    Ok(())
}

#[tauri::command]
pub fn share_profile(
    paths: StudioPaths,
    profile_id: String,
    packages: Vec<String>,
    sandbox_preset: Option<String>,
    include_fixes: bool,
    file_path: String,
) -> Result<(), String> {
    let user = &paths.user_zomboid_dir;
    let profile = instance_manager::list_instances(user.clone())?
        .into_iter()
        .find(|p| p.id == profile_id)
        .ok_or("bundle.invalid")?;
    let root = crate::zomboid_folder::resolve(user)?.join("mods");
    let mut seen = HashSet::new();
    let mut attachments = Vec::new();
    let mut order = Vec::new();
    for id in profile.load_order.iter().chain(&profile.active_mod_ids) {
        if !profile.active_mod_ids.contains(id) || !seen.insert(id) {
            continue;
        }
        if !is_package(id) {
            order.push(id.clone());
            continue;
        }
        if !packages.contains(id) {
            continue;
        }
        let dir = root.join(merger::to_package_folder(id)?);
        if merger::package_owner(&dir).as_deref() != Some(&profile.id) {
            return Err("bundle.invalid".into());
        }
        let meta: merger::MasterPatchMetadata = fs::read(dir.join("patch_metadata.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .ok_or("bundle.invalid")?;
        if !meta.is_packaged {
            return Err("bundle.invalid".into());
        }
        let mut files = meta
            .merged_file_paths
            .into_iter()
            .map(|path| merger::MergedFilePayload {
                relative_path: path.replace('\\', "/"),
                content: String::new(),
            })
            .collect::<Vec<_>>();
        validate(&files)?;
        let base = dir
            .join("media")
            .canonicalize()
            .map_err(|_| "bundle.invalid")?;
        for file in &mut files {
            let path = merger::safe_join(&dir, &file.relative_path)?
                .canonicalize()
                .map_err(|_| "bundle.invalid")?;
            if !path.starts_with(&base) {
                return Err("bundle.invalid".into());
            }
            file.content = fs::read_to_string(path).map_err(|_| "bundle.invalid")?;
        }
        attachments.push(Attachment {
            id: id.clone(),
            position: order.len() + attachments.len(),
            sources: meta.packaged_mod_ids,
            files,
        });
    }
    if attachments.len() != packages.len() || order.is_empty() {
        return Err("bundle.invalid".into());
    }
    let mods = order
        .iter()
        .map(|id| PresetModEntry {
            mod_id: id.clone(),
            name: id.clone(),
            workshop_id: None,
            enabled: true,
            version: None,
            updated_at: None,
        })
        .collect();
    let preset = stamp(
        &paths,
        ModPreset {
            id: format!("profile_{}", profile.id),
            name: profile.name,
            description: profile.description,
            author: None,
            created_at: profile.created_at,
            mods,
            load_order: order,
            game_version: None,
            sandbox: None,
            fixes: vec![],
        },
        sandbox_preset,
        Some(include_fixes),
    )?;
    let data = serde_json::to_string(&Bundle {
        preset,
        packages: attachments,
    })
    .map_err(|e| e.to_string())?;
    crate::load_order::ini_parser::atomic_write(Path::new(&file_path), data)
        .map_err(|e| e.to_string())
}

fn install(
    dir: &Path,
    attachment: &Attachment,
    profile: &AppInstance,
    id: &str,
) -> Result<(), String> {
    let name = crate::studio_mods::package_title(&attachment.id);
    let info =
        format!("name={name}\nid={id}\nmodversion=1.0.0\nposter=poster.png\nicon=icon.png\n");
    let png = merger::get_preview_png_bytes();
    let write = |path: &Path, data: &[u8]| fs::write(path, data).map_err(|e| e.to_string());
    fs::create_dir_all(dir.join("common")).map_err(|e| e.to_string())?;
    for base in [dir.to_path_buf(), dir.join("42")] {
        fs::create_dir_all(&base).map_err(|e| e.to_string())?;
        write(&base.join("mod.info"), info.as_bytes())?;
        for icon in ["poster.png", "icon.png"] {
            write(&base.join(icon), &png)?;
        }
        for file in &attachment.files {
            let target = merger::safe_join(&base, &file.relative_path)?;
            fs::create_dir_all(target.parent().ok_or("bundle.invalid")?)
                .map_err(|e| e.to_string())?;
            write(&target, file.content.as_bytes())?;
        }
    }
    let meta = serde_json::json!({"built_for_profile_id":profile.id,"built_for_profile_name":profile.name,"is_packaged":true,"created_at":profile.created_at,"packaged_mod_ids":attachment.sources,"merged_file_paths":attachment.files.iter().map(|f|&f.relative_path).collect::<Vec<_>>()});
    write(
        &dir.join("patch_metadata.json"),
        meta.to_string().as_bytes(),
    )
}

#[tauri::command]
pub fn receive_profile(
    user_zomboid_dir: String,
    bundle: Bundle,
    trusted: bool,
) -> Result<AppInstance, String> {
    let Bundle { preset, packages } = bundle;
    if !packages.is_empty() && !trusted {
        return Err("bundle.invalid".into());
    }
    let root = crate::zomboid_folder::resolve(&user_zomboid_dir)?.join("mods");
    let existing = instance_manager::list_instances(user_zomboid_dir.clone())?;
    let mut name = preset.name.trim().to_string();
    let mut suffix = 2;
    while existing.iter().any(|p| p.name.eq_ignore_ascii_case(&name)) {
        name = format!("{} ({suffix})", preset.name.trim());
        suffix += 1;
    }
    let mut order = Vec::new();
    for id in preset
        .load_order
        .iter()
        .chain(preset.mods.iter().map(|m| &m.mod_id))
    {
        if !is_package(id)
            && !order.contains(id)
            && preset.mods.iter().any(|m| m.enabled && &m.mod_id == id)
        {
            order.push(id.clone());
        }
    }
    if order.is_empty()
        || order
            .iter()
            .any(|id| id.is_empty() || id.chars().any(char::is_control))
    {
        return Err("bundle.invalid".into());
    }
    let mut ids = Vec::new();
    let mut last = None;
    for item in &packages {
        validate(&item.files)?;
        if !is_package(&item.id)
            || item.id.chars().any(char::is_control)
            || merger::to_package_folder(&item.id)? != item.id
            || item.position > order.len()
            || last.is_some_and(|p| p >= item.position)
        {
            return Err("bundle.invalid".into());
        }
        last = Some(item.position);
        let mut id = item.id.clone();
        let mut n = 2;
        while root.join(&id).exists()
            || ids
                .iter()
                .any(|other: &String| other.eq_ignore_ascii_case(&id))
        {
            id = format!("{}_{n}", item.id);
            n += 1;
        }
        order.insert(item.position, id.clone());
        ids.push(id);
    }
    let mut created = Vec::new();
    let result = instance_manager::create_with_packages(
        user_zomboid_dir,
        name,
        preset.description,
        order.clone(),
        order,
        |profile| {
            for (id, item) in ids.iter().zip(&packages) {
                fs::create_dir_all(&root).map_err(|e| e.to_string())?;
                let path = root.join(id);
                fs::create_dir(&path).map_err(|e| e.to_string())?;
                created.push(path.clone());
                install(&path, item, profile, id)?;
            }
            Ok(())
        },
    );
    if result.is_err() {
        for path in created {
            let _ = fs::remove_dir_all(path);
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio_home::StudioJoin;

    #[test]
    fn only_merged_text_in_media() {
        for path in [
            "../bad.lua",
            "media/../bad.lua",
            "media/x.dll",
            "media/x.lua:ads",
            "media//x.lua",
            "media/./x.lua",
        ] {
            assert!(validate(&[merger::MergedFilePayload {
                relative_path: path.into(),
                content: String::new()
            }])
            .is_err());
        }
    }

    #[test]
    #[ignore]
    fn isolated_profile_roundtrip() {
        let root = std::env::temp_dir().join(std::env::var("PZ_BUNDLE_LAB").unwrap());
        assert!(root.starts_with(std::env::temp_dir()) && root.join("lab.marker").exists());
        let source = root.join("sender");
        let target = root.join("receiver");
        let profile: AppInstance =
            serde_json::from_slice(&fs::read(root.join("profile.json")).unwrap()).unwrap();
        let dir = source.studio("PZModStudio_Instances");
        fs::create_dir_all(&dir).unwrap();
        fs::copy(
            root.join("profile.json"),
            dir.join(format!("{}.json", profile.id)),
        )
        .unwrap();
        let packages: Vec<_> = profile
            .active_mod_ids
            .iter()
            .filter(|id| is_package(id))
            .cloned()
            .collect();
        let mut paths = crate::vfs::studio_paths();
        paths.workshop_dir = std::env::var("PZ_BUNDLE_WS").unwrap();
        paths.user_zomboid_dir = source.to_string_lossy().into_owned();
        let out = root.join("friends.pzpack").to_string_lossy().into_owned();
        share_profile(
            paths.clone(),
            profile.id.clone(),
            packages.clone(),
            None,
            false,
            out.clone(),
        )
        .unwrap();
        let bundle = super::super::import_preset_file(out.clone()).unwrap();
        assert_eq!(packages.len(), bundle.packages.len());
        assert!(!packages.is_empty());
        let user = target.to_string_lossy().into_owned();
        assert!(receive_profile(
            user.clone(),
            super::super::import_preset_file(out.clone()).unwrap(),
            false
        )
        .is_err());
        let made = receive_profile(user.clone(), bundle, true).unwrap();
        assert!(!made.is_active);
        assert_eq!(made.active_mod_ids.len(), profile.active_mod_ids.len());
        let original: Vec<_> = profile
            .load_order
            .iter()
            .filter(|id| profile.active_mod_ids.contains(id))
            .cloned()
            .collect();
        assert_eq!(made.load_order, original);
        for id in &packages {
            let dest = target.join("mods").join(id);
            assert_eq!(
                merger::package_owner(&dest).as_deref(),
                Some(made.id.as_str())
            );
            let meta: merger::MasterPatchMetadata =
                serde_json::from_slice(&fs::read(dest.join("patch_metadata.json")).unwrap())
                    .unwrap();
            for path in &meta.merged_file_paths {
                assert_eq!(
                    fs::read(dest.join("42").join(path)).unwrap(),
                    fs::read(source.join("mods").join(id).join(path)).unwrap()
                );
            }
            println!("verified {id}: {}", meta.merged_file_paths.len());
        }
        let again = receive_profile(
            user.clone(),
            super::super::import_preset_file(out).unwrap(),
            true,
        )
        .unwrap();
        assert_ne!(made.name, again.name);
        assert!(packages
            .iter()
            .all(|id| again.active_mod_ids.contains(&format!("{id}_2"))));
        fs::write(
            root.join("received.json"),
            serde_json::to_string_pretty(&made).unwrap(),
        )
        .unwrap();
        fs::write(
            target.join("mods/default.txt"),
            crate::load_order::ini_parser::build_default_txt(&made.load_order, &[]),
        )
        .unwrap();
    }
}
