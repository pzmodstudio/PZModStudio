---
id: mod-list
part: studio
version: 2
aliases: load order, enable, disable, sort, turn on mods
help: modlist.*
related: profiles, load-order, mod-kinds
---
# Mod List

Your installed mods: which ones are on and the order the game loads them in. Every change here is saved at once into the active profile and into `Zomboid/mods/default.txt`, the list the game reads.

![The mod list in load order, with the on/off boxes, the tags and the details panel](img:mod-list)
*The list in load order: the box turns a mod on or off, the tags say what it is, and the panel on the right opens its details.*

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

## Good to know

- **Refresh** scans the mod folders again after you subscribe or unsubscribe.
- The PZ Mod Studio Link mod stays on in every profile and is hidden from the list while a profile is active.
- While the game runs, changes made here reach it on the main menu (through the Studio Link mod), or with **Sync with PZ Mod Studio** on its Mods screen.

## See also

- [Finding mods and reading the tags](help:mod-list-find): search, filters, sort and the tags on each row.
- [Groups, notes and the right-click menu](help:mod-list-organize): arrange the list your own way.
- [Earlier versions, earlier lists and presets](help:mod-list-versions): go back after an update or a change.
- [Load order](help:load-order): how the game reads the list.
