---
id: patch-another-mod
version: 2
aliases: parche, arreglar otro mod, fusionar, reemplazar un archivo, paquete
---
# Parchear otro mod

Cuando un mod tiene un bug, o dos mods cambian el mismo archivo, podés arreglarlo sin editar el original. El Fusionador de mods hace un mod chico propio que carga último, así el juego lee tu versión de esos archivos. [Mostrame](show:module.MERGER)

## Los pasos

1. Prendé los dos mods en la Lista de mods.
2. Abrí el [Fusionador de mods](help:merger) y elegí el archivo por el que se pelean los mods, o el archivo con el bug.
3. Decidí qué lee el juego para ese archivo y armá el paquete.
4. Dejá el paquete cargando después de los mods que parchea.

## Si parcheás con código

Para correr después del Lua de otro mod, requerí ese mod en `mod.info`: es el único orden que el juego hace cumplir, y un nombre de archivo que empieza con `Z_` no hace nada entre mods.

## Ver también

- [Fusionador de mods](help:merger): paquetes, un archivo a la vez, y cómo compartirlos.
- [Orden de carga](help:load-order): quién gana cuando dos mods traen el mismo archivo.
- [Diagnóstico](help:health): encuentra los mods que cambian los mismos archivos.

## Para seguir

- [Migración y herramientas](help:field-port)
- [Actualizar un mod propio](help:field-release)
