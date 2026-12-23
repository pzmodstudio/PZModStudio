---
id: folders
version: 2
aliases: mapa de carpetas, enlaces, junction, puente, dónde están los archivos, carpeta Zomboid
---
# El mapa de carpetas

Un mapa de solo lectura de dónde guardan sus cosas el Studio y el juego en esta PC, con los tamaños y quién se ocupa de cada lugar. Nada de lo que muestra mueve algo. [Mostrame](show:open.folderMap) lo abre con los lugares reales.

![El diálogo del mapa de carpetas con los datos del Studio, la carpeta Zomboid con sus mods y partidas, y la carpeta del Workshop](img:folder-map)
*El mapa de carpetas: cada línea da el tamaño, quién maneja el lugar y si el juego lo carga.*

## Leer el mapa

Se abre desde la tarjeta de la carpeta del Studio en Configuración, o desde la ventana **Tipos de mods** de la Lista de mods (mirá [Dónde viven los mods](wiki:mod-kinds)). Los tamaños dicen "todavía sin medir" hasta que apretás **Medir de nuevo**, que cuenta los archivos y puede tardar. **Detalles**, debajo de una línea, muestra la ruta completa.

## Enlaces

Una entrada en `Zomboid/mods` puede ser un enlace: parece una carpeta, pero los archivos están en otro lado. Tus propios mods se enlazan así, desde la carpeta donde los trabajás. El mapa los marca. Borrar un enlace borra solo el enlace, no la carpeta a la que apunta.

## El puente

Cuando la carpeta Zomboid está en otro disco, un puente (una junction) en el lugar de siempre lleva al juego y al Studio a la carpeta real. Nada más cambia. El mapa lo marca, y se arma en Configuración: [Mostrame](show:spot.settings.app.bridge).

## La carpeta del Studio

El Studio guarda sus cosas (ajustes, perfiles, notas, copias de seguridad, versiones guardadas, caché) aparte de lo que lee el juego. Dónde, se elige en Configuración: [Mostrame](show:spot.settings.app.studioHome). Moverla copia y revisa cada archivo antes de que se vaya la carpeta vieja.
