---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, Create a crafting recipe
related: field-check, field-translate, change-an-item
---
# Create a crafting recipe

Project Zomboid 42.23.0 · Test world

Turn one sheet of paper into one label. Install the item first. The two definitions share a module but live in different files.

## Try it

Save the script, restart the game and stand at a work surface with Base.SheetPaper2 in your inventory. Search crafting for the label. Note the paper count. Cancel once, then complete once.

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

## What to check

![Create a crafting recipe](img:lab-recipe)
*Expect one fewer sheet and one extra label after completion. No recipe? Verify FieldLab.FieldLabMakeLabel using the next lesson. A listed but grey recipe calls for checking inputs and surface.*

## Continue

- [Verify the item and recipe in Lua](help:field-check)
- [Translate the label](help:field-translate)
- [Change an item](help:change-an-item)
