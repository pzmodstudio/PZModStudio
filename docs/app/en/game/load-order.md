---
id: load-order
part: game
version: 3
order: 2
aliases: load order, which mod wins, order, sort, conflicts, require, loadModAfter
help: 
related: mod-list, save-mod-list, make-a-mod
---
# Load order

For identical file paths the last copy wins. Two event listeners can both run. For a repeated item ID inspect the loaded definition. [Show me](show:spot.modlist.autosort)

## The list and what it requires

The game reads the active list from top to bottom. For each mod it first loads everything that mod names in `require=`, and only then the mod itself. A required mod further down the list, or one that is installed but switched off, is loaded right before the first mod that needs it. A requirement placed after its mod is therefore not a problem.

## What the game does not apply

`loadModAfter=` and `loadModBefore=` are not applied when the game loads a list: they are hints for whoever sorts it, such as the game's mod screen or a tool. If a mod must run after another that it does not require, the list itself has to say so. Required ids are read exactly as written: `require=A, B` asks for a mod named " B", with the space, which does not exist.

## A mod that cannot load

A mod the game cannot load is left out, together with every mod that requires it. The causes are a version outside its `versionMin` and `versionMax`, no folder for the installed build, or a requirement that is missing or cannot load itself.

## When two mods ship the same file

If several mods ship a file at the same path, the copy of the last mod in the order is the one kept. It runs at the place of the first source that has that path, so a mod's copy of a game file runs in the game's turn, before every mod. Within one mod the files run sorted by path, and a name starting with `Z_` does nothing across mods.

## If your mod patches another

To run after mod A, require mod A: that is the only order the game enforces. For code that needs every mod's files to have run, use an event such as `OnGameBoot`, which fires after all the shared and client files of all mods.

## See also

- [Mod List](help:mod-list): shows this order, moves mods and sorts them for you.
- [Profiles and a save's own list](help:save-mod-list): which list the game reads for a save.
- [Making a mod](help:make-a-mod): where `require=` is written.
