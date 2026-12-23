---
id: make-a-mod
version: 2
aliases: mod novo, primeiro mod, criar um mod, fazer um mod, pasta do mod, mod.info
---
# Fazendo um mod

A tela Desenvolvedor monta as pastas e os arquivos de um mod novo da Build 42 em `Zomboid/mods`, prontos para preencher. [Mostre-me](show:dev.new)

## Os passos

1. Abra a aba **Mod novo**.
2. Preencha **Nome**, **ID** (a pasta e a entrada na lista: letras, números, `_` e `-`; ele acompanha o nome até você mudá-lo), **Autor** e **Descrição**.
3. Marque **Build 41 também** se o mod também deve funcionar na Build 41.
4. Clique em **Criar**.

## O que ele cria

O mod é criado do jeito que a Build 42 o lê: `42/mod.info`, as pastas `42/media/lua/client`, `server` e `shared`, `42/media/scripts`, `common/media/lua`, um pôster para substituir e um arquivo Lua que imprime o nome do mod quando o jogo o carrega. Ele recusa um ID que não seja um nome simples ou uma pasta que já existe.

## Depois de criado

**Abrir a pasta** a abre no Explorador do Windows, e o mod novo é escolhido como aquele em que você está trabalhando em [Desenvolvedor](wiki:developer). Ative-o na Lista de Mods quando estiver pronto.

## Continue

- [Oficina · Etiqueta de papel](help:field-lab)
- [Criar uma receita](help:field-recipe)
