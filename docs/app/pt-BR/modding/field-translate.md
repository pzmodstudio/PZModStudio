---
id: field-translate
part: modding
version: 1
order: 13
aliases: translations, traducciones, Translate, ItemName, JSON, ContextMenu, Traduzir a etiqueta
related: field-menu, developer, share-your-mod
---
# Traduzir a etiqueta

Project Zomboid 42.23.0 · Mundo de teste

Use a pasta do idioma do jogo, independente do Studio. Mantenha nomes e chaves. Traduza só os valores.

## Experimente

Comece por EN e adicione PTBR. Reinicie em português e confira inventário, fabricação e menu de contexto.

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

`42/media/lua/shared/Translate/PTBR/ItemName.json`

```json
{
  "FieldLab.PaperLabel": "Etiqueta de papel"
}
```

`42/media/lua/shared/Translate/PTBR/Recipes.json`

```json
{
  "FieldLabMakeLabel": "Criar etiqueta"
}
```

`42/media/lua/shared/Translate/PTBR/ContextMenu.json`

```json
{
  "ContextMenu_FieldLabMark": "Marcar etiqueta"
}
```

## O que conferir

Se aparecer a chave, confira arquivo, maiúsculas e JSON. Compare pontuação, marcadores e chaves antes de compartilhar.

## Continue

- [Menu de contexto e persistência](help:field-menu)
- [Desenvolvedor](help:developer)
- [Compartilhe o seu mod](help:share-your-mod)
