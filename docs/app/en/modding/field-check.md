---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, Verify the item and recipe in Lua
related: field-loot, field-menu, monitor, developer
---
# Verify the item and recipe in Lua

Project Zomboid 42.23.0 · Test world

File validation catches syntax problems. This check asks the running game what actually loaded.

## Try it

Add the shared file. Start with only the lab and required tools. Search the current console.txt for [FieldLab]. Compare the immediate print with the OnGameBoot callback.

`42/media/lua/shared/FieldLab.lua`

```lua
FieldLab = FieldLab or {}
function FieldLab.check()
    local sm = getScriptManager()
    local item = sm:getItem("FieldLab.PaperLabel")
    local recipe = sm:getCraftRecipe("FieldLab.FieldLabMakeLabel")
    print("[FieldLab] item=" .. tostring(item ~= nil))
    print("[FieldLab] recipe=" .. tostring(recipe ~= nil))
end
Events.OnGameBoot.Add(FieldLab.check)
print("[FieldLab] loaded")
```

## What to check

Expect loaded, item=true and recipe=true. A short recipe name returned false in 42.23. If both are false check the active copy and first log error before considering load order.

## Continue

- [Loot in desks](help:field-loot)
- [Context menu and persistent state](help:field-menu)
- [Monitor Center](help:monitor)
- [Developer](help:developer)

## Isolate a conflict

Duplicate your profile. Start a fresh test world with the mod and its requirements. Record the build, IDs, load order and first error. Add half the remaining mods, keeping dependencies together. Restart and repeat with the failing group. If neither half fails alone, test combinations across both groups. Confirm the result on the original list with only the suspect removed. Never save over your main world.

## console.txt

Change loaded to loaded-v2 and restart. If you still see the old message, check for a second copy with the same ID. In a spare copy, remove the final brace from label.txt. Locate the first script error, restore the brace and restart.
