---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, Werkstatt · Papieretikett
related: make-a-mod, change-an-item, field-recipe, field-check
---
# Werkstatt · Papieretikett

Project Zomboid 42.23.0 · Testwelt

Erstelle eine Mod mit einem Testprofil und einer neuen Einzelspielerwelt. Sichere die Dateien vor Änderungen.

## Ausprobieren

Erstelle StudioFieldLab im Entwicklerbereich mit gleicher ID und Ordnerbezeichnung. Lege common/media und 42 unter Zomboid/mods/StudioFieldLab an. Alle Pfade beginnen dort. Speichere als UTF-8 ohne BOM.

[Entwickler öffnen](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## Kontrolle

Aktiviere die lokale Kopie. Die Workshop-Nummer bezeichnet den Download, StudioFieldLab die Mod und FieldLab.PaperLabel den Gegenstand. Bei leerer Liste zuerst Aktivierung prüfen.

## Weiter

- [Eine Mod machen](help:make-a-mod)
- [Ein Item ändern](help:change-an-item)
- [Rezept erstellen](help:field-recipe)
- [Gegenstand und Rezept mit Lua prüfen](help:field-check)

## Reihenfolge

1. [Ein Item ändern](help:change-an-item)
2. [Rezept erstellen](help:field-recipe)
3. [Gegenstand und Rezept mit Lua prüfen](help:field-check)
4. [Beute in Schreibtischen](help:field-loot)
5. [Etikett übersetzen](help:field-translate)
6. [Kontextmenü und Speicherung](help:field-menu)
7. [Zeitaktionen und Abbruch](help:field-actions)
8. [Zwei Spieler, eine Aktion](help:field-mp)
