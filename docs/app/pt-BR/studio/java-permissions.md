---
id: java-permissions
part: studio
version: 1
aliases: ZombieBuddy, Viewpoint, JAR, Java, Shift, Frozen, deny-new, Studio Guardian
related: play-builds, servers-host, health-problems
---
# Permissões de Java · ZombieBuddy

## Studio Guardian

Analise um mod instalado pela ficha sem executar o código. O Studio analisa as assinaturas que detecta ao concluir o download e mostra os relatórios em Diagnósticos. Compara as duas últimas versões analisadas por completo neste PC. Um domínio no código não prova que houve conexão. Em caso de dúvida, deixe o mod desativado.

Em Diagnóstico, abra o Studio Guardian no perfil ativo. Confira as impressões digitais e as dependências. Salve uma referência para comparar ao iniciar a versão normal do Steam pelo Studio. Uma mudança merece revisão, mas não prova que há malware. Esqueça a referência para parar de comparar. Frozen, pré-lançamento e servidores exigem verificações separadas.

Compare arquivos Java e nativos com um amigo. Confira os IDs, nomes relativos e hashes antes de compartilhar. Uma correspondência não garante segurança nem perfis iguais. Quando disponível, crie um perfil de teste inativo sem os mods listados, seus dependentes e pacotes de mesclagem. Use um mundo novo. A instalação e o inicializador continuam compartilhados.

## Antes de jogar

Abra o menu Jogar e escolha **Permissões de Java**. Confira perfil e versão. A prévia lê a lista da própria pasta. Um servidor local usa sua própria lista de mods, que pode ser diferente.

## Entenda a lista

**Arquivo diferente** indica que uma aprovação anterior para o mesmo ID não cobre este conteúdo. **Sem decisão** indica que não foi encontrada autorização para este arquivo. **Recusado** é uma decisão salva. Se não for possível ler o arquivo, confira a instalação e a compatibilidade. Expanda as dependências para ver quais complementos podem falhar.

## Depois de trocar de versão

Uma cópia congelada preserva o jogo. O Workshop ainda pode atualizar os mods. Trocar de ramo, restaurar um mod ou alternar entre cópias locais e do Workshop pode mudar o JAR selecionado. Voltar à versão estável nem sempre recupera os mesmos arquivos. Uma autorização para o mesmo ID e conteúdo pode continuar válida.

## Revisar e testar

1. Feche o jogo. Inicie o cliente com os mods escolhidos e segure Shift durante o carregamento. No ZombieBuddy, confira o autor e a origem de cada arquivo. Em caso de dúvida, não autorize. Salve sua decisão para reutilizá-la. O Studio nunca altera esse arquivo.
2. Feche o cliente, confira novamente e inicie o servidor. Cada amigo revisa as permissões no próprio PC. Importar um perfil ou pacote do Merger não concede permissões. Se algo falhar, procure `[ZB]` e o ID do mod no Monitor. Incompatibilidade ou assinatura inválida pode impedir até o carregamento de um arquivo autorizado.
