---
id: mod-list-versions
version: 1
aliases: version précédente, versions, versions conservées, revenir en arrière, annuler une mise à jour, préréglages, listes précédentes, pzpack
---
# Versions précédentes, listes précédentes et préréglages

Quand une mise à jour casse un mod, ou qu'un changement de la liste tourne mal, il y a un chemin de retour : une copie conservée du mod, ou la liste telle qu'elle était. [Montre-moi](show:module.MOD_LIST)

## Pourquoi le Studio garde des versions

Steam ne garde pas les anciennes versions d'un mod du Workshop : une mise à jour remplace ses fichiers, et il n'y a aucun moyen de télécharger la précédente. Le Studio garde donc tout seul une copie de la version installée de chaque mod du Workshop qu'un profil utilise, avant que Steam ne la remplace. Quand une mise à jour casse quelque chose, la version d'avant est déjà sur ce PC.

## Utiliser une version conservée

- **Versions…** (clic droit ; aussi en vue Simple) liste les versions conservées du mod : quand chacune a été conservée, son modversion, quand son auteur l'a publiée, et des tags : **installée** (les mêmes fichiers que ceux de Steam), **utilisée**, **conservée par le Studio** ou **conservée par vous**.
- **Utiliser cette version** la met dans `Zomboid/mods` comme copie locale que le jeu lit à la place de celle du Workshop (quand il est lancé depuis le Studio). Le dossier du Workshop n'est pas touché, donc Steam ne l'annule pas. Refusé pendant que le jeu tourne.
- **Revenir à la version du Workshop** (dans la même fenêtre, ou le correctif du Diagnostic, où le mod affiche **Version conservée utilisée**) déplace la copie dans les copies de secours ; le jeu relit celle du Workshop.
- Le panneau du mod indique quand une version précédente est conservée ou qu'une est utilisée, avec un bouton **Versions…**.
- **Garder cette version** (vue Complète) garde à la main le mod tel qu'il est aujourd'hui : la limite de taille ne le supprime jamais.

## Où sont les copies

Les copies se trouvent dans `Zomboid/PZModStudio_Versions`, ou dans le dossier choisi dans Paramètres, App (**Choisir un dossier…**, un autre disque par exemple). Chaque fichier n'est gardé qu'une fois, donc une version après une mise à jour ne coûte que ce que la mise à jour a changé. La limite (10 Go au départ ; le disque garde toujours 15 % de sa taille libre) et l'interrupteur sont dans Paramètres, App ; au-delà de la limite, les versions précédentes les plus anciennes partent d'abord, puis les copies des mods qui ne sont pas dans le profil actif. Les copies faites auparavant (`Zomboid/PZModStudio_Snapshots`) sont toujours listées.

## Listes précédentes et préréglages

- **Listes précédentes**, c'est l'annulation pour la liste. Chaque fois que le Studio l'a écrite, la précédente a été gardée. Choisissez-en une et appuyez sur **Revenir à celle-ci** ; votre liste actuelle est gardée aussi.
- Le bouton **Préréglages** enregistre la liste comme préréglage nommé, en charge un, ou exporte et importe des fichiers `.pzpack`. Un pack importé liste les mods qui vous manquent, avec **S'abonner à tous**.

## Voir aussi

- [Liste des mods](help:mod-list) : la liste elle-même.
- [Versions gardées](help:kept-versions) : les réglages et la limite de taille.
- [Groupes, notes et menu du clic droit](help:mod-list-organize) : où se trouve **Versions…** dans le menu.
