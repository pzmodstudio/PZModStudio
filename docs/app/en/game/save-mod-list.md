---
id: save-mod-list
part: game
version: 1
aliases: save's mods, mods.txt, save mod list, mod missing in save, profile vs save
help: 
related: profiles, saves, load-order, servers
---
# Profiles and a save's own list

A profile is your mod list in the Studio. A save keeps its own mod list, the one it was made with, and Build 42 loads the save with that list, not with the profile. A server uses its settings' own list the same way.

## What it means

A mod switched on after the save was made does not load in that save until it is added to the save's list. A save keeps the list of maps it was made with too, so a map mod switched on later loads without its map.

## What to do

Saves shows when the profile has mods on that the save lacks, with **Add them to this save** (with the game closed). The Studio Link asks before it loads a save whose list differs. See [Saves](help:saves). [Show me](show:module.SAVES)
