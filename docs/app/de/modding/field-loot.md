---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, Beute in Schreibtischen
related: field-menu, field-check, load-order
---
# Beute in Schreibtischen

Project Zomboid 42.23.0 · Testwelt

Eine Definition platziert keinen Gegenstand. Ergänze einen Eintrag ohne andere Mods zu überschreiben.

## Ausprobieren

Installiere den Gegenstand und die Serverdatei in einer neuen Einzelspielerwelt. DeskGeneric enthält Paare aus Gegenstand und Gewicht. Die Schleife prüft jeden zweiten Wert auf Duplikate.

`42/media/lua/server/FieldLoot.lua`

```lua
local function addLabel()
    local desk = ProceduralDistributions.list.DeskGeneric
    if not desk then return end
    for i = 1, #desk.items, 2 do
        if desk.items[i] == "FieldLab.PaperLabel" then return end
    end
    table.insert(desk.items, "FieldLab.PaperLabel")
    table.insert(desk.items, 2)
    print("[FieldLab] DeskGeneric +1")
end
Events.OnPreDistributionMerge.Add(addLabel)
```

## Kontrolle

Suche DeskGeneric +1 in console.txt. Gewicht 2 bedeutet nicht 2 %. Prüfe mehrere unbesuchte Schreibtische.

## Weiter

- [Kontextmenü und Speicherung](help:field-menu)
- [Gegenstand und Rezept mit Lua prüfen](help:field-check)
- [Ladereihenfolge](help:load-order)
