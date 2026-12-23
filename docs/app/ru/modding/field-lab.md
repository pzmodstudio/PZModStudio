---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, Мастерская · Бумажная этикетка
related: make-a-mod, change-an-item, field-recipe, field-check
---
# Мастерская · Бумажная этикетка

Project Zomboid 42.23.0 · Тестовый мир

Создайте мод в тестовом профиле и новом одиночном мире. Сохраните копию до правок.

## Практика

Создайте StudioFieldLab в разделе разработчика. ID совпадает с именем папки. В Zomboid/mods/StudioFieldLab создайте common/media и 42. Пути указаны от этой папки. Сохраняйте в UTF-8 без BOM.

[Открыть инструменты разработчика](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## Проверка

Включите локальную копию. Номер Workshop обозначает загрузку, StudioFieldLab — мод, FieldLab.PaperLabel — предмет. При пустом списке после первого запуска проверьте включение мода.

## Дальше

- [Создание мода](help:make-a-mod)
- [Изменить предмет](help:change-an-item)
- [Создание рецепта](help:field-recipe)
- [Проверка предмета и рецепта в Lua](help:field-check)

## Порядок работы

1. [Изменить предмет](help:change-an-item)
2. [Создание рецепта](help:field-recipe)
3. [Проверка предмета и рецепта в Lua](help:field-check)
4. [Добыча в столах](help:field-loot)
5. [Перевод этикетки](help:field-translate)
6. [Контекстное меню и сохранение](help:field-menu)
7. [Действия и отмена](help:field-actions)
8. [Два игрока, одно действие](help:field-mp)
