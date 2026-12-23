---
id: folders
part: studio
version: 2
aliases: folder map, links, junction, bridge, where files are, Zomboid folder
help: settings.app.bridge, settings.app.studioHome
related: mod-kinds, backups, cache, kept-versions
---
# The folder map

A read-only map of where the Studio and the game keep things on this PC, with sizes and who looks after each place. Nothing in it moves anything. [Show me](show:open.folderMap) opens it with the real places.

![The folder map dialog listing the Studio's data, the Zomboid folder with its mods and saves, and the Workshop folder](img:folder-map)
*The folder map: each line gives the size, who manages the place and whether the game loads it.*

## Reading the map

Open it from the Studio's folder card in Settings, or from the **Kinds of mods** window in the Mod List (see [Where mods live](wiki:mod-kinds)). Sizes show "not measured yet" until you press **Measure again**, which counts the files and can take a while. **Details** under a line shows the full path.

## Links

An entry in `Zomboid/mods` can be a link: it looks like a folder, but the files live elsewhere. Your own mods are linked in this way, from the folder where you work on them. The map marks them. Deleting a link removes only the link, not the folder it points to.

## The bridge

When the Zomboid folder lives on another drive, a bridge (a junction) at the usual place points the game and the Studio to the real folder. Nothing else changes. The map marks it, and it is set up in Settings: [Show me](show:spot.settings.app.bridge).

## The Studio's folder

The Studio keeps its own things (settings, profiles, notes, backups, kept versions, cache) apart from what the game reads. Where is chosen in Settings: [Show me](show:spot.settings.app.studioHome). Moving it copies and checks every file before the old folder goes.
