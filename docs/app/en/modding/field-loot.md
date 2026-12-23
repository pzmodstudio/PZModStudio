---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, Loot in desks
related: field-menu, field-check, load-order
---
# Loot in desks

Project Zomboid 42.23.0 · Test world

Defining an item does not place it in the world. Add one entry to a distribution while preserving other mods.

## Try it

Install the item first. In a new solo world use the server file below. DeskGeneric contains pairs of item and weight. The loop advances by two to avoid adding the same ID twice.

`42/media/lua/server/FieldLoot.lua`

```lua
local function addLabel()
    local desk = ProceduralDistributions.list.DeskGeneric
    if not desk then return end
    for i = 1, #desk.items, 2 do
        if desk.items[i] == "FieldLab.PaperLabel" then return end
    end
    table.insert(desk.items, "FieldLab.PaperLabel")
    table.insert(desk.items, 2)
    print("[FieldLab] DeskGeneric +1")
end
Events.OnPreDistributionMerge.Add(addLabel)
```

## What to check

Look for DeskGeneric +1 in console.txt. Weight 2 is not 2%. Test several fresh containers. One empty desk does not prove the script failed.

## Continue

- [Context menu and persistent state](help:field-menu)
- [Verify the item and recipe in Lua](help:field-check)
- [Load order](help:load-order)
