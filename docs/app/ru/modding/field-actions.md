---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, Действия и отмена
related: field-recipe, field-mp, first-lua
---
# Действия и отмена

Project Zomboid 42.23.0 · Тестовый мир

На примере рецепта разделите запуск, ход, отмену и завершение действия.

## Практика

На столе начните создание с одним листом. Отмените в процессе, затем повторите до конца. В своей реализации перепроверьте условия до расходования.

## Проверка

Отмена сохраняет лист, завершение расходует один. Найдите ISHandcraftAction в Lua игры. Разделите индикатор прогресса и изменение инвентаря.

Для AnySurfaceCraft значение nil вместо поверхности может заблокировать рабочий рецепт. Проверьте ISEntityUI.FindCraftSurface(player, 2) и очередь в ISEntityUI.HandcraftStart. Постановка в очередь не означает завершения.

## Дальше

- [Создание рецепта](help:field-recipe)
- [Два игрока, одно действие](help:field-mp)
- [Ваш первый Lua](help:first-lua)
