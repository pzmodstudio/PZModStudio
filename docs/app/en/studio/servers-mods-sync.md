---
id: servers-mods-sync
part: studio
version: 1
order: 23
aliases: mods and sync, mods sync, write my list, workshopitems, map line, nosteam mods, multiplayer check, java mods, zombiebuddy approval
help: 
related: servers, servers-host, save-mod-list
---
# Mods and sync

A server does not read your mod list: it needs three lines in its `.ini`. This tab compares your active mods with them and writes them for you. [Show me](show:module.SERVERS)

## The three lines

A server needs `Mods=`, `WorkshopItems=` and `Map=` in its `.ini`, and all three must agree or the server quietly plays without the mods. The Studio checks them and lists what is wrong (a mod never downloaded, an item never loaded, a map ignored).

**Write my list into this server (Mods, WorkshopItems and Map)** writes all three lines from your active mods, in load order, and keeps every other setting as it was. The previous file is saved in `Zomboid/PZModStudio_Backups`.

A PZ Mod Studio package (`Z_PZModStudio_*`) that is on goes into `Mods=` too, but it is a local mod, not a Workshop item: the server on this PC has it, players do not get it by downloading, and the game does not let them join without it. Share the package with them, or switch it off before you write the list.

## Java mods

The same check reads what the server will do with **Java mods**: a jar ZombieBuddy has not approved on this PC yet (new, or changed since: a mod update or a rebuild is a new jar) is refused by the server. Start the game once with that mod on, allow it in ZombieBuddy's window, and then start the server. A jar you told ZombieBuddy to refuse, and Java mods in a list without ZombieBuddy (only their Lua loads), are pointed out too.

## A server without Steam

With **NoSteam (LAN)** chosen on **Host & Launcher**, it also lists the mods that are only in the Steam Workshop folder. A server started without Steam reads only `Zomboid/mods`: it reports those "not found", and drops every mod that requires them too. **Copy N Workshop mod(s) into Zomboid/mods** copies each one's Workshop folder there.

A copy, not a link: with some Workshop mods linked into `Zomboid/mods` (a directory junction) a NoSteam server crashes while it creates the world, so a link to a Workshop folder is flagged too and the same button replaces it with a copy. A copy also wins over the Workshop item in your own game. When the Workshop item is updated after the Studio copied it, the copy is flagged as outdated and the button copies it again. A folder of the same name the Studio did not put there (your own copy) is never replaced.

## Does this list work in multiplayer?

**Does this list work in multiplayer?** (**Check**) gives one verdict for the list and one per mod. It reads what each mod's description says about multiplayer, and lists calls that a mod's client code makes directly where the game routes them through the server; in multiplayer they change only that player's world, or are refused.

## See also

- [Hosting a server](help:servers-host): the server program and the ZombieBuddy files.
- [Servers](help:servers): join a server and make a profile with its mods.
- [Profiles and a save's own list](help:save-mod-list): which list the game reads.
