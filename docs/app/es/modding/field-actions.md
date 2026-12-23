---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, Acciones temporizadas y cancelación
related: field-recipe, field-mp, first-lua
---
# Acciones temporizadas y cancelación

Project Zomboid 42.23.0 · Mundo de prueba

Usá la receta como acción temporizada mínima. Separá inicio, progreso, cancelación y finalización.

## Probalo

Con una hoja en la mesada, empezá a fabricar y cancelá durante el progreso. Repetí sin cancelar. En una acción propia revalidá requisitos justo antes de consumir materiales.

## Qué comprobar

Cancelar conserva la hoja. Completar la consume una vez. Buscá ISHandcraftAction en el Lua instalado. Separá el indicador de progreso de los cambios de inventario.

Con AnySurfaceCraft, pasar nil como superficie puede bloquear una receta válida. Revisá ISEntityUI.FindCraftSurface(player, 2) y la cola en ISEntityUI.HandcraftStart. Que la acción entre en la cola no implica que haya terminado.

## Para seguir

- [Crear una receta](help:field-recipe)
- [Dos jugadores, una acción](help:field-mp)
- [Tu primer Lua](help:first-lua)
