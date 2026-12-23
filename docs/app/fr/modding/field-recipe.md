---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, Créer une recette
related: field-check, field-translate, change-an-item
---
# Créer une recette

Project Zomboid 42.23.0 · Partie de test

Transformez une feuille en étiquette. Installez d’abord l’objet. Utilisez deux fichiers pour le même module.

## À essayer

Enregistrez et relancez le jeu. Approchez une surface de travail avec Base.SheetPaper2. Cherchez l’étiquette dans la fabrication. Comptez les feuilles. Annulez puis terminez un essai.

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

## Points à vérifier

![Créer une recette](img:lab-recipe)
*Après fabrication, une feuille en moins et une étiquette en plus. Si la recette manque, vérifiez FieldLab.FieldLabMakeLabel à la leçon suivante. Si elle est grisée, vérifiez matériaux et surface.*

## Pour continuer

- [Vérifier objet et recette en Lua](help:field-check)
- [Traduire l’étiquette](help:field-translate)
- [Changer un objet](help:change-an-item)
