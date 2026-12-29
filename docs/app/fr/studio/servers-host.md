---
id: servers-host
version: 1
aliases: héberger, serveur dédié, lancer le serveur, programme du serveur, steamcmd, ini, réglages du serveur, options de bac à sable, mot de passe admin, zombiebuddy
---
# Héberger un serveur

Sous **Héberger un serveur**, vous faites tourner votre propre serveur dédié depuis ce PC. Une barre en haut dit si votre serveur est en marche, avec **Voir comment il tourne** (ouvre Diagnostic > Serveur : mémoire, CPU, s'il a démarré et ce que dit son journal), **Partager l'invitation** et le bouton qui relit les fichiers du serveur. [Montre-moi](show:module.SERVERS)

## La liste des serveurs

À gauche, **Configurations de serveur (.ini)** liste les configurations de serveur dans `Zomboid/Server`, avec leur nombre de mods et d'objets Workshop et **En cours** pour celle qui tourne. Tapez un nom et appuyez sur **Créer** pour en faire une nouvelle, ou **⚡ Créer la configuration par défaut (servertest.ini)** quand il n'y en a aucune. La corbeille supprime une configuration du disque (on vous demande d'abord). Choisissez-en une pour voir ses onglets. Le bandeau du haut affiche **EN LIGNE** ou **HORS LIGNE**, **Partager l'invitation** (copie un texte d'invitation avec le nom, le port, le nombre max de joueurs, le mot de passe et le nombre de mods ; vous complétez votre IP publique et ouvrez le port) et un bouton pour recharger les fichiers du serveur.

## Hôte et lancement

- **Mémoire (-Xmx)** : 4, 8, 12 ou 16 Go pour le serveur.
- **Mot de passe admin** : définit le mot de passe du compte `admin` au démarrage du serveur. Le Studio le garde dans le Gestionnaire d'identification de Windows (jamais dans un fichier), pour qu'un assistant connecté au Studio puisse redémarrer ce serveur sans qu'on le lui donne.
- **Authentification et réseau** : **Steam activé** ou **NoSteam (LAN)**.
- **Lancer le serveur dédié (nom)** le démarre dans sa propre fenêtre de console. Pendant qu'il tourne, **Arrêter le serveur dédié** arrête le serveur que le Studio a lancé (jamais d'autres programmes Java), et **Redémarrer** l'arrête et le relance aussitôt (pour prévenir d'abord les joueurs, utilisez l'onglet **Redémarrages**).

## Le programme du serveur

Un serveur tourne à partir des fichiers du jeu lui-même, sauf si vous choisissez autrement. Le cadre **Programme du serveur** propose à la place le **Project Zomboid Dedicated Server** officiel : un programme à part que Steam donne gratuitement (app 380870), qui peut être sur une autre branche que votre jeu et se met à jour séparément.

## Installer le programme du serveur

1. Choisissez un **Dossier du serveur dédié** : un dossier vide ou nouveau sur un disque avec de la place (pas le dossier du jeu, pas `Zomboid`). Un serveur dédié déjà présent sur ce PC (depuis Bibliothèque > Outils de Steam, ou un SteamCMD précédent) est trouvé et proposé.
2. Choisissez la **Branche** : **Stable (public)** ou **Instable (bêta)**. Elle doit correspondre au jeu de ceux qui rejoignent ; le cadre dit sur quelle branche est votre jeu et commence sur celle-là. Une branche que Steam protège par un mot de passe ne peut pas être installée : le cadre le dit.
3. Appuyez sur **Installer**. Le Studio utilise SteamCMD, le Steam en ligne de commande de Valve. S'il n'est pas sur ce PC, il demande d'abord, puis le télécharge depuis l'adresse de Valve elle-même (environ 3 Mo), vérifie que Valve l'a signé, et le laisse se mettre à jour. Ensuite SteamCMD télécharge le serveur depuis Steam (plusieurs Go) : le cadre montre chaque étape avec son pourcentage et ses gigaoctets (environ 7 Go pour 42.22), et la taille du dossier une fois terminé. **Arrêter** l'interrompt ; appuyer de nouveau sur Installer reprend là où il en était.
4. Une fois installé, choisissez **Le serveur dédié**. Les serveurs démarrent alors depuis ce dossier, avec le même dossier Zomboid (vos configurations de serveur, sauvegardes et `Zomboid/mods`). **Les fichiers du jeu** revient à la façon habituelle. Changez-le avec le serveur arrêté.

## Le mettre à jour

**Mettre à jour** relance SteamCMD sur ce dossier et cette branche (en changeant de branche si vous l'avez changée). Sur une installation complète, il ne récupère que ce qui a changé et finit en quelques secondes (« Déjà à jour » quand rien n'a changé) ; après une installation interrompue, ou une vérification des fichiers arrêtée, il vérifie chaque fichier, ce qui prend de nombreuses minutes. Le cadre dit aussi la version du jeu sous laquelle le serveur démarre et si c'est celle de votre jeu : un jeu ne rejoint qu'un serveur de sa propre version.

## Mods Java (ZombieBuddy)

Les mods Java avec ZombieBuddy ont aussi besoin des fichiers `zbNative.dll` et `ZombieBuddy.jar` de ZombieBuddy dans ce dossier : copiez-les depuis le dossier du jeu (le bouton **Copier les fichiers de ZombieBuddy vers le serveur dédié** de **Mods et synchro** le fait) (ZombieBuddy les y met quand le jeu démarre avec lui). Tant qu'ils n'y sont pas, le serveur démarre sans son agent et **Mods et synchro** le dit.

Les mods Build 42 avec du code Java ont besoin de ZombieBuddy, et ZombieBuddy a besoin de son agent dans la ligne de commande du serveur. Quand le `Mods=` du serveur contient ZombieBuddy (écrit aussi `\ZombieBuddy`), le Studio le démarre avec `-agentlib:zbNative=policy=deny-new`, et une note dans cet onglet le dit. *deny-new* veut dire que le serveur ne charge que les jars que ce PC a déjà approuvés dans la fenêtre de ZombieBuddy (ils sont gardés dans `.zombie_buddy/mod_approvals.json` dans votre dossier utilisateur) et refuse le reste sans demander : un serveur n'a pas de fenêtre, et la question le bloquerait pour de bon. **Mods et synchro** dit quels jars ne sont pas encore approuvés.

## .ini rapide

Modifiez les réglages principaux et appuyez sur **Enregistrer les réglages dans le .ini** : **Nom public du serveur**, **Mot de passe du serveur (connexion)** (vide pour un serveur ouvert), **Mot de passe admin (-adminpassword)**, **Joueurs max**, **Port par défaut**, **Description publique**, **Combat JcJ** et **Pause quand vide**.

## Toutes les options

Chaque option du serveur et du bac à sable, comme le jeu les affiche : par page, avec son aide, sa valeur par défaut et les options de bac à sable de vos mods. **Serveur** et **Bac à sable** changent de liste, la recherche trouve une option par nom ou par aide, et **Seulement celles qui ne sont pas par défaut** montre ce que vous avez changé. La flèche d'une option la remet à sa valeur par défaut. **Enregistrer** n'écrit que ce que vous avez changé, les deux fichiers étant d'abord copiés (dans `PZModStudio_Backups/server_settings`), et refuse pendant que ce serveur tourne. Le Studio Link note la liste des options la première fois que vous ouvrez le jeu jusqu'au menu principal (et de nouveau quand la build, la langue ou vos mods changent).

## Bon à savoir

- Lancer un serveur demande que le dossier du jeu soit défini dans **Paramètres de l'app**.
- Les assistants connectés au Studio (MCP) peuvent faire la même chose : `server_start`, `server_status`, `server_stop`, `server_join`, `server_schedule`, `server_restart` et `dedicated_server`.

## Voir aussi

- [Serveurs](help:servers) : trouver un serveur, le rejoindre et créer un profil pour lui.
- [Redémarrages et joueurs](help:servers-restarts) : redémarrages programmés, expulser et bannir.
- [Mods et synchro](help:servers-mods-sync) : écrivez votre liste de mods dans le `.ini` du serveur.
- [Discord et le bot du serveur](help:servers-discord) : publiez les nouvelles du serveur dans un salon.
- [Autorisations Java · ZombieBuddy](help:java-permissions)
