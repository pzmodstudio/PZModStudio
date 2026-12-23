---
id: builds
version: 3
aliases: pré-version, instable, bêta, branche, stable, versions du jeu
---
# Stable et pré-version

Project Zomboid existe en deux builds : la stable, que la plupart des joueurs utilisent, et une pré-version que Steam propose comme branche bêta facultative. La pré-version reçoit les nouveautés en premier et casse plus souvent.

## Les deux builds

- **Stable** : ce que Steam installe par défaut, et ce pour quoi la plupart des mods sont faits.
- **Pré-version** : une branche facultative, choisie dans les options **Bêtas** du jeu dans Steam. Elle est plus récente, change d'une mise à jour à l'autre, et certains mods ne s'y chargent pas tant que leurs auteurs ne les ont pas mis à jour.

Steam ne garde qu'une installation à la fois : choisir une branche lui fait télécharger cette build par-dessus l'autre.

## Ce que le jeu fait de vos sauvegardes

Une sauvegarde ouverte dans une build plus récente est convertie pour de bon : la build plus ancienne ne peut plus l'ouvrir. Une sauvegarde de la 42.23 ne s'ouvre pas dans la 42.22. C'est pourquoi la pré-version doit tourner avec son propre dossier de données, jamais celui de la stable.

## Mods et builds

B42 choisit un dossier compatible. Avec 42 et 42.21, la 42.20 peut lire 42 et la 42.23 lire 42.21. Vérifiez versionMin et versionMax. Sans dossier compatible le mod peut être ignoré. Steam peut retirer des branches.

## Voir aussi

- [Changer de build](help:play-builds) : figez votre stable, changez de branche et donnez à la pré-version son propre dossier.
- [Versions gardées](help:kept-versions) : anciennes versions des mods du Workshop.
- [Nouveautés](help:whats-new) : les étapes à suivre quand une mise à jour arrive.
- Où c'est dans le Studio : [Montre-moi](show:spot.shell.play)

## Pour continuer

- [Premier jour et abri](help:first-day)
- [Retrouver une partie après mise à jour](help:recover-world)
- [Connexion et reconnexion](help:join-world)
