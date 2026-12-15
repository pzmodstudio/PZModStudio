---
id: whats-new
part: studio
version: 1
aliases: update, game update, changelog, new version
help: whatsnew.*
related: builds, kept-versions
---
# What's new

Your Workshop mods that were updated since you last played, and the ones whose update is still waiting in Steam, each with its change notes. Read it before you load a save in progress, so an update that breaks saves does not catch you by surprise.

It also guides you through every update, step by step: a new pre-release of the game, a build going stable, your game updating, and each mod update.

## Game updates, step by step

When something happens to the game, What's new starts with it, above the mods:

- **(version) pre-release is out**: get ready to try it, then try it.
- **(version) is now stable**, or **Your game updated to (version)**: what to do after the update.

Each one is a list of steps read from your PC, with a stamp per step (**Done**, **Now**, **Waiting**, **To do**, **Can't**, **Unknown**), "N of M steps done" and one main button per step. When a step cannot be done, it says why and what the next best thing is.

For a new pre-release:

1. **Freeze the stable**: a copy of the stable build beside Steam's, so you can keep playing your saves on it whatever Steam installs. Recommended first. See [Stable and pre-release](help:builds).
2. **Which mods are ready?**: each active mod read with the new build's own rules. **Check my mods**; read again later, it says what changed ("3 → 7 of 40 mods ready") and which mods became ready or stopped being ready.
3. **Keep today's mod versions**: today's version of every active Workshop mod goes to the version store. First it says how many, about how much space and in which folder; files already kept are not copied again.
4. **Switch branch in Steam**: **Show me how in Steam**, and Steam's download followed here.
5. **Data folder and play**: **Prepare its data folder**, then **Play the pre-release**.

After a build goes stable or the game updates:

- A recommendation for your mods: keep playing your frozen stable until they are ready, freeze now while Steam has not updated yet, or go on.
- **Update the Doctor**: compares the game's code with the build before, checks your mods' calls against the new build, and stops the index's known issues that were for the old build. Learning starts clean on the new build.
- **After the update**: from your own sessions before and after, which mods broke, which fixed themselves, which are still failing. Play once on the new build first.
- **Clean up**: what the update left behind (old frozen builds, the pre-release's data folder, kept versions nobody uses), with the space each frees. Each one asks first; the data folder and old frozen builds go to the Recycle Bin (or the Studio's bin when it cannot take them), kept versions are deleted for good.

**Done with this** closes a finished update. Each new one is told once: a notice, the taskbar's tray and the number on What's new. The Hub's **Game news** card shows it too, with **Open in What's new**.

## What you see

- At the top, three tabs pick the time span:
  - **Since you last played (date)**: the date is the latest session the Studio Link mod recorded, or the last time Steam ran the game, whichever is newer.
  - **Last 7 days** and **Last 30 days**.
- **Only mods on in my list**: ticked by default. Untick it to also see updated mods that are installed but switched off.
- A count of mods.
- The round arrow at the top right reads everything again.
- One card per Workshop item.

## Reading a card

- **Updated (date)**: the version on your disk was published after the start of the time span.
- **Update waiting in Steam**: Steam knows a newer version it has not downloaded yet.
- One chip per profile that has one of its mods on, with the active profile's in green (the list the game reads). **On in no profile** when none has it on.
- Under the tags, the change notes of each update, newest first, with their date.
- **All notes on the Workshop** opens the item's full change notes page in your web browser.

## A mod's update, in stages

Each card shows where its update stands: **New**, **Protect**, **Review**, **Decide**, **Learn**, **Clean**. Under it, what fits now:

- **Go back to the version kept (date)** and, when you went back, **Use the new version**. Not while the game runs.
- **Remove older kept versions (N)**: the newest kept one stays.
- **Ships 42.xx**: this update brings a folder for the build you are getting ready for.
- A line says when the Doctor saw an error begin with this update, or that it was updated before a version was kept.

## Heading off an update

When a card says **Update waiting in Steam**, you can keep the version you have before Steam replaces it:

1. Press **Keep the version I have**. The Studio copies each of its mods as they are now.
2. The button turns into **Version kept**.
3. If the update later breaks your save, open the Mod List, right-click the mod and choose **Kept versions…** to put the old one back.

Do this before Steam downloads the update: once it does, the old files are gone.

## Change notes

- The list appears first without notes (read from your PC only), then the notes are read from Steam.
- **Reading the change notes...** shows while that happens.
- To spare Steam, only a few pages are read at a time. Cards not read yet say so, and a **Read the notes of N more** button reads the next ones.
- If Steam is limiting requests, a card says to try again in a few minutes.
- Notes already read are kept on your PC and asked for again only when Steam has a newer version.
- **The author wrote no notes for these updates** means the change notes page was empty.

## The mod's own changelog

Many mods ship a changelog in their own folder (`ChangeLog.txt`, `CHANGELOG.md`). The Studio reads it from disk, so it works offline and for mods that are not on the Workshop.

- A card shows the entries you have not read yet, under **From the mod's own changelog**, next to the Workshop notes.
- **read in the game**: the game's mod alerts already showed you the newest entry, so it is not new here either.
- Mods in `Zomboid/mods` (local, or from Nexus) that are on in your list appear here when their changelog gets a new entry, marked **local mod**. **Mark as read** takes the card away until the next entry. The first time the Studio sees a mod's changelog it only remembers it, without showing it.
- **Support the author**: the links the author put in the changelog (Ko-fi, Patreon, GitHub, Discord...) and the support links of its Workshop description (Ko-fi, Patreon, Buy Me a Coffee, PayPal, GitHub Sponsors, Liberapay, Boosty, Open Collective), opened in your browser.

## Good to know

- Mods you installed by hand have no Workshop history: they appear here only through their own changelog.
- The badge on What's new counts the mods of your active list that were updated since your last session or are waiting in Steam, and a new game update.
- "Since you last played" is only as good as the sessions the Studio knows of: play with the Studio Link mod on so it records them.
