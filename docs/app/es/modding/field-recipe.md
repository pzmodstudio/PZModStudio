---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, Crear una receta
related: field-check, field-translate, change-an-item
---
# Crear una receta

Project Zomboid 42.23.0 · Mundo de prueba

Convertí una hoja de papel en una etiqueta. Primero instalá el ítem. Las definiciones comparten módulo y van en archivos separados.

## Probalo

Guardá el script, reiniciá el juego y acercate a una superficie de trabajo con Base.SheetPaper2 en el inventario. Buscá la etiqueta en fabricación. Anotá cuántas hojas tenés. Cancelá una vez y después completá una.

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

## Qué comprobar

![Crear una receta](img:lab-recipe)
*Al completar debe quedar una hoja menos y una etiqueta más. Si falta la receta, comprobá FieldLab.FieldLabMakeLabel en la lección siguiente. Si está gris, revisá materiales y superficie.*

## Para seguir

- [Verificar el ítem y la receta en Lua](help:field-check)
- [Traducir la etiqueta](help:field-translate)
- [Cambiar un ítem](help:change-an-item)
