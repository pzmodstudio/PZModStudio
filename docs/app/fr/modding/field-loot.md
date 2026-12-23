---
id: field-loot
part: modding
version: 1
order: 11
aliases: loot, botín, distributions, ProceduralDistributions, spawn, OnPreDistributionMerge, Butin dans les bureaux
related: field-menu, field-check, load-order
---
# Butin dans les bureaux

Project Zomboid 42.23.0 · Partie de test

Définir un objet ne le place pas dans le monde. Ajoutez une entrée sans écraser les autres mods.

## À essayer

Installez l’objet puis ce fichier serveur dans un nouveau monde solo. DeskGeneric contient des paires objet et poids. La boucle avance de deux pour éviter les doublons.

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

## Points à vérifier

Cherchez DeskGeneric +1 dans console.txt. Un poids de 2 ne vaut pas 2 %. Essayez plusieurs bureaux encore inexplorés.

## Pour continuer

- [Menu contextuel et persistance](help:field-menu)
- [Vérifier objet et recette en Lua](help:field-check)
- [Ordre de chargement](help:load-order)
