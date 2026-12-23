---
id: change-an-item
part: modding
version: 2
order: 3
aliases: FieldLab.PaperLabel, Weight, item, Change an item
help: 
related: make-a-mod, first-lua, test-your-mod
---
# Change an item

Items are defined in script `.txt` files, not in Lua. This lesson writes an item in a script of your own mod and changes one of its values. [Show me](show:dev.check)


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

Change Weight from 0.01 to 0.02. Restart the game and inspect a new label. Restore 0.01 before continuing.

## Continue

- [Workshop · A paper label](help:field-lab)
- [Create a crafting recipe](help:field-recipe)
- [Verify the item and recipe in Lua](help:field-check)
