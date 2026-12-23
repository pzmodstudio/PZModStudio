---
id: save-mod-list
part: game
version: 2
order: 3
aliases: save's mods, mods.txt, default.txt, save mod list, mod missing in save, profile vs save
help: 
related: profiles, saves, load-order, servers, studio-link
---
# Profiles and a save's own list

A profile is your mod list in the Studio. A save keeps its own mod list, the one it was made with, and Build 42 loads the save with that list, not with the profile. A server uses its settings' own list the same way. [Show me](show:module.SAVES)

## Which list the game reads

- Starting from the main menu, the game reads its active list (`default.txt`).
- Loading a save, it reads that save's own `mods.txt`.
- A dedicated server reads the `Mods=`, `WorkshopItems=` and `Map=` lines of its settings `.ini`.

## What it means

A mod switched on after the save was made does not load in that save until it is added to the save's list. A save keeps the list of maps it was made with too, so a map mod switched on later loads without its map.

## When the lists differ

Saves shows a green line when the active profile has mods on that the save lacks, with a chip per mod. **Add them to this save**, with the game closed, backs the save up and, after you confirm, puts them in the save's list where the profile's load order places them. The maps they bring are added too. Saves of another profile are left alone.

## In the game

With a profile active, the Studio Link marks each save on the load screen by whether its mods match the profile, and asks before it loads a save whose list differs. It offers to play on a copy of the save instead.

## See also

- [Saves](help:saves): the backups and the **Add them to this save** button.
- [The Studio Link mod](help:studio-link): what it checks when a save loads.
- [Load order](help:load-order): how the game orders the mods of a list.
- [Servers](help:servers): a server's own mod list.
