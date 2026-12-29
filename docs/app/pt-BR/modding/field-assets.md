---
id: field-assets
part: modding
version: 3
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, Modelos de veículos, animação e som
related: game-vehicles, monitor, field-release
---
# Modelos de veículos, animação e som

Project Zomboid 42.23.0 · Mundo de teste

Use recursos próprios num mod separado. Siga o script de um veículo até modelo, textura e som. Anote eixos e escala.

Guarde o arquivo editável do Blender fora do mod. Exporte uma forma simples com uma marca na frente e uma textura própria. Compare a escala e a orientação no jogo. Se a marca estiver invertida, confira os eixos de exportação antes de mover as rodas. Mude um ajuste por teste e preserve a última exportação funcional.

## Experimente

Teste o modelo parado. Compare centros de rodas e pivôs das portas nos dois lados. Depois teste uma animação e um som. Confira caminho e maiúsculas.

## O que conferir

Entre e saia duas vezes. Som duplicado sugere evento duplicado. Confira pivô se a porta deslocar. Reinicie e compare com a última versão funcional.

Em 42.23 consulte media/scripts/generated/vehicles/vehicle_car_normal.txt. Separe o nome do script Base.CarNormal da referência ao modelo Vehicles_CarNormal. Teste um ID próprio com o modelo original antes de mudar a geometria.

## Continue

- [Veículos e manutenção](help:game-vehicles)
- [Central de Monitoramento](help:monitor)
- [Atualizar seu mod](help:field-release)
