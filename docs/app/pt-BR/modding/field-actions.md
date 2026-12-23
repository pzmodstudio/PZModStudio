---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, Ações temporizadas e cancelamento
related: field-recipe, field-mp, first-lua
---
# Ações temporizadas e cancelamento

Project Zomboid 42.23.0 · Mundo de teste

Use a receita como ação temporizada. Observe início, progresso, cancelamento e conclusão.

## Experimente

Comece na bancada com uma folha. Cancele durante o progresso e repita até o fim. Em sua ação valide requisitos antes de consumir materiais.

## O que conferir

Cancelar mantém a folha. Concluir consome uma vez. Procure ISHandcraftAction nos arquivos Lua. Separe progresso e alteração de inventário.

Com AnySurfaceCraft, uma superfície nil pode bloquear uma receita válida. Confira ISEntityUI.FindCraftSurface(player, 2) e a fila em ISEntityUI.HandcraftStart. Entrar na fila não significa concluir.

## Continue

- [Criar uma receita](help:field-recipe)
- [Dois jogadores, uma ação](help:field-mp)
- [O seu primeiro Lua](help:first-lua)
