---
id: mod-kinds
version: 2
aliases: tipos de mods, dónde están los mods, dónde viven los mods, carpeta del workshop, carpeta mods, mods locales
---
# Dónde viven los mods

El juego lee mods de dos lugares: la carpeta del Workshop de Steam y `Zomboid/mods`. El tipo de cada mod decide dónde está, quién lo mantiene al día y si el juego lo carga. [Mostrame](show:open.modKinds)

![El mapa de carpetas, con los datos del Studio, la carpeta Zomboid y la carpeta del Workshop](img:folder-map)
*Dónde guardan sus cosas el juego y el Studio en una PC, como las dibuja el mapa de carpetas del Studio.*

## Tipos y lugares

| Tipo | Lugar | Quién lo actualiza | El juego lo carga |
| --- | --- | --- | --- |
| Workshop (Steam) | La carpeta del Workshop de Steam | Steam, solo | Sí |
| Carpeta mods | `Zomboid/mods` | Nadie: quedan como se pusieron | Sí |
| Tus propios mods, enlazados | Un enlace en `Zomboid/mods` a tu carpeta | Vos | Sí |
| Mods propios del Studio | `Zomboid/mods` | El Studio | Sí |
| [Copias de mods del Workshop](wiki:fixed-copies) | `Zomboid/mods` | Nadie: quedan viejas cuando Steam actualiza | Sí |
| [Versiones guardadas](wiki:kept-versions) | `Zomboid/PZModStudio_Versions` | El Studio | No |

> Un enlace parece una carpeta, pero sus archivos están en otro lado. Borrar un enlace borra solo el enlace.

## Si se mueve una carpeta

- **¿Se renombra o se mueve la carpeta de un mod?** El juego encuentra un mod por el id que tiene adentro, no por el nombre de la carpeta, así que renombrarla no cambia nada. Sacarla de `Zomboid/mods` la esconde del juego y del Studio. No toques las carpetas del Workshop: son de Steam.
- **¿Se mueve la carpeta Zomboid?** Indicale al Studio el lugar nuevo en Configuración: adopta los datos que guarda ahí. Si queda una junction en el lugar viejo, los dos la siguen. Mirá [el mapa de carpetas](wiki:folders).

## Si algo desaparece

- **¿Te desuscribís de un mod del Workshop?** Steam borra su carpeta y el mod sale de tus listas en el próximo chequeo. Una partida que lo usaba puede quedarse sin sus cosas. Una versión que el Studio haya guardado se queda.
- **¿Se borra una copia?** El juego vuelve a usar el original del Workshop, si seguís suscripto. Nada más cambia.
- **¿Se quita una versión guardada?** El mod y tu partida actual quedan como están. Es permanente: ya no podés volver a esa versión.
