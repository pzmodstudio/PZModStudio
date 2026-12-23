---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, Добыча в столах
related: field-menu, field-check, load-order
---
# Добыча в столах

Project Zomboid 42.23.0 · Тестовый мир

Создание предмета не размещает его в мире. Добавьте запись, сохранив другие моды.

## Практика

Создайте предмет и используйте файл сервера в новом одиночном мире. В DeskGeneric идут пары «предмет и вес». Шаг два позволяет проверить ID на дубликаты.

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

## Проверка

Ищите DeskGeneric +1 в console.txt. Вес 2 не означает 2 %. Проверьте несколько новых столов, один пустой стол ничего не доказывает.

## Дальше

- [Контекстное меню и сохранение](help:field-menu)
- [Проверка предмета и рецепта в Lua](help:field-check)
- [Порядок загрузки](help:load-order)
