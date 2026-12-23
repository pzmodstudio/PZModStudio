---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, Создание рецепта
related: field-check, field-translate, change-an-item
---
# Создание рецепта

Project Zomboid 42.23.0 · Тестовый мир

Превратите лист в этикетку. Сначала создайте предмет. Используйте один модуль и два отдельных файла.

## Практика

Сохраните файл, перезапустите игру и подойдите к рабочей поверхности с Base.SheetPaper2. Найдите этикетку в создании предметов. Запишите количество листов. Отмените один раз, затем завершите.

`42/media/scripts/make_label.txt`

```text
module FieldLab
{
    craftRecipe FieldLabMakeLabel
    {
        time = 40,
        Tags = AnySurfaceCraft,
        category = Misc,
        inputs
        {
            item 1 [Base.SheetPaper2],
        }
        outputs
        {
            item 1 FieldLab.PaperLabel,
        }
    }
}
```

## Проверка

![Создание рецепта](img:lab-recipe)
*После завершения должно стать на лист меньше и на этикетку больше. Если рецепта нет, проверьте FieldLab.FieldLabMakeLabel в следующем уроке. Если серый, проверьте материалы и поверхность.*

## Дальше

- [Проверка предмета и рецепта в Lua](help:field-check)
- [Перевод этикетки](help:field-translate)
- [Изменить предмет](help:change-an-item)
