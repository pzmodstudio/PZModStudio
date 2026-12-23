---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, Verificar el ítem y la receta en Lua
related: field-loot, field-menu, monitor, developer
---
# Verificar el ítem y la receta en Lua

Project Zomboid 42.23.0 · Mundo de prueba

La validación revisa sintaxis. Esta prueba consulta al juego qué llegó a cargar.

## Probalo

Agregá el archivo compartido. Iniciá solo con el taller y las herramientas necesarias. Buscá [FieldLab] en el console.txt actual. Compará el mensaje inmediato con la función de OnGameBoot.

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

## Qué comprobar

Esperá loaded, item=true y recipe=true. En 42.23 el nombre corto devolvió false. Si ambos dan false verificá la copia activa y el primer error del registro antes de cambiar el orden.

## Para seguir

- [Botín en escritorios](help:field-loot)
- [Menú contextual y persistencia](help:field-menu)
- [Centro de monitoreo](help:monitor)
- [Desarrollador](help:developer)

## Aislá un conflicto

Duplicá tu perfil. Creá un mundo de prueba con el mod y sus requisitos. Anotá la versión, los ID, el orden y el primer error. Agregá la mitad de los demás mods junto con sus dependencias. Reiniciá y repetí con el grupo que falla. Si las dos mitades funcionan por separado, probá combinaciones entre grupos. Confirmá el resultado con la lista original quitando solo el sospechoso. Nunca sobrescribas tu partida principal.

## console.txt

Cambiá loaded por loaded-v2 y reiniciá. Si aparece el mensaje anterior buscá otra copia con el mismo ID. En una copia de prueba quitá la última llave de label.txt. Ubicá el primer error de script, restaurá la llave y reiniciá.
