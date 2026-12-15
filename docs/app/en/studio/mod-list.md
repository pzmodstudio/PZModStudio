---
id: mod-list
part: studio
version: 1
aliases: load order, enable, disable, sort, turn on mods
help: modlist.*
related: profiles, load-order, mod-kinds
---
# Mod List

Your installed mods: which ones are on and the order the game loads them in. Every change here is saved at once into the active profile and into `Zomboid/mods/default.txt`, the list the game reads.

## What you see

- The header counts Workshop items, mods, mods **active**, and map, library and script mods. Red and amber counters (**Dependencies missing**, **Dependencies off**, **Incompatibility**, **List Order**) appear when there is a problem; click one to jump through those mods.
- The toolbar keeps only what you always use: [search](ui:modlist.search), [All / On / Off](ui:modlist.filters), the sort, [Auto-Sort](ui:modlist.autosort), [undo](ui:modlist.undo) / [redo](ui:modlist.redo) and the [Enable All](ui:modlist.enableAll) / [Disable All](ui:modlist.disableAll) buttons. The rest is under [More filters](ui:modlist.more). Simple keeps its own short toolbar.
- The list. The green bar on top ([LOADS FIRST](ui:modlist.loadsFirst)) is where libraries go; the amber bar at the bottom ([LOADS LAST](ui:modlist.loadsLast)) is where a mod wins any file two mods share.
- On the right, the [panel of the mod you picked](ui:modlist.panel) (empty until you click one). More below, in **The panel on the right**.

## The panel on the right

At the top, always in view: the mod's picture (click to see it full size), whether it is a map, library or script mod, where it comes from (Steam, fixed copy, local...), its name, ID, author and version, and the **Support the author** buttons with the links its author put in the changelog or on the Workshop (Ko-fi, Patreon...), opened in your browser. Below that, a button that switches it on or off and says where it loads, and **See in Explore Mods**.

Then three tabs (the one you pick stays when you switch mods):

- **Studio**: what the app knows about this mod in your list.
  - **Notes**: your whole note (**Edit note**, or **Add a note**), your groups and the profiles it is in, the active one highlighted.
  - **What to do**: every warning from the check with everything it says, whether you need to act, it is worth doing or it is only good to know, and its fix button. With nothing to do, it says so in green.
  - **Last session**: the errors or warnings the game logged (with the last line), how long it took to load and its share of the game's time.
  - **Dependencies**: what it needs and which mods need it; click one to go to its row.
  - **Mod Metadata Details** (what its `mod.info` says, with **Latest in its changelog**) and **Classes its Java changes**, folded at the end.
  - **What to do** and **Last session** fold with a click on their title, and stay as you left them.
- **Workshop page**: the mod's page without leaving the app: pictures and videos, subscribers, favorites, size, dates, author, categories, the items it requires (green when you have it: click to go to its row; amber when not: it opens in Explore Mods) and the whole description with **Translate**. A mod that is not on the Workshop shows its own description here.
- **Comments**: the comments on its Workshop page, newest first, with **Load more**. When the author's profile is private, Steam does not show them and the panel says so.

## The # column

The number on each row is the mod's place among the mods that are **on**: the load order the game reads, and the same number the game shows. A mod that is off shows **—** and is greyed out, because it has no place in the load order. Off mods keep their spot in the list, so switching one on usually puts it back where it was.

## Turning mods on and off

- Click the square on a row, or right-click and choose **Switch on** / **Switch off**.
- When a mod needs other mods, a window lists what comes on with it (and what goes off with it). Choose **Switch on all N**, or **Only ...** for that one mod alone.
- **Enable All** and **Disable All** act only on the rows shown now (after search and filters), and ask first.
- [Undo](ui:modlist.undo) / [Redo](ui:modlist.redo) (the arrows next to them, or Ctrl+Z / Ctrl+Y) step back and forward through the changes made here: moves, drags, switches, sorting. Each profile keeps its own, also after closing the app.
- Ctrl+click picks several mods, Shift+click picks a range, Esc lets them go. Right-click on the picked ones: switch them on or off, take them out of the profile, or unsubscribe from their Workshop items.
- An open draft package from the Mod Merger cannot be switched on until it is packaged.

## Changing the load order

- Drag a row by its number and drop it above or below another row. Hidden rows in between are respected.
- The arrow buttons on the right: move to top, up one, down one, move to bottom. Up and down swap with the next mod in the full list, which may be a mod that is off.
- **Pos #**: type a number and press **Go** or Enter. The mod goes to that place among the mods that are on.
- [Auto-Sort Dependencies](ui:modlist.autosort): puts each mod after what it requires and its `loadModAfter` mods, before its `loadModBefore` mods, and after the mods your own rules say. Everything else keeps your order; PZ Mod Studio packages go last. A window says how many mods moved, with **Undo**.

## Finding mods

- The search box matches the name, the mod id, the Workshop id and your notes.
- [More filters](ui:modlist.more) opens a second row with the controls used less often: the other filter tabs, the groups, the source, the tag, **Profile's mods** / **All installed**, the list presets, the earlier lists and refresh. It remembers whether you left it open, and counts the filters set inside it. A filter set there also shows as a chip, with × to clear it, while the row is closed.
- [Choose which controls to show](ui:modlist.controls) (the checklist button): ticked controls stay in the toolbar, the others go under **More filters**. Nothing is removed; **Back to default** puts them as they came.
- The filter buttons: **All**, **On**, **Off**, **Favorites**, **Updated**, **Problems**, **Maps**, **Libraries**, **Can't load**. Each shows its count.
- Below them: **Sort: load order**, **Sort: name**, **Sort: newest installs** or **Sort: oldest installs** (by when each mod was installed: when its folder was made; for a Workshop one, the first download, which updates do not change; each row shows the date and mods not installed go last), the **Groups** menu, one of your groups, the source (**Steam Workshop**, **Your Workshop uploads**, **Installed by hand**, **Fixed copies**...), a tag (errors or warnings last session, slow to load, heavy on the game, a Diagnostics problem) and **Profile's mods** / **All installed**.
- The game's Mods screen (Studio Link mod) has the same filters in the same order. Updated, Libraries, the group, the source and the tag need PZ Mod Studio; without it the game says so where they would be.
- Dragging works sorted by name too: the mod goes to the place of the one you drop it on.
- **clear filters** shows every mod again.

