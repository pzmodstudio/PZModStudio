---
id: load-order
version: 3
aliases: ordre de chargement, quel mod gagne, ordre, trier, conflits, require, loadModAfter
---
# Ordre de chargement

À chemin identique la dernière copie prévaut. Deux fonctions du même événement peuvent s’exécuter. Pour un identifiant d’objet en double vérifiez la définition chargée. [Montre-moi](show:spot.modlist.autosort)

## La liste et ce qu'elle requiert

Le jeu lit la liste active de haut en bas. Pour chaque mod, il charge d'abord tout ce que ce mod nomme dans `require=`, et seulement ensuite le mod. Un mod requis plus bas dans la liste, ou installé mais désactivé, est chargé juste avant le premier mod qui en a besoin. Un prérequis placé après son mod n'est donc pas un problème.

## Ce que le jeu n'applique pas

`loadModAfter=` et `loadModBefore=` ne sont pas appliqués quand le jeu charge une liste : ce sont des indications pour celui qui la trie, comme l'écran des mods du jeu ou un outil. Si un mod doit s'exécuter après un autre qu'il ne requiert pas, c'est la liste elle-même qui doit le dire. Les ids requis sont lus tels qu'écrits : `require=A, B` demande un mod nommé « B » avec l'espace, qui n'existe pas.

## Un mod qui ne peut pas se charger

Un mod que le jeu ne peut pas charger est écarté, avec tous les mods qui le requièrent. Les causes sont une version hors de ses `versionMin` et `versionMax`, aucun dossier pour la build installée, ou un prérequis manquant ou qui ne peut pas se charger lui-même.

## Quand deux mods contiennent le même fichier

Si plusieurs mods contiennent un fichier au même chemin, c'est la copie du dernier mod de l'ordre qui est gardée. Elle s'exécute à la place de la première source qui a ce chemin : la copie qu'un mod apporte d'un fichier du jeu s'exécute donc au tour du jeu, avant tous les mods. Dans un même mod, les fichiers s'exécutent triés par chemin, et un nom qui commence par `Z_` ne fait rien d'un mod à l'autre.

## Si votre mod corrige un autre

Pour vous exécuter après le mod A, requérez le mod A : c'est le seul ordre que le jeu impose. Pour du code qui a besoin que les fichiers de tous les mods se soient exécutés, utilisez un événement comme `OnGameBoot`, qui se déclenche après tous les fichiers shared et client de tous les mods.

## Voir aussi

- [Liste des mods](help:mod-list) : montre cet ordre, déplace les mods et les trie pour vous.
- [Les profils et la liste propre d'une partie](help:save-mod-list) : quelle liste le jeu lit pour une sauvegarde.
- [Faire un mod](help:make-a-mod) : où s'écrit `require=`.
