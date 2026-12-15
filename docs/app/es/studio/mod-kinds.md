---
id: mod-kinds
version: 1
aliases: tipos de mods, dónde están los mods, carpeta del workshop, carpeta mods, mods locales
---
# Tipos de mods

Dónde vive cada tipo de mod en esta PC, quién lo mantiene al día y si el juego lo carga. [Mostrame](show:open.modKinds)

## Workshop (Steam)

Los mods a los que te suscribiste. Steam los baja y los actualiza solo.

- **Tipo y lugar**: La carpeta del Workshop de Steam (steamapps/workshop/content/108600)
- **Quién lo actualiza**: Steam, solo
- **El juego lo carga**: Sí

## Carpeta mods

Mods puestos en Zomboid/mods a mano o por otra herramienta. Nada los actualiza.

- **Tipo y lugar**: Zomboid/mods
- **Quién lo actualiza**: Nadie: quedan como se pusieron
- **El juego lo carga**: Sí

## Tus propios mods, enlazados

Mods que estás haciendo. La entrada en Zomboid/mods solo apunta a donde están de verdad.

- **Tipo y lugar**: Un enlace en Zomboid/mods a otra carpeta
- **Quién lo actualiza**: Vos: la carpeta real es tuya
- **El juego lo carga**: Sí

## Mods propios del Studio

Mods chicos que el Studio agrega y actualiza para que el juego y el Studio se hablen.

- **Tipo y lugar**: Zomboid/mods
- **Quién lo actualiza**: El Studio
- **El juego lo carga**: Sí

## Copias de mods del Workshop

Una copia de un mod del Workshop. No se actualiza: cuando Steam actualiza el original, la copia queda vieja.

- **Tipo y lugar**: Zomboid/mods
- **Quién lo actualiza**: Nadie: cuando Steam actualiza el original, la copia queda atrás
- **El juego lo carga**: Sí

## Versiones guardadas

Versiones anteriores de tus mods del Workshop, guardadas por el Studio. El juego no las carga.

- **Tipo y lugar**: La carpeta de versiones del Studio (Zomboid/PZModStudio_Versions)
- **Quién lo actualiza**: El Studio, solo
- **El juego lo carga**: No

## Qué pasa si…

- **¿Se renombra o se mueve la carpeta de un mod?** El juego encuentra un mod por el id que tiene adentro, no por el nombre de la carpeta, así que renombrar una carpeta en Zomboid/mods no cambia nada. Sacarla de Zomboid/mods la esconde del juego y del Studio. No toques las carpetas del Workshop: son de Steam y puede volver a bajarlas.
- **¿Se mueve la carpeta Zomboid?** Indicale al Studio el lugar nuevo en Configuración: adopta los datos que guarda ahí (perfiles, notas, versiones guardadas). Si queda un enlace (junction) en el lugar viejo, el juego y el Studio lo siguen hasta la carpeta real.
- **¿Te desuscribís de un mod del Workshop?** Steam borra su carpeta y el mod sale de tus listas en el próximo chequeo. Una partida que lo usaba puede quedarse sin sus cosas. Una versión que el Studio haya guardado de él se queda.
- **¿Se borra una copia?** El juego vuelve a usar el original del Workshop, si seguís suscripto. Nada más cambia.
- **¿Se quita una versión guardada?** El mod y tu partida actual quedan como están. Es permanente: ya no podés volver a esa versión.
