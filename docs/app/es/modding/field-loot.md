---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, Botín en escritorios
related: field-menu, field-check, load-order
---
# Botín en escritorios

Project Zomboid 42.23.0 · Mundo de prueba

Definir un ítem no lo coloca en el mundo. Sumá una entrada a una distribución conservando los demás mods.

## Probalo

Instalá el ítem primero. En un mundo individual nuevo usá este archivo de servidor. DeskGeneric contiene pares de ítem y peso. El bucle salta de a dos para evitar duplicados.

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

## Qué comprobar

Buscá DeskGeneric +1 en console.txt. Peso 2 no significa 2 %. Probá varios contenedores sin visitar. Un escritorio vacío no demuestra que falló.

## Para seguir

- [Menú contextual y persistencia](help:field-menu)
- [Verificar el ítem y la receta en Lua](help:field-check)
- [Orden de carga](help:load-order)
