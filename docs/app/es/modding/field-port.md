---
id: field-port
part: modding
version: 1
order: 18
aliases: B41, B42, migration, porting, Umbrella, LuaLS, Git, IntelliSense, Migración y herramientas
related: builds, field-release, developer
---
# Migración y herramientas

Project Zomboid 42.23.0 · Mundo de prueba

Creá una rama de tu proyecto. Conservá la revisión B41 funcional. Abrí la carpeta en un editor con soporte Lua. Umbrella sugiere nombres de API. Compará las definiciones con el juego destino.

## Probalo

Si mantenés B41 dejá sus archivos en la raíz. Para B42 empezá con 42/mod.info y 42/media. Usá common solo para lo compartido. Compará scripts, nombres de registros, eventos y traducciones JSON con la versión instalada, un cambio por prueba.

## Qué comprobar

En Contra la build investigá cada aviso en el código del juego correspondiente. Probá mundo nuevo y copia migrada. Anotá versiones reales. No dependas de que Steam conserve una rama anterior.

## Para seguir

- [Estable y pre-release](help:builds)
- [Actualizar un mod propio](help:field-release)
- [Desarrollador](help:developer)
