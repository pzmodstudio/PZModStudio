---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, Workshop · A paper label
related: make-a-mod, change-an-item, field-recipe, field-check
---
# Workshop · A paper label

Project Zomboid 42.23.0 · Test world

Build a small mod from empty files. Work on a disposable profile and a new solo world. Keep a copy before editing.

## Try it

Create StudioFieldLab in Developer. Use the same ID and folder name. Keep common/media and 42 beside each other. Paths below start at Zomboid/mods/StudioFieldLab. Save as UTF-8 without BOM.

[Open Developer](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## What to check

Enable the local copy. The Workshop number identifies a download, StudioFieldLab the mod and FieldLab.PaperLabel the item. If the list is empty after the first launch, check activation again before editing scripts.

## Continue

- [Making a mod](help:make-a-mod)
- [Change an item](help:change-an-item)
- [Create a crafting recipe](help:field-recipe)
- [Verify the item and recipe in Lua](help:field-check)

## Build in this order

1. [Change an item](help:change-an-item)
2. [Create a crafting recipe](help:field-recipe)
3. [Verify the item and recipe in Lua](help:field-check)
4. [Loot in desks](help:field-loot)
5. [Translate the label](help:field-translate)
6. [Context menu and persistent state](help:field-menu)
7. [Timed actions and cancellation](help:field-actions)
8. [Two players, one action](help:field-mp)
