---
id: test-your-mod
part: modding
version: 2
order: 6
aliases: test, debug, testing, check files, live reload, errors, console
help: 
related: developer, monitor, save-mod-list
---
# Test your mod

Test in a small setup, so a failure points at your mod. The Developer screen has the tools for it. [Show me](show:dev.check)

## The steps

1. Press **Check every file**: it reads every Lua and script file before the game does.
2. Press **Start the game with only this mod**. Your list is set aside and comes back when the game closes.
3. Open the [Monitor Center](help:monitor): each error is a card with the mod it came from.
4. While the game runs, the **Live reload** tab shows Lua changes without restarting.

## A save has its own list

A save made earlier loads with its own mod list, so a mod you switch on later is not in it. Start a new save, or add the mod to the save: see [Profiles and a save's own list](help:save-mod-list).

## See also

- [Developer](help:developer): every tool on the screen.
- [Monitor Center](help:monitor): the log and its error cards.
- [Share your mod](help:share-your-mod): when it is ready.

## Continue

- [Verify the item and recipe in Lua](help:field-check)
- [Two players, one action](help:field-mp)