## Groups and notes

- The **Groups** menu lays the list out in folding sections: **Groups: none**, **Groups: author**, **Groups: category** or **Groups: mine**. Each heading shows how many are on, with **All on** / **All off**. In **Groups: mine**, a note button edits the group's note.
- Right-click a mod and choose **Groups…** to tick the groups it is in, create a new one (**Add to it**), rename or delete one. A group left empty goes away. Groups never change the load order.
- Picking one of your groups shows **Turn the group on** (with what its mods require) and **Turn the group off**.
- Right-click and choose **Add a note…** to write a note on a mod (the panel on the right can too). Its row shows the start of the note beside the name: hover to read all of it, or click it to edit it.
- Each profile has its own groups: a group belongs to the profile you made it in. Notes are about a mod and the same in every profile.
- Notes and groups are yours only. The game shows them (the active profile's groups) on the Studio Link mod's Mods screen.

## The profile's mods

With a profile active, the list shows that profile's mods. The **Profile's mods** button switches to **All installed**, which lists every installed mod and tags each with the profiles it is in. Installed mods that are in no profile (subscribed from the Steam website, for example) get a blue bar with **Add to the profile** (they join switched off), **Show them**, or the X to hide it.

## The right-click menu

**Open in a window** (the mod's details as a window that stays open from screen to screen; double-clicking the row does the same), **Diagnosis** (see [Diagnostics](help:health)), **Pin to the bar**, **Switch on/off**, **Add to the profile** / **Take out of the profile** (taken out also switches it off), **Move to the top**, **Move to the bottom**, **Open in Mod Browser** (**Search for it in Mod Browser** for a mod that is not installed), **Open its folder**, **Add a note…** (**Edit the note…** once it has one), **Groups…**, **Load-order rules…**, **Keep this version**, **Versions…**, **Favorite**, **Add to a list…**, **Add to a profile…**, **Copy the mod id** and **Unsubscribe from its Workshop item** (Steam deletes its files; other mods in the same item go too).

- **Load-order rules…**: say a mod must load after another (things you found by playing). Auto-Sort follows the rule and Diagnostics warns when the list breaks it. To pass your order on to someone else, export a preset: it carries the list in the order your rules gave it.
## Going back to an earlier version

Steam keeps no old versions of a Workshop mod: an update replaces its files, and there is no way to download the one before. So the Studio keeps a copy of the installed version of every Workshop mod a profile uses, by itself, before Steam replaces it. When an update breaks something, the version from before is already on this PC.

- **Versions…** (right click; in Simple too) lists the kept versions of the mod: when each was kept, its modversion, when its author published it, and tags: **installed now** (the same files Steam has), **in use**, **kept by the Studio** or **kept by you**.
- **Use this version** puts it in `Zomboid/mods` as a local copy the game reads instead of the Workshop one (when started from the Studio). The Workshop folder is not touched, so Steam does not undo it. Refused while the game runs.
- **Back to the Workshop version** (in the same window, or the fix in Diagnostics, where the mod shows **Kept version in use**) moves the copy to the backups; the game reads the Workshop one again.
- The mod's panel says when an earlier version is kept or one is in use, with a **Versions…** button.
- **Keep this version** (Complete) keeps the mod as it is today by hand: the size limit never drops it.

The copies live in `Zomboid/PZModStudio_Versions`, or in the folder chosen in Settings, App (**Choose folder…**, another drive for example). Each file is kept once, so a version after an update costs only what the update changed. The limit (10 GB at first; the drive is always left with 15% of its size free) and the switch are in Settings, App; past the limit the oldest earlier versions go first, then copies of mods not in the active profile. Copies made before (`Zomboid/PZModStudio_Snapshots`) are still listed.

## Row tags

A row shows only what asks for something, so the list stays readable:

- Diagnostics warnings you need to act on or that are worth doing (such as **Needs a mod that is off** or **Loads too early**), with the wrench button beside them that applies the fix. Click the tag to go to the related mod or to Diagnostics.
- The ones only good to know fold into one small tag with an **i** and how many; the panel on the right shows them all.
- Errors or warnings the game logged for the mod last time, loading that took over 1 second, and its share of the game's time from 5 % (measured in Diagnostics > Mods > Time per mod).
- Where it comes from, only when not Steam (**Local**, **Compat copy**...).
- With **All installed**, a profiles icon with a number: **✓** when it is in the active profile (and **+N** when in others too), or how many profiles hold it. Hover for their names.

Shorter loading times, the Steam origin and everything else are in the panel on the right.

## Earlier lists and presets

- **Earlier lists** is undo for the list. Each time the Studio wrote it, the previous one was kept. Pick one and press **Go back to this**; your current list is kept too.
- The **Presets** button saves the list as a named preset, loads one, or exports and imports `.pzpack` files. An imported pack lists the mods you lack, with **Subscribe to all**.

## Good to know

- **Refresh** scans the mod folders again after you subscribe or unsubscribe.
- The PZ Mod Studio Link mod stays on in every profile and is hidden from the list while a profile is active.
- While the game runs, changes made here reach it on the main menu (through the Studio Link mod), or with **Sync with PZ Mod Studio** on its Mods screen.
