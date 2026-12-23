---
id: health-doctor
version: 2
aliases: doutor, cérebro, perguntar ao doutor, aprendido neste pc, o que mudou, marcar este momento, caçar pela metade, relatório de crash
---
# O Doutor e o que este PC aprende

Cada app aprende com o próprio PC, e o Doutor responde perguntas com o que aprendeu, sem IA. Nada sai do seu PC. [Mostre-me](show:module.HEALTH)

## O que este PC aprende

Além do índice com que vem, cada app aprende com o próprio PC. Em segundo plano, ele lê os logs de sessões do jogo e do servidor que o jogo guarda (`Zomboid/Logs`) e anota quais mods estavam ativados, em que versão, e quais erros o jogo culpou neles (os mesmos que o Monitor mostra). Ele guarda isso em `Zomboid/PZModStudio_Learned.json` e não envia nada.

Quando um mod dá o mesmo erro em 3 ou mais sessões, com a mesma versão e na build instalada, ele aparece no Diagnóstico como **Aprendido neste PC** (`learned_issue`), com a contagem como prova: "em 8 de 14 das suas sessões". Quando o índice do app já fala desse problema, só a linha do índice aparece. Um patch Java que o log culpa em vários mods ao mesmo tempo não é aprendido, porque não dá para saber de quem é.

Quando o mod atualiza, a contagem volta a zero; quando as últimas 5 sessões dele que podiam mostrar o erro passaram sem ele (consertado, ou uma correção que funcionou), ele não aparece mais. Só contam sessões do mesmo tipo que chegaram tão longe: um servidor, ou um jogo que parou no menu, não dizem nada de um erro visto só com um save carregado. **Não acontece mais** o tira à mão. A página inicial do Diagnóstico diz de quantas sessões ele aprendeu.

## Perguntar ao Doutor

A página inicial do Diagnóstico tem **Perguntar ao Doutor**, um chat que responde sem IA: ele entende o que você pergunta pelas palavras e monta a resposta com o que este PC aprendeu e com as ferramentas do app (as mesmas do servidor MCP). Cada resposta diz de que ferramenta veio. Pergunte o que ele sabe, por que o jogo fechou, o que mudou quando um erro começou, quais mods falham, se o carregamento está mais lento, se as correções funcionaram, o que a última atualização do jogo fez, ou diga o nome de um mod para ver o histórico dele.

## Como ele entende você

Ele perdoa erros de digitação e outros jeitos de dizer ("crashou", "travou", "oq mudou"), entende datas ("o que mudou desde ontem?", "esta semana", "desde 12/11"), "qual demora mais para carregar?" ou "qual mod dá mais erros?", e acompanha a conversa: depois de um mod você pode dizer "e desde quando?", "desativa", "anota" ou "mostra". Quando está em dúvida, ele pergunta "qual destes?" com botões; quando não entende e você mostra com um botão o que queria dizer, ele lembra daquela frase neste PC.

Cada resposta começa pela conclusão, depois um conselho com a prova dele (por exemplo, que quase todos os crashes foram o PC ficando sem memória com o jogo e um servidor abertos), os detalhes recolhidos e botões para ir à Lista de Mods ou à parte do Diagnóstico de que se trata.

## O que mais ele responde

- **Qual mod causa isso?** Ele compara as sessões com e sem cada mod: "com X, 3 de 7 deram errado; sem ele, 24 de 196", e diz o quanto tem certeza (bem certo, provável, pode ser acaso). Um mod que está em quase todas as sessões não pode ser comparado e não é citado.
- **Caçar pela metade** pelo chat: ele desativa metade dos seus mods (o que os outros precisam fica ativado), deixa você jogar o teste e você responde "ainda acontece" ou "não acontece mais" até sobrar um. A sua lista fica guardada e volta no fim. O **Próximo passo** do Diagnóstico também a oferece depois de um **Não** a uma correção de um erro aprendido ou conhecido, ou ao último passo do Doutor para um travamento, com mais ou menos quantas inicializações ela leva.
- **O relatório**: quando você abre o chat depois de jogar, ele conta como foi a sua última sessão (tempo jogado, como terminou, erros novos, correções que funcionaram). "O que aconteceu esta semana?" faz o mesmo para um período.
- **Perguntas sobre o app** ("como eu crio um perfil?", "o que é uma cópia corrigida?"): ele responde com o parágrafo deste guia e um botão para aquela tela.
- **Grupos, perfis e a Oficina**: "VP Base" conta como aquele grupo está, "perfil Survival" se as últimas sessões dele foram bem; "tem versão nova de X?" e "o que dizem os comentários de X?" leem a página dele.
- **Várias perguntas de uma vez** ("o que mudou e quais mods falham?"), **apelidos** que ele aprende quando você escolhe entre vários mods, **"desfaz isso"** para a última mudança dele, e **memória**: da próxima vez, ele lembra você de qual mod vocês falaram e como ele está agora.

