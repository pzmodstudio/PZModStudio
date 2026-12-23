---
id: patch-another-mod
part: modding
version: 2
order: 5
aliases: patch, fix another mod, merge, override a file, package
help: 
related: merger, load-order, health
---
# Patch another mod

When a mod has a bug, or two mods change the same file, you can fix it without editing the original. The Mod Merger makes a small mod of its own that loads last, so the game reads your version of those files. [Show me](show:module.MERGER)

## The steps

1. Switch both mods on in the Mod List.
2. Open the [Mod Merger](help:merger) and pick the file the mods fight over, or the file with the bug.
3. Decide what the game reads for that file and make the package.
4. Keep the package loading after the mods it patches.

## If you patch in code

To run after another mod's Lua, require that mod in `mod.info`: it is the only order the game enforces, and a file name starting with `Z_` does nothing across mods.

## See also

- [Mod Merger](help:merger): packages, one file at a time, and sharing them.
- [Load order](help:load-order): who wins when two mods ship the same file.
- [Diagnostics](help:health): finds the mods that change the same files.

## Continue

- [Porting and tooling](help:field-port)
- [Update a mod safely](help:field-release)
