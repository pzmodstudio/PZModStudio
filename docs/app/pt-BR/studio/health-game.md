---
id: health-game
version: 1
aliases: memória do jogo, xmx, tempo de inicialização, quadros, fps, travadas, disco, liberar espaço, mods sem uso, saúde do servidor
---
# O jogo e o servidor

A parte **Jogo** do Diagnóstico é o que o app sabe sobre o jogo em si, além dos mods. Cinco abas: [Ao vivo](ui:health.tab.live), [Memória](ui:health.tab.memory), [Inicialização](ui:health.tab.boot), [Quadros](ui:health.tab.frames) e [Disco](ui:health.tab.disk). A parte **Servidor** fica no fim. [Mostre-me](show:module.HEALTH)

## Ao vivo

O que o jogo usa agora: no topo, a memória livre do PC (o medidor da [barra do topo](ui:shell.topbar) leva a esta aba). Abaixo, um cartão por jogo aberto: memória em relação ao limite do Java dele, CPU, em que tela ele está (menu, conectando, no jogo), a última linha do log dele, quantos erros ele tem e botões para abrir a pasta e o log dele. Com o jogo fechado, mostra o que se sabe da última vez: o último início, o limite de memória, as sessões que ficaram sem memória e as vezes em que o Windows ficou sem memória.

## Memória

Em **Jogo** > **Memória**: quanta memória o Java do jogo pode usar (`-Xmx` no `ProjectZomboid64.json`), do total do PC, com uma sugestão para os seus mods ativos e um aviso quando uma sessão recente ficou sem memória. Escolha um valor (de 2 GB até metade da memória do PC) e clique em **Aplicar** com o jogo fechado; vale a partir do próximo início, e uma cópia do arquivo de antes da mudança vai para `PZModStudio_Backups`.

Cada perfil guarda o próprio valor: ativar um perfil dá ao jogo a memória dele. Um perfil sem valor usa o último escolhido. Se uma atualização do jogo colocar o próprio valor de volta, o Studio restaura o seu da próxima vez que iniciar o jogo.

Quando o próprio Windows ficou sem memória com o jogo aberto nos últimos 14 dias, isso também aparece aqui, com o que ajuda (um arquivo de paginação maior, fechar outros programas grandes). Isso não é a memória do Java do jogo, então aumentar o valor acima não resolve.

## Inicialização

Em **Jogo** > **Inicialização**: quanto tempo o jogo levou para chegar ao menu principal, etapa por etapa (arquivos dos mods, scripts, Lua, modelos e assim por diante), a partir do log que cada início deixa. Cada início fica ao lado do seu início de costume com mais ou menos a mesma quantidade de mods; uma etapa em âmbar levou bem mais que o normal. Escolha um início anterior para vê-lo.

## Quadros e travadas

Em **Jogo** > **Quadros**: os tempos de quadro enquanto você joga (fps, quadros acima de 25, 50 e 100 ms), os chunks carregados e, por mod, os handlers que seguraram um quadro por mais tempo, com arquivo e linha. O mesmo profiler de **Mods** > **Tempo por mod** ([veja Verificando os seus mods](help:health-mods)) os conta, então clique em **Medir** lá antes e jogue alguns minutos. **Ler de novo** lê os números mais novos.

## Liberar espaço

No topo de **Disco**, **Liberar espaço**: **Limpar cache** apaga o que o Studio guarda para não ler ou perguntar a mesma coisa de novo (as checagens de cada mod, o que a Steam disse, imagens de mapas, traduções); ele monta tudo de novo sozinho e nunca mexe em mods, saves, perfis ou notas. Depois de um teste de multijogador, **Pasta do jogador 2** manda a pasta `Zomboid2` do segundo jogo (com cópias dos mods do servidor) para a Lixeira; os mods em desenvolvimento linkados lá não são mexidos, e o próximo teste a cria de novo. Não durante o teste.

## Quanto cada mod ocupa

Em **Jogo** > **Disco**: quanto cada mod instalado ocupa, contado pelo que vai junto (um item da Oficina com todos os mods dele, uma pasta em `Zomboid/mods`). A medição leva uns dois segundos.

- **Nada usa** (âmbar): nenhum perfil o tem, ativado ou desativado; nenhum save o cita na lista; nenhum servidor guardado o carregou; ele não está na lista ativa do jogo.
- **Desativado em todo lugar** (azul-claro): algum perfil o mantém, desativado, e nenhum save ou servidor o usa.
- **Sobra**: uma pasta da Oficina de um item em que você não está mais inscrito; a Steam às vezes as deixa para trás.
- **Seu envio**: um mod seu em `Zomboid/Workshop`. Aparece, mas nunca é oferecido para remoção.

Marque os que você quer tirar. Um item da Oficina vai embora com **Cancelar inscrição em N itens** (a Steam precisa estar aberta, e ela mesma apaga os arquivos). Uma pasta local ou uma sobra vai com **Mandar N pastas para a Lixeira**: dá para restaurá-la da Lixeira. Cada um pergunta antes, com os nomes. Nada vai para a Lixeira com o jogo aberto.

## Pastas do jogo e do Studio

Abaixo, **Pastas do jogo e do Studio**: quanto ocupam o jogo, os mods da Oficina, os mods locais, os saves, os backups de saves, as versões de mods guardadas, os backups de listas de mods, o cache, os downloads pela metade e os logs, com um botão para abrir cada pasta. Nada é apagado dali.

## Servidor

O servidor rodando neste PC (o que você inicia pela tela Servidores, ou o de um teste de multijogador), com o mesmo cartão: memória em relação ao limite dele, CPU, se ele já iniciou, a última linha do log dele e quantos erros ele tem. Durante um teste de multijogador, os jogadores dele também aparecem. Sem servidor rodando, um botão leva para **Servidores** para iniciar um.

Um servidor em outro PC em que você entra não pode ser medido daqui: só o que roda neste PC.

## Veja também

- [Diagnóstico](help:health): a visão geral e a build que ele verifica.
- [Central de Monitoramento](help:monitor): o log do jogo enquanto ele roda.
- [Servidores](help:servers): inicie o servidor que esta parte mede.
