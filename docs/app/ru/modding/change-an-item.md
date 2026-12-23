---
id: change-an-item
version: 2
aliases: FieldLab.PaperLabel, Weight, item, Изменить предмет
---
# Изменить предмет

Предметы описываются в файлах скриптов `.txt`, а не в Lua. Этот урок записывает предмет в скрипте вашего мода и меняет одно из его значений. [Показать](show:dev.check)


## StudioFieldLab · B42.23

`42/media/scripts/label.txt`

```text
module FieldLab
{
    item PaperLabel
    {
        DisplayCategory = Literature,
        ItemType = base:normal,
        Weight = 0.01,
        Icon = Paper,
        WorldStaticModel = SheetOfPaper,
    }
}
```

Измените Weight с 0.01 на 0.02. Перезапустите игру и проверьте новую этикетку. Затем верните 0.01.

## Дальше

- [Мастерская · Бумажная этикетка](help:field-lab)
- [Создание рецепта](help:field-recipe)
- [Проверка предмета и рецепта в Lua](help:field-check)
