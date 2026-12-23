---
id: health-mods
version: 1
aliases: verificação de mods, corrigir problemas, botões de correção, auditoria, aba de conflitos, aba de segurança, tempo por mod, profiler
---
# Verificando os seus mods

A parte **Mods** do Diagnóstico verifica os seus mods ativos do jeito que o jogo os lê, e lista cada problema que encontra com um botão para consertá-lo. Ela olha o que a build do seu jogo consegue carregar, requisitos faltando ou desativados, a ordem de carregamento, mods incompatíveis, arquivos que dois mods alteram e mods que encheram o console da última vez que você jogou. [Mostre-me](show:module.HEALTH)

## No topo

- A **Build do jogo** e quantos mods estão ativos.
- **Notas do Studio** (por exemplo **Notas do Studio: 22 mods**): as regras de ordem de carregamento, os pares incompatíveis e os problemas conhecidos que o app traz dentro dele. Quando você marcou avisos com **Não acontece mais**, um botão ao lado diz quantos e mostra todos de novo.
- [Verificar de novo](ui:health.recheck) roda a checagem de novo. Ela também roda sozinha quando a sua lista muda.

Se não houver nada errado, você vê **Nenhum problema encontrado nos seus N mods ativos.**

## As cinco abas

As três primeiras dizem quantas linhas pedem alguma coisa:

- [O que fazer agora](ui:health.tab.problems): o que quebra ou vai quebrar o jogo (requisitos faltando ou desativados, ordem de carregamento, mods que a sua build não carrega, pares incompatíveis). [Corrigir N problema(s) automaticamente](ui:health.fixAll) fica aqui. Recolhido embaixo: o que o Studio já corrigiu e o que é só bom saber.
- [Conflitos](ui:health.tab.conflicts): dois mods trazendo o mesmo arquivo, item, receita ou texto; o jogo usa um, e qual é decisão sua. **Mesclar N arquivos automaticamente** fica aqui.
- [Segurança](ui:health.tab.security): o que um mod poderia fazer além de modificar o jogo (abaixo).
- [Auditoria](ui:health.tab.audit): a sua lista mod a mod, cada um com um veredito: **Quebrado**, **Escolher**, **Desnecessário**, **Conferir** ou **Manter**. Clique num mod para ver por quê, e em **Ir** para ir até o aviso.
- [Tempo por mod](ui:health.tab.modtime): quais mods deixam o jogo lento enquanto você joga (abaixo).

## Uma linha

Cada linha mostra o mod, o que está errado, um código curto (como `missing_dependency`; [o que cada código quer dizer](help:health-problems)) e os botões de correção à direita. **Copiar para um assistente** copia a linha com uma pergunta, para colar em qualquer assistente de chat; nada é enviado pelo Studio. Uma etiqueta de problema na Lista de Mods abre a aba que o tem.

## O que fazer com cada linha

Cada linha diz uma de quatro coisas, igual à Lista de Mods:

- **Você precisa agir**: o jogo quebra ou não carrega o mod até você fazer algo. Comece por aqui.
- **Vale fazer**: funciona, mas vale consertar (ordem errada, uma atualização ainda não baixada, um mod enchendo o console). O botão diz o que ele muda.
- **Bom saber**: nada a fazer, só para você saber (dois mods definem a mesma coisa, mods atualizados desde a última vez que você jogou).
- **Já corrigido pelo Studio**: deixe como está, é assim que funciona (uma cópia corrigida, um arquivo no seu pacote). Cada um pode ser desfeito se você precisar.

Cada seção pode ser recolhida clicando no título.

## Os botões de correção

- **Ativar X** ou **Desativar X**: ativa ou desativa um mod. Desativar pergunta antes; o mod continua instalado.
- **Mover X antes de Y**: muda a ordem de carregamento. Numa linha de "decisão sua" (dois mods definem a mesma coisa), ele diz **Usar a versão de Y**.
- **Tirar X da lista**: tira uma entrada da lista.
- **Procurar "X" na Oficina** e **Abrir página da Oficina**: abrem a Oficina Steam no seu navegador.
- **Criar cópia corrigida**: faz uma cópia adaptada de um mod da Oficina em `Zomboid/mods` para a sua build. O resultado mostra o que mudou e o que ainda pode quebrar. Inicie o jogo pelo Studio para ele usar a cópia. **Voltar ao original** remove a cópia.
- **Guardar a versão que você tem**: salva o mod como ele está hoje, antes que chegue uma atualização da Oficina. Você pode colocá-lo de volta pela Lista de Mods (botão direito, Versões guardadas).
- **Mesclar automaticamente** e **Abrir no Mesclador**: resolvem um conflito de arquivo ou de definição no seu pacote de patch, que carrega por último.
- **Tirar do pacote**: tira um arquivo do seu pacote de patch, depois de perguntar; o jogo volta a ler o próprio arquivo do mod na próxima vez que iniciar.
- **Ligar o patch X do shim**: liga um patch do shim da Build 42 de que um problema conhecido precisa.

Uma linha verde confirma cada mudança, com **Salvo na sua lista de mods.**

## Consertando vários de uma vez

- **Corrigir N problema(s) automaticamente** ativa os requisitos que faltam e move mods para mais cedo onde for preciso. Ele nunca desativa nada e pula as linhas de "decisão sua". Ele pergunta antes, e a Lista de Mods pode desfazer.
- **Mesclar N arquivos automaticamente** mescla no seu pacote de patch cada arquivo em conflito que não tem mudanças sobrepostas. Os arquivos em que os dois mods mudam as mesmas linhas ficam listados para você decidir no Mesclador.

## Segurança

A aba **Segurança** lista o que um mod poderia fazer além de modificar o jogo, lido dos arquivos dele: arquivos de programa ou scripts que ele traz, Java que pode rodar programas ou acessar a internet, e Lua que chama o que os próprios scripts do jogo nunca chamam. Nada disso é um veredito: muitos mods fazem essas coisas por bons motivos. A maioria das linhas é Info; um Aviso marca um padrão que nenhum mod tem bons motivos para usar. A linha de um mod da Oficina tem **Abrir página da Oficina**.

## Tempo por mod

Em **Mods** > **Tempo por mod**: quais mods deixam o jogo lento enquanto você joga. **Medir** coloca um pequeno mod do Studio (PZ Mod Studio Profiler) em primeiro na sua lista de mods e no save que você jogou por último; inicie o jogo (reinicie se ele estava aberto) e jogue alguns minutos como sempre. Cada handler de evento de cada mod é cronometrado pelo jogo e somado por mod: a parte do tempo real que ele levou, milissegundos por segundo e a chamada mais longa dele (uma longa é um travamento que você vê). Abra uma linha para ver os handlers que mais custam, com arquivo e linha. **Parar de medir** tira o profiler da lista e do save de novo; os últimos números ficam.

As janelas, barras e ações cronometradas de um mod também contam (como Class:render, Class:update); cada função conta só o próprio tempo. O profiler adiciona um pouco de tempo próprio a cada handler, então pare-o quando terminar.

## Veja também

- [Diagnóstico](help:health): a visão geral, o Doutor e a build que ele verifica.
- [O que cada problema quer dizer](help:health-problems): os códigos das linhas.
- [Lista de Mods](help:mod-list): as mesmas linhas como etiquetas, e o que fazer com cada uma.
- [Mesclador](help:merger): resolva um conflito de arquivo no seu pacote de patch.
