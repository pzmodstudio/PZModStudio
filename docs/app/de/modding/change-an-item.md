---
id: change-an-item
version: 2
aliases: FieldLab.PaperLabel, Weight, item, Ein Item ändern
---
# Ein Item ändern

Items werden in Skriptdateien (`.txt`) definiert, nicht in Lua. Diese Lektion schreibt ein Item in ein Skript deiner eigenen Mod und ändert einen seiner Werte. [Zeig es mir](show:dev.check)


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

Ändere Weight von 0.01 auf 0.02. Starte das Spiel neu und prüfe ein neues Etikett. Stelle danach 0.01 wieder her.

## Weiter

- [Werkstatt · Papieretikett](help:field-lab)
- [Rezept erstellen](help:field-recipe)
- [Gegenstand und Rezept mit Lua prüfen](help:field-check)
