---
id: servers-mods-sync
version: 1
aliases: mods e sincronização, sincronizar mods, gravar a minha lista, workshopitems, linha map, mods nosteam, checagem multijogador, mods java, aprovação do zombiebuddy
---
# Mods e sincronização

Um servidor não lê a sua lista de mods: ele precisa de três linhas no `.ini` dele. Esta aba compara os seus mods ativos com elas e as grava para você. [Mostre-me](show:module.SERVERS)

## As três linhas

Um servidor precisa de `Mods=`, `WorkshopItems=` e `Map=` no `.ini`, e as três precisam bater, senão o servidor roda em silêncio sem os mods. O Studio as verifica e lista o que está errado (um mod nunca baixado, um item nunca carregado, um mapa ignorado).

**Gravar a minha lista neste servidor (Mods, WorkshopItems e Map)** grava as três linhas a partir dos seus mods ativos, na ordem de carregamento, e mantém todas as outras configurações como estavam. O arquivo anterior fica salvo em `Zomboid/PZModStudio_Backups`.

Um pacote do PZ Mod Studio (`Z_PZModStudio_*`) ativado também vai para o `Mods=`, mas ele é um mod local, não um item da Oficina: o servidor neste PC o tem, os jogadores não o recebem baixando, e o jogo não os deixa entrar sem ele. Compartilhe o pacote com eles, ou desative-o antes de gravar a lista.

## Mods Java

A mesma checagem lê o que o servidor vai fazer com os **mods Java**: um jar que o ZombieBuddy ainda não aprovou neste PC (novo, ou mudado desde então: uma atualização do mod ou uma recompilação é um jar novo) é recusado pelo servidor. Inicie o jogo uma vez com esse mod ativado, permita-o na janela do ZombieBuddy e então inicie o servidor. Um jar que você mandou o ZombieBuddy recusar, e mods Java numa lista sem o ZombieBuddy (só o Lua deles carrega), também são apontados.

## Um servidor sem Steam

Com **NoSteam (LAN)** escolhido em **Hospedar e iniciar**, a checagem também lista os mods que só estão na pasta da Oficina Steam. Um servidor iniciado sem Steam só lê `Zomboid/mods`: ele dá esses como "not found" e descarta também todos os mods que os requerem. **Copiar N mod(s) da Oficina para Zomboid/mods** copia a pasta da Oficina de cada um para lá.

Uma cópia, não um link: com alguns mods da Oficina linkados em `Zomboid/mods` (uma junção de diretório), um servidor NoSteam fecha com erro enquanto cria o mundo, então um link para uma pasta da Oficina também é apontado e o mesmo botão o troca por uma cópia. Uma cópia também vence o item da Oficina no seu próprio jogo. Quando o item da Oficina é atualizado depois que o Studio o copiou, a cópia é marcada como desatualizada e o botão a copia de novo. Uma pasta de mesmo nome que o Studio não colocou lá (a sua própria cópia) nunca é substituída.

## Esta lista funciona no multijogador?

**Esta lista funciona no multijogador?** (**Verificar**) dá um veredito para a lista e um por mod. Ele lê o que a descrição de cada mod diz sobre multijogador, e lista chamadas que o código de cliente de um mod faz diretamente onde o jogo as passa pelo servidor; no multijogador elas só mudam o mundo daquele jogador, ou são recusadas.

## Veja também

- [Hospedando um servidor](help:servers-host): o programa do servidor e os arquivos do ZombieBuddy.
- [Servidores](help:servers): entrar num servidor e criar um perfil com os mods dele.
- [Perfis e a lista própria de um save](help:save-mod-list): qual lista o jogo lê.
