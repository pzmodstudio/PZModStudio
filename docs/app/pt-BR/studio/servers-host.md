---
id: servers-host
version: 1
aliases: hospedar, servidor dedicado, iniciar servidor, programa do servidor, steamcmd, ini, configurações do servidor, opções de sandbox, senha de admin, zombiebuddy
---
# Hospedando um servidor

Em **Hospedar um servidor** você roda o seu próprio servidor dedicado neste PC. Uma barra no topo diz se o seu servidor está ligado, com **Ver como está rodando** (abre Diagnóstico > Servidor: memória, CPU, se ele já iniciou e o que o log dele diz), **Compartilhar convite** e o botão que lê os arquivos do servidor de novo. [Mostre-me](show:module.SERVERS)

## A lista de servidores

À esquerda, **Configurações de servidor (.ini)** lista as configurações de servidor em `Zomboid/Server`, com a contagem de mods e de itens da Oficina e **Rodando** para a que está ligada. Digite um nome e clique em **Criar** para fazer uma nova, ou **⚡ Criar configuração padrão (servertest.ini)** quando não houver nenhuma. A lixeira apaga uma configuração do disco (você é consultado antes). Escolha uma para ver as abas dela. A faixa do topo mostra **ONLINE** ou **OFFLINE**, **Compartilhar convite** (copia um texto de convite com o nome, a porta, o máximo de jogadores, a senha e a contagem de mods; você preenche o seu IP público e libera a porta) e um botão para recarregar os arquivos do servidor.

## Hospedar e iniciar

- **Memória (-Xmx)**: 4, 8, 12 ou 16 GB para o servidor.
- **Senha de admin**: define a senha da conta `admin` quando o servidor inicia. O Studio a guarda no Gerenciador de Credenciais do Windows (nunca num arquivo), para que um assistente conectado ao Studio possa iniciar este servidor de novo sem receber a senha.
- **Autenticação e rede**: **Steam ativada** ou **NoSteam (LAN)**.
- **Iniciar servidor dedicado (nome)** o inicia numa janela de console própria. Enquanto ele roda, **Parar servidor dedicado** para o servidor que o Studio iniciou (nunca outros programas Java), e **Reiniciar** o para e o inicia de novo na hora (para avisar os jogadores antes, use a aba **Reinícios**).

## O programa do servidor

Um servidor roda a partir dos próprios arquivos do jogo, a não ser que você escolha outra coisa. A caixa **Programa do servidor** oferece, em vez disso, o **Project Zomboid Dedicated Server** oficial: um programa separado que a Steam dá de graça (app 380870), que pode estar num ramo diferente do seu jogo e é atualizado à parte.

## Instalando o programa do servidor

1. Escolha uma **Pasta do servidor dedicado**: uma pasta vazia ou nova num disco com espaço (não a pasta do jogo, não `Zomboid`). Um servidor dedicado que já esteja neste PC (da Biblioteca > Ferramentas da Steam, ou de um SteamCMD anterior) é encontrado e oferecido.
2. Escolha o **Ramo**: **Estável (public)** ou **Instável (beta)**. Ele precisa bater com o jogo de quem entra; a caixa diz em qual ramo o seu jogo está e começa nesse. Um ramo que a Steam guarda atrás de uma senha não pode ser instalado: a caixa avisa.
3. Clique em **Instalar**. O Studio usa o SteamCMD, a Steam de linha de comando da Valve. Se ele não estiver neste PC, o Studio pergunta antes, depois o baixa do próprio endereço da Valve (uns 3 MB), confere se a Valve o assinou e deixa ele se atualizar sozinho. Então o SteamCMD baixa o servidor da Steam (vários GB): a caixa mostra cada passo com a porcentagem e os gigabytes (uns 7 GB para a 42.22), e o tamanho da pasta quando termina. **Parar** interrompe; clicar em Instalar de novo continua de onde parou.
4. Depois de instalado, escolha **O servidor dedicado**. Os servidores passam a iniciar daquela pasta, com a mesma pasta Zomboid (as suas configurações de servidor, os saves e `Zomboid/mods`). **Os arquivos do jogo** volta para o jeito de sempre. Mude isso com o servidor parado.

