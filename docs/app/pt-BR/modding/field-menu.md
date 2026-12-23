---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, Menu de contexto e persistência
related: field-translate, field-mp, first-lua
---
# Menu de contexto e persistência

Project Zomboid 42.23.0 · Mundo de teste

O exercício solo marca uma etiqueta. O cliente adiciona uma opção e grava a marca apenas no objeto escolhido.

## Experimente

Instale também as traduções. Crie uma etiqueta, clique com o botão direito e marque-a. Compare o menu com outra nova.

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

## O que conferir

Só a nova oferece a opção. Salve e recarregue. No multijogador, leve a decisão ao servidor antes de habilitar a função.

## Continue

- [Traduzir a etiqueta](help:field-translate)
- [Dois jogadores, uma ação](help:field-mp)
- [O seu primeiro Lua](help:first-lua)
