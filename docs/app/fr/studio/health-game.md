---
id: health-game
version: 1
aliases: mémoire du jeu, xmx, temps de démarrage, images, fps, saccades, disque, libérer de l'espace, mods inutilisés, santé du serveur
---
# Le jeu et le serveur

La partie **Jeu** du Diagnostic est ce que l'app sait du jeu lui-même, en dehors des mods. Cinq onglets : [En direct](ui:health.tab.live), [Mémoire](ui:health.tab.memory), [Démarrage](ui:health.tab.boot), [Images](ui:health.tab.frames) et [Disque](ui:health.tab.disk). La partie **Serveur** est à la fin. [Montre-moi](show:module.HEALTH)

## En direct

Ce que le jeu utilise maintenant : en haut, la mémoire libre du PC (la jauge de la [barre du haut](ui:shell.topbar) mène à cet onglet). En dessous, une carte par jeu ouvert : la mémoire face à sa limite Java, le CPU, l'écran où il se trouve (menu, connexion, en jeu), la dernière ligne de son journal, combien d'erreurs il a, et des boutons pour ouvrir son dossier et son journal. Avec le jeu fermé, il montre ce qu'on sait de la dernière fois : le dernier démarrage, la limite de mémoire, les sessions qui ont manqué de mémoire et les fois où Windows a manqué de mémoire.

## Mémoire

Dans **Jeu** > **Mémoire** : combien de mémoire le Java du jeu peut utiliser (`-Xmx` dans `ProjectZomboid64.json`), sur celle du PC, avec une suggestion pour vos mods actifs et un avertissement quand une session récente a manqué de mémoire. Choisissez une valeur (de 2 Go à la moitié de la mémoire du PC) et **Appliquer** avec le jeu fermé ; cela prend effet au prochain démarrage, et une copie du fichier d'avant la modification va dans `PZModStudio_Backups`.

Chaque profil garde sa propre valeur : activer un profil donne au jeu sa mémoire. Un profil qui n'en a pas utilise la dernière valeur choisie. Si une mise à jour du jeu remet sa propre valeur, le Studio remet la vôtre la prochaine fois qu'il lance le jeu.

Quand Windows lui-même a manqué de mémoire avec le jeu ouvert dans les 14 derniers jours, c'est listé ici aussi, avec ce qui aide (un fichier d'échange plus grand, fermer d'autres gros programmes). Ce n'est pas la mémoire Java du jeu, donc augmenter la valeur ci-dessus ne règle pas cela.

## Démarrage

Dans **Jeu** > **Démarrage** : combien de temps le jeu a mis pour atteindre le menu principal, étape par étape (fichiers des mods, scripts, Lua, modèles, etc.), d'après le journal que chaque lancement laisse. Chaque démarrage est comparé à votre démarrage habituel avec à peu près autant de mods ; une étape en orange a pris bien plus longtemps que d'habitude. Choisissez un démarrage précédent pour le voir.

## Images et saccades

Dans **Jeu** > **Images** : les temps d'image pendant que vous jouez (fps, images de plus de 25, 50 et 100 ms), les chunks chargés et, par mod, les gestionnaires qui ont retenu une image le plus longtemps, avec fichier et ligne. C'est le même profileur que **Mods** > **Temps par mod** ([voir Vérifier vos mods](help:health-mods)) qui les compte, alors appuyez d'abord sur **Mesurer** là-bas et jouez quelques minutes. **Relire** lit les chiffres les plus récents.

## Libérer de l'espace

En haut de **Disque**, **Libérer de l'espace** : **Vider le cache** supprime ce que le Studio garde pour ne pas relire ou redemander la même chose (les vérifications de chaque mod, ce que Steam a dit, les images de carte, les traductions) ; il le reconstruit tout seul et ne touche jamais aux mods, sauvegardes, profils ou notes. Après un test multijoueur, **Dossier du joueur 2** envoie le dossier `Zomboid2` du second jeu (avec des copies des mods du serveur) à la Corbeille ; les mods en développement liés là ne sont pas touchés, et le test suivant le recrée. Pas pendant que le test tourne.

## Ce que prend chaque mod

Dans **Jeu** > **Disque** : combien prend chaque mod installé, compté par ce qui va ensemble (un objet du Workshop avec tous ses mods, un dossier dans `Zomboid/mods`). La mesure prend quelques secondes.

- **Rien ne l'utilise** (orange) : aucun profil ne l'a, activé ou désactivé ; aucune sauvegarde ne le nomme dans sa liste ; aucun serveur enregistré ne l'a chargé ; il n'est pas dans la liste active du jeu.
- **Désactivé partout** (bleu clair) : un profil le garde, désactivé, et aucune sauvegarde ni aucun serveur ne l'utilise.
- **Reste** : un dossier Workshop d'un objet auquel vous n'êtes plus abonné ; Steam en laisse parfois.
- **Votre envoi** : un mod à vous dans `Zomboid/Workshop`. Affiché, jamais proposé à la suppression.

Cochez ceux dont vous voulez vous débarrasser. Un objet du Workshop s'en va avec **Se désabonner de N objets** (Steam doit être lancé, et supprime les fichiers lui-même). Un dossier local ou un reste s'en va avec **Envoyer N dossiers à la Corbeille** : on peut le restaurer depuis la Corbeille. Chacun demande d'abord, avec les noms. Rien ne va à la Corbeille pendant que le jeu est ouvert.

## Dossiers du jeu et du Studio

En dessous, **Dossiers du jeu et du Studio** : combien prennent le jeu, les mods du Workshop, les mods locaux, les sauvegardes, les copies de secours des sauvegardes, les versions de mods conservées, les copies de secours des listes de mods, le cache, les téléchargements à moitié installés et les journaux, avec un bouton pour ouvrir chaque dossier. Rien n'est supprimé depuis là.

## Serveur

Le serveur qui tourne sur ce PC (celui que vous lancez depuis Serveurs, ou celui d'un test multijoueur), avec la même carte : la mémoire face à sa limite, le CPU, s'il a démarré, la dernière ligne de son journal et combien d'erreurs il a. Pendant un test multijoueur, ses joueurs s'affichent aussi. Sans serveur lancé, un bouton mène à **Serveurs** pour en démarrer un.

Un serveur sur un autre PC que vous rejoignez ne peut pas être mesuré d'ici : seulement celui qui tourne sur ce PC.

## Voir aussi

- [Diagnostic](help:health) : la vue d'ensemble et la build qu'il vérifie.
- [Centre de surveillance](help:monitor) : le journal du jeu pendant qu'il tourne.
- [Serveurs](help:servers) : démarrez le serveur que cette partie mesure.
