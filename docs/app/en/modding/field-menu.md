---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, Context menu and persistent state
related: field-translate, field-mp, first-lua
---
# Context menu and persistent state

Project Zomboid 42.23.0 · Test world

This solo exercise marks one label. The client adds a menu entry. A callback writes a flag on the selected object, not on every label.

## Try it

Install the translation files as well. Craft a label and right-click it in inventory. Mark it once. Open the menu again and compare with a fresh label.

`42/media/lua/client/FieldMenu.lua`

```lua
local function mark(item)
    item:getModData().fieldLabMarked = true
    print("[FieldLab] marked")
end
local function menu(player, context, selection)
    if isClient() then return end
    local items = ISInventoryPane.getActualItems(selection)
    local item = items[1]
    if item and item:getFullType() == "FieldLab.PaperLabel"
        and not item:getModData().fieldLabMarked then
        context:addOption(getText("ContextMenu_FieldLabMark"), item, mark)
    end
end
Events.OnFillInventoryObjectContextMenu.Add(menu)
```

## What to check

Only the unmarked one offers the option. Save and reload. For multiplayer, move the decision to the server before enabling this feature.

## Continue

- [Translate the label](help:field-translate)
- [Two players, one action](help:field-mp)
- [Your first Lua](help:first-lua)
