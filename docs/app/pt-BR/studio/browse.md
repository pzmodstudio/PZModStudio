---
id: browse
version: 1
aliases: 
---
# Explorar Mods

Explorar Mods é onde você encontra e pega mods novos: busca na Oficina Steam e no Nexus Mods, olha o que você já tem, mantém as suas próprias listas e instala mods que você mesmo baixou.

![Explorar mods na aba Steam Workshop, com a barra de busca, os filtros e os cartões de mods](img:browse)
*Explorar mods: no topo as abas de cada fonte e depois a busca, os filtros por categoria e os cartões de mods.*

## O que você vê

- Quatro [abas no topo](ui:browse.tabs): **Oficina Steam**, **Nexus Mods**, **Meus mods** (com quantos você tem) e **Minhas listas**. Cada aba mantém a página e os filtros quando você troca para outra.
- À direita, os [botões de instalação](ui:browse.install): **Instalar .zip / .7z**, **Pasta** e **De um link**.
- Cada mod é um cartão com a imagem, etiquetas de build (como **B42**, ou **build ?** quando a página não diz), se está **Instalado**, e etiquetas como **Atualização pendente** ou **Novo desde a última partida**. Deixe o ponteiro sobre um cartão para ver mais; clique para abrir a visão detalhada; clique com o botão direito para ver um menu (inscrever-se, a página dele, copiar o link ou o ID, favoritos, listas e perfis).

## Oficina Steam

- Digite na caixa de busca e clique em **Buscar**. Você também pode colar um ou mais links da Oficina, IDs ou o link de uma coleção: o Studio mostra exatamente esses itens e quantos você ainda não tem.
- **Ordenar**: **Mais populares**, **Mais bem avaliados de todos os tempos**, **Mais recentes** ou **Atualizados por último**. Com Mais populares você também escolhe o período (**Hoje**, **Uma semana**, **Três meses**, **Um ano**). Uma busca por texto é sempre ordenada por relevância.
- **Build do jogo**: **Build 42**, **Build 41** ou **Qualquer build**.
- **Mods** ou **Coleções**: o que listar. Com Mods você também pode escolher uma categoria; o filtro de build é só para Mods.
- **Web** abre a Oficina no seu navegador.
- **Traduzir títulos e resumos** mostra os títulos e resumos dos resultados no idioma do app. Nada é enviado ao serviço de tradução até você clicar.

Se a Steam recusar a busca, uma caixa explica por quê. Quando a Steam está só ocupada, clique em **Tentar de novo**. Senão, você pode colar uma chave pessoal da Steam Web API e clicar em **Verificar e salvar**; ela fica guardada no Gerenciador de Credenciais do Windows, só neste PC, e **Remover** a apaga. Colar links funciona sem chave.

**Buscar pela Steam** busca pela Steam em vez da página da Oficina: os mesmos resultados com os números exatos da Steam (inscritos, favoritos, tamanho), 50 por página. Enquanto busca, a Steam mostra você jogando Project Zomboid por um momento. Com o jogo aberto, ou para coleções, a página é usada como sempre.

## Nexus Mods

Busque por palavras do nome do mod, ordene (**Atualizados há pouco**, **Mais baixados**, **Mais endossados**, **Mais novos**) e escolha uma categoria. Mods adultos ficam escondidos a não ser que você marque **Conteúdo adulto**.

Os downloads do Nexus acontecem no site do Nexus. Na visão detalhada de um mod do Nexus, **Baixar no Nexus** abre a aba Files dele no seu navegador. Quando o download terminar, clique em **Instalar .zip / .7z** e escolha o arquivo; o Studio o marca como mod do Nexus.

## Meus mods

Tudo o que você tem instalado: inscrições na Oficina, mods do Nexus e mods locais. Filtre por nome ou ID, escolha uma **Origem**, ordene por **Atualizados há pouco** ou **Nome**, escolha uma categoria e use as etiquetas **Novo desde a última partida** e **Atualização esperando na Steam** para ver só esses. Cada cartão diz quais perfis têm o mod (o ativo primeiro, em verde; **+N** quando há mais, com os nomes ao passar o mouse) ou **Sem perfil**, e o filtro **Todos os perfis** mostra só os mods de um perfil ou os que nenhum perfil tem. Clique com o botão direito num mod da Oficina para **Cancelar inscrição**. Enquanto a Steam envia as imagens e os detalhes dos seus itens (alguns segundos), a aba avisa em vez de mostrar cartões vazios.

