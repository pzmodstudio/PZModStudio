---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, Oficina · Etiqueta de papel
related: make-a-mod, change-an-item, field-recipe, field-check
---
# Oficina · Etiqueta de papel

Project Zomboid 42.23.0 · Mundo de teste

Crie um mod do zero em um perfil de teste e num novo mundo solo. Guarde uma cópia antes de editar.

## Experimente

Em Desenvolvedor crie StudioFieldLab com esse ID e pasta. Crie common/media ao lado da árvore 42. Os caminhos partem de Zomboid/mods/StudioFieldLab. Salve em UTF-8 sem BOM.

[Abrir desenvolvimento](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## O que conferir

Ative a cópia local. O número do Workshop identifica o download, StudioFieldLab o mod e FieldLab.PaperLabel o item. Se a lista iniciar vazia, confira a ativação antes dos scripts.

## Continue

- [Fazendo um mod](help:make-a-mod)
- [Mudar um item](help:change-an-item)
- [Criar uma receita](help:field-recipe)
- [Verificar item e receita em Lua](help:field-check)

## Ordem da oficina

1. [Mudar um item](help:change-an-item)
2. [Criar uma receita](help:field-recipe)
3. [Verificar item e receita em Lua](help:field-check)
4. [Saque em escrivaninhas](help:field-loot)
5. [Traduzir a etiqueta](help:field-translate)
6. [Menu de contexto e persistência](help:field-menu)
7. [Ações temporizadas e cancelamento](help:field-actions)
8. [Dois jogadores, uma ação](help:field-mp)
