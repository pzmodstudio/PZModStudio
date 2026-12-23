---
id: field-menu
part: modding
version: 1
order: 12
aliases: OnFillInventoryObjectContextMenu, modData, right click, context menu, interfaz, UI, Menu contextuel et persistance
related: field-translate, field-mp, first-lua
---
# Menu contextuel et persistance

Project Zomboid 42.23.0 · Partie de test

Cet exercice solo marque une étiquette. Le client ajoute une option et la fonction écrit la marque sur cet objet seulement.

## À essayer

Installez aussi les traductions. Fabriquez une étiquette et marquez-la par clic droit dans l’inventaire. Comparez le menu avec une neuve.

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

## Points à vérifier

Seule la nouvelle propose cette option. Sauvegardez puis rechargez. En multijoueur confiez la décision au serveur avant activation.

## Pour continuer

- [Traduire l’étiquette](help:field-translate)
- [Deux joueurs, une action](help:field-mp)
- [Votre premier Lua](help:first-lua)
