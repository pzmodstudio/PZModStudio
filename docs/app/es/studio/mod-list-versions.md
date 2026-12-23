---
id: mod-list-versions
version: 1
aliases: versión anterior, versiones, versiones guardadas, volver atrás, deshacer actualización, presets, listas anteriores, pzpack
---
# Versiones anteriores, listas anteriores y presets

Cuando una actualización rompe un mod, o un cambio en la lista sale mal, hay un camino de vuelta: una copia guardada del mod, o la lista como estaba. [Mostrame](show:module.MOD_LIST)

## Por qué el Studio guarda versiones

Steam no guarda versiones viejas de un mod del Workshop: una actualización reemplaza sus archivos y no hay forma de bajar la de antes. Por eso el Studio guarda solo una copia de la versión instalada de cada mod del Workshop que usa un perfil, antes de que Steam la reemplace. Cuando una actualización rompe algo, la versión de antes ya está en esta PC.

## Usar una versión guardada

- **Versiones…** (clic derecho; también en Simple) lista las versiones guardadas del mod: cuándo se guardó cada una, su modversion, cuándo la publicó su autor, y etiquetas: **instalada ahora** (los mismos archivos que tiene Steam), **en uso**, **guardada por el Studio** o **guardada por vos**.
- **Usar esta versión** la pone en `Zomboid/mods` como copia local que el juego lee en vez de la del Workshop (iniciado desde el Studio). La carpeta del Workshop no se toca, así que Steam no lo deshace. No se puede con el juego abierto.
- **Volver a la versión del Workshop** (en la misma ventana, o el arreglo en Diagnóstico, donde el mod muestra **Versión guardada en uso**) manda la copia a los backups; el juego vuelve a leer la del Workshop.
- El panel del mod avisa cuando hay una versión anterior guardada o una en uso, con un botón **Versiones…**.
- **Guardar esta versión** (Completo) guarda a mano el mod tal como está hoy: el límite de espacio nunca la borra.

## Dónde están las copias

Las copias están en `Zomboid/PZModStudio_Versions`, o en la carpeta elegida en Configuración > La app (**Elegir carpeta…**, otro disco por ejemplo). Cada archivo se guarda una sola vez, así que una versión después de una actualización ocupa solo lo que cambió. El límite (10 GB al principio; al disco siempre le queda libre el 15% de su tamaño) y el interruptor están en Configuración > La app; pasado el límite se van primero las versiones anteriores más viejas, después las copias de mods que no están en el perfil activo. Las copias hechas antes (`Zomboid/PZModStudio_Snapshots`) se siguen listando.

## Listas anteriores y presets

- **Listas anteriores** es deshacer para la lista. Cada vez que el Studio la escribió, guardó la anterior. Elegí una y tocá **Volver a esta**; tu lista de ahora también queda guardada.
- El botón **Presets** guarda la lista como preset con nombre, carga uno, o exporta e importa archivos `.pzpack`. Un pack importado muestra los mods que te faltan, con **Suscribirse a todos**.

## Ver también

- [Lista de mods](help:mod-list): la lista misma.
- [Versiones guardadas](help:kept-versions): los ajustes y el límite de espacio.
- [Grupos, notas y el menú del clic derecho](help:mod-list-organize): dónde está **Versiones…** en el menú.
