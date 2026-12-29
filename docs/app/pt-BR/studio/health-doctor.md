---
id: health-doctor
version: 3
aliases: doutor, cérebro, perguntar ao doutor, aprendido neste pc, o que mudou, marcar este momento, caçar pela metade, relatório de crash
---
# O Doutor e o que este PC aprende

Os relatórios usam dados deste PC. O ChatGPT é opcional e envia sua pergunta à OpenAI. O Workshop e as atualizações usam a internet. Só sua pergunta e o resumo escolhido vão para o Ollama neste PC. Sem ferramentas do Studio. [Mostre-me](show:module.HEALTH)

## O que este PC aprende

Além do índice com que vem, cada app aprende com o próprio PC. Em segundo plano, ele lê os logs de sessões do jogo e do servidor que o jogo guarda e anota quais mods estavam ativados, em que versão, e quais erros o jogo culpou neles (os mesmos que o Monitor mostra).

Quando um mod dá o mesmo erro em 3 ou mais sessões, com a mesma versão e na build instalada, ele aparece no Diagnóstico como **Aprendido neste PC** (`learned_issue`), com a contagem como prova: "em 8 de 14 das suas sessões". Quando o índice do app já fala desse problema, só a linha do índice aparece. Um patch Java que o log culpa em vários mods ao mesmo tempo não é aprendido, porque não dá para saber de quem é.

Quando o mod atualiza, a contagem volta a zero; quando as últimas 5 sessões dele que podiam mostrar o erro passaram sem ele (consertado, ou uma correção que funcionou), ele não aparece mais. Só contam sessões do mesmo tipo que chegaram tão longe: um servidor, ou um jogo que parou no menu, não dizem nada de um erro visto só com um save carregado. **Não acontece mais** o tira à mão. A página inicial do Diagnóstico diz de quantas sessões ele aprendeu.

## Perguntar ao Doutor

Na barra superior, abra **Pergunte ao Doutor** e selecione **O que está errado?** para descrever o problema. Escolha um mod para ver o histórico ou digite um nome, ID ou assunto. Confira as dependências, os mods afetados, os registros e as fontes da Wiki. Um mod citado em um erro é apenas uma pista. Em **Sugerir grupos**, confira os integrantes antes de confirmar.

## Revisar o plano

Comece pela primeira etapa. O modo automático pode incluir etapas compatíveis consecutivas para ativar dependências ou corrigir a ordem de carregamento. Confira o perfil e as alterações antes de confirmar. Abrir uma tela não muda nada. O Studio cria um backup antes de aplicar o plano. Você pode desfazer a mudança no mesmo perfil mesmo depois de reiniciar o Studio.

## Testar o resultado

Repita a ação no mesmo perfil com uma cópia da partida. Indique se funcionou, se o problema continua ou se ainda há dúvidas. Aplicar uma alteração por si só não confirma que ela funcionou. Consulte os [guias](help:doctor-guides) para investigar travamentos, avaliar o desempenho ou voltar do Frozen.

## Com o jogo (Studio Link)

- No menu principal do jogo, o cartão do PZ Mod Studio (canto superior direito) mostra o que o Doutor diria primeiro: se as últimas sessões com esta lista deram errado, se a última fechou com erro, quais erros se repetem. O app o grava cada vez que verifica, então o cartão diz a última coisa que ele sabia mesmo com o app fechado.
- O Link mantém um diário de qual save você carregou e se você voltou ao menu (em vez de fechar a janela). Assim cada sessão diz "save X · voltou ao menu", também as jogadas com o app fechado.
- No menu de pausa, **Marcar este momento** registra a hora em que percebeu o problema. Compare com o registro na Central de Monitoramento.
- Se o Diagnóstico sugerir testar metade da lista por vez, repita a mesma ação a cada inicialização. Guarde uma cópia da partida.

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
