---
id: health
version: 3
aliases: 
---
# Diagnóstico

O Diagnóstico junta o que o app sabe sobre os seus mods, o jogo e o servidor. Quatro botões no topo: [Visão geral](ui:health.part.overview), [Mods](ui:health.part.mods), [Jogo](ui:health.part.game) e [Servidor](ui:health.part.server). Ele sempre abre na Visão geral; cada parte lembra a aba que você olhou por último.

![Diagnóstico na aba Visão geral, com o próximo passo e os achados ordenados pelo que fazer](img:health)
*A aba Visão geral: o próximo passo no topo e depois os achados agrupados pelo que fazer com cada um.*

## Visão geral e o Doutor

- No topo, uma linha diz se algo nos seus mods impede o jogo, contado do mesmo jeito que Jogar conta antes de perguntar. Abaixo, **Próximo passo**: uma coisa de cada vez, com seu botão, **Agora não** e **Por quê?**. O passo atual de um ciclo de atualização é feito ali mesmo; **Todos os passos**, mais abaixo, mostra o resto.
- Os achados vêm agrupados pelo que fazer: **Fazer agora**, **Você decide** (uma pré-release é um deles), **Bom saber** e **Já resolvido**. No Simples, Você decide é um número com **Mostrar os opcionais**; no Dev todos os grupos abrem e mostram seus ids de regra.
- **Funcionou?** pergunta sobre cada correção depois que você jogou, e sobre cada passo do Doutor. Um **Não** a uma correção de um erro aprendido neste PC ou conhecido pelo índice, ou ao último passo do Doutor para um travamento, faz o Próximo passo oferecer a busca pela metade, dizendo mais ou menos quantas inicializações ela custa. Um achado que continua lá diz por quê quando o app sabe: o jogo estava aberto quando foi corrigido, ou o save jogado depois carrega sua própria lista de mods.
- O que este PC aprendeu aparece numa linha, com as 3 últimas entradas do diário e um botão **Diário** para o resto. Enquanto o jogo ou um servidor roda, uma linha discreta para cada um diz como está; clique para abrir aquela parte.
- Depois, **o Doutor**: ele pergunta o que está errado (**O jogo fecha com erro ou não inicia**, **Um mod não funciona**, **Está lento**, **Outra coisa**) e leva você passo a passo com o que o app já sabe: o que a checagem de mods encontrou, os erros da Central de Monitoramento e as vezes em que o jogo ficou sem memória. Quando um passo manda você para outro lugar, ao voltar você encontra o mesmo passo. **Recomeçar** volta para a pergunta.
- O botão [Diagnóstico](ui:shell.diagnostics) bem no topo abre esta página a partir de qualquer tela. Com um mod selecionado (Lista de Mods) ou aberto (a janela dele ou a página da Oficina), ele diz "Diagnóstico do mod" e abre o diagnóstico desse mod numa janela.

## Diagnóstico do mod

Tudo o que o Studio sabe e aprendeu sobre um mod, numa janela: se ele está ativado no seu perfil e o lugar dele na ordem de carregamento, os achados do Diagnóstico sobre ele, o que este PC aprendeu com os seus jogos, o índice do Studio, multijogador, a verificação da API Lua, a pre-release e as versões guardadas dele. Cada parte leva ao seu lugar completo (**Lista de Mods**, **Diagnóstico**, **Página da Oficina**, **Verificação da pre-release**).

- Abra com o botão [Diagnóstico](ui:shell.diagnostics) com um mod selecionado ou aberto (aí ele diz **Diagnóstico do mod**), ou clique com o botão direito num mod da Lista de Mods ou num cartão da Oficina em Explorar > **Diagnóstico**.
- Para um mod da Oficina que você não tem, ele responde **Ele pode funcionar em (perfil)?** ponto por ponto, cada um marcado **Sabido** (lido direto dos dados), **Provável** (o que os dados indicam, não um teste) ou **Desconhecido** (não há dados nem para um lado nem para o outro). Nunca um simples sim.

## Qual build ele verifica

Ao lado do título, o Diagnóstico diz qual build ele verifica. Com a estável e a pre-release neste PC (veja [Estável e pre-release](help:play-builds)), ele diz **Verificando para 42.xx** com uma chave para escolher a build: por padrão, a que a sua pasta Zomboid joga de verdade. Uma build que a sua pasta Zomboid não joga é só uma prévia: nenhuma cópia corrigida é feita ou removida para ela, e uma linha avisa. Enquanto a Steam está na pre-release, mais uma linha cita os arquivos deixados na pasta do jogo que a Steam não colocou lá.

## Bom saber

- As correções em **Mods** são salvas na lista de mods do perfil ativo.
- Os arquivos mesclados e os patches do shim valem na próxima vez que o jogo iniciar.
- "Enche o console" é medido a partir do `console.txt` da última sessão, então ele se atualiza depois que você joga.
- Clicar numa etiqueta de problema na Lista de Mods abre esta tela naquela linha.

## Veja também

- [Verificando os seus mods](help:health-mods): a parte **Mods**: abas, botões de correção, segurança e tempo por mod.
- [O que cada problema quer dizer](help:health-problems): os códigos das linhas.
- [O Doutor e o que este PC aprende](help:health-doctor): o chat, o cérebro e o cartão do Studio Link.
- [O jogo e o servidor](help:health-game): memória, inicialização, quadros, disco e o servidor.
- [Central de Monitoramento](help:monitor): o log do jogo enquanto ele roda.
- [Cópias corrigidas](help:fixed-copies): o que **Criar cópia corrigida** faz.
