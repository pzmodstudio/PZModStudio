---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, Taller · Una etiqueta de papel
related: make-a-mod, change-an-item, field-recipe, field-check
---
# Taller · Una etiqueta de papel

Project Zomboid 42.23.0 · Mundo de prueba

Creá un mod desde archivos vacíos. Usá un perfil de prueba y un mundo individual nuevo. Guardá una copia antes de editar.

## Probalo

En Desarrollador creá StudioFieldLab. Usá ese ID y nombre de carpeta. Creá las carpetas 42 y common dentro de StudioFieldLab y la carpeta media dentro de common. Las rutas parten de Zomboid/mods/StudioFieldLab. Guardá en UTF-8 sin BOM.

[Abrir Desarrollador](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## Qué comprobar

Activá la copia local. El número de Workshop identifica la descarga, StudioFieldLab el mod y FieldLab.PaperLabel el ítem. Si el primer arranque dejó la lista vacía, verificá la activación antes de editar scripts.

## Para seguir

- [Hacer un mod](help:make-a-mod)
- [Cambiar un ítem](help:change-an-item)
- [Crear una receta](help:field-recipe)
- [Verificar el ítem y la receta en Lua](help:field-check)

## Orden del taller

1. [Cambiar un ítem](help:change-an-item)
2. [Crear una receta](help:field-recipe)
3. [Verificar el ítem y la receta en Lua](help:field-check)
4. [Botín en escritorios](help:field-loot)
5. [Traducir la etiqueta](help:field-translate)
6. [Menú contextual y persistencia](help:field-menu)
7. [Acciones temporizadas y cancelación](help:field-actions)
8. [Dos jugadores, una acción](help:field-mp)
