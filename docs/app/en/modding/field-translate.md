---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, Translate the label
related: field-menu, developer, share-your-mod
---
# Translate the label

Project Zomboid 42.23.0 · Test world

Use the language folder for the game, independent of Studio. Keep filenames and keys stable. Translate only the values.

## Try it

Start with EN. Add a second folder such as ES. Restart with the other game language and check the inventory, crafting list and context menu separately.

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

## What to check

Raw keys usually point to the wrong file, spelling or JSON syntax. Compare punctuation, placeholders and key sets before sharing.

## Continue

- [Context menu and persistent state](help:field-menu)
- [Developer](help:developer)
- [Share your mod](help:share-your-mod)
