---
id: make-a-mod
version: 2
aliases: mod nuevo, primer mod, crear un mod, hacer un mod, carpeta del mod, mod.info
---
# Hacer un mod

La pantalla Desarrollador arma las carpetas y los archivos de un mod nuevo de Build 42 en `Zomboid/mods`, listo para completar. [Mostrame](show:dev.new)

## Los pasos

1. Abrí la pestaña **Mod nuevo**.
2. Completá **Nombre**, **Id** (la carpeta y la entrada de la lista: letras, dígitos, `_` y `-`; sigue al nombre hasta que lo cambies), **Autor** y **Descripción**.
3. Marcá **También Build 41** si el mod también tiene que andar en la Build 41.
4. Apretá **Crearlo**.

## Qué crea

El mod se crea tal como lo lee la Build 42: `42/mod.info`, las carpetas `42/media/lua/client`, `server` y `shared`, `42/media/scripts`, `common/media/lua`, un póster para reemplazar y un archivo Lua que imprime el nombre del mod cuando el juego lo carga. Rechaza un id que no sea un nombre simple o una carpeta que ya existe.

## Después de crearlo

**Abrir la carpeta** la abre en el Explorador de Windows, y el mod nuevo queda elegido como el mod en el que trabajás en [Desarrollador](wiki:developer). Activalo en la Lista de mods cuando esté listo.

## Para seguir

- [Taller · Una etiqueta de papel](help:field-lab)
- [Crear una receta](help:field-recipe)
