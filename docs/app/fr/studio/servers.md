---
id: servers
version: 3
aliases: 
---
# Serveurs

L'écran Serveurs a trois onglets en haut : **Serveurs publics** et **Mes serveurs**, pour trouver un serveur multijoueur et le rejoindre, et **Héberger un serveur**, pour faire tourner votre propre serveur dédié depuis ce PC.

![Serveurs sur l'onglet Serveurs publics, avec le bouton Chercher des serveurs, les filtres et la liste](img:servers)
*Serveurs : les trois onglets et, sur Serveurs publics, les filtres qui réduisent ce que Steam liste.*

## Rejoindre un serveur : en trouver un

Sous **Serveurs publics**, appuyez sur **Chercher des serveurs**. Le Studio demande à Steam chaque serveur Project Zomboid, comme le fait le navigateur de serveurs du jeu, via le client Steam lancé sur ce PC (pas de clé nécessaire ; Steam vous affiche dans Project Zomboid pendant la demande). Les serveurs apparaissent au fur et à mesure qu'ils répondent ; tous prennent environ une minute et demie. **Arrêter** met fin à la recherche, **Chercher à nouveau** recommence.

Réduisez la liste avec le champ (**Nom ou carte**) et les filtres : **Seulement ma build**, **Avec des joueurs**, **Pas plein**, **Sans mot de passe**, **Moddés et vanilla** / **Moddés** / **Vanilla**, et triez par **Plus de joueurs**, **Ping le plus bas** ou **Nom**. Faites un clic droit sur un serveur pour un menu : **Voir ce qu'il dit**, **Rejoindre**, **Mettre en favori**, **Copier l'adresse**, créer un profil avec ses mods et, pour un serveur de **Mes serveurs**, **Oublier ce serveur**.

**Mes serveurs** contient les serveurs que vous mettez en favori (**Favoris**) et ceux que vous avez rejoints depuis ici (**Rejoints depuis ici**). Pour ajouter un serveur privé ou celui d'un ami, tapez son adresse sous **Ajouter un serveur par son adresse** (`ip:port` ; port 16261 s'il est omis), un nom facultatif et le mot de passe, et appuyez sur **Ajouter**. Le mot de passe est gardé dans le magasin d'identifiants de Windows, jamais dans un fichier.

## Rejoindre un serveur : se connecter

1. Cliquez sur un serveur. Le panneau de droite montre sa build, s'il est ouvert ou sur liste blanche uniquement, son dernier wipe et ses mods. Chaque mod est coloré : **Installé et activé**, **Installé**, ou **Le jeu le télécharge**.
2. Si le serveur tourne sur une autre build que la vôtre, un avertissement le dit : le jeu ne vous laissera pas entrer tant que les deux ne correspondent pas (branche bêta de Steam).
3. Tapez le mot de passe du serveur s'il en a un, et cochez **Retenir le mot de passe du serveur** pour le garder. Un mot de passe gardé s'affiche comme une ligne verte (**Mot de passe du serveur gardé dans Windows**) à la place du champ : le Studio le remplit quand vous rejoignez. **Modifier** ouvre le champ pour en mettre un nouveau et **Oublier** le supprime. Le mot de passe de votre compte se tape dans la fenêtre de connexion du jeu.
4. Fermez le jeu s'il est ouvert, et appuyez sur **Rejoindre**.

## Ce qui se passe quand vous rejoignez

Studio Link remplit le nom. Cochez Mémoriser le mot de passe puis connectez-vous pour le conserver dans les favoris du jeu. Décochez et reconnectez-vous pour l’oublier. Studio gère à part le mot de passe du serveur. Supprimer le serveur dans Studio conserve le favori.

## Créer un profil pour un serveur

Un serveur n'annonce que ses premiers mods (Steam coupe la liste). Après l'avoir rejoint une fois depuis ici, le Studio connaît la liste complète, et le bouton devient **Créer un profil avec ces N mods**. Avant cela, **Créer un profil avec les N mods qu'il annonce** utilise la liste partielle. Le profil s'appelle « Server: (nom) » et garde l'ordre du serveur. Les mods qui ne sont pas installés maintenant sont signalés avant la création du profil.

Pour jouer avec, activez-le dans Profils avant de rejoindre. Chaque fois que vous rejoignez depuis ici, une fois que le jeu a chargé les mods du serveur, ils vont dans le profil actif au moment où vous avez rejoint : activés, dans l'ordre du serveur, avec ceux que le jeu vous a fait télécharger. Ses autres mods y restent, désactivés, sauf ceux qui ne tournent que de votre côté (ZombieBuddy et ses mods Java côté client uniquement, comme Viewpoint) : ils restent comme vous les aviez. Le panneau du serveur dit de quel profil il s'agit.

## Bon à savoir

- Rejoindre lance le jeu : fermez-le d'abord.
- Pour rejoindre votre propre serveur depuis ce PC, utilisez son adresse LAN (par exemple `192.168.0.10:16261`) : un client Steam ne peut pas rejoindre `127.0.0.1` ni l'IP publique de ce PC. Un serveur lancé avec **NoSteam (LAN)** demande un jeu lancé avec `-nosteam` (là, `127.0.0.1` fonctionne), et un jeu lancé avec `-debug` ne peut rejoindre qu'en tant qu'admin.

## Voir aussi

- [Héberger un serveur](help:servers-host) : l'onglet **Héberger un serveur**, le lanceur et les réglages du serveur.
- [Redémarrages et joueurs](help:servers-restarts) : redémarrages programmés, expulser et bannir.
- [Mods et synchro](help:servers-mods-sync) : faites concorder le `.ini` du serveur avec vos mods.
- [Discord et le bot du serveur](help:servers-discord) : les nouvelles et le chat du serveur dans un salon.
- [Test multijoueur sur ce PC](help:servers-test) : essayez vos mods sur un serveur à vous.
- [Profils et la liste propre d'une sauvegarde](help:save-mod-list) : quelle liste lit le jeu.
