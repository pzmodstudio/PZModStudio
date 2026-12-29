---
id: test-your-mod
version: 2
aliases: tester, déboguer, essais, vérifier les fichiers, rechargement à chaud, erreurs, console, F7, F8, F9, F10, F11, Seam Editor, World Map Editor, Animation Viewer
---
# Tester votre mod

## Éditeurs de débogage de la Build 42

Lancez le jeu en mode Debug dans une partie solo jetable. Les raccourcis varient selon la version et le champ actif. Fermez la discussion et les zones de saisie.

- **F7** · Éditeur de véhicules. Vérifiez les roues et la géométrie.
- **Ctrl + F7** · Visionneuse d’animations. Vérifiez les poses et transitions.
- **Shift + F7** · Éditeur de points de fixation. Contrôlez la position en main et sur le corps.
- **F8** · Éditeur de carte du monde. Inspectez les éléments et les coordonnées.
- **F9** · Éditeur de raccords. Vérifiez les jonctions entre les tuiles.
- **F10** · Capture d’écran par défaut. F11 active le débogueur Lua.

Évitez d’enregistrer sur les originaux. Comparez le mod dans un profil vierge et consultez le journal dans Studio.

## Préparer le test

Testez dans une petite configuration, pour qu'un échec pointe vers votre mod. L'écran Développeur a les outils pour cela. [Montre-moi](show:dev.check)

## Les étapes

1. Appuyez sur **Vérifier tous les fichiers** : il lit chaque fichier Lua et de script avant le jeu.
2. Appuyez sur **Lancer le jeu avec ce mod seul**. Votre liste est mise de côté et revient quand le jeu se ferme.
3. Ouvrez le [Centre de surveillance](help:monitor) : chaque erreur est une fiche avec le mod d'où elle vient.
4. Pendant que le jeu tourne, l'onglet **Rechargement à chaud** montre les changements de Lua sans redémarrer.

## Une partie a sa propre liste

Une partie faite avant se charge avec sa propre liste de mods : un mod que vous activez plus tard n'y est pas. Commencez une nouvelle partie, ou ajoutez le mod à la partie : voir [Les profils et la liste propre d'une partie](help:save-mod-list).

## Voir aussi

- [Développeur](help:developer) : chaque outil de l'écran.
- [Centre de surveillance](help:monitor) : le journal et ses fiches d'erreur.
- [Partager votre mod](help:share-your-mod) : quand il est prêt.

## Pour continuer

- [Vérifier objet et recette en Lua](help:field-check)
- [Deux joueurs, une action](help:field-mp)
