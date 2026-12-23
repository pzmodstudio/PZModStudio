---
id: mod-list-versions
version: 1
aliases: versão anterior, versões, versões guardadas, voltar atrás, desfazer atualização, predefinições, listas anteriores, pzpack
---
# Versões anteriores, listas anteriores e predefinições

Quando uma atualização quebra um mod, ou uma mudança na lista dá errado, existe um caminho de volta: uma cópia guardada do mod, ou a lista como estava. [Mostre-me](show:module.MOD_LIST)

## Por que o Studio guarda versões

A Steam não guarda versões antigas de um mod da Oficina: uma atualização substitui os arquivos dele, e não há como baixar a anterior. Por isso o Studio guarda sozinho uma cópia da versão instalada de cada mod da Oficina que um perfil usa, antes que a Steam a substitua. Quando uma atualização quebra algo, a versão de antes já está neste PC.

## Usando uma versão guardada

- **Versões…** (botão direito; no Simples também) lista as versões guardadas do mod: quando cada uma foi guardada, o modversion dela, quando o autor a publicou, e tags: **instalada agora** (os mesmos arquivos que a Steam tem), **em uso**, **guardada pelo Studio** ou **guardada por você**.
- **Usar esta versão** a coloca em `Zomboid/mods` como uma cópia local que o jogo lê no lugar da da Oficina (quando iniciado pelo Studio). A pasta da Oficina não é mexida, então a Steam não desfaz isso. Recusado com o jogo rodando.
- **Voltar à versão da Oficina** (na mesma janela, ou a correção no Diagnóstico, onde o mod mostra **Versão guardada em uso**) move a cópia para os backups; o jogo volta a ler a da Oficina.
- O painel do mod avisa quando há uma versão anterior guardada ou uma em uso, com um botão **Versões…**.
- **Guardar esta versão** (Completo) guarda à mão o mod como ele está hoje: o limite de tamanho nunca a descarta.

## Onde ficam as cópias

As cópias ficam em `Zomboid/PZModStudio_Versions`, ou na pasta escolhida em Configurações, O app (**Escolher pasta…**, outro disco por exemplo). Cada arquivo é guardado uma vez só, então uma versão depois de uma atualização custa só o que a atualização mudou. O limite (10 GB no começo; o disco sempre fica com 15% do tamanho livre) e a chave ficam em Configurações, O app; passando do limite, as versões anteriores mais antigas vão embora primeiro, depois as cópias de mods que não estão no perfil ativo. As cópias feitas antes (`Zomboid/PZModStudio_Snapshots`) continuam listadas.

## Listas anteriores e predefinições

- **Listas anteriores** é o desfazer da lista. Cada vez que o Studio a gravou, a anterior foi guardada. Escolha uma e clique em **Voltar para esta**; a sua lista atual também fica guardada.
- O botão **Predefinições** salva a lista como uma predefinição com nome, carrega uma, ou exporta e importa arquivos `.pzpack`. Um pacote importado lista os mods que faltam para você, com **Inscrever-se em todos**.

## Veja também

- [Lista de Mods](help:mod-list): a lista em si.
- [Versões guardadas](help:kept-versions): os ajustes e o limite de tamanho.
- [Grupos, notas e o menu do botão direito](help:mod-list-organize): onde fica **Versões…** no menu.
