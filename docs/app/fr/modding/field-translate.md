---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, Traduire l’étiquette
related: field-menu, developer, share-your-mod
---
# Traduire l’étiquette

Project Zomboid 42.23.0 · Partie de test

Utilisez le dossier de la langue du jeu, indépendant de Studio. Gardez les noms et les clés. Traduisez les valeurs.

## À essayer

Commencez par EN et ajoutez FR. Redémarrez en français et vérifiez inventaire, fabrication et menu contextuel.

`42/media/lua/shared/Translate/EN/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Paper label"
}
```

`42/media/lua/shared/Translate/EN/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Make paper label"
}
```

`42/media/lua/shared/Translate/EN/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Mark label"
}
```

`42/media/lua/shared/Translate/FR/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Étiquette en papier"
}
```

`42/media/lua/shared/Translate/FR/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Créer une étiquette"
}
```

`42/media/lua/shared/Translate/FR/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Marquer l’étiquette"
}
```

## Points à vérifier

Si la clé apparaît, vérifiez fichier, casse et JSON. Comparez ponctuation, variables et clés avant diffusion.

## Pour continuer

- [Menu contextuel et persistance](help:field-menu)
- [Développeur](help:developer)
- [Partager votre mod](help:share-your-mod)
