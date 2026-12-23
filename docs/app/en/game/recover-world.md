---
id: recover-world
part: game
version: 2
order: 12
aliases: partida perdida, save missing, apop, db, pre-release, recovery, restore, recuperar partida, A missing save after an update
related: play-builds, save-mod-list, backups, saves
---
# A missing save after an update

Project Zomboid 42.23.0 · Test world

Close the game. Keep the original and make a verified copy. Record the build, branch and active data directory. Game files and user data are separate.

## Try it

Select the data root containing Saves. The layout is Saves/Sandbox/WorldName/mods.txt. If you see apop, db or map files as separate saves, go up to the root. Copy the complete world under its mode in a separate test root.

## What to check

Compare the save list with the profile and required versions. Load only the duplicate. Check character, inventory and map before continuing. For a downgrade use the untouched older backup.

If Continue is missing, open Load and select the world by name. A recovered world can appear in Load even when it is not the last played world for this data folder. If the list is empty, check the folder depth and map_ver.bin.

## Continue

- [Switch builds](help:play-builds)
- [Profiles and a save's own list](help:save-mod-list)
- [Backups](help:backups)
- [Saves](help:saves)
