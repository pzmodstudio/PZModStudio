---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, Saque em escrivaninhas
related: field-menu, field-check, load-order
---
# Saque em escrivaninhas

Project Zomboid 42.23.0 · Mundo de teste

Definir um item não o coloca no mundo. Adicione uma entrada à distribuição preservando os outros mods.

## Experimente

Instale o item primeiro. Use este arquivo de servidor num novo mundo solo. DeskGeneric contém pares de item e peso. O laço avança de dois em dois para evitar duplicatas.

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

## O que conferir

Procure DeskGeneric +1 em console.txt. Peso 2 não é 2%. Teste várias mesas novas antes de concluir que falhou.

## Continue

- [Menu de contexto e persistência](help:field-menu)
- [Verificar item e receita em Lua](help:field-check)
- [Ordem de carga](help:load-order)
