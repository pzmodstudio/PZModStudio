---
id: patch-another-mod
version: 2
aliases: patch, corriger un autre mod, fusionner, remplacer un fichier, paquet
---
# Corriger un autre mod

Quand un mod a un bug, ou que deux mods changent le même fichier, vous pouvez le réparer sans modifier l'original. La Fusion de mods fabrique un petit mod à elle qui se charge en dernier : le jeu lit alors votre version de ces fichiers. [Montre-moi](show:module.MERGER)

## Les étapes

1. Activez les deux mods dans la Liste des mods.
2. Ouvrez la [Fusion de mods](help:merger) et choisissez le fichier que les mods se disputent, ou celui qui a le bug.
3. Décidez ce que le jeu lit pour ce fichier et faites le paquet.
4. Gardez le paquet chargé après les mods qu'il corrige.

## Si vous corrigez en code

Pour vous exécuter après le Lua d'un autre mod, requérez ce mod dans `mod.info` : c'est le seul ordre que le jeu impose, et un nom de fichier qui commence par `Z_` ne fait rien d'un mod à l'autre.

## Voir aussi

- [Fusion de mods](help:merger) : les paquets, un fichier à la fois, et leur partage.
- [Ordre de chargement](help:load-order) : qui l'emporte quand deux mods contiennent le même fichier.
- [Diagnostic](help:health) : trouve les mods qui changent les mêmes fichiers.

## Pour continuer

- [Migration et outils](help:field-port)
- [Mettre à jour son mod](help:field-release)