## Com o jogo (Studio Link)

- No menu principal do jogo, o cartão do PZ Mod Studio (canto superior direito) mostra o que o Doutor diria primeiro: se as últimas sessões com esta lista deram errado, se a última fechou com erro, quais erros se repetem. O app o grava cada vez que verifica, então o cartão diz a última coisa que ele sabia mesmo com o app fechado.
- O Link mantém um diário de qual save você carregou e se você voltou ao menu (em vez de fechar a janela). Assim cada sessão diz "save X · voltou ao menu", também as jogadas com o app fechado.
- No menu de pausa (Esc) há **Marcar este momento**: quando algo estranho acontecer, clique nele. Depois pergunte ao Doutor "o que aconteceu quando eu marquei?" e ele conta o que o log do jogo escreveu naquele minuto (de um minuto e meio antes até meio minuto depois).

## O que ele pode mudar

Ele também pode mudar coisas, sempre com o seu **Fazer**: criar, renomear ou apagar grupos do perfil ativo e colocar mods neles ou tirá-los ("grupo A, B em Mapas", "tira A do grupo Mapas", "renomeia o grupo Mapas para Mundo", "apaga o grupo Mapas"), sugerir grupos para os seus mods ativos que não têm nenhum (os que compartilham um nome ou o que requerem), e escrever ou remover **notas do Studio** ("nota em A: texto", "remove a nota do Studio de A", "anota o que você aprendeu"). As notas do Studio ficam separadas das suas e aparecem em violeta, com um botão próprio para removê-las; as suas notas ele nunca escreve, muda nem remove.

## O que o cérebro tira das sessões

- **O que mudou**: quando um erro se repete, quando ele começou e o que era diferente da última sessão que passou sem ele (mods adicionados, tirados ou atualizados, o lugar dele na ordem, a build do jogo). Ele diz isso como o que mudou naquela hora, não como a causa. Aparece na linha do Diagnóstico e no histórico do mod.
- **Correções lembradas**: cada correção que você aplica (pelo Diagnóstico, **Corrigir N problemas automaticamente**, a Lista de mods ou o Monitor) é anotada quando está feita: uma que você cancela ou que falha, não. Apertar a mesma correção de novo em 10 minutos conta uma vez. As sessões depois dela que podiam mostrar o erro dizem se ele parou.
- **Antes de jogar**: quando as últimas sessões com quase a mesma lista nem chegaram ao menu ou ficaram sem memória, o app avisa quando você clica em Jogar, com o que é diferente da última que entrou num save, e pergunta se quer jogar mesmo assim.
- **O histórico de um mod**: na Lista de Mods, a seção **Neste PC** do painel da direita.
- **Carregamento mais lento** e uma **atualização do jogo** que fez vários mods falharem de uma vez.
- **Crashes de verdade**: quando o Java cai, ele deixa um relatório (`hs_err_pid…log`) na pasta do jogo; o cérebro o lê e o liga à sessão dele ("caiu: o PC ficou sem memória" ou "um erro fatal do Java naquela biblioteca"). Fechar o jogo com o X ou Alt+F4 não deixa nenhum, então isso nunca conta como crash.

## Veja também

- [Diagnóstico](help:health): a visão geral, onde o Doutor mora.
- [O que cada problema quer dizer](help:health-problems): incluindo `learned_issue`.
- [Central de Monitoramento](help:monitor): os erros que o Doutor lê.
- [Lista de Mods](help:mod-list): o histórico de um mod no painel da direita.
