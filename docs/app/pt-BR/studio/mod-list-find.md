---
id: mod-list-find
version: 1
aliases: busca, procurar, filtro, filtros, ordenar, tags, tags das linhas, mais filtros, chave inglesa
---
# Encontrando mods e lendo as tags

Como reduzir uma lista longa aos mods que você quer, e o que as tags pequenas de cada linha estão dizendo. [Mostre-me](show:module.MOD_LIST)

## A busca e a fileira de filtros

- A caixa de busca procura no nome, no ID do mod, no ID da Oficina e nas suas notas.
- [Mais filtros](ui:modlist.more) abre uma segunda fileira com os controles menos usados: as outras abas de filtro, os grupos, a origem, a tag, **Mods do perfil** / **Todos os instalados**, as listas salvas, as listas anteriores e atualizar. Ela lembra se você a deixou aberta e conta os filtros ativos dentro dela. Um filtro ativo ali também aparece como uma etiqueta, com × para limpá-lo, enquanto a fileira está fechada.
- [Escolher quais controles mostrar](ui:modlist.controls) (o botão de lista de seleção): os controles marcados ficam na barra de ferramentas, os outros vão para **Mais filtros**. Nada é removido; **Voltar ao padrão** os deixa como vieram.
- **limpar filtros** mostra todos os mods de novo.

## Os filtros e a ordenação

- Os botões de filtro: **Todos**, **Ativados**, **Desativados**, **Favoritos**, **Atualizados**, **Problemas**, **Mapas**, **Bibliotecas**, **Não carregam**. Cada um mostra a contagem.
- **Ordenar: ordem de carregamento**, **Ordenar: nome**, **Ordenar: instalados mais recentes** ou **Ordenar: instalados mais antigos** (por quando cada mod foi instalado: quando a pasta dele foi criada; para um da Oficina, o primeiro download, que as atualizações não mudam; cada linha mostra a data e os mods não instalados vão por último).
- Arrastar também funciona com a lista ordenada por nome: o mod vai para o lugar daquele em que você o solta.

## Grupo, origem e tag

- O menu **Grupos** e um dos seus grupos, a origem (**Oficina Steam**, **Seus envios para a Oficina**, **Instalados à mão**, **Cópias corrigidas**...), uma tag (erros ou avisos na última sessão, lento para carregar, pesado para o jogo, um problema do Diagnóstico) e **Mods do perfil** / **Todos os instalados**.
- A tela de Mods do jogo (mod Studio Link) tem os mesmos filtros na mesma ordem. Atualizados, Bibliotecas, o grupo, a origem e a tag precisam do PZ Mod Studio; sem ele, o jogo avisa onde eles estariam.

## Tags das linhas

Uma linha só mostra o que pede alguma coisa, para a lista continuar legível:

- Os avisos do Diagnóstico em que você precisa agir ou que valem a pena (como **Precisa de um mod desativado** ou **Carrega cedo demais**), com o botão de chave inglesa ao lado que aplica a correção. Clique na tag para ir até o mod relacionado ou ao Diagnóstico.
- Os que são só bom saber se juntam numa tag pequena com um **i** e quantos são; o painel da direita mostra todos.

## O que mais uma linha pode mostrar

- Erros ou avisos que o jogo registrou para o mod da última vez, um carregamento que levou mais de 1 segundo, e a parte dele no tempo do jogo a partir de 5 % (medida em Diagnóstico > Mods > Tempo por mod).
- De onde ele vem, só quando não é da Steam (**Local**, **Cópia compat.**...).
- Com **Todos os instalados**, um ícone de perfis com um número: **✓** quando ele está no perfil ativo (e **+N** quando está em outros também), ou em quantos perfis ele está. Passe o mouse para ver os nomes.

Os tempos de carregamento menores, a origem Steam e todo o resto ficam no painel da direita.

## Veja também

- [Lista de Mods](help:mod-list): a lista, o painel da direita e a ordem de carregamento.
- [Grupos, notas e o menu do botão direito](help:mod-list-organize): organize a lista do seu jeito.
- [Diagnóstico](help:health): de onde vêm as tags de aviso.
