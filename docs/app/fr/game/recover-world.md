---
id: recover-world
part: game
version: 3
order: 12
aliases: partida perdida, save missing, apop, db, pre-release, recovery, restore, recuperar partida, Retrouver une partie après mise à jour
related: play-builds, save-mod-list, backups, saves
---
# Retrouver une partie après mise à jour

Project Zomboid 42.23.0 · Partie de test

Fermez le jeu. Gardez l’original et vérifiez une copie. Notez version, branche et dossier de données, distinct de l’installation.

Si la mauvaise carte apparaît, quittez sans explorer. Vérifiez map_ver.bin dans la copie de la sauvegarde et comparez les dossiers de cartes enregistrés avec les mods actifs. Ne modifiez pas le fichier binaire et ne supprimez pas une carte pour masquer une alerte.

## À essayer

Choisissez la racine contenant Saves. Exemple Saves/Sandbox/Monde/mods.txt. Si apop ou db apparaissent comme parties, remontez. Copiez le monde entier sous son mode dans une autre racine de test.

## Points à vérifier

Comparez liste, profil et versions. Ouvrez uniquement la copie. Vérifiez personnage, inventaire et carte. Pour revenir, utilisez la sauvegarde antérieure intacte.

Sans option Continuer, ouvrez Charger et choisissez le monde par son nom. Un monde récupéré peut y figurer même si ce dossier ne le désigne pas comme dernière partie. Si la liste est vide, vérifiez les niveaux de dossiers et map_ver.bin.

## Pour continuer

- [Changer de build](help:play-builds)
- [Les profils et la liste propre d'une partie](help:save-mod-list)
- [Sauvegardes](help:backups)
- [Sauvegardes](help:saves)
