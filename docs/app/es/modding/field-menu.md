---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, Menú contextual y persistencia
related: field-translate, field-mp, first-lua
---
# Menú contextual y persistencia

Project Zomboid 42.23.0 · Mundo de prueba

Este ejercicio individual marca una etiqueta. El cliente agrega una opción y una función guarda una marca en ese objeto particular.

## Probalo

Instalá también las traducciones. Fabricá una etiqueta y hacé clic derecho en ella en el inventario. Marcala una vez. Volvé a abrir el menú y compará con otra nueva.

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

## Qué comprobar

Solo la nueva ofrece la opción. Guardá y volvé a entrar. En multijugador trasladá la decisión al servidor antes de habilitar esta función.

## Para seguir

- [Traducir la etiqueta](help:field-translate)
- [Dos jugadores, una acción](help:field-mp)
- [Tu primer Lua](help:first-lua)