## Atualizando

**Atualizar** roda o SteamCMD de novo naquela pasta e ramo (trocando de ramo quando você o mudou). Numa instalação completa, ele só baixa o que mudou e termina em segundos ("Already up to date" quando nada mudou); depois de uma instalação interrompida, ou de uma verificação dos arquivos que foi parada, ele verifica todos os arquivos, o que leva muitos minutos. A caixa também diz a versão do jogo com que o servidor inicia e se é a do seu jogo: um jogo só entra num servidor da mesma versão.

## Mods Java (ZombieBuddy)

Mods Java com o ZombieBuddy precisam do `zbNative.dll` e do `ZombieBuddy.jar` do ZombieBuddy nessa pasta também: copie-os da pasta do jogo (o botão **Copiar os arquivos do ZombieBuddy para o servidor dedicado** em **Mods e sincronização** faz isso) (o ZombieBuddy os coloca lá quando o jogo inicia com ele). Até eles estarem lá, o servidor inicia sem o agente dele e **Mods e sincronização** avisa.

Os mods da Build 42 com código Java precisam do ZombieBuddy, e o ZombieBuddy precisa do agente dele na linha de comando do servidor. Quando o `Mods=` do servidor tem o ZombieBuddy (escrito `\ZombieBuddy` também), o Studio o inicia com `-agentlib:zbNative=policy=deny-new`, e uma nota nesta aba avisa. *deny-new* quer dizer que o servidor só carrega os jars que este PC já aprovou na janela do ZombieBuddy (eles ficam guardados em `.zombie_buddy/mod_approvals.json` na sua pasta de usuário) e recusa o resto sem perguntar: um servidor não tem janela, e a pergunta o travaria para sempre. **Mods e sincronização** diz quais jars ainda não foram aprovados.

## .ini rápido

Edite as configurações principais e clique em **Salvar configurações no .ini**: **Nome público do servidor**, **Senha do servidor (para entrar)** (em branco para um servidor aberto), **Senha de admin (-adminpassword)**, **Máximo de jogadores**, **Porta padrão**, **Descrição pública**, **Combate PVP** e **Pausar quando vazio**.

## Todas as opções

Todas as opções de servidor e de Sandbox, como o jogo as mostra: por página, com a ajuda, o padrão e as opções de Sandbox dos seus mods. **Servidor** e **Sandbox** trocam de lista, a busca acha uma opção pelo nome ou pela ajuda, e **Só as que não estão no padrão** mostra o que você mudou. A seta de uma opção a coloca de volta no padrão. **Salvar** grava só o que você mudou, com backup dos dois arquivos antes (em `PZModStudio_Backups/server_settings`), e recusa enquanto aquele servidor roda. O Studio Link anota a lista de opções na primeira vez que você abre o jogo até o menu principal (e de novo quando a build, o idioma ou os seus mods mudam).

## Bom saber

- Iniciar um servidor precisa da pasta do jogo definida em **Configurações do App**.
- Assistentes conectados ao Studio (MCP) podem fazer o mesmo: `server_start`, `server_status`, `server_stop`, `server_join`, `server_schedule`, `server_restart` e `dedicated_server`.

## Veja também

- [Servidores](help:servers): achar um servidor, entrar nele e criar um perfil para ele.
- [Reinícios e jogadores](help:servers-restarts): reinícios programados, expulsar e banir.
- [Mods e sincronização](help:servers-mods-sync): grave a sua lista de mods no `.ini` do servidor.
- [Discord e o bot do servidor](help:servers-discord): poste as novidades do servidor num canal.
- [Permissões de Java · ZombieBuddy](help:java-permissions)
