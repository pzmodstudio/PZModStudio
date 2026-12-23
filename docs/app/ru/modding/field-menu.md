---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, Контекстное меню и сохранение
related: field-translate, field-mp, first-lua
---
# Контекстное меню и сохранение

Project Zomboid 42.23.0 · Тестовый мир

В одиночной игре клиент добавляет пункт меню. Функция записывает метку только в выбранный предмет.

## Практика

Установите переводы. Изготовьте этикетку и отметьте её правой кнопкой в инвентаре. Сравните меню с новой этикеткой.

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

## Проверка

Пункт есть только у новой. Сохраните и загрузите мир. В сетевой игре сначала перенесите принятие решения на сервер.

## Дальше

- [Перевод этикетки](help:field-translate)
- [Два игрока, одно действие](help:field-mp)
- [Ваш первый Lua](help:first-lua)
