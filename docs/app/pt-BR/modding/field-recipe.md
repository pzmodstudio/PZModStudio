---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, Criar uma receita
related: field-check, field-translate, change-an-item
---
# Criar uma receita

Project Zomboid 42.23.0 · Mundo de teste

Transforme uma folha em uma etiqueta. Instale o item antes. Use o mesmo módulo em arquivos separados.

## Experimente

Salve e reinicie o jogo. Leve Base.SheetPaper2 até uma superfície de trabalho. Busque a etiqueta na fabricação. Conte as folhas. Cancele uma vez e depois conclua.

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

## O que conferir

![Criar uma receita](img:lab-recipe)
*Ao concluir, uma folha a menos e uma etiqueta a mais. Se não aparecer, confira FieldLab.FieldLabMakeLabel na próxima aula. Se estiver cinza, confira materiais e superfície.*

## Continue

- [Verificar item e receita em Lua](help:field-check)
- [Traduzir a etiqueta](help:field-translate)
- [Mudar um item](help:change-an-item)
