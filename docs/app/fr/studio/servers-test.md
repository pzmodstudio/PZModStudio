---
id: servers-test
version: 1
aliases: test multijoueur, deux joueurs, joueur 2, zomboid2, tester un serveur, fichiers de connexion
---
# Test multijoueur sur ce PC

L'onglet **Test multijoueur** démarre le serveur choisi et ouvre un jeu connecté à lui, avec Steam, comme un vrai serveur. Il est là pour tout le monde. [Montre-moi](show:module.SERVERS)

## Deux joueurs

**Deux joueurs** est une option développeur (l'interrupteur **Dev** en bas de la barre latérale, en Complète). Le joueur 2 a besoin de son propre dossier Zomboid, `Zomboid2`, à côté du vôtre. Rien n'est créé avant d'appuyer sur **Créer le dossier du joueur 2** : avant, la carte dit où il va, ce qu'il contient (options.ini, le Studio Link, des copies des mods du serveur ; les mods en développement sont liés, environ 0 o), la place qu'il prend, mesurée sur ces mods, et l'espace libre sur ce lecteur. **Retirer le dossier du joueur 2** l'envoie à la Corbeille (refusé pendant le test).

## Qui est admin

Le joueur 1 se connecte en tant que `admin` avec le mot de passe admin tapé dans **Hôte et lancement** la dernière fois que ce serveur a démarré avec un ; le Studio le garde dans le Gestionnaire d'identification de Windows et ne l'affiche jamais (un assistant via MCP peut donner un fichier). Sans lui, le joueur 1 utilise un compte de test. Le joueur 2 se connecte en tant que `jugador2` avec un mot de passe que le Studio crée une fois et garde dans le Gestionnaire d'identification.

## Fichiers de connexion

Chaque jeu reçoit son compte dans `Lua/PZModStudio_MpLogin.txt` de son propre dossier ; le Studio Link le supprime dès qu'il est connecté, et le Studio le supprime quand un jeu se ferme ou que le test se termine.

## Où se trouve chaque chose

**Où se trouve chaque chose** liste le .ini du serveur, son log (`server-console.txt`) et, à deux joueurs, `Zomboid2` et ses mods, chacun avec sa taille et un bouton pour ouvrir son dossier.

## Voir aussi

- [Héberger un serveur](help:servers-host) : le serveur que ce test démarre.
- [Serveurs](help:servers) : rejoindre un vrai serveur.
- [Développeur](help:developer) : tester le mod que vous construisez.
