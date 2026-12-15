---
id: folders
version: 1
aliases: mapa de carpetas, enlaces, junction, puente, dónde están los archivos, carpeta Zomboid
---
# Carpetas y enlaces

El juego lee mods de dos lugares: la carpeta del Workshop de Steam y `Zomboid/mods`. El Studio guarda sus propias cosas (ajustes, perfiles, notas, copias de seguridad, versiones guardadas, caché) en una carpeta suya, aparte de lo que lee el juego. [Mostrame](show:open.folderMap) abre el mapa de carpetas con los lugares y tamaños reales de esta PC.

## Enlaces

Una entrada en `Zomboid/mods` puede ser un enlace: parece una carpeta, pero los archivos están en otro lado. Tus propios mods se enlazan así, desde la carpeta donde los trabajás. Borrar un enlace borra solo el enlace, no la carpeta a la que apunta.

## El puente

Cuando la carpeta Zomboid está en otro disco, un puente (una junction) en el lugar de siempre lleva al juego y al Studio a la carpeta real. Nada más cambia. Se arma en Configuración: [Mostrame](show:spot.settings.app.bridge).

## La carpeta del Studio

Dónde guarda el Studio sus cosas se elige en Configuración: [Mostrame](show:spot.settings.app.studioHome). Moverla copia y revisa cada archivo antes de que se vaya la carpeta vieja.
