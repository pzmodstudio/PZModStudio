---
id: health
part: studio
version: 3
aliases: diagnostics, doctor, problems, check, fix, conflicts
help: health.*, shell.diagnostics
related: monitor, mod-list, merger, fixed-copies
---
# Diagnostics

Diagnostics brings together what the app knows about your mods, the game and the server. Four buttons at the top: [Overview](ui:health.part.overview), [Mods](ui:health.part.mods), [Game](ui:health.part.game) and [Server](ui:health.part.server). It always opens on Overview; each part remembers the tab you last looked at.

![Diagnostics on the Overview tab, with the next step and the findings sorted by what to do](img:health)
*The Overview tab: the next step on top, then the findings grouped by what to do about them.*

## Overview and the Doctor

- On top, one line says whether anything in your mods stops the game, counted the same way Play counts it before it asks. Below it, **Next step**: one thing to do at a time, with its button, **Not now** and **Why?**. An update cycle's current step runs right there; **All steps** further down shows the rest.
- The findings come grouped by what to do: **Do now**, **Your call** (a pre-release is one of these), **Good to know** and **Already handled**. In Simple, Your call is a count with **Show the optional ones**; in Dev every group opens and shows its rule ids.
- **Did it work?** asks about each fix after you played, and about each Doctor step. A **No** to a fix for an error learned on this PC or known to the index, or to the Doctor's last crash step, makes Next step offer the hunt by halves, saying about how many launches it costs. A finding that is still there says why when the app can tell: the game was open when it was fixed, or the save you played since loads its own mod list.
- What this PC learned shows in one line, with its last 3 diary entries and a **Diary** button for the rest. While the game or a server runs, one quiet line each says how it is; click it to open that part.
- Then **the Doctor**: it asks what is wrong (**The game crashes or will not start**, **A mod does not work**, **It is slow**, **Something else**) and takes you step by step with what the app already knows: what the mod check found, the Monitor Center's errors and the times the game ran out of memory. When a step sends you elsewhere, coming back finds the same step. **Start over** goes back to the question.
- The [Diagnostics](ui:shell.diagnostics) button at the very top opens this page from any screen. While a mod is selected (Mod List) or open (its window or Workshop page), it reads "Mod diagnosis" and opens that mod's diagnosis in a window instead.

## Mod diagnosis

Everything the Studio knows and learned about one mod, in a window: whether it is on in your profile and its place in the load order, Diagnostics's findings about it, what this PC learned from your games, the Studio's index, multiplayer, the Lua API check, the pre-release and its kept versions. Each part links to its full place (**Mod List**, **Diagnostics**, **Workshop page**, **Pre-release check**).

- Open it with the [Diagnostics](ui:shell.diagnostics) button while a mod is selected or open (it reads **Mod diagnosis** then), or right-click a mod in the Mod List or a Workshop card in Explore > **Diagnosis**.
- For a Workshop mod you do not have, it answers **Can it work in (profile)?** point by point, each marked **Known** (read straight from the data), **Likely** (what the data points to, not a test) or **Unknown** (no data either way). Never a plain yes.

## Which build it checks

Next to the title, Diagnostics names the build it checks. With the stable and the pre-release on this PC (see [Stable and pre-release](help:play-builds)), it reads **Checking for 42.xx** with a switch to pick the build: by default, the one your Zomboid folder really plays. A build your Zomboid folder does not play is a preview: no fixed copies are made or removed for it, and a line says so. While Steam is on the pre-release, one more line names files left in the game folder that Steam did not put there.

## Good to know

- Fixes in **Mods** are saved to the active profile's mod list.
- Merged files and shim patches take effect the next time the game starts.
- "Fills the console" is measured from the last session's `console.txt`, so it updates after you play.
- Clicking a problem chip in the Mod List opens this screen on that row.

## See also

- [Checking your mods](help:health-mods): the **Mods** part: tabs, fix buttons, security and time per mod.
- [What each problem means](help:health-problems): the codes on the rows.
- [The Doctor and what this PC learns](help:health-doctor): the chat, the brain and the Studio Link card.
- [The game and the server](help:health-game): memory, start-up, frames, disk and the server.
- [Monitor Center](help:monitor): the game's log while it runs.
- [Fixed copies](help:fixed-copies): what **Make fixed copy** makes.
