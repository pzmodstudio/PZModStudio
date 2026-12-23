---
id: load-order
version: 3
aliases: orden de carga, qué mod gana, orden, ordenar, conflictos, require, loadModAfter
---
# Orden de carga

A igual ruta gana la última copia. Dos funciones suscritas al mismo evento pueden ejecutarse juntas. Para un ID de objeto repetido, comprobá la definición cargada. [Mostrame](show:spot.modlist.autosort)

## La lista y lo que requiere

El juego lee la lista activa de arriba abajo. Para cada mod carga primero todo lo que ese mod nombra en `require=`, y recién después el mod. Un mod requerido más abajo en la lista, o instalado pero apagado, se carga justo antes del primer mod que lo necesita. Un requisito puesto después de su mod, entonces, no es un problema.

## Lo que el juego no aplica

`loadModAfter=` y `loadModBefore=` no se aplican cuando el juego carga una lista: son pistas para quien la ordena, como la pantalla de mods del juego o una herramienta. Si un mod tiene que correr después de otro que no requiere, la lista misma tiene que decirlo. Los ids requeridos se leen tal cual están escritos: `require=A, B` pide un mod llamado " B", con el espacio, que no existe.

## Un mod que no puede cargar

Un mod que el juego no puede cargar queda afuera, junto con todos los mods que lo requieren. Las causas son una versión fuera de su `versionMin` y `versionMax`, que no tenga carpeta para la build instalada, o un requisito que falta o que no puede cargar él mismo.

## Cuando dos mods traen el mismo archivo

Si varios mods traen un archivo en la misma ruta, se queda la copia del último mod del orden. Corre en el lugar de la primera fuente que tiene esa ruta, así que la copia que un mod trae de un archivo del juego corre en el turno del juego, antes que todos los mods. Dentro de un mismo mod los archivos corren ordenados por ruta, y un nombre que empieza con `Z_` no hace nada entre mods.

## Si tu mod parchea otro

Para correr después del mod A, requerí el mod A: es el único orden que el juego hace cumplir. Para código que necesita que hayan corrido los archivos de todos los mods, usá un evento como `OnGameBoot`, que se dispara después de todos los archivos shared y client de todos los mods.

## Ver también

- [Lista de mods](help:mod-list): muestra este orden, mueve mods y los ordena por vos.
- [Los perfiles y la lista propia de una partida](help:save-mod-list): qué lista lee el juego para una partida.
- [Hacer un mod](help:make-a-mod): dónde se escribe `require=`.
