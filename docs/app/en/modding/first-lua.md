---
id: first-lua
part: modding
version: 2
order: 4
aliases: lua, code, event, first lua, print, hello, console
help: 
related: make-a-mod, test-your-mod, change-an-item
---
# Your first Lua

A mod's code is Lua, in files under `media/lua/`. The mod that [Making a mod](help:make-a-mod) creates already has one Lua file that prints the mod's name when the game loads it. This lesson changes that line and finds it again in the log. [Show me](show:dev.check)

## The steps

1. Open the Lua file the new mod came with, under its `42/media/lua/` folders.
2. Change the text it prints and save the file.
3. In [Developer](help:developer), press **Check every file**.
4. Press **Start the game with only this mod**, then open the [Monitor Center](help:monitor): your line is in the log.

## When code runs

A file runs when the game loads the mods. Code that must wait for the player to be in the world belongs in a function subscribed to an event such as `OnGameStart`. Subscribe a named function, never an anonymous one, to `Events.*.Add`.

## See also

- [Test your mod](help:test-your-mod): the tools Developer gives you to try it.
- [Load order](help:load-order): when each mod's files run.
- [Change an item](help:change-an-item): the other half of most mods, in scripts.

## OnGameStart

```lua
local function onFieldStart()
    print("[FieldLab] OnGameStart")
end
Events.OnGameStart.Add(onFieldStart)
```

## Continue

- [Verify the item and recipe in Lua](help:field-check)
- [Context menu and persistent state](help:field-menu)
- [Timed actions and cancellation](help:field-actions)
