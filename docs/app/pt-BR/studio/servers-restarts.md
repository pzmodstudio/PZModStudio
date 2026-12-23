---
id: servers-restarts
version: 1
aliases: reinício, reinício programado, avisar os jogadores, crash, expulsar, banir, rcon, jogadores conectados, reinício por atualização
---
# Reinícios e jogadores

O PZ Mod Studio pode reiniciar o seu servidor avisando os jogadores antes, e lista quem está conectado para você expulsar ou banir. [Mostre-me](show:module.SERVERS)

## Reinícios

O PZ Mod Studio pode reiniciar o servidor para você, avisando os jogadores no jogo antes. Um reinício manda os avisos por RCON (`servermsg`), depois `save`, depois `quit` (o servidor salva o mundo ao sair; ele só é fechado à força se não sair em 90 segundos), e o inicia de novo do mesmo jeito que foi iniciado (mesma memória, Steam ou NoSteam, programa).

- **Reinícios programados**: em horários do dia (o relógio deste PC) e/ou **A cada** 2 a 24 horas desde que o servidor iniciou. Um horário a menos de 30 minutos do início do servidor é pulado.
- **Avisar os jogadores antes**: 60, 30, 15, 10, 5 e 1 minutos, os que você marcar (30, 15, 5 e 1 no começo). As mensagens ficam no idioma do app.
- **Reiniciar quando um mod da Oficina deste servidor for atualizado**: a cada 15 minutos, o Studio pergunta à Steam (pela Web API pública dela) quando cada item do `WorkshopItems=` do servidor foi atualizado pela última vez. Um atualizado depois que o servidor iniciou ganha um reinício com os mesmos avisos, e o servidor baixa a atualização ao iniciar.

## Depois de um crash

**Iniciar de novo se ele parar sozinho** (ligado no começo): depois de um crash, se ele tinha subido (um servidor que falha enquanto inicia falharia de novo, então não é iniciado de novo). No máximo 3 vezes em 10 minutos; depois disso ele fica desligado e a aba avisa em vermelho. Iniciar à mão zera a contagem. Uma parada que você pediu (Parar, Reiniciar, um assistente, Discord) ou um `quit` de um admin no jogo nunca é confundido com um crash.

## O que a aba mostra

O topo da aba diz o que vem por aí: o próximo reinício programado, ou o que está em contagem regressiva, com quando e por quê. **Reiniciar agora (avisar jogadores)** começa uma contagem regressiva dos minutos que você escolher (**sem aviso (agora)** reinicia na hora); **Cancelar** a interrompe e avisa os jogadores. **Últimos reinícios** lista o que aconteceu e por quê: Programado, Atualização de mod, Pedido, Depois de um crash, Deixado desligado: crashes demais, Parou sozinho, Parado com o app fechado.

**Só com o app aberto.** Os reinícios são feitos pelo PZ Mod Studio. O servidor continua rodando se você fechar o app, mas aí nada o reinicia, avisa ninguém ou o inicia depois de um crash. A programação fica salva (`Zomboid/PZModStudio_ServerSchedule.json`) e continua quando você abre o app de novo; um servidor que parou com o app fechado é anotado, não iniciado de novo.

## Jogadores

**Jogadores conectados** lista quem está online, lido do próprio log do servidor, com cargo, Steam id, onde entrou e se morreu (os logs do jogo não trazem ping nem vida). Enquanto o servidor roda, o Studio fala com ele por RCON (o `RCONPassword` e o `RCONPort` do `.ini` dele; um servidor que o Studio inicia sem senha ganha uma):

- **Expulsar** na linha de um jogador o desconecta; ele pode entrar de novo. Você pode dar um motivo, que ele vê.
- **Banir** o bane deste servidor, com um motivo opcional. Para desfazer um banimento, use o console do servidor: `unbanuser "name"`.
- A caixa no topo manda uma mensagem para todos no jogo (**Enviar para todos**, ou Enter); ela aparece na tela deles.

A resposta do servidor aparece abaixo da caixa.

## Veja também

- [Hospedando um servidor](help:servers-host): iniciar e parar o servidor, memória e o programa do servidor.
- [Servidores](help:servers): achar um servidor e entrar nele.
- [Discord e o bot do servidor](help:servers-discord): `!restart` e os outros comandos pelo Discord.
