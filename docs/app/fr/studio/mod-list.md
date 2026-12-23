---
id: mod-list
version: 2
aliases: 
---
# Liste des mods

Vos mods installés : lesquels sont activés et l'ordre dans lequel le jeu les charge. Chaque modification ici est enregistrée tout de suite dans le profil actif et dans `Zomboid/mods/default.txt`, la liste que lit le jeu.

![La liste des mods dans l'ordre de chargement, avec les cases, les étiquettes et le panneau de détails](img:mod-list)
*La liste dans l'ordre de chargement : la case active ou désactive un mod, les étiquettes disent ce qu'il est et le panneau de droite ouvre ses détails.*

## Ce que vous voyez

- L'en-tête compte les objets du Workshop, les mods, les mods **actifs**, et les mods de carte, de bibliothèque et de script. Des compteurs rouges et orange (**Dépendances manquantes**, **Dépendances désactivées**, **Incompatibilité**, **Ordre de la liste**) apparaissent quand il y a un problème ; cliquez sur l'un d'eux pour passer d'un de ces mods à l'autre.
- La barre d'outils ne garde que ce que vous utilisez toujours : [recherche](ui:modlist.search), [Tous / Actifs / Inactifs](ui:modlist.filters), le tri, [Tri auto](ui:modlist.autosort), [annuler](ui:modlist.undo) / [rétablir](ui:modlist.redo) et les boutons [Tout activer](ui:modlist.enableAll) / [Tout désactiver](ui:modlist.disableAll). Le reste est sous [Plus de filtres](ui:modlist.more). Simple garde sa propre barre d'outils courte.
- La liste. La barre verte en haut ([SE CHARGE EN PREMIER](ui:modlist.loadsFirst)) est la place des bibliothèques ; la barre orange en bas ([SE CHARGE EN DERNIER](ui:modlist.loadsLast)) est l'endroit où un mod l'emporte sur tout fichier partagé par deux mods.
- À droite, le [panneau du mod choisi](ui:modlist.panel) (vide tant que vous n'en avez pas cliqué un). Plus de détails ci-dessous, dans **Le panneau de droite**.

## Le panneau de droite

En haut, toujours visible : l'image du mod (cliquez pour la voir en grand), s'il s'agit d'un mod de carte, de bibliothèque ou de script, d'où il vient (Steam, copie corrigée, local...), son nom, son ID, son auteur et sa version, et les boutons **Soutenir l'auteur** avec les liens que son auteur a mis dans le journal des modifications ou sur le Workshop (Ko-fi, Patreon...), ouverts dans votre navigateur. En dessous, un bouton qui l'active ou le désactive et dit où il se charge, et **Voir dans Parcourir les mods**.

Puis trois onglets (celui que vous choisissez reste quand vous changez de mod) :

- **Studio** : ce que l'app sait de ce mod dans votre liste.
  - **Notes** : votre note entière (**Modifier la note**, ou **Ajouter une note**), vos groupes et les profils où il se trouve, l'actif mis en évidence.
  - **Que faire** : chaque avertissement de la vérification avec tout ce qu'il dit, si vous devez agir, si c'est à faire ou si c'est seulement bon à savoir, et son bouton de correction. Quand il n'y a rien à faire, il le dit en vert.
  - **Dernière session** : les erreurs ou avertissements que le jeu a enregistrés (avec la dernière ligne), le temps de chargement et sa part du temps du jeu.
  - **Dépendances** : ce dont il a besoin et quels mods ont besoin de lui ; cliquez sur l'un d'eux pour aller à sa ligne.
  - **Détails des métadonnées du mod** (ce que dit son `mod.info`, avec **Dernières entrées de son journal des modifications**) et **Classes que son Java modifie**, repliés à la fin.
  - **Que faire** et **Dernière session** se replient d'un clic sur leur titre, et restent comme vous les avez laissés.
- **Page Workshop** : la page du mod sans quitter l'app : images et vidéos, abonnés, favoris, taille, dates, auteur, catégories, les objets qu'il nécessite (en vert quand vous l'avez : cliquez pour aller à sa ligne ; en orange sinon : il s'ouvre dans Parcourir les mods) et toute la description avec **Traduire**. Un mod qui n'est pas sur le Workshop montre ici sa propre description.
- **Commentaires** : les commentaires de sa page Workshop, les plus récents en premier, avec **Charger plus**. Quand le profil de l'auteur est privé, Steam ne les montre pas et le panneau le dit.

## La colonne #

Le numéro de chaque ligne est la place du mod parmi les mods **activés** : l'ordre de chargement que lit le jeu, et le même numéro que celui que le jeu affiche. Un mod désactivé affiche **—** et est grisé, car il n'a pas de place dans l'ordre de chargement. Les mods désactivés gardent leur place dans la liste, donc en réactiver un le remet en général là où il était.

## Activer et désactiver des mods

- Cliquez sur le carré d'une ligne, ou faites un clic droit et choisissez **Activer** / **Désactiver**.
- Quand un mod a besoin d'autres mods, une fenêtre liste ce qui s'active avec lui (et ce qui se désactive avec lui). Choisissez **Activer les N**, ou **Seulement ...** pour ce mod seul.
- **Tout activer** et **Tout désactiver** n'agissent que sur les lignes affichées maintenant (après recherche et filtres), et demandent d'abord.
- [Annuler](ui:modlist.undo) / [Rétablir](ui:modlist.redo) (les flèches à côté, ou Ctrl+Z / Ctrl+Y) reculent et avancent dans les modifications faites ici : déplacements, glisser-déposer, activations, tris. Chaque profil garde les siennes, même après la fermeture de l'app.
- Ctrl+clic sélectionne plusieurs mods, Maj+clic sélectionne une plage, Échap les relâche. Clic droit sur les mods sélectionnés : les activer ou les désactiver, les retirer du profil, ou se désabonner de leurs objets du Workshop.
- Un paquet brouillon ouvert de la Fusion de mods ne peut pas être activé tant qu'il n'est pas empaqueté.

## Changer l'ordre de chargement

- Faites glisser une ligne par son numéro et déposez-la au-dessus ou en dessous d'une autre ligne. Les lignes masquées entre les deux sont respectées.
- Les boutons fléchés à droite : tout en haut, monter d'un, descendre d'un, tout en bas. Monter et descendre échangent avec le mod suivant dans la liste complète, qui peut être un mod désactivé.
- **Pos. n°** : tapez un numéro et appuyez sur **Aller** ou Entrée. Le mod va à cette place parmi les mods activés.
- [Trier les dépendances](ui:modlist.autosort) : place chaque mod après ce qu'il nécessite et ses mods `loadModAfter`, avant ses mods `loadModBefore`, et après les mods indiqués par vos propres règles. Tout le reste garde votre ordre ; les paquets de PZ Mod Studio vont en dernier. Une fenêtre dit combien de mods ont bougé, avec **Annuler**.

## Bon à savoir

- **Actualiser** réanalyse les dossiers de mods après un abonnement ou un désabonnement.
- Le mod PZ Mod Studio Link reste activé dans chaque profil et est masqué dans la liste quand un profil est actif.
- Pendant que le jeu tourne, les modifications faites ici l'atteignent au menu principal (via le mod Studio Link), ou avec **Synchroniser avec PZ Mod Studio** sur son écran Mods.

## Voir aussi

- [Trouver des mods et lire les tags](help:mod-list-find) : recherche, filtres, tri et tags de chaque ligne.
- [Groupes, notes et menu du clic droit](help:mod-list-organize) : rangez la liste à votre façon.
- [Versions précédentes, listes précédentes et préréglages](help:mod-list-versions) : revenir en arrière après une mise à jour ou un changement.
- [Ordre de chargement](help:load-order) : comment le jeu lit la liste.
