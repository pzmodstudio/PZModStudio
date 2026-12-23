---
id: mod-list-find
version: 1
aliases: recherche, chercher, filtre, filtres, tri, tags, tags des lignes, plus de filtres, clé à molette
---
# Trouver des mods et lire les tags

Comment réduire une longue liste aux mods voulus, et ce que disent les petits tags de chaque ligne. [Montre-moi](show:module.MOD_LIST)

## La recherche et la rangée de filtres

- Le champ de recherche cherche dans le nom, l'id du mod, l'id Workshop et vos notes.
- [Plus de filtres](ui:modlist.more) ouvre une deuxième rangée avec les contrôles moins utilisés : les autres onglets de filtre, les groupes, la source, le tag, **Mods du profil** / **Tous les installés**, les listes enregistrées, les listes précédentes et l'actualisation. Elle retient si vous l'avez laissée ouverte, et compte les filtres réglés à l'intérieur. Un filtre réglé là s'affiche aussi en pastille, avec × pour l'effacer, tant que la rangée est fermée.
- [Choisir les contrôles affichés](ui:modlist.controls) (le bouton à cases à cocher) : les contrôles cochés restent dans la barre d'outils, les autres vont sous **Plus de filtres**. Rien n'est supprimé ; **Par défaut** les remet comme au départ.
- **effacer les filtres** affiche de nouveau tous les mods.

## Les filtres et le tri

- Les boutons de filtre : **Tous**, **Activés**, **Désactivés**, **Favoris**, **Mis à jour**, **Problèmes**, **Cartes**, **Bibliothèques**, **Non chargeables**. Chacun affiche son nombre.
- **Tri : ordre de chargement**, **Tri : nom**, **Tri : installés récemment** ou **Tri : installés il y a longtemps** (selon la date d'installation de chaque mod : la création de son dossier ; pour un mod du Workshop, le premier téléchargement, que les mises à jour ne changent pas ; chaque ligne affiche la date et les mods non installés vont en dernier).
- Le glisser-déposer fonctionne aussi avec le tri par nom : le mod va à la place de celui sur lequel vous le déposez.

## Groupe, source et tag

- Le menu **Groupes** et un de vos groupes, la source (**Steam Workshop**, **Vos publications sur le Workshop**, **Installés à la main**, **Copies corrigées**...), un tag (erreurs ou avertissements lors de la dernière session, lent à charger, lourd pour le jeu, un problème du Diagnostic) et **Mods du profil** / **Tous les installés**.
- L'écran Mods du jeu (mod Studio Link) a les mêmes filtres dans le même ordre. Mis à jour, Bibliothèques, le groupe, la source et le tag ont besoin de PZ Mod Studio ; sans lui, le jeu le dit là où ils seraient.

## Tags des lignes

Une ligne n'affiche que ce qui demande quelque chose, pour que la liste reste lisible :

- Les avertissements du Diagnostic sur lesquels vous devez agir ou qui sont à faire (comme **Nécessite un mod désactivé** ou **Se charge trop tôt**), avec à côté le bouton clé à molette qui applique le correctif. Cliquez sur le tag pour aller au mod concerné ou au Diagnostic.
- Ceux qui sont seulement bons à savoir se replient en un petit tag avec un **i** et leur nombre ; le panneau de droite les montre tous.

## Ce qu'une ligne peut afficher d'autre

- Les erreurs ou avertissements que le jeu a enregistrés pour le mod la dernière fois, un chargement de plus d'1 seconde, et sa part du temps du jeu à partir de 5 % (mesurée dans Diagnostic > Mods > Temps par mod).
- D'où il vient, seulement quand ce n'est pas Steam (**Local**, **Copie compat.**...).
- Avec **Tous les installés**, une icône de profils avec un nombre : **✓** quand il est dans le profil actif (et **+N** quand il est aussi dans d'autres), ou combien de profils le contiennent. Survolez pour voir leurs noms.

Les temps de chargement plus courts, l'origine Steam et tout le reste sont dans le panneau de droite.

## Voir aussi

- [Liste des mods](help:mod-list) : la liste, le panneau de droite et l'ordre de chargement.
- [Groupes, notes et menu du clic droit](help:mod-list-organize) : rangez la liste à votre façon.
- [Diagnostic](help:health) : d'où viennent les tags d'avertissement.
