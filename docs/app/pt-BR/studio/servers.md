---
id: servers
version: 3
aliases: 
---
# Servidores

A tela Servidores tem três abas no topo: **Servidores públicos** e **Meus servidores**, para achar um servidor multijogador e entrar nele, e **Hospedar um servidor**, para rodar o seu próprio servidor dedicado neste PC.

![Servidores na aba Servidores públicos, com o botão Buscar servidores, os filtros e a lista](img:servers)
*Servidores: as três abas e, em Servidores públicos, os filtros que reduzem o que a Steam lista.*

## Entrar num servidor: achando um

Em **Servidores públicos**, clique em **Procurar servidores**. O Studio pede à Steam todos os servidores de Project Zomboid, do jeito que o navegador de servidores do próprio jogo faz, pelo cliente da Steam aberto neste PC (não precisa de chave; a Steam mostra você no Project Zomboid enquanto pergunta). Os servidores aparecem conforme respondem; todos levam mais ou menos um minuto e meio. **Parar** termina a busca, **Procurar de novo** recomeça.

Filtre a lista com a caixa (**Nome ou mapa**) e os filtros: **Só a minha build**, **Com jogadores**, **Não lotado**, **Sem senha**, **Com mods e vanilla** / **Com mods** / **Vanilla**, e ordene por **Mais jogadores**, **Menor ping** ou **Nome**. Clique com o botão direito num servidor para ver um menu: **Ver o que ele diz**, **Entrar**, **Marcar com estrela**, **Copiar o endereço**, criar um perfil com os mods dele e, para um servidor em **Meus servidores**, **Esquecer este servidor**.

**Meus servidores** guarda os servidores que você marca com estrela (**Com estrela**) e aqueles em que você entrou por aqui (**Entrei por aqui**). Para adicionar um servidor privado ou de um amigo, digite o endereço dele em **Adicionar um servidor pelo endereço** (`ip:port`; porta 16261 se ficar de fora), um nome opcional e a senha, e clique em **Adicionar**. A senha fica guardada no repositório de credenciais do Windows, nunca num arquivo.

## Entrar num servidor: entrando

1. Clique num servidor. O painel da direita mostra a build dele, se ele é aberto ou só para a whitelist, o último wipe e os mods. Cada mod aparece colorido: **Instalado e ativado**, **Instalado** ou **O jogo baixa**.
2. Se o servidor roda outra build que não a sua, um aviso aparece: o jogo não deixa você entrar até as duas baterem (ramo beta da Steam).
3. Digite a senha do servidor, se ele tiver uma, e marque **Lembrar a senha do servidor** para guardá-la. Uma senha guardada aparece como uma linha verde (**Senha do servidor guardada no Windows**) no lugar do campo: o Studio a preenche quando você entra. **Mudar** abre o campo para uma nova e **Esquecer** a apaga. A senha da sua conta vai na janela de conexão do jogo.
4. Feche o jogo se ele estiver aberto, e clique em **Entrar**.

## O que acontece quando você entra

O Studio Link preenche o usuário. Para guardar a senha da conta nos Favoritos do jogo, marque Lembrar senha e conecte. Desmarque e reconecte para esquecê-la. A senha do servidor fica separada no Studio. Remover o servidor no Studio mantém o favorito.

## Criando um perfil para um servidor

Um servidor só anuncia os primeiros mods dele (a Steam corta a lista). Depois que você entra nele uma vez por aqui, o Studio conhece a lista completa, e o botão vira **Criar um perfil com estes N mods**. Antes disso, **Criar um perfil com os N mods que ele anuncia** usa a lista parcial. O perfil se chama "Server: (name)" e mantém a ordem do servidor. Os mods que não estão instalados agora são apontados antes de o perfil ser criado.

Para jogar com ele, ative-o em Perfis antes de entrar. Cada vez que você entra por aqui, assim que o jogo carregou os mods do servidor, eles vão para o perfil que estava ativo quando você entrou: ativados, na ordem do servidor, com os que o jogo fez você baixar. Os outros mods dele ficam nele, desativados, menos os que rodam só do seu lado (o ZombieBuddy e os mods Java só de cliente dele, como o Viewpoint): eles ficam como você os tinha. O painel do servidor diz qual é esse perfil.

## Bom saber

- Entrar num servidor inicia o jogo: feche-o antes.
- Para entrar no seu próprio servidor a partir deste PC, use o endereço de LAN dele (por exemplo `192.168.0.10:16261`): um cliente Steam não consegue entrar em `127.0.0.1` nem no IP público deste PC. Um servidor iniciado com **NoSteam (LAN)** precisa de um jogo iniciado com `-nosteam` (aí `127.0.0.1` funciona), e um jogo iniciado com `-debug` só pode entrar como admin.

## Veja também

- [Hospedando um servidor](help:servers-host): a aba **Hospedar um servidor**, o iniciador e as configurações do servidor.
- [Reinícios e jogadores](help:servers-restarts): reinícios programados, expulsar e banir.
- [Mods e sincronização](help:servers-mods-sync): faça o `.ini` do servidor bater com os seus mods.
- [Discord e o bot do servidor](help:servers-discord): as novidades e o chat do servidor num canal.
- [Teste multijogador neste PC](help:servers-test): teste os seus mods num servidor seu.
- [Perfis e a lista própria de um save](help:save-mod-list): qual lista o jogo lê.
