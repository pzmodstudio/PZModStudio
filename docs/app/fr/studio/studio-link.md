---
id: studio-link
version: 1
aliases: link, mod link, Z_StudioLink, écran Mods, dans le jeu, journal des erreurs, avis d'erreur, lignes serveur
---
# Le mod Studio Link

PZ Mod Studio Link (`Z_StudioLink`) est un petit mod pour la Build 42 que le Studio installe et laisse activé dans tous les profils. C'est le côté de l'app dans le jeu : une partie marche seule, le reste a besoin de l'app.

## Son propre écran Mods

Le bouton **MODS** du menu principal ouvre l'écran Mods du Link au lieu de celui du jeu. Seul, il propose :

- tous les mods installés avec un champ de recherche (nom, id du mod, id Workshop, auteur) et des filtres (**Tous**, **Activés**, **Désactivés**, **Favoris**, **Mis à jour**, **Problèmes**, **Cartes**) ;
- les détails de chaque mod : ce qu'il nécessite et ce qui en a besoin, ses builds, sa page Workshop ;
- activer et désactiver des mods avec ce qu'ils nécessitent, plusieurs à la fois avec Ctrl ou Maj ;
- l'ordre de chargement : trié selon lui, en montant et descendant les mods ou en les glissant, jamais au-dessus de ce qu'un mod nécessite ;
- des groupes par auteur ou par catégorie, les options de chaque mod (**Options du mod**), l'**Ordre des cartes**, et **Annuler** / **Rétablir** ;
- **Accepter** enregistre dans la liste que lit le jeu, comme le fait l'écran du jeu. **L'écran du jeu** ouvre l'écran d'origine.

## Fichiers partagés

Quand deux mods activés contiennent le même fichier Lua, le jeu n'exécute qu'une copie, celle du mod chargé plus tard. Le mod dont la copie est utilisée est marqué **Remplace**, celui dont la copie ne l'est pas **Remplacé**. Le bouton de résumé **N partagent des fichiers** les liste (son infobulle explique les marques) et les détails de chaque mod nomment les fichiers et l'autre mod. La vérification porte sur les mods que le jeu a chargés, quelques secondes après l'apparition du menu principal, et seuls les fichiers Lua sont examinés.

## Recharger et lignes serveur

- **Recharger les mods** fait relire au jeu ses dossiers de mods, pour qu'un objet du Workshop auquel vous vous êtes abonné (ou qui a été mis à jour) pendant que le jeu tourne apparaisse sans redémarrer ; le jeu recharge son Lua, comme après **Accepter**.
- **Lignes serveur** copie les mods activés sous forme de lignes `Mods=`, `WorkshopItems=` et `Map=` d'un serveur dédié, dans l'ordre de chargement, à coller à la place de ces lignes dans le `.ini` du serveur, dans `Zomboid/Server`. Les mods sans objet Workshop sont nommés sur une ligne de commentaire, à copier dans le propre dossier de mods du serveur.

## L'écran Mods avec l'app

Avec l'app, le même écran montre aussi uniquement les mods du profil (**Mods du profil** / **Tous les installés**), les avertissements du Diagnostic sur chaque mod, les mods mis à jour depuis votre dernière session (dans leurs détails, les dernières notes de mise à jour de leur auteur et si la mise à jour peut casser une sauvegarde), vos notes et groupes, et un bouton pour ajouter les nouveaux mods qui ne sont dans aucun profil. **Synchroniser avec PZ Mod Studio** reprend ce que l'app a modifié, et **Ouvrir PZ Mod Studio** met l'app au premier plan.

Si un autre gestionnaire de mods qui prend en charge l'écran Mods est activé, le Link vous demande quel écran vous voulez et le lui laisse si vous le dites.

## La carte du menu principal

Quand l'app a déjà tourné sur ce PC, une carte sur le menu principal montre si l'app est ouverte ou fermée, le profil actif et son nombre de mods, les erreurs et avertissements du Diagnostic, et **Continuer : (sauvegarde)** avec ce qui a changé dans ses mods depuis sa dernière session. Si l'app n'a jamais été installée, la carte vous invite plutôt à l'obtenir, avec **Télécharger** (copie l'adresse de la page de téléchargement) et **Masquer**.

## L'avis d'erreur

Quand le jeu enregistre une erreur Lua, un avis nomme le mod d'où elle vient (et quel mod l'a appelée), avec le dernier message. **Copier le rapport** met l'erreur dans le presse-papiers pour l'envoyer à l'auteur du mod, **Voir dans Mods** ouvre l'écran Mods sur ce mod, et **Voir dans le Studio** ouvre le Centre de surveillance sur sa fiche. L'avis reste silencieux quand un autre mod qui affiche déjà ces erreurs est activé.

