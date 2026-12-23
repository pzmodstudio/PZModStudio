---
id: servers-restarts
version: 1
aliases: redémarrage, redémarrage programmé, prévenir les joueurs, crash, expulser, bannir, rcon, joueurs connectés, redémarrage après mise à jour
---
# Redémarrages et joueurs

PZ Mod Studio peut redémarrer votre serveur en prévenant d'abord les joueurs, et il liste qui est connecté pour que vous puissiez expulser ou bannir. [Montre-moi](show:module.SERVERS)

## Redémarrages

PZ Mod Studio peut redémarrer le serveur pour vous, en prévenant d'abord les joueurs dans le jeu. Un redémarrage envoie les avertissements via RCON (`servermsg`), puis `save`, puis `quit` (le serveur sauvegarde le monde en quittant ; il n'est fermé de force que s'il ne s'arrête pas dans les 90 secondes), et le relance de la même façon qu'il avait été lancé (même mémoire, Steam ou NoSteam, programme).

- **Redémarrages programmés** : à des heures de la journée (l'horloge de ce PC) et/ou **Toutes les** 2 à 24 heures à partir du démarrage du serveur. Une heure moins de 30 minutes après le démarrage du serveur est sautée.
- **Prévenir les joueurs avant** : 60, 30, 15, 10, 5 et 1 minutes, celles que vous cochez (30, 15, 5 et 1 au départ). Les messages sont dans la langue de l'app.
- **Redémarrer quand un mod du Workshop de ce serveur est mis à jour** : toutes les 15 minutes, le Studio demande à Steam (son Web API publique) quand chaque objet du `WorkshopItems=` du serveur a été mis à jour pour la dernière fois. Un objet mis à jour après le démarrage du serveur déclenche un redémarrage avec les mêmes avertissements, et le serveur télécharge la mise à jour en démarrant.

## Après un crash

**Le redémarrer s'il s'arrête tout seul** (activé au départ) : après un crash, s'il avait démarré (un serveur qui échoue pendant son démarrage échouerait de nouveau, il n'est donc pas relancé). Au plus 3 fois en 10 minutes ; après cela, il reste éteint et l'onglet le dit en rouge. Le lancer à la main remet le compte à zéro. Un arrêt que vous avez demandé (Arrêter, Redémarrer, un assistant, Discord) ou un `quit` d'un admin dans le jeu n'est jamais pris pour un crash.

## Ce que montre l'onglet

Le haut de l'onglet dit ce qui arrive : le prochain redémarrage programmé, ou celui en cours de compte à rebours avec quand et pourquoi. **Redémarrer maintenant (prévenir les joueurs)** lance un compte à rebours du nombre de minutes choisi (**sans avertissement (maintenant)** redémarre tout de suite) ; **Annuler** l'arrête et prévient les joueurs. **Derniers redémarrages** liste ce qui s'est passé et pourquoi : Programmé, Mise à jour de mod, Demandé, Après un crash, Laissé éteint : trop de crashs, Arrêté tout seul, Arrêté pendant que l'app était fermée.

**Seulement quand l'app est ouverte.** Les redémarrages sont faits par PZ Mod Studio. Le serveur continue de tourner si vous fermez l'app, mais alors plus rien ne le redémarre, ne prévient personne ni ne le relance après un crash. Le planning est enregistré (`Zomboid/PZModStudio_ServerSchedule.json`) et reprend quand vous rouvrez l'app ; un serveur qui s'est arrêté pendant que l'app était fermée est noté, pas relancé.

## Joueurs

**Joueurs connectés** liste qui est en ligne, d'après le journal du serveur lui-même, avec rôle, Steam id, où il est entré et s'il est mort (les journaux du jeu n'ont ni ping ni santé). Pendant que le serveur tourne, le Studio lui parle via RCON (le `RCONPassword` et le `RCONPort` de son `.ini` ; un serveur que le Studio lance sans mot de passe en reçoit un) :

- **Expulser** sur la ligne d'un joueur le déconnecte ; il peut rejoindre de nouveau. Vous pouvez donner une raison, qu'il voit.
- **Bannir** le bannit de ce serveur, avec une raison facultative. Pour lever un bannissement, utilisez la console du serveur : `unbanuser "name"`.
- Le champ en haut envoie un message à tout le monde dans le jeu (**Envoyer à tous**, ou Entrée) ; il s'affiche sur leur écran.

La réponse du serveur apparaît sous le champ.

## Voir aussi

- [Héberger un serveur](help:servers-host) : démarrer et arrêter le serveur, la mémoire et le programme du serveur.
- [Serveurs](help:servers) : trouver un serveur et le rejoindre.
- [Discord et le bot du serveur](help:servers-discord) : `!restart` et les autres commandes depuis Discord.
