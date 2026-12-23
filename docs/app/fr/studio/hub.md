---
id: hub
version: 2
aliases: 
---
# Le Hub

Le Hub, c'est là que le Studio s'ouvre : un tableau de cartes avec vos mods, vos profils, vos dossiers, la place qu'ils prennent et les actualités du jeu, avec ou sans profil. Dans la colonne des modules, c'est **Accueil** (Alt+Début depuis n'importe où). Il ne fait que montrer et mesurer : rien ici ne change vos mods tant que vous n'appuyez pas sur un bouton.

![Le Hub avec les premiers pas et les cartes du profil actif](img:hub)
*Le Hub : les premiers pas, puis une carte pour chaque partie de la configuration de ce PC.*

## Ce que vous voyez

- En haut, **Votre Zomboid aujourd’hui** : le profil actif, combien de mods il a d'activés, et combien de constats vous attendent (ou « rien qui vous attend »).
- En dessous, [Premiers pas](ui:hub.firstSteps) tant que quelque chose manque encore.
- Puis [le tableau](ui:hub.screen) : une carte par sujet.

En Simple, le Hub garde **Jouer**, **Continuer** et le bilan en haut, comme l'ancien Accueil, avec un tableau plus petit en dessous. Complète montre le tableau entier. Avec l'interrupteur **Dev** activé (en bas de la barre latérale, en Complète), le serveur MCP et les dernières lignes de la console s'y ajoutent.

## Pas encore de profil

Sans profil, le Hub montre quand même ce qu'il a trouvé sur votre PC : les mods sur le disque et leur place, vos dossiers, Steam. Une carte, **Il manque un profil pour commencer**, en crée un : **Utiliser la liste du jeu** (les mods que le jeu a activés maintenant), **Depuis une collection du Workshop** (collez le lien de la collection ; le profil reçoit ceux de ses mods que vous avez déjà, les autres peuvent être abonnés dans Parcourir les mods) ou **À partir de zéro**. Si des profils existent déjà, **Choisir un profil** ouvre Profils. Les cartes qui ont besoin d'un profil restent retournées jusque-là.

## Premiers pas

Une liste de ce dont le Studio a encore besoin, chaque point lu dans l'état réel, avec son propre bouton :

- le dossier du jeu et votre dossier Zomboid ;
- Steam ouvert et connecté (**Vérifier à nouveau** regarde de nouveau) ;
- un profil activé ;
- une apparence à vous (facultatif).

Elle compte au fur et à mesure (« 3 sur 5 »). Une fois tout fait, elle disparaît d'elle-même ; son X la masque pour de bon.

## Les cartes

- [Votre collection](ui:hub.card.collection) : combien de mods sont sur votre PC et activés dans ce profil, et la place qu'ils prennent sur le disque, partagée entre le Workshop et `Zomboid/mods`. Une barre montre ce qui est **Utilisés**, **Seulement gardés désactivés**, **Inutilisés** et **Versions précédentes gardées** ; « libérables » mène à Diagnostic > Disque. **Mesurer à nouveau** mesure encore une fois.
- [Vos dossiers](ui:hub.card.folders) : les dossiers du Studio lui-même (copies de secours, cache, journaux) et l'espace libre de chaque disque.
- [Comptes](ui:hub.card.accounts) — État de Steam, éléments installés du Workshop et raccourcis vers les mods et le dossier du Workshop.
- [Votre semaine avec le Studio](ui:hub.card.week) : les parties des 7 derniers jours, celles qui se sont mal passées, les nouvelles erreurs, ce que le Docteur a appris, les correctifs appliqués et s'ils ont marché, les plantages.
- [Profils](ui:hub.card.profiles) : chacun avec ses mods activés, sa taille et la façon dont sa dernière partie sur ce PC s'est terminée.
- [Favoris](ui:hub.card.favorites) : les mods étoilés du profil actif, activés ou non.
- [Serveurs](ui:hub.card.servers) : vos serveurs, en marche ou arrêtés.
- [Le Docteur](ui:hub.card.doctor) : ce qu'il a appris récemment, et **Demander au Docteur**.
- [En direct](ui:hub.card.live) : pendant que le jeu tourne, son état, son image la plus lente et les erreurs de la session.
- [Notes](ui:hub.card.notes) et [Calendrier](ui:hub.card.calendar) : de petits outils à vous. Les notes restent sur ce PC.
- [Actualités du jeu](ui:hub.card.news) et [Stable et pré-version](ui:hub.card.builds) : voir plus bas.

## Déplacer et modifier les cartes

- Déplacez par le titre et redimensionnez par les bords. Alt pour ajuster au pixel près. Échap annule. Ajustez par les coins. Seuls les contours bougent avant le relâchement. Verrouillez la disposition ou réinitialisez les positions et dimensions sans perdre de cartes.
- **⋯** sur une carte change son apparence : **Cadre** (verre, panneau simple, papier, dossier, porte-bloc, vieil écran, radio, ou **Comme le thème**), **Transparence** et **Taille** (petite, moyenne, large, toute la largeur). **Retirer cette carte** l'enlève du tableau. Seules les largeurs disponibles sont proposées. Sur une colonne, le sélecteur disparaît. Agrandir la fenêtre rétablit votre choix.
- **Ajouter une carte** met une carte sur le tableau : une que vous avez retirée, ou une qui démarre retirée. Un clic droit sur le fond, entre les cartes, propose la même chose, après **Apparence…** (le fond et les panneaux du Hub).
- Simple a son propre tableau. Complète et Dev partagent positions et tailles. Dev ajoute MCP et la console.

## Actualités du jeu

La carte [Actualités du jeu](ui:hub.news) montre les actualités officielles de Project Zomboid sur Steam et les builds qui sont sorties :

- **Stable** et **Pré-version**, avec leurs numéros de build quand SteamCMD est sur ce PC (sans lui, les versions viennent seulement des titres des actualités, et la carte le dit), et **Votre jeu** : à jour, ou Steam a une build plus récente pour lui.
- **Lire la suite dans le navigateur** ouvre une actualité. **Actualiser** redemande ; sinon Steam est interrogé au plus toutes les 3 heures. Hors ligne, la carte montre les actualités qu'elle a gardées, avec leur date.
- Quand il se passe quelque chose (une nouvelle pré-version, une build qui passe en stable, votre jeu qui se met à jour), la carte le dit en une ligne avec combien de ses étapes sont faites, et **Ouvrir dans Nouveautés** mène aux étapes guidées : voir [Nouveautés](help:whats-new).

La carte **Stable et pré-version** dit quand une pré-version est sortie et ouvre la fenêtre où vous gardez les deux builds : voir [Changer de build](help:play-builds).

## Ouvrir ailleurs

Paramètres > L'app > [Que doit ouvrir le Studio au démarrage ?](ui:settings.app.start) peut ouvrir l'écran d'un profil à la place du Hub. Voir [Paramètres de l'app](help:settings).
