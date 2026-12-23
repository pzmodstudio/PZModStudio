---
id: mod-list-versions
part: studio
version: 1
order: 13
aliases: earlier version, versions, kept versions, roll back, undo update, presets, earlier lists, pzpack
help: 
related: mod-list, kept-versions
---
# Earlier versions, earlier lists and presets

When an update breaks a mod, or a change to the list turns out wrong, there is a way back: a kept copy of the mod, or the list as it was. [Show me](show:module.MOD_LIST)

## Why the Studio keeps versions

Steam keeps no old versions of a Workshop mod: an update replaces its files, and there is no way to download the one before. So the Studio keeps a copy of the installed version of every Workshop mod a profile uses, by itself, before Steam replaces it. When an update breaks something, the version from before is already on this PC.

## Using a kept version

- **Versions…** (right click; in Simple too) lists the kept versions of the mod: when each was kept, its modversion, when its author published it, and tags: **installed now** (the same files Steam has), **in use**, **kept by the Studio** or **kept by you**.
- **Use this version** puts it in `Zomboid/mods` as a local copy the game reads instead of the Workshop one (when started from the Studio). The Workshop folder is not touched, so Steam does not undo it. Refused while the game runs.
- **Back to the Workshop version** (in the same window, or the fix in Diagnostics, where the mod shows **Kept version in use**) moves the copy to the backups; the game reads the Workshop one again.
- The mod's panel says when an earlier version is kept or one is in use, with a **Versions…** button.
- **Keep this version** (Complete) keeps the mod as it is today by hand: the size limit never drops it.

## Where the copies live

The copies live in `Zomboid/PZModStudio_Versions`, or in the folder chosen in Settings, App (**Choose folder…**, another drive for example). Each file is kept once, so a version after an update costs only what the update changed. The limit (10 GB at first; the drive is always left with 15% of its size free) and the switch are in Settings, App; past the limit the oldest earlier versions go first, then copies of mods not in the active profile. Copies made before (`Zomboid/PZModStudio_Snapshots`) are still listed.

## Earlier lists and presets

- **Earlier lists** is undo for the list. Each time the Studio wrote it, the previous one was kept. Pick one and press **Go back to this**; your current list is kept too.
- The **Presets** button saves the list as a named preset, loads one, or exports and imports `.pzpack` files. An imported pack lists the mods you lack, with **Subscribe to all**.

## See also

- [Mod List](help:mod-list): the list itself.
- [Kept versions](help:kept-versions): the settings and the size limit.
- [Groups, notes and the right-click menu](help:mod-list-organize): where **Versions…** lives in the menu.
