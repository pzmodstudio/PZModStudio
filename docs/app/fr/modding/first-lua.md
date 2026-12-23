---
id: first-lua
version: 2
aliases: lua, code, événement, premier lua, afficher, bonjour, console
---
# Votre premier Lua

Le code d'un mod est du Lua, dans des fichiers sous `media/lua/`. Le mod que crée [Faire un mod](help:make-a-mod) a déjà un fichier Lua qui affiche le nom du mod quand le jeu le charge. Cette leçon change cette ligne et la retrouve dans le journal. [Montre-moi](show:dev.check)

## Les étapes

1. Ouvrez le fichier Lua fourni avec le nouveau mod, sous ses dossiers `42/media/lua/`.
2. Changez le texte qu'il affiche et enregistrez le fichier.
3. Dans [Développeur](help:developer), appuyez sur **Vérifier tous les fichiers**.
4. Appuyez sur **Lancer le jeu avec ce mod seul**, puis ouvrez le [Centre de surveillance](help:monitor) : votre ligne est dans le journal.

## Quand le code s'exécute

Un fichier s'exécute quand le jeu charge les mods. Le code qui doit attendre que le joueur soit dans le monde va dans une fonction abonnée à un événement comme `OnGameStart`. Abonnez à `Events.*.Add` une fonction nommée, jamais une fonction anonyme.

## Voir aussi

- [Tester votre mod](help:test-your-mod) : les outils que Développeur vous donne pour l'essayer.
- [Ordre de chargement](help:load-order) : quand s'exécutent les fichiers de chaque mod.
- [Changer un objet](help:change-an-item) : l'autre moitié de la plupart des mods, dans les scripts.

## OnGameStart

```lua
local function onFieldStart()
    print("[FieldLab] OnGameStart")
end
Events.OnGameStart.Add(onFieldStart)
```

## Pour continuer

- [Vérifier objet et recette en Lua](help:field-check)
- [Menu contextuel et persistance](help:field-menu)
- [Actions chronométrées et annulation](help:field-actions)
