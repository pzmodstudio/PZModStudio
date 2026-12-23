---
id: health-mods
part: studio
version: 1
order: 31
aliases: mod check, fix problems, fix buttons, audit, conflicts tab, security tab, time per mod, profiler
help: health.part.mods, health.tab.problems, health.tab.conflicts, health.tab.security, health.tab.audit, health.tab.modtime, health.recheck, health.fixAll
related: health, health-problems, mod-list, merger, fixed-copies
---
# Checking your mods

The **Mods** part of Diagnostics checks your active mods the way the game reads them, and lists every problem it finds with a button to fix it. It looks at what your game build can load, missing or switched-off requirements, the load order, incompatible mods, files two mods both change, and mods that filled the console last time you played. [Show me](show:module.HEALTH)

## At the top

- Your **Game build** and how many mods are active.
- **Studio notes** (for example **Studio notes: 22 mods**): the load-order rules, incompatible pairs and known issues the app carries inside. When you marked warnings with **No longer happens**, a button beside it says how many and shows them all again.
- [Check again](ui:health.recheck) runs the check again. It also runs by itself when your list changes.

If nothing is wrong, you see **No problems found in your N active mods.**

## The five tabs

The first three say how many rows ask for something:

- [What to do now](ui:health.tab.problems): what breaks the game or will (missing or switched-off requirements, load order, mods your build cannot load, incompatible pairs). [Fix N problem(s) automatically](ui:health.fixAll) is here. Folded below: what the Studio already fixed and what is only good to know.
- [Conflicts](ui:health.tab.conflicts): two mods giving the same file, item, recipe or text; the game uses one, and which one is your call. **Merge N files automatically** is here.
- [Security](ui:health.tab.security): what a mod could do beyond modding (below).
- [Audit](ui:health.tab.audit): your list mod by mod, each under one verdict: **Broken**, **Choose**, **Unneeded**, **Check** or **Keep**. Click a mod to see why, and **Go** to go to the warning.
- [Time per mod](ui:health.tab.modtime): which mods slow the game down while you play (below).

## A row

Each row shows the mod, what is wrong, a short code (like `missing_dependency`; [what each code means](help:health-problems)) and its fix buttons on the right. **Copy for an assistant** copies the row with a question, to paste into any chat assistant; nothing is sent from the Studio. A problem chip in the Mod List opens the tab that has it.

## What to do with each row

Each row says one of four things, the same as in the Mod List:

- **You need to act**: the game breaks or does not load the mod until you do something. Start here.
- **Worth doing**: it works, but it is worth fixing (wrong order, an update not downloaded yet, a mod filling the console). The button says what it changes.
- **Good to know**: nothing to do, just so you know (two mods define the same thing, mods updated since you last played).
- **Already fixed by the Studio**: leave it alone, this is how it works (a fixed copy, a file in your package). Each can be undone if you need to.

Each section can be folded by clicking its title.

## The fix buttons

- **Enable X** or **Disable X**: switches a mod on or off. Switching off asks first; the mod stays installed.
- **Move X before Y**: changes the load order. On a "your call" row (two mods define the same thing) it reads **Use Y's version instead**.
- **Remove X from the list**: takes an entry out of the list.
- **Search Workshop for "X"** and **Open Workshop page**: open the Steam Workshop in your browser.
- **Make fixed copy**: makes an adapted copy of a Workshop mod in `Zomboid/mods` for your build. The result shows what it changed and what may still break. Start the game from the Studio so it uses the copy. **Back to the original** removes the copy.
- **Keep the version you have**: saves the mod as it is today, before a Workshop update lands. You can put it back from the Mod List (right-click, Kept versions).
- **Merge automatically** and **Open in Merger**: settle a file or definition conflict in your patch package, which loads last.
- **Take out of the package**: takes a file out of your patch package, after asking; the game reads the mod's own file again on its next launch.
- **Switch the shim's X patch on**: turns on a patch of the Build 42 shim that a known issue needs.

A green line confirms each change, with **Saved to your mod list.**

## Fixing many at once

- **Fix N problem(s) automatically** switches on missing requirements and moves mods earlier where needed. It never switches anything off and skips the "your call" rows. It asks first, and the Mod List can undo it.
- **Merge N files automatically** merges every conflicting file that has no overlapping changes into your patch package. Files where both mods change the same lines are listed for you to decide in the Merger.

## Security

The **Security** tab lists what a mod could do beyond modding, read from its files: program files or scripts it ships, Java that can run programs or reach the internet, and Lua that calls what the game's own scripts never call. None of it is a verdict: many mods do these things for good reasons. Most rows are Info; a Warning marks a pattern no mod has a good reason for. A Workshop mod's row has **Open Workshop page**.

## Time per mod

In **Mods** > **Time per mod**: which mods slow the game down while you play. **Measure** puts a small Studio mod (PZ Mod Studio Profiler) first in your mod list and in the save you played last; start the game (restart it if it was open) and play a few minutes as usual. Every event handler of every mod is timed by the game and added up per mod: the share of real time it took, milliseconds per second, and its longest single call (a long one is a freeze you see). Open a row for the handlers that cost the most, with their file and line. **Stop measuring** takes the profiler out of the list and the save again; the last numbers stay.

The windows, bars and timed actions of a mod count too (as Class:render, Class:update); each function counts only its own time. The profiler adds a little time of its own to every handler, so stop it when you are done.

## See also

- [Diagnostics](help:health): the overview, the Doctor and the build it checks.
- [What each problem means](help:health-problems): the codes on the rows.
- [Mod List](help:mod-list): the same rows as chips, and what to do with each.
- [Merger](help:merger): settle a file conflict in your patch package.
