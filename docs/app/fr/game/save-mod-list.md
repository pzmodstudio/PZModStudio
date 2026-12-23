---
id: save-mod-list
version: 2
aliases: mods de la partie, mods.txt, default.txt, liste de la partie, mod manquant dans la partie, profil ou partie
---
# Les profils et la liste propre d'une partie

Un profil est votre liste de mods dans le Studio. Une partie garde sa propre liste de mods, celle de sa création, et la Build 42 charge la partie avec cette liste, pas avec le profil. Un serveur utilise de la même façon la liste de ses réglages. [Montre-moi](show:module.SAVES)

## Quelle liste le jeu lit

- En partant du menu principal, le jeu lit sa liste active (`default.txt`).
- En chargeant une sauvegarde, il lit le `mods.txt` propre à cette sauvegarde.
- Un serveur dédié lit les lignes `Mods=`, `WorkshopItems=` et `Map=` du `.ini` de ses réglages.

## Ce que cela veut dire

Un mod activé après la création de la partie ne se charge pas dans cette partie tant qu'il n'est pas ajouté à sa liste. Une partie garde aussi la liste des cartes avec laquelle elle a été créée : un mod de carte activé plus tard se charge donc sans sa carte.

## Quand les listes diffèrent

Sauvegardes montre une ligne verte quand le profil actif a des mods activés que la sauvegarde n'a pas, avec une étiquette par mod. **Les ajouter à cette sauvegarde**, jeu fermé, sauvegarde la partie puis, après confirmation, met ces mods dans la liste de la sauvegarde là où l'ordre de chargement du profil les place. Les cartes qu'ils apportent sont ajoutées aussi. Les sauvegardes d'un autre profil ne sont pas touchées.

## Dans le jeu

Avec un profil actif, le Studio Link marque chaque sauvegarde sur l'écran de chargement selon que ses mods correspondent ou non au profil, et demande avant de charger une sauvegarde dont la liste diffère. Il propose de jouer sur une copie de la sauvegarde à la place.

## Voir aussi

- [Sauvegardes](help:saves) : les copies de secours et le bouton **Les ajouter à cette sauvegarde**.
- [Le mod Studio Link](help:studio-link) : ce qu'il vérifie quand une sauvegarde se charge.
- [Ordre de chargement](help:load-order) : comment le jeu ordonne les mods d'une liste.
- [Serveurs](help:servers) : la liste de mods propre à un serveur.
