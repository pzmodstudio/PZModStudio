---
id: servers-mods-sync
version: 1
aliases: mods et synchro, synchroniser les mods, écrire ma liste, workshopitems, ligne map, mods nosteam, vérification multijoueur, mods java, approbation zombiebuddy
---
# Mods et synchro

Un serveur ne lit pas votre liste de mods : il a besoin de trois lignes dans son `.ini`. Cet onglet compare vos mods actifs avec elles et les écrit pour vous. [Montre-moi](show:module.SERVERS)

## Les trois lignes

Un serveur a besoin de `Mods=`, `WorkshopItems=` et `Map=` dans son `.ini`, et les trois doivent concorder, sinon le serveur tourne discrètement sans les mods. Le Studio les vérifie et liste ce qui ne va pas (un mod jamais téléchargé, un objet jamais chargé, une carte ignorée).

**Écrire ma liste dans ce serveur (Mods, WorkshopItems et Map)** écrit les trois lignes à partir de vos mods actifs, dans l'ordre de chargement, et garde tous les autres réglages tels quels. Le fichier précédent est enregistré dans `Zomboid/PZModStudio_Backups`.

Un paquet PZ Mod Studio (`Z_PZModStudio_*`) activé va aussi dans `Mods=`, mais c'est un mod local, pas un objet du Workshop : le serveur de ce PC l'a, les joueurs ne l'obtiennent pas en téléchargeant, et le jeu ne les laisse pas rejoindre sans lui. Partagez le paquet avec eux, ou désactivez-le avant d'écrire la liste.

## Mods Java

La même vérification lit ce que le serveur fera des **mods Java** : un jar que ZombieBuddy n'a pas encore approuvé sur ce PC (nouveau, ou modifié depuis : une mise à jour du mod ou une recompilation donne un nouveau jar) est refusé par le serveur. Lancez une fois le jeu avec ce mod activé, autorisez-le dans la fenêtre de ZombieBuddy, puis lancez le serveur. Un jar que vous avez dit à ZombieBuddy de refuser, et les mods Java dans une liste sans ZombieBuddy (seul leur Lua se charge), sont signalés aussi.

## Un serveur sans Steam

Avec **NoSteam (LAN)** choisi dans **Hôte et lancement**, cela liste aussi les mods qui ne sont que dans le dossier du Workshop de Steam. Un serveur lancé sans Steam ne lit que `Zomboid/mods` : il les signale « not found », et laisse aussi de côté tous les mods qui les nécessitent. **Copier N mod(s) Workshop dans Zomboid/mods** y copie le dossier Workshop de chacun.

Une copie, pas un lien : avec certains mods du Workshop liés dans `Zomboid/mods` (une jonction de répertoire), un serveur NoSteam plante pendant la création du monde, donc un lien vers un dossier du Workshop est signalé aussi et le même bouton le remplace par une copie. Une copie l'emporte aussi sur l'objet du Workshop dans votre propre jeu. Quand l'objet du Workshop est mis à jour après la copie par le Studio, la copie est signalée comme périmée et le bouton la recopie. Un dossier du même nom que le Studio n'a pas mis là (votre propre copie) n'est jamais remplacé.

## Cette liste fonctionne-t-elle en multijoueur ?

**Cette liste fonctionne-t-elle en multijoueur ?** (**Vérifier**) donne un verdict pour la liste et un par mod. Il lit ce que la description de chaque mod dit du multijoueur, et liste les appels que le code client d'un mod fait directement là où le jeu les fait passer par le serveur ; en multijoueur, ils ne changent que le monde de ce joueur, ou sont refusés.

## Voir aussi

- [Héberger un serveur](help:servers-host) : le programme du serveur et les fichiers de ZombieBuddy.
- [Serveurs](help:servers) : rejoindre un serveur et créer un profil avec ses mods.
- [Profils et la liste propre d'une sauvegarde](help:save-mod-list) : quelle liste lit le jeu.
