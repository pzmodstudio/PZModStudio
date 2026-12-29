---
id: profiles
part: studio
version: 1
aliases: preset, loadout, mod pack, modpack
help: profiles.*, shell.profile
related: mod-list, saves, save-mod-list
---
# Profiles

A profile is a named mod list: which mods belong to it, which of them are on, and their load order. Here you make profiles, switch between them with one click, share them and delete them. Most other screens stay locked until a profile is active.

## What you see

- At the top, how many profiles you have saved and the **New profile** button, which opens a window that walks you through making one in three steps.
- One card per saved profile, the active one first. The active one has a green frame, the **Active** tag and the **See its mods** button, which opens the Mod List; the others say **Inactive** and have **Activate (1-Click)**.
- Each card shows its description, how many mods are on (**Active Mods**), the **Total** of mods in its order, and the build: **Build 41/42** when you set it by hand, or **Played on ...** with the build it was last played on from the Studio.

## Creating a profile

Press **New profile**: a window opens with three steps (**Name**, **Which mods**, **Check**), each with an explanation at the top. **Next** and **Back** move between them; Esc or the X closes it without making anything.

1. Type a **Profile Name** (required) and, if you like, a **Description (Optional)**.
2. Under **Which mods**, choose what the profile starts with:
   - **What is on now**: the mods switched on right now.
   - **Everything installed**: every mod the Studio found.
   - **Pick them**: a list with a search box and **All** / **None** buttons; tick the mods you want.
   - **Nothing yet**: an empty profile. The Studio asks you to confirm, because switching to it turns every mod off. While a profile is active, a **Find mods in Browse Mods** button takes you there to subscribe first.
3. Under **Check** you see the name and how many mods start switched on. Press **Create and switch on**.

The new profile is created and activated at once, and keeps the load order your list already has. If the Studio has not found any mods yet (game or Zomboid folder not set in App Settings), it refuses, so a profile does not switch all your mods off by mistake.

## Switching profiles

Press **Activate (1-Click)** on a card. The Studio then:

- writes that profile's mods into the list the game reads (`Zomboid/mods/default.txt`);
- marks it active and opens the Mod List with its order;
- installs the PZ Mod Studio Link mod and keeps it on in every profile, so the game's Mods screen shows the profile.

If a mod of the profile needs a Java agent in the game's launch file (Zombie Buddy, for example), a window first shows what goes out of or back into that file. Press **Switch on ...** to go ahead. If the game is running, that part waits until the game closes. A copy of the launch file is kept first.

While a search for the guilty mod runs (Monitor Center, **Find the mod that does it**), no other profile can be switched on: stop the search first. Only one switch runs at a time: while one is going on, the **Activate (1-Click)** buttons wait with a spinner.

## Independent · Shared saves and settings

New profiles have their own single-player worlds, options, controls, mod settings and memory limit. Older profiles keep using shared data until you migrate them.

- **Duplicate profile**. The game may show its first-run screens again. To start from an existing setup, duplicate a profile with its mods, order and settings. Select any worlds you want to copy. Activate the duplicate when ready.
- **Copy from another profile**. To copy settings or worlds into an independent profile, first activate a different profile. Choose the destination card, then the source. A settings backup is made before replacement. Worlds with matching names are kept separately.
- **Back up and migrate…** Select the shared saves to move into this profile. The others remain shared. Before moving the selected saves, Studio backs up the profile, shared settings and all shared single-player saves in `Zomboid/PZModStudio_Backups/ProfileSettings`.

Close the game and local servers before switching. Activation writes the mod list to Zomboid/mods/default.txt and restores the profile’s worlds and settings. Installed mods and multiplayer saves stay shared.

The **mods themselves are the same for every profile**: they are not copied or moved, and there is nothing to install again. A mod (or part of a mod) that is on in one profile and off in another works as always. Servers' saves (`Saves/Multiplayer`), the game's logs, servers, and the app's and the Link's files are not separated either.

When a profile is isolated the app copies the game options and mod settings, except a file over 20 MB or a folder over 50 MB that is not a game setting: that one is used the same by every profile. `Zomboid/PZModStudio_ProfileSavesShared.json`

Switching profiles the app puts everything in its place with a rename, nothing copied. It only does it while Project Zomboid is closed: the game, and also any Project Zomboid server on this PC (the Studio's server from the Servers screen, or one started by hand). If one is running, the app says which and asks you to close it first. What belongs to the other profiles waits in `Zomboid/PZModStudio_ProfileSaves`. If the PC goes off in the middle of a switch, the app finishes it the next time it opens.

Every save and setting the app moves, copies or keeps in the backups is written in the Studio's log (`Zomboid/PZModStudio_Logs/studio.log`, lines with `[Profiles]`), from where to where, so if a save seems to be missing you can see where it went.

**Use shared saves and settings…** This moves the profile’s solo saves into the shared set and restores the shared settings. Studio backs up the previous settings. Deleting an independent profile also returns its worlds to the shared set.

## Editing, sharing and deleting

- The pencil button (**Rename this profile**) opens **Edit Mod Profile**: change the name, the description and the **Game build**. Leave the build on **As last played** or set **Build 41** / **Build 42**. With a build set, the Studio asks before launching this profile on another build, even before it has been played. Press **Save Changes**.
- Export a .pzpack with the active mods in order and their Workshop IDs. You may include this profile’s active Merger packages, a sandbox preset and local fixes. Share privately with friends. They can subscribe to missing mods. Keep Merger packages off the Workshop.
- The trash button deletes the profile after a confirmation. If some of its Workshop items are used by no other profile, the confirmation is a window that lists them (**Only this profile uses**), ticked, with **Tick all** / **Tick none**. **Delete and unsubscribe** deletes the profile and unsubscribes from the ticked items (Steam must be running); **Delete profile only** keeps them. Items another profile uses, and local mods, are never touched. If the profile uses patch packages from the Mod Merger (`Z_PZModStudio_...`), a second question asks whether to delete them too; **Cancel** keeps them. Deleted ones go to the Studio's bin with their hand-made files, and **Diagnostics > Disk > The Studio's copies** puts them back.

## Good to know

- A deleted profile is not lost: its file is moved to `Zomboid/PZModStudio_Backups/profiles`.
- Deleting the active profile leaves no profile active, and the game's Mods screen stops showing a profile.
- Changes you make in the Mod List (switching mods, reordering) are saved into the active profile right away.
- Changes accepted in the game's own Mods screen also come back into the active profile.
- A mod switched on becomes one of the profile's mods. Mods that belong to no profile are offered in the Mod List with **Add to the profile**.
- Saves never cross major builds (41 and 42), which is why a profile remembers its build.
