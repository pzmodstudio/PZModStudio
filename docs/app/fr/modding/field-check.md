---
id: field-check
part: modding
version: 1
order: 10
aliases: OnGameBoot, debug, item not found, console.txt, Vérifier objet et recette en Lua
related: field-loot, field-menu, monitor, developer
---
# Vérifier objet et recette en Lua

Project Zomboid 42.23.0 · Partie de test

La validation contrôle la syntaxe. Ce test interroge le jeu sur les données chargées.

## À essayer

Ajoutez le fichier partagé. Lancez uniquement l’atelier et les outils nécessaires. Cherchez [FieldLab] dans console.txt. Comparez le message immédiat avec OnGameBoot.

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

## Points à vérifier

Attendez loaded, item=true et recipe=true. En 42.23 le nom court a renvoyé false. Si les deux échouent, vérifiez la copie active et la première erreur avant l’ordre.

## Pour continuer

- [Butin dans les bureaux](help:field-loot)
- [Menu contextuel et persistance](help:field-menu)
- [Centre de surveillance](help:monitor)
- [Développeur](help:developer)

## Isoler un conflit

Dupliquez le profil. Créez un monde de test avec le mod et ses dépendances. Notez la version, les identifiants, l’ordre et la première erreur. Ajoutez la moitié des autres mods avec leurs dépendances. Redémarrez et répétez avec le groupe en échec. Si chaque moitié fonctionne seule, testez des combinaisons entre groupes. Vérifiez avec la liste initiale sans le seul suspect. N’écrasez jamais votre sauvegarde principale.

## console.txt

Remplacez loaded par loaded-v2 et relancez. Si l’ancien message persiste, cherchez une autre copie de même ID. Sur une copie de test, retirez la dernière accolade de label.txt. Repérez la première erreur, rétablissez l’accolade puis relancez.
