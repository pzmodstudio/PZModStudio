---
id: test-your-mod
version: 2
aliases: tester, déboguer, essais, vérifier les fichiers, rechargement à chaud, erreurs, console
---
# Tester votre mod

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
