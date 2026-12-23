---
id: field-map
part: modding
version: 2
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, Criar mapa de teste
related: maps, developer, field-release
---
# Criar mapa de teste

Project Zomboid 42.23.0 · Mundo de teste

Abra Mapas no Desenvolvedor. Anote versão, editores, pasta de tiles e tamanho de célula. Separe fontes da exportação.

## Experimente

Crie um cômodo no BuildingEd, confira portas e paredes no TileZed e coloque em uma célula no WorldEd. Exporte em common/media/maps/FieldLabTown. Confira map.info, spawnpoints.lua e lotes.

## O que conferir

Verifique conflitos em Mapas. Em mundo novo atravesse a porta e recarregue. Confira os tiles antes de mover o mapa.

Para a célula 42,40 procure 42_40.lotheader, world_42_40.lotpack e chunkdata_42_40.bin. Em B42 o ponto local 15,28 fica em 10767,10268 (42 × 256 + 15, 40 × 256 + 28). Confira a pasta do mapa na partida antes de refazer a exportação.

Reconhecer map.info não garante que o mundo carregou a célula. Confira a lista de mapas da partida e o primeiro erro. Se aparecer duplicate RoomDef.metaID, verifique exportações sobrepostas e salas duplicadas antes de mudar a posição inicial.

No teste em 42.23.0, apenas a pasta da versão permitiu ler os dados, mas Continuar indicou mapa ausente. Com uma cópia única em common/media/maps/FieldLabTown a validação o encontrou. Reinicie e confira a lista do mundo. Nunca aceite esse aviso na única cópia.

## Continue

- [Mapas](help:maps)
- [Desenvolvedor](help:developer)
- [Atualizar seu mod](help:field-release)
