---
id: make-a-mod
version: 2
aliases: nouveau mod, premier mod, créer un mod, faire un mod, dossier du mod, mod.info
---
# Faire un mod

L'écran Développeur crée les dossiers et les fichiers d'un nouveau mod Build 42 dans `Zomboid/mods`, prêts à remplir. [Montre-moi](show:dev.new)

## Les étapes

1. Ouvrez l'onglet **Nouveau mod**.
2. Remplissez **Nom**, **Id** (le dossier et l'entrée dans la liste : lettres, chiffres, `_` et `-` ; il suit le nom tant que vous ne le changez pas), **Auteur** et **Description**.
3. Cochez **Aussi Build 41** si le mod doit aussi fonctionner sur Build 41.
4. Appuyez sur **Créer**.

## Ce qu'il crée

Le mod est créé comme Build 42 le lit : `42/mod.info`, les dossiers `42/media/lua/client`, `server` et `shared`, `42/media/scripts`, `common/media/lua`, une affiche à remplacer et un fichier Lua qui affiche le nom du mod quand le jeu le charge. Il refuse un id qui n'est pas un simple nom ou un dossier qui existe déjà.

## Une fois créé

**Ouvrir le dossier** l'ouvre dans l'Explorateur Windows, et le nouveau mod devient celui sur lequel vous travaillez dans [Développeur](wiki:developer). Activez-le dans la Liste des mods quand il est prêt.

## Pour continuer

- [Atelier · Une étiquette en papier](help:field-lab)
- [Créer une recette](help:field-recipe)
