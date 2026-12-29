use super::*;
use crate::profile_saves::{self as saves, transfer};

pub(super) fn memory(count: usize) -> u64 {
    crate::game_memory::recommend(
        count,
        None,
        false,
        false,
        crate::game_memory::total_memory_mb()
            .map(|n| n / 2)
            .unwrap_or(4096),
    )
}

fn get(dir: &std::path::Path, id: &str) -> Result<AppInstance, String> {
    read_instance(&instance_file_path(dir, id)?)
        .filter(|p| p.id == id)
        .ok_or_else(|| "profile".into())
}

#[tauri::command]
pub fn copy_profile_data(
    user_zomboid_dir: String,
    source_id: String,
    target_id: Option<String>,
    name: Option<String>,
    settings: bool,
    worlds: Vec<String>,
    confirmed: bool,
) -> Result<AppInstance, String> {
    if !confirmed {
        return Err("confirm".into());
    }
    let z = crate::zomboid_folder::resolve(&user_zomboid_dir)?;
    let _held = lock_profiles(&z)?;
    let dir = get_instances_dir(&user_zomboid_dir)?;
    let source = if source_id == saves::SHARED {
        None
    } else {
        Some(get(&dir, &source_id)?)
    };
    let from = source
        .as_ref()
        .map(|p| saves::set_of(p.own_saves, &p.id))
        .unwrap_or_else(|| saves::SHARED.into());
    if let Some(id) = target_id {
        let target = get(&dir, &id)?;
        if !target.own_saves || target.is_active {
            return Err("target".into());
        }
        transfer::transfer(&z, &from, &id, settings, &worlds)?;
        return Ok(target);
    }
    let mut profile = source.ok_or("profile")?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let id = next_profile_id(&dir, now.as_millis())?;
    profile.id = id.clone();
    profile.name = name.unwrap_or_default().trim().to_owned();
    if profile.name.is_empty() {
        return Err("name".into());
    }
    profile.is_active = false;
    profile.created_at = now.as_secs().to_string();
    profile.last_played_build = None;
    profile.own_saves = true;
    profile.game_memory_mb = profile
        .game_memory_mb
        .or_else(|| crate::game_memory::read_last_chosen(&z))
        .or_else(|| Some(memory(profile.active_mod_ids.len())));
    profile.with_link();
    let store = saves::store_of(&z, &id)?;
    if store.exists() {
        return Err("occupied".into());
    }
    transfer::transfer(&z, &from, &id, true, &worlds)?;
    write_instance(&instance_file_path(&dir, &id)?, &profile)?;
    Ok(profile)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fresh_duplicate_migrate_and_transfer() {
        let _home = crate::zomboid_folder::empty_test_home();
        let z = crate::zomboid_folder::home().unwrap().join("Zomboid");
        let user = z.to_string_lossy().into_owned();
        let _chosen = crate::zomboid_folder::test_chosen(&user);
        fs::create_dir_all(z.join("mods")).unwrap();
        fs::create_dir_all(z.join("Saves/Sandbox/World")).unwrap();
        fs::create_dir_all(z.join("Saves/Multiplayer/Server")).unwrap();
        fs::write(z.join("Saves/Sandbox/World/map.bin"), "original").unwrap();
        fs::write(z.join("options.ini"), "old").unwrap();
        let mut legacy =
            create_instance(user.clone(), "Existing".into(), None, vec![], vec![]).unwrap();
        legacy.own_saves = false;
        let dir = get_instances_dir(&user).unwrap();
        write_instance(&instance_file_path(&dir, &legacy.id).unwrap(), &legacy).unwrap();
        let new = create_instance(
            user.clone(),
            "Fresh".into(),
            None,
            vec!["A".into()],
            vec!["A".into()],
        )
        .unwrap();
        assert!(new.own_saves && new.game_memory_mb.is_some());
        activate_instance(user.clone(), new.id.clone()).unwrap();
        assert_eq!(fs::read_to_string(z.join("options.ini")).unwrap().trim(), "version=8");
        assert!(saves::worlds_of(&z, &new.id).is_empty());
        assert!(z.join("Saves/Multiplayer/Server").exists());
        fs::write(z.join("options.ini"), "fresh").unwrap();
        let selected = vec!["Sandbox/World".to_string()];
        set_own_saves(user.clone(), legacy.id.clone(), true, selected.clone()).unwrap();
        let folder = z
            .join("PZModStudio_Backups/ProfileSettings")
            .join(&legacy.id);
        let backup = fs::read_dir(folder)
            .unwrap()
            .map(Result::unwrap)
            .find(|entry| entry.file_name().to_string_lossy().starts_with("migration-"))
            .unwrap()
            .path();
        assert_eq!(
            fs::read_to_string(backup.join("Settings/options.ini")).unwrap(),
            "old"
        );
        assert_eq!(
            fs::read_to_string(backup.join("Saves/Sandbox/World/map.bin")).unwrap(),
            "original"
        );
        assert!(backup.join("profile.json").is_file());
        let copy = copy_profile_data(
            user.clone(),
            legacy.id.clone(),
            None,
            Some("Copy".into()),
            true,
            selected.clone(),
            true,
        )
        .unwrap();
        assert_eq!(copy.active_mod_ids, legacy.active_mod_ids);
        assert_eq!(copy.load_order, legacy.load_order);
        assert!(copy.own_saves && !copy.is_active);
        activate_instance(user.clone(), copy.id.clone()).unwrap();
        assert_eq!(fs::read_to_string(z.join("options.ini")).unwrap(), "old");
        fs::write(z.join("Saves/Sandbox/World/map.bin"), "edited").unwrap();
        assert!(copy_profile_data(
            user.clone(),
            copy.id.clone(),
            Some(new.id.clone()),
            None,
            true,
            vec!["Multiplayer/Server".into()],
            true
        )
        .is_err());
        assert!(copy_profile_data(
            user.clone(),
            copy.id.clone(),
            Some(new.id.clone()),
            None,
            true,
            selected.clone(),
            false
        )
        .is_err());
        copy_profile_data(
            user.clone(),
            copy.id.clone(),
            Some(new.id.clone()),
            None,
            true,
            selected.clone(),
            true,
        )
        .unwrap();
        copy_profile_data(
            user.clone(),
            copy.id.clone(),
            Some(new.id.clone()),
            None,
            false,
            selected,
            true,
        )
        .unwrap();
        activate_instance(user.clone(), legacy.id).unwrap();
        assert_eq!(
            fs::read_to_string(z.join("Saves/Sandbox/World/map.bin")).unwrap(),
            "original"
        );
        activate_instance(user, new.id.clone()).unwrap();
        assert_eq!(saves::worlds_of(&z, &new.id).len(), 2);
        assert_eq!(
            fs::read_to_string(z.join("Saves/Sandbox/World/map.bin")).unwrap(),
            "edited"
        );
        assert_eq!(fs::read_to_string(z.join("options.ini")).unwrap(), "old");
    }

    #[test]
    #[ignore]
    fn prepare_clean_game_check() {
        let root =
            std::env::temp_dir().join(format!("pz-independent-check-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let _home = crate::zomboid_folder::test_home(&root);
        let z = root.join("player").join("Zomboid");
        fs::create_dir_all(z.join("mods")).unwrap();
        let user = z.to_string_lossy().into_owned();
        let _chosen = crate::zomboid_folder::test_chosen(&user);
        fs::write(z.join("options.ini"), "pzms-control").unwrap();
        let new = create_instance(user.clone(), "Fresh".into(), None, vec![], vec![]).unwrap();
        activate_instance(user, new.id).unwrap();
        assert_eq!(fs::read_to_string(z.join("options.ini")).unwrap().trim(), "version=8");
        assert!(z.join("mods/reset-mods-42_00.txt").is_file());
        eprintln!("clean-game-folder={}", z.display());
    }
}