## A visão detalhada

Clicar num cartão abre uma visão grande. No topo, o título, o autor, a estrela de **Favoritos** e **Apoie o autor** com os links que o autor deu para isso, quando houver. Abaixo, duas abas: **Página** (imagens, vídeos e a descrição) e **Comentários** (o que as pessoas dizem na página dele na Oficina, dos mais novos para os mais antigos, com **Carregar mais**). À direita, os botões, as informações e os requisitos. **Voltar** volta para a anterior, e Esc ou o X fecha.

- **Mostrar na Lista de Mods**: num mod que você tem instalado, abre a Lista de Mods com aquele mod selecionado (para ativar ou desativar, mover, ou ver a sua nota e o que o Diagnóstico encontrou).

- **Inscrever-se** / **Cancelar inscrição**: feito pelo cliente da Steam, então a Steam precisa estar aberta. A Steam baixa os arquivos; o mod aparece na sua Lista de Mods quando termina. Sem a Steam não há botão Inscrever-se, e **Abrir página da Oficina** vira **Abrir a página para se inscrever**.
- **Itens necessários**: o que o mod precisa da Oficina, marcado como **Instalado** ou **Faltando**. Clique em um para abri-lo.
- **O índice do Studio**: o que o Studio sabe sobre o mod: as builds em que ele roda, os mods com que ele não combina, problemas conhecidos e se o Studio os corrige, e uma versão mais nova para a sua build, se houver.
- A estrela no cabeçalho o adiciona aos seus **Favoritos**.
- **Traduzir para ...** coloca a descrição no idioma do app; **Mostrar original** volta para ela. O texto só vai para um serviço de tradução quando você clica.
- Um vídeo entre as imagens toca na própria visão. Se o autor não permite isso, **Assistir no YouTube (navegador)** o abre.

Para uma coleção você ganha **Inscrever-se nos N que faltam** (ou **Cancelar inscrição em todos** quando você já tem todos), **Criar um perfil com isto** (um perfil com os mods da coleção que você tem instalados) e a lista do que está faltando.

## Inscrevendo-se no que um mod precisa

Quando você se inscreve e o mod requer outros itens da Oficina que você não tem, uma janela lista a cadeia inteira. Os que faltam vêm marcados. Escolha **Inscrever-se em todos os N** para pegar todos juntos, **Só X** para pegar só o que você pediu, ou **Cancelar**. Itens que não estão mais na Oficina aparecem marcados como tal.

## Minhas listas

As suas próprias listas de mods, guardadas neste PC. **Favoritos** está sempre lá.

- Digite um nome em **Nova lista…** e clique em **+** para criar uma.
- Adicione mods com a estrela numa visão detalhada, ou clique com o botão direito em qualquer mod e escolha **Favoritar**, **Adicionar a uma lista…** ou **Adicionar a um perfil…**.
- **Inscrever-se em todos os que faltam** inscreve você nos itens da Oficina da lista que você não tem.
- **Criar um perfil** cria um perfil com os mods instalados da lista ativados.
- O lápis renomeia a lista, a lixeira a apaga. Os mods continuam instalados.
- Clique com o botão direito num cartão e em **Tirar de** para tirá-lo só da lista.

## Instalando um mod baixado

- **Instalar .zip / .7z**: escolha um arquivo compactado. O Studio encontra o mod dentro dele e o coloca em `Zomboid/mods`.
- **Pasta**: para um `.rar` ou qualquer coisa já extraída.
- **De um link**: cole um link direto de `.zip` ou uma página do GitHub. O Studio mostra o que vai baixar e pergunta antes.

Se o mod já estiver instalado, você é consultado antes de substituí-lo; a cópia antiga é movida para `Zomboid/PZModStudio_Backups/mods`. Uma linha verde confirma a instalação. Depois ative o mod na Lista de Mods.

## Bom saber

- Inscrever-se e cancelar inscrição precisam do cliente da Steam aberto.
- Depois de cancelar a inscrição, a Steam apaga os arquivos mais tarde, então o mod pode continuar na sua Lista de Mods até a Steam reiniciar.
- Toda página da web abre no seu navegador.
