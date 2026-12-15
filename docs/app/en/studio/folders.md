---
id: folders
part: studio
version: 1
aliases: folder map, links, junction, bridge, where files are, Zomboid folder
help: settings.app.bridge, settings.app.studioHome
related: mod-kinds, backups, cache, kept-versions
---
# Folders and links

The game reads mods from two places: Steam's Workshop folder and `Zomboid/mods`. The Studio keeps its own things (settings, profiles, notes, backups, kept versions, cache) in a folder of its own, apart from what the game reads. [Show me](show:open.folderMap) opens the folder map with the real places and sizes on this PC.

## Links

An entry in `Zomboid/mods` can be a link: it looks like a folder, but the files live somewhere else. Your own mods are linked in this way, from the folder where you work on them. Deleting a link removes only the link, not the folder it points to.

## The bridge

When the Zomboid folder itself lives on another drive, a bridge (a junction) at the usual place points the game and the Studio to the real folder. Nothing else changes. It is set up in Settings: [Show me](show:spot.settings.app.bridge).

## The Studio's folder

Where the Studio keeps its things is chosen in Settings: [Show me](show:spot.settings.app.studioHome). Moving it copies and checks every file before the old folder goes.
