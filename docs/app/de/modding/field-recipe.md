---
id: field-recipe
part: modding
version: 1
order: 9
aliases: craftRecipe, recipe, receta, recipes, crafting, inputs, outputs, Rezept erstellen
related: field-check, field-translate, change-an-item
---
# Rezept erstellen

Project Zomboid 42.23.0 · Testwelt

Fertige ein Etikett aus einem Blatt. Lege zuerst den Gegenstand an. Beide Dateien nutzen dasselbe Modul.

## Ausprobieren

Speichern und neu starten. Stelle dich mit Base.SheetPaper2 an eine Arbeitsfläche. Suche das Etikett im Handwerk. Zähle die Blätter, brich einmal ab und fertige dann eines.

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

## Kontrolle

![Rezept erstellen](img:lab-recipe)
*Erwartet werden ein Blatt weniger und ein Etikett mehr. Fehlt das Rezept, prüfe FieldLab.FieldLabMakeLabel in der nächsten Lektion. Bei grauem Eintrag Material und Fläche prüfen.*

## Weiter

- [Gegenstand und Rezept mit Lua prüfen](help:field-check)
- [Etikett übersetzen](help:field-translate)
- [Ein Item ändern](help:change-an-item)
