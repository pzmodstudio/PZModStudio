---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, Gegenstand und Rezept mit Lua prüfen
related: field-loot, field-menu, monitor, developer
---
# Gegenstand und Rezept mit Lua prüfen

Project Zomboid 42.23.0 · Testwelt

Die Dateiprüfung findet Syntaxfehler. Dieser Test fragt das Spiel nach geladenen Daten.

## Ausprobieren

Lege die gemeinsame Datei an. Starte nur mit der Übung und nötigen Werkzeugen. Suche [FieldLab] im aktuellen console.txt. Vergleiche die erste Meldung mit OnGameBoot.

`42/media/lua/shared/FieldLab.lua`

```lua
FieldLab = FieldLab or {}
function FieldLab.check()
    local sm = getScriptManager()
    local item = sm:getItem("FieldLab.PaperLabel")
    local recipe = sm:getCraftRecipe("FieldLab.FieldLabMakeLabel")
    print("[FieldLab] item=" .. tostring(item ~= nil))
    print("[FieldLab] recipe=" .. tostring(recipe ~= nil))
end
Events.OnGameBoot.Add(FieldLab.check)
print("[FieldLab] loaded")
```

## Kontrolle

Erwarte loaded, item=true und recipe=true. Der Kurzname lieferte in 42.23 false. Bei zwei Fehlern zuerst die aktive Kopie und den ersten Logfehler prüfen.

## Weiter

- [Beute in Schreibtischen](help:field-loot)
- [Kontextmenü und Speicherung](help:field-menu)
- [Monitor](help:monitor)
- [Entwickler](help:developer)

## Konflikt eingrenzen

Dupliziere das Profil. Starte eine neue Testwelt mit der Mod und ihren Abhängigkeiten. Notiere Version, IDs, Reihenfolge und ersten Fehler. Ergänze die Hälfte der übrigen Mods mit ihren Abhängigkeiten. Starte neu und wiederhole den Test mit der fehlerhaften Gruppe. Funktionieren beide Hälften einzeln, teste Kombinationen aus beiden. Prüfe die ursprüngliche Liste ohne den Verdächtigen. Überschreibe nie deinen Hauptspielstand.

## console.txt

Ersetze loaded durch loaded-v2 und starte neu. Bleibt die alte Meldung, suche eine zweite Kopie mit gleicher ID. Entferne in einer Testkopie die letzte Klammer in label.txt. Suche den ersten Fehler, stelle die Klammer wieder her und starte neu.
