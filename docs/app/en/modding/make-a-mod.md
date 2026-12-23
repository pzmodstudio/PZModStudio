---
id: make-a-mod
part: modding
version: 2
order: 2
aliases: new mod, first mod, create a mod, make a mod, mod folder, mod.info
help: 
related: what-is-a-mod, developer, mod-kinds
---
# Making a mod

The Developer screen makes the folders and files of a new Build 42 mod for you, in `Zomboid/mods`, ready to fill in. [Show me](show:dev.new)

## The steps

1. Open the **New mod** tab.
2. Fill in **Name**, **Id** (the folder and the list entry: letters, digits, `_` and `-`; it follows the name until you change it), **Author** and **Description**.
3. Tick **Build 41 too** if the mod should also work on Build 41.
4. Press **Make it**.

## What it makes

The mod is made the way Build 42 reads it: `42/mod.info`, the `42/media/lua/client`, `server` and `shared` folders, `42/media/scripts`, `common/media/lua`, a poster to replace and one Lua file that prints the mod's name when the game loads it. It refuses an id that is not a plain name or a folder that already exists.

## After it is made

**Open the folder** opens it in Windows Explorer, and the new mod is picked as the one you are working on in [Developer](wiki:developer). Switch it on in the Mod List when it is ready.

## Continue

- [Workshop · A paper label](help:field-lab)
- [Create a crafting recipe](help:field-recipe)
