---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, Actions chronométrées et annulation
related: field-recipe, field-mp, first-lua
---
# Actions chronométrées et annulation

Project Zomboid 42.23.0 · Partie de test

La recette sert d’action chronométrée. Distinguez démarrage, progression, annulation et fin.

## À essayer

À la table avec une feuille, annulez en cours de fabrication. Recommencez jusqu’au bout. Dans une action personnalisée revérifiez les conditions avant consommation.

## Points à vérifier

Annuler conserve la feuille. Terminer la consomme une fois. Cherchez ISHandcraftAction dans Lua. Séparez progression et inventaire.

Avec AnySurfaceCraft, une surface nil peut bloquer une recette valide. Vérifiez ISEntityUI.FindCraftSurface(player, 2) et la file dans ISEntityUI.HandcraftStart. Une action en file peut ne pas être terminée.

## Pour continuer

- [Créer une recette](help:field-recipe)
- [Deux joueurs, une action](help:field-mp)
- [Votre premier Lua](help:first-lua)
