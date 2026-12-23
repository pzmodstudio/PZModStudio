---
id: change-an-item
version: 2
aliases: FieldLab.PaperLabel, Weight, item, Cambiar un ítem
---
# Cambiar un ítem

Los ítems se definen en archivos de script `.txt`, no en Lua. Esta lección escribe un ítem en un script de tu propio mod y cambia uno de sus valores. [Mostrame](show:dev.check)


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

Cambiá Weight de 0.01 a 0.02. Reiniciá el juego y revisá una etiqueta nueva. Volvé a 0.01 antes de seguir.

## Para seguir

- [Taller · Una etiqueta de papel](help:field-lab)
- [Crear una receta](help:field-recipe)
- [Verificar el ítem y la receta en Lua](help:field-check)
