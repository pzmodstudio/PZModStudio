---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, Atelier · Une étiquette en papier
related: make-a-mod, change-an-item, field-recipe, field-check
---
# Atelier · Une étiquette en papier

Project Zomboid 42.23.0 · Partie de test

Créez un mod dans un profil de test et une nouvelle partie solo. Faites une copie avant toute modification.

## À essayer

Dans Développeur, créez StudioFieldLab avec cet identifiant et dossier. Créez common/media et 42 sous Zomboid/mods/StudioFieldLab. Tous les chemins en partent. Enregistrez en UTF-8 sans BOM.

[Ouvrir le développement](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## Points à vérifier

Activez la copie locale. Le numéro Workshop désigne le téléchargement, StudioFieldLab le mod et FieldLab.PaperLabel l’objet. Si la liste est vide au premier lancement, vérifiez l’activation avant les scripts.

## Pour continuer

- [Faire un mod](help:make-a-mod)
- [Changer un objet](help:change-an-item)
- [Créer une recette](help:field-recipe)
- [Vérifier objet et recette en Lua](help:field-check)

## Ordre de réalisation

1. [Changer un objet](help:change-an-item)
2. [Créer une recette](help:field-recipe)
3. [Vérifier objet et recette en Lua](help:field-check)
4. [Butin dans les bureaux](help:field-loot)
5. [Traduire l’étiquette](help:field-translate)
6. [Menu contextuel et persistance](help:field-menu)
7. [Actions chronométrées et annulation](help:field-actions)
8. [Deux joueurs, une action](help:field-mp)
