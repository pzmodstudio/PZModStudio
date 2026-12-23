---
id: studio-link
version: 1
aliases: link, mod link, Z_StudioLink, tela de mods, no jogo, log de erros, aviso de erro, linhas do servidor
---
# O mod Studio Link

O PZ Mod Studio Link (`Z_StudioLink`) é um mod pequeno para a Build 42 que o Studio instala e mantém ativado em todos os perfis. Ele é o lado do app dentro do jogo: uma parte funciona sozinha, o resto precisa do app.

## A própria tela de Mods dele

O botão **MODS** do menu principal abre a tela de Mods do Link em vez da do jogo. Sozinha, ela oferece:

- todos os mods instalados com uma caixa de busca (nome, ID do mod, ID da Oficina, autor) e filtros (**Todos**, **Ativados**, **Desativados**, **Favoritos**, **Atualizados**, **Problemas**, **Mapas**);
- os detalhes de cada mod: o que ele requer e quem precisa dele, as builds dele, a página dele na Oficina;
- ativar e desativar mods junto com o que eles requerem, vários de uma vez com Ctrl ou Shift;
- a ordem de carregamento: ordenar por ela, subir e descer, ou arrastar, nunca acima do que um mod requer;
- grupos por autor ou categoria, as opções de cada mod (**Opções do mod**), a **Ordem dos mapas**, e **Desfazer** / **Refazer**;
- **Aceitar** salva na lista que o jogo lê, como faz a própria tela do jogo. **Tela do jogo** abre a original.

## Arquivos compartilhados

Quando dois mods ativados trazem o mesmo arquivo Lua, o jogo roda só uma cópia, a do mod que carrega depois. O mod cuja cópia é usada fica marcado como **Sobrescreve**, e aquele cuja cópia não é usada como **Sobrescrito**. O botão de resumo **N compartilham arquivos** os lista (a dica dele explica as marcas) e os detalhes de cada mod citam os arquivos e o outro mod. A verificação usa os mods que o jogo carregou, alguns segundos depois que o menu principal aparece, e só os arquivos Lua são olhados.

## Recarregar e linhas do servidor

- **Recarregar mods** faz o jogo ler as pastas de mods de novo, para que um item da Oficina em que você se inscreveu (ou que atualizou) com o jogo rodando apareça sem reiniciar; o jogo recarrega o Lua, como depois de **Aceitar**.
- **Linhas do servidor** copia os mods ativados como as linhas `Mods=`, `WorkshopItems=` e `Map=` de um servidor dedicado, na ordem de carregamento, para colar por cima dessas linhas do `.ini` do servidor em `Zomboid/Server`. Os mods sem item na Oficina são citados numa linha de comentário, para copiar para a própria pasta de mods do servidor.

## A tela de Mods com o app

Com o app, a mesma tela também mostra só os mods do perfil (**Mods do perfil** / **Todos os instalados**), os avisos do Diagnóstico em cada mod, os mods atualizados desde a sua última sessão (nos detalhes deles, as notas de alteração mais novas do autor e se a atualização pode quebrar um save), as suas notas e grupos, e um botão para adicionar mods novos que não estão em nenhum perfil. **Sincronizar com o PZ Mod Studio** traz o que o app mudou, e **Abrir o PZ Mod Studio** traz o app para a frente.

Se outro gerenciador de mods que toma conta da tela de Mods estiver ativado, o Link pergunta qual tela você quer e a deixa para o outro se você disser.

## O cartão no menu principal

Quando o app já rodou neste PC, um cartão no menu principal mostra se o app está aberto ou fechado, o perfil ativo e o número de mods dele, os erros e avisos do Diagnóstico, e **Continuar: (save)** com o que mudou nos mods dele desde a última sessão. Se o app nunca foi instalado, o cartão convida você a baixá-lo, com **Baixar** (copia o endereço da página de download) e **Ocultar**.

## O aviso de erro

Quando o jogo registra um erro de Lua, um aviso diz de qual mod ele veio (e qual mod o chamou), com a última mensagem. **Copiar relatório** coloca o erro na área de transferência para mandar ao autor do mod, **Mostrar em Mods** abre a tela de Mods naquele mod, e **Ver no Studio** abre a Central de Monitoramento no cartão dele. O aviso fica quieto quando outro mod que já mostra esses erros está ativado.

