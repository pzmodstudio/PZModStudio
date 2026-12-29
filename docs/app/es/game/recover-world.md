---
id: recover-world
part: game
version: 3
order: 12
aliases: partida perdida, save missing, apop, db, pre-release, recovery, restore, recuperar partida, Recuperar una partida tras actualizar
related: play-builds, save-mod-list, backups, saves
---
# Recuperar una partida tras actualizar

Project Zomboid 42.23.0 · Mundo de prueba

Cerrá el juego. Conservá el original y verificá una copia. Anotá build, rama y carpeta de datos activa. Separá instalación y datos de usuario.

Si el mundo abre con otro mapa, salí sin explorar. Revisá map_ver.bin en la copia de la partida y compará las carpetas de mapa registradas con los mods activos. No edites ese archivo binario ni quites un mapa para silenciar un aviso.

## Probalo

Elegí la raíz que contiene Saves. La estructura es Saves/Sandbox/NombreDelMundo/mods.txt. Si apop, db o archivos del mapa aparecen como partidas, subí hasta la raíz. Copiá el mundo entero bajo su modo en otra raíz de prueba.

## Qué comprobar

Compará lista de la partida, perfil y versiones necesarias. Abrí solo la copia. Revisá personaje, inventario y mapa. Para volver a un build anterior usá la copia previa sin convertir.

Si no aparece Continuar, abrí Cargar y elegí la partida por nombre. Un mundo recuperado puede aparecer en Cargar aunque no sea el último jugado en esa carpeta de datos. Si la lista está vacía revisá el nivel de carpetas y map_ver.bin.

## Para seguir

- [Cambiar de build](help:play-builds)
- [Los perfiles y la lista propia de una partida](help:save-mod-list)
- [Copias de seguridad](help:backups)
- [Partidas](help:saves)
