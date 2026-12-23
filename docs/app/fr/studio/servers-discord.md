---
id: servers-discord
version: 1
aliases: discord, webhook, bot, discuter avec le jeu, commandes depuis discord, message d'état, !restart, !status
---
# Discord et le bot du serveur

Discord peut porter les nouvelles du serveur, le chat du jeu et quelques commandes. Chaque partie est facultative et désactivée tant que vous ne la configurez pas. [Montre-moi](show:module.SERVERS)

## Le webhook

Un webhook Discord permet au serveur de publier dans un salon : quand il est en ligne, arrêté, planté ou de retour après un redémarrage, qui arrive et qui part, et quand ses mods du Workshop ont été mis à jour et qu'il a besoin d'un redémarrage. Personne n'est mentionné. La publication sur Discord ne se fait que lorsque PZ Mod Studio est ouvert et héberge le serveur.

1. Dans Discord, ouvrez les paramètres du salon, Intégrations, Webhooks, Nouveau webhook, et copiez son URL.
2. Collez-la sous **Adresse du webhook** et appuyez sur **Enregistrer**. Elle est gardée dans le Gestionnaire d'identification de Windows et n'est plus jamais affichée.
3. Appuyez sur **Envoyer un test** et regardez le salon.
4. Cochez **Publier les nouvelles de ce serveur dans le salon** et choisissez les événements : **En ligne, arrêté et planté**, **Joueurs qui arrivent et qui partent**, **Redémarrages**, **Mods Workshop en attente d'un redémarrage**.

**L'oublier** retire l'adresse de ce PC. Chaque serveur a son propre webhook.

## Discuter avec le jeu : le bot du serveur

Le serveur dédié de Project Zomboid a son propre bot Discord. Le Studio le configure dans le `.ini` du serveur ; il vit dans le serveur, donc il fonctionne dès que le serveur tourne, même avec le Studio fermé.

1. Dans le Discord Developer Portal : **New Application**, puis **Bot** : **Reset Token** et copiez-le, et activez **Message Content Intent**.
2. Dans **Discuter avec le jeu**, collez le **Token du bot**, écrivez le **Salon du chat** (son nom tel qu'il est dans Discord, sans `#`) et, si vous en voulez un, le **Salon du journal**, cochez **Activer le bot** et appuyez sur **Enregistrer dans le .ini**.
3. Appuyez sur **Inviter le bot sur votre Discord**, choisissez votre serveur Discord, et lancez (ou relancez) le serveur de jeu.

## Ce que fait le bot

Le chat général du jeu va alors dans ce salon, et ce qui y est écrit arrive dans le jeu. Le jeu lit le token dans le `.ini`, il y est donc écrit : quiconque a ce fichier peut utiliser le bot. Si le `.ini` a un salon de commandes, l'écran vous avertit : tout ce que n'importe qui y écrit s'exécute comme commande de console admin ; **Le vider** sauf si ce salon n'est qu'à vous.

Un **message d'état qui se met à jour tout seul** (activé par défaut) garde un seul message dans le salon qui dit si le serveur est en ligne, depuis quand, et qui est connecté, au lieu d'en publier un nouveau à chaque fois.

## Commandes depuis Discord

Désactivées sauf si vous les activez, et elles ne fonctionnent que quand le Studio est ouvert. Avec le bot ci-dessus configuré, écrivez un **Salon des commandes** et le **Rôle autorisé à les utiliser** (noms tels qu'ils sont dans Discord) et cochez **Activer les commandes**. Le Studio lit ce salon toutes les 5 secondes et y répond ; les membres sans le rôle se voient répondre qu'ils ne peuvent pas.

- `!status` et `!players` : si le serveur est en ligne et qui est connecté.
- `!restart [minutes]` (1 à 60, 5 si rien n'est dit) : le même redémarrage annoncé que l'onglet **Redémarrages** : les joueurs reçoivent dans le jeu les avertissements réglés là (ceux qui tiennent dans le délai), le salon est prévenu aussi et il figure dans l'historique ; ensuite le serveur sauvegarde, s'arrête et redémarre. `!restart cancel` annule tout redémarrage en cours de décompte, même programmé.
- `!save` sauvegarde le monde ; `!msg <text>` dit quelque chose à tout le monde dans le jeu.
- `!help` les liste. Elles fonctionnent aussi en espagnol (`!estado`, `!jugadores`, `!reiniciar`, `!guardar`, `!mensaje`).

Elles parlent au serveur via RCON : un serveur créé par le jeu n'a pas de mot de passe RCON, donc le Studio lui en donne un au hasard la prochaine fois qu'il le lance (le `.ini` est copié d'abord) ; cela permet aussi à **Arrêter** de sauvegarder avant de quitter. Elles n'exécutent jamais une commande de console tapée à la main. Utilisez un salon que seuls les admins voient : le salon du chat va aussi dans le jeu.

## Voir aussi

- [Redémarrages et joueurs](help:servers-restarts) : le redémarrage que ces commandes appellent.
- [Héberger un serveur](help:servers-host) : lancer le serveur et modifier son `.ini`.
- [Serveurs](help:servers) : l'écran Serveurs.
