---
id: field-port
part: modding
version: 1
order: 18
aliases: B41, B42, migration, porting, Umbrella, LuaLS, Git, IntelliSense, Porting and tooling
related: builds, field-release, developer
---
# Porting and tooling

Project Zomboid 42.23.0 · Test world

Create a branch of your own project. Keep the working B41 revision intact. Open the mod folder in an editor with Lua support. Umbrella can suggest API names. Match definitions to the target game.

## Try it

Keep B41 files at the root for dual support. Start B42 with 42/mod.info and 42/media. Put only shared resources in common. Compare scripts, registry names, events and JSON translations against the installed build, one change per test.

## What to check

In Against the build, investigate each warning in the corresponding game code. Test a new world and an upgraded copy. Record actual versions. Never assume an old Steam branch remains available.

## Continue

- [Stable and pre-release](help:builds)
- [Update a mod safely](help:field-release)
- [Developer](help:developer)
