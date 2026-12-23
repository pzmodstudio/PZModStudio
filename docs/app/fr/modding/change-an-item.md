---
id: change-an-item
version: 2
aliases: FieldLab.PaperLabel, Weight, item, Changer un objet
---
# Changer un objet

Les objets sont définis dans des fichiers de script `.txt`, pas en Lua. Cette leçon écrit un objet dans un script de votre propre mod et change l'une de ses valeurs. [Montre-moi](show:dev.check)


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

Passez Weight de 0.01 à 0.02. Relancez le jeu et inspectez une nouvelle étiquette. Revenez à 0.01 avant de continuer.

## Pour continuer

- [Atelier · Une étiquette en papier](help:field-lab)
- [Créer une recette](help:field-recipe)
- [Vérifier objet et recette en Lua](help:field-check)
