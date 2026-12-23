---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, Traducir la etiqueta
related: field-menu, developer, share-your-mod
---
# Traducir la etiqueta

Project Zomboid 42.23.0 · Mundo de prueba

Usá la carpeta del idioma del juego, independiente de Studio. Conservá archivos y claves. Traducí solo los valores.

## Probalo

Empezá con EN y agregá ES. Reiniciá en español y revisá por separado inventario, fabricación y menú contextual.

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

`42/media/lua/shared/Translate/ES/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Etiqueta de papel"
}
```

`42/media/lua/shared/Translate/ES/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Hacer etiqueta"
}
```

`42/media/lua/shared/Translate/ES/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Marcar etiqueta"
}
```

## Qué comprobar

Si ves la clave, revisá archivo, mayúsculas y sintaxis JSON. Compará puntuación, marcadores y claves antes de compartir.

## Para seguir

- [Menú contextual y persistencia](help:field-menu)
- [Desarrollador](help:developer)
- [Compartí tu mod](help:share-your-mod)
