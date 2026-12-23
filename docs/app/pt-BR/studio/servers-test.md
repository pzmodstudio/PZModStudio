---
id: servers-test
version: 1
aliases: teste multijogador, dois jogadores, jogador 2, zomboid2, testar um servidor, arquivos de login
---
# Teste multijogador neste PC

A aba **Teste multijogador** inicia o servidor escolhido e abre um jogo conectado a ele, com a Steam, como um servidor de verdade. Está disponível para todos. [Mostre-me](show:module.SERVERS)

## Dois jogadores

**Dois jogadores** é uma opção de desenvolvedor (o interruptor **Dev** no fim da barra lateral, no Completo). O jogador 2 precisa de uma pasta Zomboid própria, `Zomboid2`, ao lado da sua. Nada é criado até você apertar **Criar a pasta do jogador 2**: antes o cartão diz onde ela fica, o que vai dentro (options.ini, o Studio Link, cópias dos mods do servidor; mods em desenvolvimento são vinculados, quase 0 B), o espaço que ocupa, medido desses mods, e o espaço livre nessa unidade. **Remover a pasta do jogador 2** a manda para a Lixeira (recusado enquanto o teste roda).

## Quem é admin

O jogador 1 entra como `admin` com a senha de admin digitada em **Host e início** da última vez que este servidor foi iniciado com uma; o Studio a guarda no Gerenciador de Credenciais do Windows e nunca a mostra (um assistente via MCP pode dar um arquivo). Sem ela, o jogador 1 usa uma conta de teste. O jogador 2 entra como `jugador2` com uma senha que o Studio cria uma vez e guarda no Gerenciador de Credenciais.

## Arquivos de login

Cada jogo recebe a conta em `Lua/PZModStudio_MpLogin.txt` na própria pasta; o Studio Link o apaga assim que conecta, e o Studio o apaga quando um jogo fecha ou o teste termina.

## Onde fica cada coisa

**Onde fica cada coisa** lista o .ini do servidor, o log dele (`server-console.txt`) e, com dois jogadores, `Zomboid2` e os mods dele, cada um com o tamanho e um botão para abrir a pasta.

## Veja também

- [Hospedando um servidor](help:servers-host): o servidor que este teste inicia.
- [Servidores](help:servers): entrar num servidor de verdade.
- [Desenvolvedor](help:developer): testar o mod que você está fazendo.
