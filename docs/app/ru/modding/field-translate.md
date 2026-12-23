---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, Перевод этикетки
related: field-menu, developer, share-your-mod
---
# Перевод этикетки

Project Zomboid 42.23.0 · Тестовый мир

Выберите папку языка игры независимо от Studio. Сохраняйте имена и ключи, переводите только значения.

## Практика

Начните с EN и добавьте RU. Перезапустите на русском и проверьте инвентарь, рецепты и контекстное меню.

`42/media/lua/shared/Translate/EN/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Paper label"
}
```

`42/media/lua/shared/Translate/EN/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Make paper label"
}
```

`42/media/lua/shared/Translate/EN/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Mark label"
}
```

`42/media/lua/shared/Translate/RU/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Бумажная этикетка"
}
```

`42/media/lua/shared/Translate/RU/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Создать этикетку"
}
```

`42/media/lua/shared/Translate/RU/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Пометить этикетку"
}
```

## Проверка

Если виден ключ, проверьте файл, регистр и JSON. Сверьте пунктуацию, параметры и ключи перед выпуском.

## Дальше

- [Контекстное меню и сохранение](help:field-menu)
- [Разработчик](help:developer)
- [Поделитесь модом](help:share-your-mod)
