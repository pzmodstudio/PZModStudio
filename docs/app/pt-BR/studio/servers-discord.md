---
id: servers-discord
version: 1
aliases: discord, webhook, bot, chat com o jogo, comandos pelo discord, mensagem de status, !restart, !status
---
# Discord e o bot do servidor

O Discord pode levar as novidades do servidor, o chat do jogo e alguns comandos. Cada parte é opcional e fica desligada até você configurá-la. [Mostre-me](show:module.SERVERS)

## O webhook

Um webhook do Discord deixa o servidor postar num canal: quando ele está no ar, parado, caiu ou voltou depois de um reinício, quem entra e sai, e quando os mods da Oficina dele foram atualizados e ele precisa de um reinício. Ninguém é marcado. Postar no Discord só acontece com o PZ Mod Studio aberto e hospedando o servidor.

1. No Discord, abra as configurações do canal, Integrações, Webhooks, Novo webhook, e copie a URL dele.
2. Cole em **Endereço do webhook** e clique em **Salvar**. Ele fica guardado no Gerenciador de Credenciais do Windows e nunca mais aparece.
3. Clique em **Enviar um teste** e olhe o canal.
4. Marque **Postar as novidades deste servidor no canal** e escolha os eventos: **No ar, parado e caiu**, **Jogadores entrando e saindo**, **Reinícios**, **Mods da Oficina esperando um reinício**.

**Esquecer** tira o endereço deste PC. Cada servidor tem o próprio webhook.

## Chat com o jogo: o bot do próprio servidor

O servidor dedicado do Project Zomboid tem um bot de Discord próprio. O Studio o configura no `.ini` do servidor; ele vive dentro do servidor, então funciona sempre que o servidor roda, mesmo com o Studio fechado.

1. No Discord Developer Portal: **New Application**, depois **Bot**: **Reset Token** e copie, e ligue o **Message Content Intent**.
2. Em **Chat com o jogo**, cole o **Token do bot**, escreva o **Canal de chat** (o nome dele como está no Discord, sem `#`) e, se quiser, o **Canal de log**, marque **Ligar o bot** e clique em **Salvar no .ini**.
3. Clique em **Convidar o bot para o seu Discord**, escolha o seu servidor do Discord e inicie (ou reinicie) o servidor do jogo.

## O que o bot faz

O chat geral do jogo passa então a ir para aquele canal, e o que é escrito lá vai para o jogo. O jogo lê o token do `.ini`, então ele fica gravado lá: quem tiver esse arquivo pode usar o bot. Se o `.ini` tiver um canal de comandos, a tela avisa você: qualquer coisa que alguém escreva lá roda como um comando de console de admin; **Limpar** a não ser que esse canal seja só seu.

Uma **mensagem de status que se edita sozinha** (ligada por padrão) mantém uma mensagem no canal dizendo se o servidor está no ar, desde quando e quem está dentro, em vez de postar uma nova a cada vez.

## Comandos pelo Discord

Desligados a não ser que você os ligue, e só funcionam com o Studio aberto. Com o bot acima configurado, escreva um **Canal de comandos** e o **Cargo que pode usá-los** (os nomes como estão no Discord) e marque **Ligar os comandos**. O Studio lê aquele canal a cada 5 segundos e responde lá; membros sem o cargo ficam sabendo que não podem.

- `!status` e `!players`: se o servidor está no ar e quem está dentro.
- `!restart [minutes]` (1 a 60, 5 se não disser): o mesmo reinício com aviso da aba **Reinícios**: os jogadores recebem no jogo os avisos configurados lá (os que cabem no tempo), o canal também é avisado e fica no histórico de Reinícios; depois o servidor salva, para e inicia de novo. `!restart cancel` cancela qualquer reinício em contagem, inclusive um programado.
- `!save` salva o mundo; `!msg <text>` diz algo para todos no jogo.
- `!help` os lista. Eles também funcionam em espanhol (`!estado`, `!jugadores`, `!reiniciar`, `!guardar`, `!mensaje`).

Eles falam com o servidor por RCON: um servidor que o jogo criou não tem senha de RCON, então o Studio dá uma aleatória a ele da próxima vez que o iniciar (com backup do `.ini` antes); isso também deixa o **Parar** salvar antes de sair. Eles nunca rodam um comando de console digitado à mão. Use um canal que só os admins veem: o canal de chat também vai para o jogo.

## Veja também

- [Reinícios e jogadores](help:servers-restarts): o reinício que esses comandos chamam.
- [Hospedando um servidor](help:servers-host): iniciar o servidor e editar o `.ini` dele.
- [Servidores](help:servers): a tela Servidores.
