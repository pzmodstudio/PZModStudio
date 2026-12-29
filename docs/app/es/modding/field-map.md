---
id: field-map
part: modding
version: 3
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, Crear un mapa de prueba
related: maps, developer, field-release
---
# Crear un mapa de prueba

Project Zomboid 42.23.0 · Mundo de prueba

En Desarrollador abrí Mapas. Registrá build, versiones de editores, carpeta de tiles y tamaño de celda. Separá fuentes y exportación.

## De los editores al juego

En Desarrollador → Mapas elegí la carpeta que contiene cada programa. Si tenés dos versiones, comprobá ambas rutas antes de abrirlos. Studio inicia los editores. BuildingEd se abre desde TileZed. Elegí herramientas y tiles compatibles con tu versión. Una celda de B41 mide 300 × 300 casillas y una de B42 mide 256 × 256. No conviertas un mundo existente cambiando su tamaño.

Separá Buildings, TmxWorld y Output. Configurá la misma carpeta de tiles en ambos editores. Guardá como .tbx una habitación con puerta al exterior. En WorldEd creá un mundo de una celda, convertí las imágenes de terreno y vegetación con BMP to TMX y abrí el .tmx en TileZed. Usá la paleta de colores incluida con el editor. Colocá el edificio en la celda, guardá y ejecutá Generate Lots en Output. Copiá al mod de prueba solo los archivos exportados del mapa.

Si todo aparece rojo o faltan texturas, revisá la ruta y la versión de los tiles. Si el edificio desaparece al exportar, verificá las coordenadas y volvé a generar esa celda. Distribuí solo recursos propios o con permiso.

Si el registro indica que falta objects.lua, comprobá si exportaste las zonas del mapa. Nuestro mundo de prueba abrió sin ese archivo. Verificá las zonas por separado antes de dar por completa la exportación.

## Probalo

Hacé una habitación en BuildingEd, revisá puertas y paredes en TileZed y ubicá el edificio en una celda con WorldEd. Exportá a common/media/maps/FieldLabTown. Revisá map.info, spawnpoints.lua y lotes generados.

## Qué comprobar

En Mapas revisá solapamientos. En mundo nuevo encontrá el cuarto, cruzá la puerta y recargá. Si faltan texturas revisá tiles antes de mover el mapa.

Para la celda 42,40 buscá 42_40.lotheader, world_42_40.lotpack y chunkdata_42_40.bin. En B42 el punto local 15,28 queda en 10767,10268 (42 × 256 + 15, 40 × 256 + 28). Antes de culpar a la exportación verificá que la partida incluya la carpeta del mapa.

Que el juego reconozca map.info no prueba que haya cargado la celda. Compará la lista de mapas con la partida y el primer error del registro. Si aparece duplicate RoomDef.metaID, revisá exportaciones superpuestas y habitaciones duplicadas antes de cambiar la aparición.

En nuestra prueba de 42.23.0, con el mapa solo en la carpeta de versión se leían los datos pero Continuar avisaba que faltaba el mapa. Con una sola copia en common/media/maps/FieldLabTown la validación lo encontró. Reiniciá y verificá la lista del mundo. No aceptes el aviso de mapa faltante sobre tu única partida.

## Para seguir

- [Mapas](help:maps)
- [Desarrollador](help:developer)
- [Actualizar un mod propio](help:field-release)
