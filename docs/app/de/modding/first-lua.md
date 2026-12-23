---
id: first-lua
version: 2
aliases: Lua, Code, Ereignis, erstes Lua, ausgeben, Hallo, Konsole
---
# Dein erstes Lua

Der Code einer Mod ist Lua, in Dateien unter `media/lua/`. Die Mod, die [Eine Mod machen](help:make-a-mod) erstellt, hat schon eine Lua-Datei, die den Namen der Mod ausgibt, wenn das Spiel sie lädt. Diese Lektion ändert diese Zeile und findet sie im Log wieder. [Zeig es mir](show:dev.check)

## Die Schritte

1. Öffne die Lua-Datei, die die neue Mod mitbrachte, unter ihren Ordnern `42/media/lua/`.
2. Ändere den Text, den sie ausgibt, und speichere die Datei.
3. Drück in [Entwickler](help:developer) auf **Alle Dateien prüfen**.
4. Drück **Spiel nur mit dieser Mod starten** und öffne den [Monitor](help:monitor): Deine Zeile steht im Log.

## Wann Code läuft

Eine Datei läuft, wenn das Spiel die Mods lädt. Code, der warten muss, bis der Spieler in der Welt ist, gehört in eine Funktion, die an ein Ereignis wie `OnGameStart` gehängt wird. Hänge an `Events.*.Add` eine benannte Funktion, nie eine anonyme.

## Siehe auch

- [Deine Mod testen](help:test-your-mod): die Werkzeuge, die Entwickler zum Ausprobieren bietet.
- [Ladereihenfolge](help:load-order): wann die Dateien jeder Mod laufen.
- [Ein Item ändern](help:change-an-item): die andere Hälfte der meisten Mods, in Skripten.

## OnGameStart

```lua
local function onFieldStart()
    print("[FieldLab] OnGameStart")
end
Events.OnGameStart.Add(onFieldStart)
```

## Weiter

- [Gegenstand und Rezept mit Lua prüfen](help:field-check)
- [Kontextmenü und Speicherung](help:field-menu)
- [Zeitaktionen und Abbruch](help:field-actions)
