---
id: mod-list
version: 2
aliases: 
---
# Lista de Mods

Os seus mods instalados: quais estão ativados e a ordem em que o jogo os carrega. Cada mudança feita aqui é salva na hora no perfil ativo e em `Zomboid/mods/default.txt`, a lista que o jogo lê.

![A lista de mods em ordem de carga, com as caixas, as etiquetas e o painel de detalhes](img:mod-list)
*A lista em ordem de carga: a caixa liga ou desliga um mod, as etiquetas dizem o que ele é e o painel da direita abre os detalhes.*

## O que você vê

- O cabeçalho conta itens da Oficina, mods, mods **ativos**, e mods de mapa, biblioteca e script. Contadores vermelhos e âmbar (**Dependências faltando**, **Dependências desativadas**, **Incompatibilidade**, **Ordem da lista**) aparecem quando há um problema; clique em um para pular entre esses mods.
- A barra de ferramentas guarda só o que você sempre usa: [busca](ui:modlist.search), [Todos / Ativos / Desativados](ui:modlist.filters), a ordenação, [Ordenar automático](ui:modlist.autosort), [desfazer](ui:modlist.undo) / [refazer](ui:modlist.redo) e os botões [Ativar todos](ui:modlist.enableAll) / [Desativar todos](ui:modlist.disableAll). O resto fica em [Mais filtros](ui:modlist.more). O Simples tem a sua própria barra curta.
- A lista. A barra verde no topo ([CARREGA PRIMEIRO](ui:modlist.loadsFirst)) é onde ficam as bibliotecas; a barra âmbar embaixo ([CARREGA POR ÚLTIMO](ui:modlist.loadsLast)) é onde um mod vence qualquer arquivo que dois mods compartilhem.
- À direita, o [painel do mod que você escolheu](ui:modlist.panel) (vazio até você clicar em um). Mais abaixo, em **O painel da direita**.

## O painel da direita

No topo, sempre à vista: a imagem do mod (clique para ver no tamanho real), se ele é um mod de mapa, biblioteca ou script, de onde ele vem (Steam, cópia corrigida, local...), o nome, ID, autor e versão, e os botões **Apoie o autor** com os links que o autor colocou no changelog ou na Oficina (Ko-fi, Patreon...), abertos no seu navegador. Abaixo, um botão que o ativa ou desativa e diz onde ele carrega, e **Ver em Explorar Mods**.

Depois, três abas (a que você escolher fica quando você troca de mod):

- **Studio**: o que o app sabe sobre este mod na sua lista.
  - **Notas**: a sua nota inteira (**Editar nota**, ou **Adicionar uma nota**), os seus grupos e os perfis em que ele está, com o ativo destacado.
  - **O que fazer**: cada aviso da checagem com tudo o que ele diz, se você precisa agir, se vale a pena ou se é só bom saber, e o botão de correção. Sem nada a fazer, ele avisa em verde.
  - **Última sessão**: os erros ou avisos que o jogo registrou (com a última linha), quanto tempo levou para carregar e a parte dele no tempo do jogo.
  - **Dependências**: do que ele precisa e quais mods precisam dele; clique em um para ir até a linha dele.
  - **Detalhes dos metadados do mod** (o que o `mod.info` dele diz, com **O mais recente no changelog**) e **Classes que o Java dele altera**, recolhidos no fim.
  - **O que fazer** e **Última sessão** se recolhem com um clique no título e ficam como você os deixou.
- **Página da Oficina**: a página do mod sem sair do app: imagens e vídeos, inscritos, favoritos, tamanho, datas, autor, categorias, os itens que ele requer (verde quando você tem: clique para ir até a linha dele; âmbar quando não tem: abre em Explorar Mods) e a descrição inteira com **Traduzir**. Um mod que não está na Oficina mostra aqui a própria descrição.
- **Comentários**: os comentários da página dele na Oficina, dos mais novos para os mais antigos, com **Carregar mais**. Quando o perfil do autor é privado, a Steam não os mostra e o painel avisa.

## A coluna #

O número em cada linha é o lugar do mod entre os mods **ativados**: a ordem de carregamento que o jogo lê, e o mesmo número que o jogo mostra. Um mod desativado mostra **—** e fica cinza, porque não tem lugar na ordem de carregamento. Os mods desativados mantêm o lugar na lista, então ativar um geralmente o coloca de volta onde estava.

## Ativando e desativando mods

- Clique no quadradinho de uma linha, ou clique com o botão direito e escolha **Ativar** / **Desativar**.
- Quando um mod precisa de outros mods, uma janela lista o que é ativado junto com ele (e o que é desativado junto). Escolha **Ativar todos os N**, ou **Só ...** para aquele mod sozinho.
- **Ativar todos** e **Desativar todos** só agem nas linhas que aparecem agora (depois da busca e dos filtros), e perguntam antes.
- [Desfazer](ui:modlist.undo) / [Refazer](ui:modlist.redo) (as setas ao lado deles, ou Ctrl+Z / Ctrl+Y) andam para trás e para a frente nas mudanças feitas aqui: movimentos, arrastos, ativações, ordenações. Cada perfil tem os seus, mesmo depois de fechar o app.
- Ctrl+clique escolhe vários mods, Shift+clique escolhe um intervalo, Esc os solta. Clique com o botão direito nos escolhidos: ative ou desative, tire do perfil ou cancele a inscrição nos itens da Oficina deles.
- Um pacote rascunho aberto do Mesclador de Mods não pode ser ativado até ser empacotado.

## Mudando a ordem de carregamento

- Arraste uma linha pelo número e solte acima ou abaixo de outra linha. As linhas escondidas no meio são respeitadas.
- Os botões de seta à direita: mover para o topo, subir um, descer um, mover para o fim. Subir e descer trocam com o mod seguinte da lista completa, que pode ser um mod desativado.
- **Pos. #**: digite um número e clique em **Ir** ou aperte Enter. O mod vai para aquele lugar entre os mods ativados.
- [Ordenar dependências](ui:modlist.autosort): coloca cada mod depois do que ele requer e dos mods `loadModAfter` dele, antes dos mods `loadModBefore` dele, e depois dos mods que as suas próprias regras dizem. Todo o resto mantém a sua ordem; os pacotes do PZ Mod Studio vão por último. Uma janela diz quantos mods foram movidos, com **Desfazer**.

## Bom saber

- **Atualizar** procura nas pastas de mods de novo depois que você se inscreve ou cancela uma inscrição.
- O mod PZ Mod Studio Link fica ativado em todos os perfis e escondido da lista enquanto um perfil está ativo.
- Com o jogo rodando, as mudanças feitas aqui chegam a ele no menu principal (pelo mod Studio Link), ou com **Sincronizar com o PZ Mod Studio** na tela de Mods dele.

## Veja também

- [Encontrando mods e lendo as tags](help:mod-list-find): busca, filtros, ordenação e as tags de cada linha.
- [Grupos, notas e o menu do botão direito](help:mod-list-organize): organize a lista do seu jeito.
- [Versões anteriores, listas anteriores e predefinições](help:mod-list-versions): voltar atrás depois de uma atualização ou mudança.
- [Ordem de carga](help:load-order): como o jogo lê a lista.
