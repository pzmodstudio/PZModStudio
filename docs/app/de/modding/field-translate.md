---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, Etikett übersetzen
related: field-menu, developer, share-your-mod
---
# Etikett übersetzen

Project Zomboid 42.23.0 · Testwelt

Der Sprachordner richtet sich nach dem Spiel. Behalte Dateinamen und Schlüssel. Übersetze nur Werte.

## Ausprobieren

Beginne mit EN und ergänze DE. Starte auf Deutsch neu und prüfe Inventar, Handwerk und Kontextmenü.

`42/media/lua/shared/Translate/EN/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Paper label"
}
```

`42/media/lua/shared/Translate/EN/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Make paper label"
}
```

`42/media/lua/shared/Translate/EN/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Mark label"
}
```

`42/media/lua/shared/Translate/DE/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Papieretikett"
}
```

`42/media/lua/shared/Translate/DE/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Etikett anfertigen"
}
```

`42/media/lua/shared/Translate/DE/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Etikett markieren"
}
```

## Kontrolle

Bei sichtbaren Schlüsseln Datei, Schreibweise und JSON prüfen. Vergleiche Satzzeichen, Platzhalter und Schlüssel vor der Freigabe.

## Weiter

- [Kontextmenü und Speicherung](help:field-menu)
- [Entwickler](help:developer)
- [Deine Mod teilen](help:share-your-mod)
