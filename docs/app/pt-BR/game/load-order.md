---
id: load-order
version: 3
aliases: ordem de carga, qual mod vence, ordem, ordenar, conflitos, require, loadModAfter
---
# Ordem de carga

No mesmo caminho vence a última cópia. Dois ouvintes podem rodar no mesmo evento. Para ID de item repetido verifique a definição carregada. [Mostre-me](show:spot.modlist.autosort)

## A lista e o que ela requer

O jogo lê a lista ativa de cima para baixo. Para cada mod, ele carrega primeiro tudo o que aquele mod cita em `require=`, e só depois o mod. Um mod requerido mais abaixo na lista, ou instalado mas desativado, é carregado logo antes do primeiro mod que precisa dele. Um requisito colocado depois do seu mod, portanto, não é problema.

## O que o jogo não aplica

`loadModAfter=` e `loadModBefore=` não são aplicados quando o jogo carrega uma lista: são dicas para quem a ordena, como a tela de mods do jogo ou uma ferramenta. Se um mod precisa rodar depois de outro que ele não requer, a própria lista tem que dizer isso. Os ids requeridos são lidos exatamente como escritos: `require=A, B` pede um mod chamado " B", com o espaço, que não existe.

## Um mod que não consegue carregar

Um mod que o jogo não consegue carregar fica de fora, junto com todos os mods que o requerem. As causas são uma versão fora do `versionMin` e do `versionMax` dele, nenhuma pasta para a build instalada, ou um requisito que falta ou que não consegue carregar.

## Quando dois mods trazem o mesmo arquivo

Se vários mods trazem um arquivo no mesmo caminho, fica a cópia do último mod da ordem. Ela roda no lugar da primeira fonte que tem aquele caminho, então a cópia que um mod traz de um arquivo do jogo roda na vez do jogo, antes de todos os mods. Dentro de um mesmo mod, os arquivos rodam ordenados por caminho, e um nome que começa com `Z_` não faz nada entre mods.

## Se o seu mod corrige outro

Para rodar depois do mod A, requeira o mod A: é a única ordem que o jogo faz valer. Para código que precisa que os arquivos de todos os mods já tenham rodado, use um evento como `OnGameBoot`, que dispara depois de todos os arquivos shared e client de todos os mods.

## Veja também

- [Lista de Mods](help:mod-list): mostra essa ordem, move mods e os ordena para você.
- [Perfis e a lista própria de um save](help:save-mod-list): qual lista o jogo lê para um save.
- [Fazendo um mod](help:make-a-mod): onde se escreve `require=`.
