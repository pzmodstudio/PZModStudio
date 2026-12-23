---
id: health-problems
version: 1
aliases: códigos de problemas, missing_dependency, file_conflict, function_overridden, floods_console, regras da comunidade, problemas conhecidos
---
# O que cada problema quer dizer

Cada linha do Diagnóstico traz um código curto. Esta página diz o que cada um quer dizer, agrupados pelo assunto.

## Requisitos, ordem e versões

- `missing_mod` (Não instalado): um mod da sua lista não está no disco. Se um mod instalado tem quase o mesmo ID, ele oferece ativar esse no lugar.
- `not_for_build`, `outside_version_range`, `invalid_mod_info`: o jogo não carrega este mod na sua build, ou o `mod.info` dele está quebrado.
- `missing_dependency`: o mod requer outro que não está instalado.
- `dependency_not_enabled`: o mod necessário está instalado, mas desativado.
- `dependency_after`, `load_after_order`, `load_before_order`: dois mods estão na ordem errada.
- `dependency_unavailable`: um mod necessário não consegue carregar.
- `incompatible`: o mod diz que não funciona com outro mod que você tem ativado.
- `duplicate_entry`: o mesmo mod está na lista duas vezes.
- `two_mod_managers`: outro gerenciador de mods que desenha a tela de Mods do jogo está ativado junto com o Studio Link.
- `workshop_update_pending`: a Steam tem uma versão mais nova que ainda não foi baixada. Os servidores recusam jogadores com versões de mods diferentes.

## Arquivos que dois mods trazem

- `file_conflict`: dois mods trazem o mesmo arquivo e o jogo só usa o último.
- `file_conflict_on_purpose` (**Substitui um arquivo do seu mod base**): o mod cuja cópia o jogo usa requer o outro (um patch do seu mod base), então substitui esse arquivo de propósito. Não há nada a fazer nem a mesclar: uma mesclagem traria de volta o que o patch tirou.
- `file_conflict_on_purpose_stale` (**Mesclagem que não é mais necessária**): seu pacote ainda traz uma mesclagem de um arquivo que um patch substitui de propósito, e um mod mudou esse arquivo desde então, então o jogo lê uma cópia desatualizada. Tire o arquivo do pacote (**Tirar do pacote**): o jogo passa a usar a cópia do próprio patch.

As linhas sobre a mesma definição podem ser abertas com **Por arquivo** para ver o arquivo de cada mod. Clique numa definição ali para abri-la no Mesclador.

## Funções e definições que dois mods mudam

- `function_overridden` (**Corta outro mod**): um mod substitui uma função do jogo, ou de outro mod, depois que outro mod a alterou, então essa alteração nunca roda. Quando muitas funções de um mod são cortadas por outro (duas versões do mesmo mod ativadas ao mesmo tempo), é uma linha só. Com o Studio Link ativado, isso é verificado no jogo rodando: a linha diz **Visto no jogo rodando**, ou `function_seen_other` (**Outra versão no jogo**) aparece quando o jogo tem a versão de outro mod. Quando o mod que vence requer o mod que corta (um patch do seu mod base), ele faz isso de propósito: a linha diz que não há nada a fazer e não oferece mover, porque o jogo sempre carrega primeiro o que um mod requer.
- `tiledef_clash`: dois mods registram os tiles deles com o mesmo número de `tiledef` e folhas diferentes, então alguns tiles aparecem como os do outro mod ou somem. Deixe um ativado, ou peça a um autor para mudar o número. As linhas `file_conflict` também dizem se o log da última sessão (com esta mesma lista) confirma qual cópia o jogo usou.
- `script_definition_conflict` e `translation_conflict`: dois mods definem o mesmo item, receita ou nome de jeitos diferentes; vence o que carrega por último. Linhas terminadas em `_stale` querem dizer que você mesclou antes, mas um mod mudou desde então; `_settled` quer dizer que o seu pacote já resolve.

## Java, a pasta do jogo e o console

- `java_link_broken` (**Java mais antigo que esta build**): o Java do mod usa classes, métodos ou campos que o jogo instalado não tem mais (uma atualização os mudou). Esse código falha quando roda. Se o Monitor mostrar a falha, procure uma atualização do mod ou desative-o; se funciona, é porque o mod verifica antes.
- `game_folder_changed` (**A pasta do jogo mudou**): com o jogo rodando, arquivos da própria pasta dele mudaram, onde o jogo nunca grava. O app compara a pasta do jogo, a pasta Zomboid (sem saves nem logs) e a do ZombieBuddy quando o jogo abre e quando fecha, só com o app aberto.
- `floods_console` (aparece na Lista de Mods como **Enche o console**): na sua última sessão, este mod escreveu mais de 1.000 linhas de erros no console. Isso deixa o jogo lento e esconde os erros de outros mods. Veja-os na Central de Monitoramento, ou desative o mod.

## Regras e o que este PC aprendeu

- `user_rule_order`: uma das suas próprias regras de ordem de carregamento está quebrada.
- `community_rule_order`, `community_incompatible`, `community_known_issue`, `community_successor`: o que as regras e o índice de mods do Studio dizem sobre os seus mods. Um problema conhecido tem **Não acontece mais**: ele não aparece mais neste PC.
- `learned_issue`: um erro que um mod deu em 3 ou mais das suas sessões com a mesma versão (veja [o que este PC aprende](help:health-doctor)).

## O seu pacote de patch

- `package_built_for_other_list`: o seu pacote do Studio foi montado com uma lista de mods diferente da deste perfil.
- `package_file_stale`: o seu pacote leva uma cópia antiga de um arquivo de um mod, e o mod mudou esse arquivo desde então. O jogo lê a cópia antiga.
- `package_file_differs`, `package_file_orphan`: o seu pacote leva um arquivo que só um mod da lista traz, ou que nenhum mod da lista traz. Tire-o se você não precisa mais dele.

## Segurança e notas

- `security_executable`, `security_script`, `security_java`, `security_lua`: o que um mod poderia fazer além de modificar o jogo, na aba **Segurança** ([veja Verificando os seus mods](help:health-mods)).
- `security_java_unreadable` (**Java não verificado**): o jar de um mod não pôde ser lido (não é um zip válido, ou é grande demais), então a verificação de segurança não o verificou. Não verificado não é o mesmo que limpo; nada a fazer.
- `compatible_copy`, `shadowed_copy`, `updated_since_last_play`: notas sobre qual cópia de um mod é usada e o que mudou.

## As regras e o índice do Studio

O Studio traz regras de ordem de carregamento, pares de mods que não combinam e um índice de problemas conhecidos com a correção deles. Eles vêm com cada versão do app; nada é baixado e nada é enviado. Eles aparecem como linhas `community_*`. Um problema conhecido fica de fora sozinho quando os próprios arquivos do mod mostram que ele sumiu (uma atualização consertou o arquivo de que ele tratava), ou quando o mod mudou depois que o problema foi visto e a linha de log dele não aparece mais na sua sessão. **Não acontece mais** deixa um de fora à mão.

## Veja também

- [Verificando os seus mods](help:health-mods): as abas, os botões de correção e consertar vários de uma vez.
- [O Doutor e o que este PC aprende](help:health-doctor): de onde vem o `learned_issue`.
- [Mesclador](help:merger): resolva conflitos de arquivos e de definições.
