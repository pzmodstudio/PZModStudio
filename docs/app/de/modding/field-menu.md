---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, Kontextmenü und Speicherung
related: field-translate, field-mp, first-lua
---
# Kontextmenü und Speicherung

Project Zomboid 42.23.0 · Testwelt

Diese Einzelspielerübung markiert ein Etikett. Der Client ergänzt eine Option. Die Funktion markiert nur das gewählte Objekt.

## Ausprobieren

Installiere auch die Übersetzungen. Fertige ein Etikett und markiere es per Rechtsklick im Inventar. Vergleiche das Menü mit einem neuen Etikett.

`42/media/lua/client/FieldMenu.lua`

```lua
local function mark(item)
    item:getModData().fieldLabMarked = true
    print("[FieldLab] marked")
end
local function menu(player, context, selection)
    if isClient() then return end
    local items = ISInventoryPane.getActualItems(selection)
    local item = items[1]
    if item and item:getFullType() == "FieldLab.PaperLabel"
        and not item:getModData().fieldLabMarked then
        context:addOption(getText("ContextMenu_FieldLabMark"), item, mark)
    end
end
Events.OnFillInventoryObjectContextMenu.Add(menu)
```

## Kontrolle

Nur beim neuen Etikett erscheint die Option. Speichere und lade erneut. Im Mehrspieler muss zuvor der Server entscheiden.

## Weiter

- [Etikett übersetzen](help:field-translate)
- [Zwei Spieler, eine Aktion](help:field-mp)
- [Dein erstes Lua](help:first-lua)