## Toutes les erreurs de la session

**Toutes (N)**, et **Erreurs Lua (N)** dans le menu pause, ouvrent toutes les erreurs de la session, chaque type une seule fois avec son nombre d'apparitions, son mod et fichier:ligne. Un clic en copie une ; **Tout copier** les copie toutes avec la build du jeu, le mode et le nombre de mods activés. Un rapport nomme chaque mod avec son id, sa version et son objet Workshop.

Le compteur rouge **ERROR** du jeu, en bas à droite, est dessiné par le Java du jeu, que le Lua ne peut pas atteindre : le Link ne peut pas le masquer.

## Le journal des erreurs

Chaque erreur va aussi dans `Zomboid/Lua/PZModStudio_LinkErrorLog.txt` moins d'une seconde après s'être produite, si bien qu'un plantage, une déconnexion ou un retour au menu ne la perd pas. Chaque type est gardé une fois en entier (mod, fichier:ligne, message, pile d'appels) avec ses répétitions comptées, sous un titre avec la date, la build et s'il s'agissait du menu ou de quelle sauvegarde, et une ligne là où le jeu est revenu au menu principal ou là où le serveur l'a déconnecté. Le fichier garde environ les 3000 dernières lignes. **Journal des erreurs** dans la liste ouvre son dossier et copie son chemin.

## Pour les auteurs de mods

`PZModStudioLink.registerReport("YourModId", fn)` (ou `PZModStudioLinkReports["YourModId"] = fn` depuis du Lua exécuté avant celui du Link) ajoute vos propres informations aux rapports. `fn(err)` renvoie une chaîne, une liste de lignes ou une table de paires nom = valeur ; elle ne s'exécute que lorsqu'un rapport est fait, dans un `pcall`. Son texte va dans **Tout copier**, et dans **Copier le rapport** et le journal des erreurs pour une erreur de votre mod. Les rapports de débogage des autres mods, ceux que les mods enregistrent déjà pour les outils d'erreurs, vont aux mêmes endroits sous le nom que chaque mod leur a donné.

## Rejoindre un serveur

Quand le jeu coupe la connexion parce qu'un mod du Workshop diffère de celui du serveur, le Link nomme le mod (le jeu ne donne qu'un numéro), dit quoi faire selon le cas (le serveur se met à jour à son redémarrage, ou Steam doit télécharger la nouvelle version) et propose **Copier les liens Workshop**. Quand la build du jeu diffère de celle du serveur, il le dit avec les deux builds.

Quand vous hébergez (**HÉBERGER**, **DÉMARRER**), le jeu charge la propre liste de mods de ces réglages de serveur, pas celle de l'écran Mods. Si cette liste n'a pas des mods que vous avez activés, ou nomme des mods que ce PC n'a pas, le Link demande d'abord : **Oui** héberge quand même, **Non** revient en arrière (**Modifier les réglages** change ses mods).

## Fonctions modifiées par deux mods

Quand le Diagnostic voit deux mods redéfinir la même fonction, le Link demande au jeu, quelques secondes après le menu principal et après le chargement d'une sauvegarde, de quel fichier vient la fonction restée en place. Le Diagnostic l'affiche comme **Vu dans le jeu en cours**.

## Sans l'app

L'écran Mods du Link (avec **Lignes serveur**), l'avis d'erreur et son journal des erreurs (sans **Voir dans le Studio**), et la carte d'invitation.

## Avec un profil actif

Même app fermée, l'écran Mods montre le profil tel que l'app l'a laissé. Sur l'écran de chargement, chaque sauvegarde est marquée selon que ses mods correspondent au profil ou non ; une sauvegarde qui utilise des mods hors du profil ne se charge pas, et une sauvegarde avec une liste de mods vide demande d'abord.

## Seulement quand l'app est ouverte

Les copies de secours d'une sauvegarde avant son chargement avec des mods modifiés et quand vous la quittez, jouer une sauvegarde sur une copie, ajouter de nouveaux mods au profil, **Synchroniser**, **Ouvrir PZ Mod Studio** et **Voir dans le Studio**. Les notes, groupes, profils et le Diagnostic se font dans l'app ; le jeu ne fait que les afficher.

## Voir aussi

- [Centre de surveillance](help:monitor) : les fiches d'erreur vers lesquelles le Link renvoie.
- [Sauvegardes](help:saves) : copies de secours et liste de mods propre à une sauvegarde.
- [Serveurs](help:servers) : héberger et rejoindre avec vos mods.
- [Liste des mods](help:mod-list) : les mêmes interrupteurs et le même ordre de chargement, dans l'app.
