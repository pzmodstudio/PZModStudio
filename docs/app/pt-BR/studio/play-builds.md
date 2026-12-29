---
id: play-builds
version: 1
aliases: congelar a estável, trocar de branch, pasta da pre-release, pronto para 42, build do jogo
---
# Trocar de build

Jogue a build estável e a pre-release no mesmo PC sem que uma estrague a outra. O Studio guarda uma cópia congelada da build que você quer manter, a instalação da Steam fica com a outra, e cada build tem a sua própria pasta de dados. Para saber o que é cada build, veja [Estável e pre-release](help:builds).

Abra pelo [menu do Jogar](ui:shell.play) (a seta ao lado) > **Estável e pre-release…**, ou pelo cartão **Estável e pre-release** no Hub. Quando sai uma pre-release nova, [Novidades](help:whats-new) leva você pelos mesmos passos, em ordem.

## O que você vê

No topo, o que a Steam tem instalado agora (a estável, ou uma branch e a versão dela). Depois, nesta ordem:

- **Congelar minha estável**: uma cópia da build de hoje.
- **Mudar a Steam para (branch)**: os passos para trocar de branch na Steam.
- **A pasta de dados própria da pre-release**.
- **Pronto para a 42.xx?**: os seus mods, um por um.

## Congelar minha estável

Uma cópia da build que a Steam tem agora, guardada pelo Studio. A instalação da Steam só é lida, nunca alterada.

1. Aperte **Congelar minha estável (versão)…**.
2. O Studio mostra **Onde** ela vai ficar (**Escolher outro lugar** escolhe outro), o tamanho medido e o espaço livre nesse disco, antes de copiar qualquer coisa.
3. Escolha como: **Copiar tudo** (a cópia fica independente) ou **Compartilhar os arquivos sem mudança com a instalação da Steam** (hardlinks: a cópia em si ocupa bem menos; só no mesmo disco do jogo; arquivos que o jogo ou os mods editam são sempre cópias reais).
4. **Fazer a cópia**. Cada arquivo é conferido depois de copiado. **Cancelar** para e remove a cópia pela metade.

## Cuidar de uma cópia congelada

Uma cópia congelada mostra o tamanho e a idade dela: quando a branch da Steam avança, ela avisa. **Atualizar** congela a mais nova, **Verificar a cópia** a compara com como foi congelada, **Remover** a apaga de vez (pergunta antes; a instalação da Steam e os seus saves não são tocados).

## Trocar de branch na Steam

O Studio não consegue trocar a branch da Steam por você: você faz isso na Steam, e a janela mostra os passos.

1. **Abrir a Steam**.
2. Na Biblioteca, clique com o botão direito em Project Zomboid > **Propriedades** > **Betas** ("Versões do jogo e betas").
3. Escolha a branch que a janela indica (ou **Nenhuma** para voltar à estável).

O Studio acompanha o registro da Steam e mostra o download enquanto acontece, até dizer **Pronto**. Congele a sua estável antes: trocar faz a Steam baixar a outra build por cima dela.

## A pasta de dados própria da pre-release

A pre-release sempre roda com uma pasta separada para saves, opções, logs e a lista de mods dela (`Zomboid_prerelease`). Um save da 42.23 não abre na 42.22, e um save da 42.22 aberto na 42.23 é convertido para sempre, então as duas nunca compartilham uma pasta.

- Ela só é criada quando você pede: **Criar a pasta** (depois, **Atualizar a pasta**). Antes disso a janela diz onde ela vai ficar, quanto ocupa e o espaço livre.
- A lista de mods dela é a do seu perfil ativo, sem os mods que a pre-release não carregaria. Os seus mods em desenvolvimento são vinculados; os outros mods locais são copiados. As cópias corrigidas feitas para a estável ficam de fora: a pre-release lê os originais da Oficina.
- Os mods da Oficina são lidos da pasta da Steam como sempre. Nada na sua pasta Zomboid é alterado.

## O Jogar escolhe a build

O [menu do Jogar](ui:shell.play) tem uma parte **Build do jogo**: **Estável (Steam)**, **Pre-release (Steam)** ou **Estável (congelada)**, cada uma dizendo qual pasta de dados usa. A pre-release começa só no menu principal: os seus saves e servidores pertencem à build estável. Se a build que rodou não é a escolhida (a Steam abriu a própria instalação), o Studio avisa depois de iniciar.

## Pronto para a 42.xx?

Cada mod do seu perfil ativo, lido com as regras do próprio jogo para a pre-release (as pastas por versão e `versionMin` / `versionMax`). **Verificar** os separa em:

- **Trazem pasta para ela**: o autor já fez uma.
- **Bloqueados**: a pre-release não o carrega.
- **Caem por um mod bloqueado**: ele requer um que está bloqueado.
- **Sem pasta específica: carregam como agora**: os mesmos arquivos; o código dele ainda pode chamar algo que a build nova mudou.
- **Desconhecidos**.

O menu do Jogar oferece a mesma verificação abaixo da lista de builds.

## O Diagnóstico acompanha a build que você joga

O [Diagnóstico](ui:shell.diagnostics) verifica os seus mods para a build que a sua pasta Zomboid joga de verdade, e diz qual ("Verificando para 42.22.2 (congelada)"). Com duas builds no PC, uma chave no topo escolhe qual ele verifica. Uma build que a sua pasta Zomboid não joga é só uma prévia: nenhuma cópia corrigida é feita ou removida para ela. O Monitor tem a sua própria aba **Pre-release** enquanto a pre-release roda, e o que o Studio aprende com os seus jogos fica separado para cada build.

## O que você faz à mão

- Trocar de branch na Steam (acima).
- Fechar o jogo antes de congelar, trocar ou jogar outra build.
- Escolher a build no menu do Jogar.
- Com o interruptor **Dev** ligado, a janela também oferece a pre-release pelo SteamCMD, numa pasta só dela enquanto a Steam fica na estável. O SteamCMD abre na própria janela e você digita a sua conta da Steam, a senha e o código do Steam Guard lá; o Studio nunca os vê.

## Riscos a saber

- Um save da estável aberto na pre-release é convertido e não abre mais na estável. Mantenha a pre-release na sua própria pasta de dados (o Studio sempre faz isso).
- Sem uma cópia congelada, trocar de branch substitui a estável na instalação da Steam.
- Arquivos que a Steam não coloca na pasta do jogo (o ZombieBuddy, classes soltas do jogo que alguns mods instalam) ficam lá quando a Steam passa para a pre-release, e podem não funcionar nela. O Studio os cita numa linha; uma estável congelada guarda as suas próprias cópias.
- Um mod que carrega na pre-release ainda pode falhar no jogo: "Pronto" lê as pastas e os limites, não o código.

## Veja também

- [Estável e pre-release](help:builds): o que é cada build e como o jogo trata saves e mods.
- [Novidades](help:whats-new): os mesmos passos, em ordem, quando chega uma atualização.
- [Versões guardadas](help:kept-versions): versões anteriores dos mods da Workshop.
- Onde fica no Studio: [Mostre-me](show:spot.shell.play)
- [Permissões de Java · ZombieBuddy](help:java-permissions)
- [Sessões Frozen e retorno à versão estável](help:frozen-workflow)
