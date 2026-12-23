---
id: health-game
part: studio
version: 1
order: 34
aliases: game memory, xmx, startup time, frames, fps, hitches, disk, free up space, unused mods, server health
help: health.part.game, health.part.server, health.tab.live, health.tab.memory, health.tab.boot, health.tab.frames, health.tab.disk
related: health, health-mods, monitor, servers
---
# The game and the server

The **Game** part of Diagnostics is what the app knows about the game itself, apart from the mods. Five tabs: [Live](ui:health.tab.live), [Memory](ui:health.tab.memory), [Start-up](ui:health.tab.boot), [Frames](ui:health.tab.frames) and [Disk](ui:health.tab.disk). The **Server** part is at the end. [Show me](show:module.HEALTH)

## Live

What the game uses now: at the top, the PC's free memory (the meter in the [top bar](ui:shell.topbar) leads to this tab). Below, a card per open game: memory against its Java limit, CPU, which screen it is on (menu, connecting, in game), the last line of its log, how many errors it has, and buttons to open its folder and its log. With the game closed it shows what is known from last time: the last start, the memory limit, sessions that ran out of memory and the times Windows ran out of memory.

## Memory

In **Game** > **Memory**: how much memory the game's Java may use (`-Xmx` in `ProjectZomboid64.json`), out of the PC's, with a suggestion for your active mods and a warning when a recent session ran out of memory. Pick a value (2 GB up to half the PC's memory) and **Apply** with the game closed; it takes effect on the next start, and a copy of the file before the change goes to `PZModStudio_Backups`.

Each profile keeps its own value: switching a profile on gives the game its memory. A profile without one uses the last value chosen. If a game update puts its own value back, the Studio restores yours the next time it starts the game.

When Windows itself ran out of memory with the game open in the last 14 days, it is listed here too, with what helps (a bigger page file, closing other big programs). That is not the game's Java memory, so raising the value above does not fix it.

## Start-up

In **Game** > **Start-up**: how long the game took to reach the main menu, stage by stage (mods' files, scripts, Lua, models and so on), from the log every launch leaves. Each start is set beside your usual start with about as many mods; a stage in amber took much longer than usual. Pick an earlier start to see it.

## Frames and hitches

In **Game** > **Frames**: frame times while you play (fps, frames over 25, 50 and 100 ms), chunks loaded and, per mod, the handlers that held a frame the longest, with file and line. The same profiler as **Mods** > **Time per mod** ([see Checking your mods](help:health-mods)) counts them, so press **Measure** there first and play a few minutes. **Read again** reads the newest numbers.

## Free up space

At the top of **Disk**, **Free up space**: **Clear cache** deletes what the Studio keeps so it does not read or ask for the same thing again (each mod's checks, what Steam said, map pictures, translations); it builds it again by itself and never touches mods, saves, profiles or notes. After a multiplayer test, **Player 2's folder** sends the second game's `Zomboid2` folder (with copies of the server's mods) to the Recycle Bin; mods in development linked there are not touched, and the next test makes it again. Not while the test runs.

## What each mod takes

In **Game** > **Disk**: how much each installed mod takes, counted by what goes as one (a Workshop item with all its mods, a folder in `Zomboid/mods`). Measuring takes a couple of seconds.

- **Nothing uses it** (amber): no profile has it, on or off; no save names it in its list; no kept server loaded it; it is not in the game's active list.
- **Off everywhere** (light blue): some profile keeps it, switched off, and no save or server uses it.
- **Leftover**: a Workshop folder of an item you are no longer subscribed to; Steam sometimes leaves them.
- **Your upload**: a mod of yours in `Zomboid/Workshop`. Shown, never offered for removal.

Tick the ones you want gone. A Workshop item goes with **Unsubscribe from N items** (Steam must be running, and deletes the files itself). A local folder or a leftover goes with **Send N folders to the Recycle Bin**: it can be restored from the Recycle Bin. Each one asks first, with the names. Nothing goes to the Recycle Bin while the game is open.

## Game and Studio folders

Below, **Game and Studio folders**: how much the game, the Workshop mods, local mods, saves, save backups, kept mod versions, mod list backups, the cache, half-installed downloads and the logs take, with a button to open each folder. Nothing is deleted from there.

## Server

The server running on this PC (the one you start from Servers, or a multiplayer test's), with the same card: memory against its limit, CPU, whether it has started, the last line of its log and how many errors it has. During a multiplayer test its players show too. With no server running, a button leads to **Servers** to start one.

A server on another PC that you join cannot be measured from here: only the one running on this PC.

## See also

- [Diagnostics](help:health): the overview and the build it checks.
- [Monitor Center](help:monitor): the game's log while it runs.
- [Servers](help:servers): start the server that this part measures.
