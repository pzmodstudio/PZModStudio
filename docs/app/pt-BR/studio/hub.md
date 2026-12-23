---
id: hub
version: 2
aliases: 
---
# O Hub

O Hub é onde o Studio abre: um painel de cartões com os seus mods, perfis, pastas, o espaço que ocupam e as notícias do jogo, com ou sem perfil. Na coluna de módulos ele é o **Início** (Alt+Home de qualquer lugar). Ele só mostra e mede: nada nele muda os seus mods até você apertar um botão.

![O Hub com os primeiros passos e os cartões do perfil ativo](img:hub)
*O Hub: os primeiros passos e depois um cartão para cada parte da configuração deste PC.*

## O que você vê

- No topo, **Seu Zomboid hoje**: o perfil ativo, quantos mods ele tem ativados e quantos achados precisam de você (ou "nada que precise de você").
- Embaixo, os [Primeiros passos](ui:hub.firstSteps) enquanto ainda falta alguma coisa.
- Depois, [o painel](ui:hub.screen): um cartão por assunto.

No Simples, o Hub mantém **Jogar**, **Continuar** e a checagem em cima, como o antigo Início fazia, com um painel menor embaixo. O Completo mostra o painel inteiro. Com o interruptor **Dev** ligado (no fim da barra lateral, no Completo), o servidor MCP e as últimas linhas do console entram nele.

## Ainda sem perfil

Sem perfil, o Hub mostra mesmo assim o que encontrou no seu PC: os mods no disco e o espaço deles, as suas pastas, a Steam. Um cartão, **Falta um perfil para começar**, cria um: **Usar a lista do jogo** (os mods que o jogo tem ativados agora), **De uma coleção da Workshop** (cole o link da coleção; o perfil recebe os mods dela que você já tem, o resto pode ser assinado em Explorar) ou **Do zero**. Com perfis já criados, **Escolher um perfil** abre Perfis. Os cartões que precisam de um perfil ficam virados até lá.

## Primeiros passos

Uma lista do que o Studio ainda precisa, cada item lido do estado real e com o seu próprio botão:

- a pasta do jogo e a sua pasta Zomboid;
- a Steam aberta e com a conta conectada (**Verificar de novo** olha de novo);
- um perfil ativado;
- um visual seu (opcional).

Ela conta conforme avança ("3 de 5"). Quando tudo estiver feito, ela some sozinha; o X a esconde de vez.

## Os cartões

- [Sua coleção](ui:hub.card.collection): quantos mods há no seu PC e ativados neste perfil, e quanto ocupam no disco, separado entre Oficina e `Zomboid/mods`. Uma barra mostra o que está **Em uso**, **Só guardados desativados**, **Sem uso** e **Versões anteriores guardadas**; "podem ser liberados" leva a Diagnóstico > Disco. **Medir de novo** mede mais uma vez.
- [Suas pastas](ui:hub.card.folders): as pastas do próprio Studio (backups, cache, logs) e o espaço livre de cada disco.
- [Contas](ui:hub.card.accounts) — Status da Steam, itens instalados do Workshop e atalhos para explorar mods e abrir a pasta do Workshop.
- [Sua semana com o Studio](ui:hub.card.week): os jogos dos últimos 7 dias, os que deram errado, erros novos, o que o Doutor aprendeu, as correções aplicadas e se funcionaram, travamentos.
- [Perfis](ui:hub.card.profiles): cada um com os mods ativados, o tamanho e como terminou o último jogo dele neste PC.
- [Favoritos](ui:hub.card.favorites): os mods marcados com estrela do perfil ativo, ativados ou não.
- [Servidores](ui:hub.card.servers): os seus servidores, rodando ou desligados.
- [O Doutor](ui:hub.card.doctor): o que ele aprendeu ultimamente, e **Perguntar ao Doutor**.
- [Ao vivo](ui:hub.card.live): enquanto o jogo roda, o estado dele, o quadro mais lento e os erros da sessão.
- [Notas](ui:hub.card.notes) e [Calendário](ui:hub.card.calendar): pequenas ferramentas suas. As notas ficam neste PC.
- [Notícias do jogo](ui:hub.card.news) e [Estável e pre-release](ui:hub.card.builds): abaixo.

## Mover e mudar os cartões

- Arraste o título para mover e as bordas para redimensionar. Alt para precisão de um pixel. Esc cancela. Arraste os cantos para redimensionar. Só os contornos se movem até soltar. Bloqueie o layout ou restaure posições e tamanhos sem perder cartões.
- **⋯** num cartão muda a aparência dele: **Moldura** (vidro, painel simples, papel, pasta, prancheta, monitor antigo, rádio, ou **Como o tema**), **Transparência** e **Tamanho** (pequeno, médio, largo, largura total). **Tirar este cartão** o remove do painel. Só aparecem as larguras disponíveis. Em uma coluna, o seletor fica oculto. Ao ampliar a janela, a largura escolhida volta.
- **Adicionar um cartão** coloca um cartão no painel: um que você tirou, ou um que começa desligado. O clique direito no fundo, entre os cartões, oferece o mesmo, depois de **Aparência…** (o fundo e os painéis do Hub).
- Simples tem painel próprio. Completo e Dev compartilham posições e tamanhos. Dev inclui MCP e console.

## Notícias do jogo

O cartão [Notícias do jogo](ui:hub.news) mostra as notícias oficiais do Project Zomboid na Steam e as builds que já saíram:

- **Estável** e **Pre-release**, com os números de build quando o SteamCMD está neste PC (sem ele, as versões vêm só dos títulos das notícias, e o cartão avisa), e **Seu jogo**: em dia, ou a Steam tem uma build mais nova para ele.
- **Leia mais no navegador** abre uma notícia. **Atualizar** pergunta de novo; fora isso, a Steam é consultada no máximo a cada 3 horas. Sem internet, o cartão mostra as notícias que guardou, com a data.
- Quando algo acontece (uma pre-release nova, uma build que vira estável, o seu jogo atualizando), o cartão diz isso numa linha com quantos passos já estão feitos, e **Abrir em Novidades** leva aos passos guiados: veja [Novidades](help:whats-new).

O cartão **Estável e pre-release** avisa quando sai uma pre-release e abre a janela onde você mantém as duas builds: veja [Trocar de build](help:play-builds).

## Abrir em outro lugar

Configurações > O app > [O que deve abrir quando o Studio inicia?](ui:settings.app.start) pode abrir a tela de um perfil em vez do Hub. Veja [Configurações do App](help:settings).
