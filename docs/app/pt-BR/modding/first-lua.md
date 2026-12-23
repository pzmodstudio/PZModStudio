---
id: first-lua
version: 2
aliases: lua, código, evento, primeiro lua, imprimir, olá, console
---
# O seu primeiro Lua

O código de um mod é Lua, em arquivos sob `media/lua/`. O mod que o [Fazendo um mod](help:make-a-mod) cria já traz um arquivo Lua que imprime o nome do mod quando o jogo o carrega. Esta lição muda essa linha e a encontra de novo no log. [Mostre-me](show:dev.check)

## Os passos

1. Abra o arquivo Lua com que o mod novo veio, sob as pastas `42/media/lua/` dele.
2. Mude o texto que ele imprime e salve o arquivo.
3. No [Desenvolvedor](help:developer), clique em **Verificar todos os arquivos**.
4. Clique em **Iniciar o jogo só com este mod** e abra a [Central de Monitoramento](help:monitor): a sua linha está no log.

## Quando o código roda

Um arquivo roda quando o jogo carrega os mods. O código que precisa esperar o jogador estar no mundo vai numa função inscrita num evento como `OnGameStart`. Inscreva em `Events.*.Add` uma função com nome, nunca uma anônima.

## Veja também

- [Teste o seu mod](help:test-your-mod): as ferramentas que o Desenvolvedor dá para experimentá-lo.
- [Ordem de carga](help:load-order): quando rodam os arquivos de cada mod.
- [Mudar um item](help:change-an-item): a outra metade da maioria dos mods, em scripts.

## OnGameStart

```lua
local function onFieldStart()
    print("[FieldLab] OnGameStart")
end
Events.OnGameStart.Add(onFieldStart)
```

## Continue

- [Verificar item e receita em Lua](help:field-check)
- [Menu de contexto e persistência](help:field-menu)
- [Ações temporizadas e cancelamento](help:field-actions)
