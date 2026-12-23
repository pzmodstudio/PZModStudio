---
id: browse
version: 1
aliases: 
---
# Parcourir les mods

Parcourir les mods, c'est là que vous trouvez et obtenez de nouveaux mods : cherchez dans le Workshop de Steam et sur Nexus Mods, passez en revue ce que vous avez déjà, tenez vos propres listes et installez des mods que vous avez téléchargés vous-même.

![Parcourir les mods sur l'onglet Steam Workshop, avec la barre de recherche, les filtres et les cartes de mods](img:browse)
*Parcourir les mods : en haut les onglets de chaque source, puis la recherche, les filtres par catégorie et les cartes de mods.*

## Ce que vous voyez

- Quatre [onglets en haut](ui:browse.tabs) : **Steam Workshop**, **Nexus Mods**, **Mes mods** (avec le nombre que vous en avez) et **Mes listes**. Chaque onglet garde sa page et ses filtres quand vous en changez.
- À droite, les [boutons d'installation](ui:browse.install) : **Installer .zip / .7z**, **Dossier** et **Depuis un lien**.
- Chaque mod est une carte avec son image, des pastilles de build (comme **B42**, ou **build ?** quand la page ne le dit pas), s'il est **Installé**, et des pastilles comme **Mise à jour en attente** ou **Nouveau depuis la dernière partie**. Laissez le pointeur sur une carte pour en voir plus ; cliquez dessus pour ouvrir sa vue détaillée ; faites un clic droit pour un menu (s'abonner, sa page, copier son lien ou son id, favoris, listes et profils).

## Steam Workshop

- Tapez dans le champ de recherche et appuyez sur **Chercher**. Vous pouvez aussi coller un ou plusieurs liens ou id Workshop, ou un lien de collection : le Studio montre exactement ces objets et combien vous n'en avez pas encore.
- **Trier** : **Les plus populaires**, **Les mieux notés**, **Les plus récents** ou **Dernières mises à jour**. Avec Les plus populaires, vous choisissez aussi la période (**Aujourd'hui**, **Une semaine**, **Trois mois**, **Un an**). Une recherche par texte est toujours triée par pertinence.
- **Build du jeu** : **Build 42**, **Build 41** ou **Toutes les builds**.
- **Mods** ou **Collections** : ce qu'il faut lister. Avec Mods, vous pouvez aussi choisir une catégorie ; le filtre de build ne vaut que pour les Mods.
- **Web** ouvre le Workshop dans votre navigateur.
- **Traduire titres et résumés** affiche les titres et résumés des résultats dans la langue de l'app. Rien n'est envoyé au service de traduction tant que vous n'appuyez pas dessus.

Si Steam refuse la recherche, une fenêtre explique pourquoi. Quand Steam est simplement occupé, appuyez sur **Réessayer**. Sinon, vous pouvez coller une clé personnelle Steam Web API et appuyer sur **Vérifier et enregistrer** ; elle est gardée dans le Gestionnaire d'identification de Windows, sur ce PC seulement, et **La retirer** l'efface. Coller des liens fonctionne sans clé.

**Chercher avec Steam** cherche via Steam au lieu de la page du Workshop : les mêmes résultats avec les chiffres exacts de Steam (abonnés, favoris, taille), 50 par page. Pendant la recherche, Steam vous affiche en train de jouer à Project Zomboid pendant un instant. Avec le jeu ouvert, ou pour les collections, la page est utilisée comme d'habitude.

## Nexus Mods

Cherchez par mots du nom du mod, triez (**Mis à jour récemment**, **Les plus téléchargés**, **Les plus approuvés**, **Les plus récents**) et choisissez une catégorie. Les mods pour adultes sont masqués sauf si vous cochez **Contenu adulte**.

Les téléchargements Nexus se font sur le site de Nexus. Dans la vue détaillée d'un mod Nexus, **Télécharger sur Nexus** ouvre son onglet Files dans votre navigateur. Quand le téléchargement est terminé, appuyez sur **Installer .zip / .7z** et choisissez le fichier ; le Studio le marque comme mod Nexus.

## Mes mods

Tout ce que vous avez installé : abonnements du Workshop, mods Nexus et mods locaux. Filtrez par nom ou id, choisissez une **Source**, triez par **Mis à jour récemment** ou **Nom**, choisissez une catégorie, et utilisez les pastilles **Nouveau depuis la dernière partie** et **Mise à jour en attente dans Steam** pour ne voir que ceux-là. Chaque carte dit quels profils contiennent le mod (l'actif en premier, en vert ; **+N** quand il y en a d'autres, leurs noms au survol) ou **Aucun profil**, et le filtre **Tous les profils** n'affiche que les mods d'un profil ou ceux qu'aucun profil ne contient. Faites un clic droit sur un mod du Workshop pour **Se désabonner**. Pendant que Steam envoie les images et les détails de vos objets (quelques secondes), l'onglet l'indique au lieu d'afficher des cartes vides.

## La vue détaillée

Cliquer sur une carte ouvre une grande vue. En haut, le titre, l'auteur, l'étoile **Favoris** et **Soutenir l'auteur** avec les liens que l'auteur a donnés pour cela, s'il y en a. Dessous, deux onglets : **Page** (images, vidéos et description) et **Commentaires** (ce que les gens disent sur sa page Workshop, les plus récents en premier, avec **Charger plus**). À droite, les boutons, les infos et les prérequis. **Retour** revient à la précédente, et Échap ou le X la ferme.

- **Afficher dans la Liste des mods** : sur un mod installé, ouvre la Liste des mods avec ce mod sélectionné (pour l'activer ou le désactiver, le déplacer, ou voir votre note et ce que le Diagnostic a trouvé).

- **S'abonner** / **Se désabonner** : passe par le client Steam, donc Steam doit être lancé. Steam télécharge les fichiers ; le mod apparaît dans votre Liste des mods quand c'est fini. Sans Steam, il n'y a pas de bouton S'abonner, et **Ouvrir la page du Workshop** devient **Ouvrir la page pour s'abonner**.
- **Objets requis** : ce dont le mod a besoin sur le Workshop, marqué **Installé** ou **Manquant**. Cliquez sur l'un d'eux pour l'ouvrir.
- **L'index du Studio** : ce que le Studio sait du mod : les builds sur lesquelles il tourne, les mods avec lesquels il ne va pas, les problèmes connus et si le Studio les corrige, et une version plus récente pour votre build s'il y en a une.
- L'étoile dans l'en-tête l'ajoute à vos **Favoris**.
- **Traduire en ...** met la description dans la langue de l'app ; **Voir l'original** y revient. Le texte n'est envoyé à un service de traduction que lorsque vous appuyez dessus.
- Une vidéo parmi les images se lit dans la vue. Si son auteur ne le permet pas, **Regarder sur YouTube (navigateur)** l'ouvre.

Pour une collection, vous avez **S'abonner aux N manquants** (ou **Se désabonner de tout** quand vous les avez tous), **En faire un profil** (un profil avec les mods de la collection que vous avez installés), et la liste de ce qui vous manque.

## S'abonner à ce dont un mod a besoin

Quand vous vous abonnez et que le mod nécessite d'autres objets du Workshop que vous n'avez pas, une fenêtre liste toute la chaîne. Les manquants arrivent cochés. Choisissez **S'abonner aux N** pour les avoir ensemble, **Seulement X** pour celui que vous avez demandé, ou **Annuler**. Les objets qui ne sont plus sur le Workshop sont marqués comme tels.

## Mes listes

Vos propres listes de mods, gardées sur ce PC. **Favoris** est toujours là.

- Tapez un nom dans **Nouvelle liste…** et appuyez sur **+** pour en créer une.
- Ajoutez des mods avec l'étoile dans une vue détaillée, ou faites un clic droit sur un mod et choisissez **Favori**, **Ajouter à une liste…** ou **Ajouter à un profil…**.
- **S'abonner à tous les manquants** vous abonne aux objets Workshop de la liste que vous n'avez pas.
- **Créer un profil** crée un profil avec les mods installés de la liste activés.
- Le crayon renomme la liste, la corbeille la supprime. Les mods restent installés.
- Faites un clic droit sur une carte puis **Retirer de** la liste pour l'enlever de la liste seulement.

## Installer un mod téléchargé

- **Installer .zip / .7z** : choisissez une archive. Le Studio trouve le mod à l'intérieur et le met dans `Zomboid/mods`.
- **Dossier** : pour un `.rar` ou tout ce qui est déjà extrait.
- **Depuis un lien** : collez un lien `.zip` direct ou une page GitHub. Le Studio montre ce qu'il va télécharger et demande d'abord.

Si le mod est déjà installé, on vous demande avant de le remplacer ; l'ancienne copie est déplacée dans `Zomboid/PZModStudio_Backups/mods`. Une ligne verte confirme l'installation. Activez ensuite le mod dans la Liste des mods.

## Bon à savoir

- S'abonner et se désabonner nécessitent le client Steam lancé.
- Après un désabonnement, Steam supprime les fichiers plus tard, donc le mod peut rester dans votre Liste des mods jusqu'au redémarrage de Steam.
- Toutes les pages web s'ouvrent dans votre navigateur.
