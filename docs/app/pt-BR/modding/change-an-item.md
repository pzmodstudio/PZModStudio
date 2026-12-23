---
id: change-an-item
version: 2
aliases: FieldLab.PaperLabel, Weight, item, Mudar um item
---
# Mudar um item

Os itens são definidos em arquivos de script `.txt`, não em Lua. Esta lição escreve um item num script do seu próprio mod e muda um dos valores dele. [Mostre-me](show:dev.check)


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

Mude Weight de 0.01 para 0.02. Reinicie o jogo e examine uma nova etiqueta. Volte a 0.01 antes de continuar.

## Continue

- [Oficina · Etiqueta de papel](help:field-lab)
- [Criar uma receita](help:field-recipe)
- [Verificar item e receita em Lua](help:field-check)
