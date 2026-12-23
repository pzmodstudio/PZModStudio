---
id: patch-another-mod
version: 2
aliases: patch, corrigir outro mod, mesclar, substituir um arquivo, pacote
---
# Corrigir outro mod

Quando um mod tem um bug, ou dois mods mudam o mesmo arquivo, você pode consertar sem editar o original. O Mesclador de Mods faz um mod pequeno próprio que carrega por último, então o jogo lê a sua versão desses arquivos. [Mostre-me](show:module.MERGER)

## Os passos

1. Ative os dois mods na Lista de Mods.
2. Abra o [Mesclador de Mods](help:merger) e escolha o arquivo pelo qual os mods brigam, ou o arquivo com o bug.
3. Decida o que o jogo lê para esse arquivo e monte o pacote.
4. Deixe o pacote carregando depois dos mods que ele corrige.

## Se você corrige em código

Para rodar depois do Lua de outro mod, requeira esse mod no `mod.info`: é a única ordem que o jogo faz valer, e um nome de arquivo que começa com `Z_` não faz nada entre mods.

## Veja também

- [Mesclador de Mods](help:merger): pacotes, um arquivo de cada vez, e como compartilhá-los.
- [Ordem de carga](help:load-order): quem vence quando dois mods trazem o mesmo arquivo.
- [Diagnóstico](help:health): encontra os mods que mudam os mesmos arquivos.

## Continue

- [Migração e ferramentas](help:field-port)
- [Atualizar seu mod](help:field-release)
