---
id: studio-link
part: studio
version: 1
aliases: link, link mod, Z_StudioLink, mods screen, in-game, error log, error notice, server lines
help: 
related: monitor, saves, servers, mod-list, health
---
# The Studio Link mod

PZ Mod Studio Link (`Z_StudioLink`) is a small mod for Build 42 that the Studio installs and keeps on in every profile. It is the game's side of the app: some of it works on its own, the rest needs the app.

## Its own Mods screen

The main menu's **MODS** button opens the Link's Mods screen instead of the game's. On its own it offers:

- every installed mod with a search box (name, mod id, Workshop id, author) and filters (**All**, **On**, **Off**, **Favorites**, **Updated**, **Problems**, **Maps**);
- each mod's details: what it requires and what needs it, its builds, its Workshop page;
- turning mods on and off together with what they require, several at once with Ctrl or Shift;
- the load order: sorted by it, moved up and down, or dragged, never above what a mod requires;
- groups by author or category, each mod's options (**Mod options**), the **Map order**, and **Undo** / **Redo**;
- **Accept** saves to the list the game reads, as the game's own screen does. **The game's screen** opens the original one.

## Shared files

When two mods that are on ship the same Lua file, the game runs only one copy, the one of the mod that loads later. The mod whose copy is used is marked **Overrides**, the one whose copy is not used **Overridden**. The summary button **N share files** lists them (its tooltip explains the marks) and each mod's details name the files and the other mod. It is checked against the mods the game loaded, a few seconds after the main menu appears, and only Lua files are looked at.

## Reload and server lines

- **Reload mods** has the game read its mod folders again, so a Workshop item you subscribed to (or that updated) while the game runs shows up without restarting; the game reloads its Lua, as after **Accept**.
- **Server lines** copies the mods that are on as a dedicated server's `Mods=`, `WorkshopItems=` and `Map=` lines, in load order, to paste over those lines of the server's `.ini` in `Zomboid/Server`. Mods with no Workshop item are named on a comment line, to copy into the server's own mods folder.

## The Mods screen with the app

With the app, the same screen also shows only the profile's mods (**Profile's mods** / **All installed**), Diagnostics's warnings on each mod, mods updated since your last session (in their details, their author's newest change notes and whether the update may break a save), your notes and groups, and a button to add new mods that are in no profile. **Sync with PZ Mod Studio** takes in what the app changed, and **Open PZ Mod Studio** brings the app to the front.

If another mod manager that owns the Mods screen is on, the Link asks which screen you want and leaves it to the other one if you say so.

## The card on the main menu

When the app has run on this PC, a card on the main menu shows whether the app is open or closed, the active profile and its number of mods, Diagnostics's errors and warnings, and **Continue: (save)** with what changed in its mods since its last session. If the app was never installed, the card instead invites you to get it, with **Download** (copies the download page's address) and **Hide**.

## The error notice

When the game records a Lua error, a notice names the mod it came from (and which mod called it), with the last message. **Copy report** puts the error on the clipboard to send to the mod's author, **Show in Mods** opens the Mods screen on that mod, and **See in the Studio** opens the Monitor Center on its card. The notice stays quiet when another mod that already shows these errors is on.

## Every error of the session

**All (N)**, and **Lua errors (N)** on the pause menu, open every error of the session, each kind once with how many times it came, its mod and file:line. A click copies one; **Copy all** copies them all with the game build, the mode and how many mods are on. A report names each mod with its id, version and Workshop item.

The game's own red **ERROR** counter in the bottom-right corner is drawn by the game's Java, which Lua cannot reach: the Link cannot hide it.

## The error log

Every error also goes to `Zomboid/Lua/PZModStudio_LinkErrorLog.txt` within a second of happening, so a crash, a disconnect or going back to the menu does not lose it. Each kind is kept once in full (mod, file:line, message, stack) with its repeats counted, under a heading with the date, the build and whether it was the menu or which save, and a line where the game went back to the main menu or the server dropped it. The file keeps about the last 3000 lines. **Error log** in the list opens its folder and copies its path.

## For mod authors

`PZModStudioLink.registerReport("YourModId", fn)` (or `PZModStudioLinkReports["YourModId"] = fn` from Lua that runs before the Link's) adds your own information to the reports. `fn(err)` returns a string, a list of lines or a table of name = value pairs; it runs only when a report is made, inside `pcall`. Its text goes into **Copy all**, and into **Copy report** and the error log for an error of your mod. Other mods' debug reports, the ones mods already register for error tools, go into the same places under the name each mod gave them.

## Joining a server

When the game drops the connection because a Workshop mod differs from the server's, the Link names the mod (the game gives only a number), says what to do for the case (the server updates when it restarts, or Steam has to download the new version) and offers **Copy Workshop links**. When the game build differs from the server's, it says so with both builds.

When hosting (**HOST**, **Start**), the game loads that server settings' own mod list, not the Mods screen's. If that list lacks mods you have on, or names mods this PC does not have, the Link asks first: **Yes** hosts anyway, **No** goes back (**Edit Settings** changes its mods).

## Functions two mods change

When Diagnostics sees two mods redefine the same function, the Link asks the game, a few seconds after the main menu and after a save loads, which file the function that stayed comes from. Diagnostics shows it as **Seen in the running game**.

## Without the app

The Link's Mods screen (with **Server lines**), the error notice and its error log (without **See in the Studio**), and the invitation card.

## With a profile active

Even while the app is closed, the Mods screen shows the profile as the app last left it. On the load screen each save is marked by whether its mods match the profile; a save that uses mods outside the profile does not load, and a save with an empty mod list asks first.

## Only while the app is open

Backups of a save before it loads with changed mods and when you leave it, playing a save on a copy, adding new mods to the profile, **Sync**, **Open PZ Mod Studio** and **See in the Studio**. Notes, groups, profiles and Diagnostics are made in the app; the game only shows them.

## See also

- [Monitor Center](help:monitor): the error cards the Link points to.
- [Saves](help:saves): backups and a save's own mod list.
- [Servers](help:servers): hosting and joining with your mods.
- [Mod List](help:mod-list): the same switches and load order, in the app.
