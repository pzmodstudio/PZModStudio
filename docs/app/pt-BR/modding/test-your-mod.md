---
id: test-your-mod
version: 2
aliases: testar, depurar, testes, verificar arquivos, recarregar ao vivo, erros, console, F7, F8, F9, F10, F11, Seam Editor, World Map Editor, Animation Viewer
---
# Teste o seu mod

## Editores de depuração na Build 42

Inicie em Debug e entre em uma partida solo descartável. Os atalhos dependem da versão e do foco do teclado. Feche o chat e os campos de texto.

- **F7** · Editor de veículos. Confira rodas e geometria.
- **Ctrl + F7** · Visualizador de animações. Confira poses e transições.
- **Shift + F7** · Editor de encaixes. Confira a posição do objeto na mão ou no corpo.
- **F8** · Editor do mapa mundial. Inspecione elementos e coordenadas.
- **F9** · Editor de junções. Confira como os pisos se conectam.
- **F10** · Captura de tela por padrão. F11 alterna o depurador Lua.

Evite salvar alterações nos originais. Compare o mod em um perfil limpo e consulte o registro no Studio.

## Preparar o teste

Teste num cenário pequeno, para que uma falha aponte para o seu mod. A tela Desenvolvedor tem as ferramentas para isso. [Mostre-me](show:dev.check)

## Os passos

1. Clique em **Verificar todos os arquivos**: ele lê cada arquivo Lua e de script antes do jogo.
2. Clique em **Iniciar o jogo só com este mod**. A sua lista é deixada de lado e volta quando o jogo fecha.
3. Abra a [Central de Monitoramento](help:monitor): cada erro é um cartão com o mod de onde veio.
4. Com o jogo rodando, a aba **Recarregar ao vivo** mostra as mudanças de Lua sem reiniciar.

## Um save tem a própria lista

Um save feito antes carrega com a própria lista de mods, então um mod que você ativa depois não está nela. Comece um save novo, ou adicione o mod ao save: veja [Perfis e a lista própria de um save](help:save-mod-list).

## Veja também

- [Desenvolvedor](help:developer): cada ferramenta da tela.
- [Central de Monitoramento](help:monitor): o log e os cartões de erro dele.
- [Compartilhe o seu mod](help:share-your-mod): quando ele estiver pronto.

## Continue

- [Verificar item e receita em Lua](help:field-check)
- [Dois jogadores, uma ação](help:field-mp)
