---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, Проверка предмета и рецепта в Lua
related: field-loot, field-menu, monitor, developer
---
# Проверка предмета и рецепта в Lua

Project Zomboid 42.23.0 · Тестовый мир

Проверка файлов находит ошибки синтаксиса. Здесь игра сообщает, что загрузилось.

## Практика

Добавьте общий файл. Запустите только учебный мод и нужные инструменты. Найдите [FieldLab] в текущем console.txt. Сравните первое сообщение с OnGameBoot.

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

## Проверка

Ожидаются loaded, item=true и recipe=true. Короткое имя в 42.23 вернуло false. При двух ошибках сначала проверьте активную копию и первую ошибку журнала.

## Дальше

- [Добыча в столах](help:field-loot)
- [Контекстное меню и сохранение](help:field-menu)
- [Центр мониторинга](help:monitor)
- [Разработчик](help:developer)

## Как найти конфликт

Скопируйте профиль. Создайте тестовый мир с модом и его зависимостями. Запишите версию, идентификаторы, порядок и первую ошибку. Добавьте половину остальных модов вместе с зависимостями. Перезапустите игру и повторите с проблемной группой. Если обе половины работают отдельно, проверьте сочетания из двух групп. Повторите с исходным списком без подозреваемого мода. Не перезаписывайте основное сохранение.

## console.txt

Замените loaded на loaded-v2 и перезапустите игру. При старом сообщении ищите вторую копию с тем же ID. В тестовой копии удалите последнюю скобку label.txt. Найдите первую ошибку, верните скобку и перезапустите игру.
