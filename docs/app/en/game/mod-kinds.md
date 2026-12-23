---
id: mod-kinds
part: game
version: 2
order: 1
aliases: mod types, where mods live, workshop folder, mods folder, local mods, kinds
help: 
related: folders, fixed-copies, kept-versions, cache, mod-list
---
# Where mods live

The game reads mods from two places: Steam's Workshop folder and `Zomboid/mods`. Which kind a mod is decides where it sits, who keeps it up to date and whether the game loads it. [Show me](show:open.modKinds)

![The folder map, with the Studio's data, the Zomboid folder and the Workshop folder](img:folder-map)
*Where the game and Studio keep things on one PC, as the Studio's folder map draws it.*

## Kinds and places

| Kind | Place | Who updates it | Game loads it |
| --- | --- | --- | --- |
| Workshop (Steam) | Steam's Workshop folder | Steam, by itself | Yes |
| Mods folder | `Zomboid/mods` | Nobody: they stay as they were put | Yes |
| Your own mods, linked in | A link in `Zomboid/mods` to your folder | You | Yes |
| Studio's own mods | `Zomboid/mods` | The Studio | Yes |
| [Copies of Workshop mods](wiki:fixed-copies) | `Zomboid/mods` | Nobody: they stay old when Steam updates | Yes |
| [Kept versions](wiki:kept-versions) | `Zomboid/PZModStudio_Versions` | The Studio | No |

> A link looks like a folder, but its files live elsewhere. Deleting a link removes only the link.

## If a folder moves

- **A mod folder is renamed or moved?** The game finds a mod by the id inside it, not by the folder name, so renaming changes nothing. Moving it out of `Zomboid/mods` hides it from the game and the Studio. Leave Workshop folders alone: Steam owns them.
- **The Zomboid folder moves?** Tell the Studio the new place in Settings: it adopts the data it keeps there. A junction left at the old place is followed by both. See [the folder map](wiki:folders).

## If something goes away

- **A Workshop mod is unsubscribed?** Steam deletes its folder and the mod leaves your lists at the next check. A save that used it may miss its things. A version the Studio kept stays.
- **A copy is deleted?** The game plays the Workshop original again, if you are still subscribed. Nothing else changes.
- **A kept version is removed?** The mod and your current game stay. It is permanent: you cannot go back to that version.
