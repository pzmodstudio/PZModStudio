---
id: mod-kinds
part: studio
version: 1
aliases: mod types, where mods live, workshop folder, mods folder, local mods, kinds
help: 
related: folders, fixed-copies, kept-versions, cache, mod-list
---
# Kinds of mods

Where each kind of mod lives on this PC, who keeps it up to date, and whether the game loads it. [Show me](show:open.modKinds)

## Workshop (Steam)

Mods you subscribed to. Steam downloads and updates them by itself.

- **Kind and place**: Steam's Workshop folder (steamapps/workshop/content/108600)
- **Who updates it**: Steam, by itself
- **Game loads it**: Yes

## Mods folder

Mods put in Zomboid/mods by hand or by another tool. Nothing updates them.

- **Kind and place**: Zomboid/mods
- **Who updates it**: Nobody: they stay as they were put there
- **Game loads it**: Yes

## Your own mods, linked in

Mods you are making. The entry in Zomboid/mods only points to where they really are.

- **Kind and place**: A link in Zomboid/mods to another folder
- **Who updates it**: You: the real folder is yours
- **Game loads it**: Yes

## Studio's own mods

Small mods the Studio adds and updates so the game and the Studio can talk.

- **Kind and place**: Zomboid/mods
- **Who updates it**: The Studio
- **Game loads it**: Yes

## Copies of Workshop mods

A copy of a Workshop mod. It does not update: when Steam updates the original, the copy stays old.

- **Kind and place**: Zomboid/mods
- **Who updates it**: Nobody: when Steam updates the original, the copy stays behind
- **Game loads it**: Yes

## Kept versions

Older versions of your Workshop mods, saved by the Studio. The game does not load them.

- **Kind and place**: The Studio's versions folder (Zomboid/PZModStudio_Versions)
- **Who updates it**: The Studio, by itself
- **Game loads it**: No

## What happens if…

- **A mod folder is renamed or moved?** The game finds a mod by the id inside it, not by its folder name, so renaming a folder in Zomboid/mods changes nothing. Moving it out of Zomboid/mods hides it from the game and the Studio. Leave Workshop folders alone: Steam owns them and may download them again.
- **The Zomboid folder moves?** Tell the Studio the new place in Settings: it adopts the data it keeps there (profiles, notes, kept versions). If a junction is left at the old place, the game and the Studio follow it to the real folder.
- **A Workshop mod is unsubscribed?** Steam deletes its folder, and the mod leaves your lists at the next check. A save that used it may miss its things. A version the Studio kept of it stays.
- **A copy is deleted?** The game plays the Workshop original again, if you are still subscribed to it. Nothing else changes.
- **A kept version is removed?** The mod and your current game stay as they are. It is permanent: you can no longer go back to that version.