## Todos os erros da sessão

**Todos (N)**, e **Erros de Lua (N)** no menu de pausa, abrem todos os erros da sessão, cada tipo uma vez com quantas vezes apareceu, o mod e arquivo:linha. Um clique copia um; **Copiar todos** copia todos com a build do jogo, o modo e quantos mods estão ativados. Um relatório cita cada mod com o ID, a versão e o item da Oficina.

O contador vermelho **ERROR** do próprio jogo, no canto inferior direito, é desenhado pelo Java do jogo, que o Lua não alcança: o Link não consegue escondê-lo.

## O log de erros

Todo erro também vai para `Zomboid/Lua/PZModStudio_LinkErrorLog.txt` em até um segundo depois de acontecer, então um crash, uma desconexão ou voltar ao menu não faz você perdê-lo. Cada tipo é guardado uma vez por inteiro (mod, arquivo:linha, mensagem, stack) com as repetições contadas, sob um cabeçalho com a data, a build e se foi no menu ou em qual save, e uma linha onde o jogo voltou ao menu principal ou o servidor o derrubou. O arquivo guarda mais ou menos as últimas 3000 linhas. **Log de erros** na lista abre a pasta dele e copia o caminho.

## Para autores de mods

`PZModStudioLink.registerReport("YourModId", fn)` (ou `PZModStudioLinkReports["YourModId"] = fn` a partir de um Lua que roda antes do do Link) adiciona as suas próprias informações aos relatórios. `fn(err)` devolve uma string, uma lista de linhas ou uma tabela de pares nome = valor; só roda quando um relatório é feito, dentro de `pcall`. O texto dele vai para **Copiar todos**, e para **Copiar relatório** e o log de erros num erro do seu mod. Os relatórios de depuração de outros mods, os que os mods já registram para ferramentas de erro, vão para os mesmos lugares com o nome que cada mod deu a eles.

## Entrando num servidor

Quando o jogo derruba a conexão porque um mod da Oficina é diferente do do servidor, o Link diz qual é o mod (o jogo só dá um número), diz o que fazer em cada caso (o servidor atualiza quando reiniciar, ou a Steam precisa baixar a versão nova) e oferece **Copiar links da Oficina**. Quando a build do jogo é diferente da do servidor, ele avisa com as duas builds.

Ao hospedar (**HOSPEDAR**, **Iniciar**), o jogo carrega a própria lista de mods daquelas configurações de servidor, não a da tela de Mods. Se essa lista não tem mods que você tem ativados, ou cita mods que este PC não tem, o Link pergunta antes: **Sim** hospeda mesmo assim, **Não** volta (**Gerenciar configurações** muda os mods dela).

## Funções que dois mods mudam

Quando o Diagnóstico vê dois mods redefinindo a mesma função, o Link pergunta ao jogo, alguns segundos depois do menu principal e depois que um save carrega, de qual arquivo vem a função que ficou. O Diagnóstico mostra isso como **Visto no jogo rodando**.

## Sem o app

A tela de Mods do Link (com **Linhas do servidor**), o aviso de erro e o log de erros dele (sem **Ver no Studio**), e o cartão de convite.

## Com um perfil ativo

Mesmo com o app fechado, a tela de Mods mostra o perfil como o app o deixou da última vez. Na tela de carregar, cada save é marcado conforme os mods dele batem ou não com o perfil; um save que usa mods fora do perfil não carrega, e um save com a lista de mods vazia pergunta antes.

## Só com o app aberto

Backups de um save antes de carregar com mods alterados e quando você sai dele, jogar um save numa cópia, adicionar mods novos ao perfil, **Sincronizar**, **Abrir o PZ Mod Studio** e **Ver no Studio**. Notas, grupos, perfis e o Diagnóstico são feitos no app; o jogo só os mostra.

## Veja também

- [Central de Monitoramento](help:monitor): os cartões de erro para os quais o Link aponta.
- [Saves](help:saves): backups e a lista de mods própria de um save.
- [Servidores](help:servers): hospedar e entrar com os seus mods.
- [Lista de mods](help:mod-list): os mesmos interruptores e a mesma ordem de carregamento, no app.
