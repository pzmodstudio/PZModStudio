---
id: health
version: 3
aliases: diagnóstico, doctor, problemas, revisar, arreglar, conflictos
---
# Diagnóstico

Diagnóstico junta lo que la app sabe de tus mods, del juego y del servidor. Tiene cuatro botones arriba: [Resumen](ui:health.part.overview), [Mods](ui:health.part.mods), [Juego](ui:health.part.game) y [Servidor](ui:health.part.server). Al entrar siempre abre en Resumen; cada parte recuerda la última pestaña que miraste.

![Diagnóstico en la pestaña Resumen, con el próximo paso y los hallazgos ordenados por qué hacer](img:health)
*La pestaña Resumen: el próximo paso arriba y después los hallazgos agrupados según qué hacer con cada uno.*

## Resumen y el Doctor

- Arriba, una línea dice si algo de tus mods frena el juego, contado igual que lo cuenta Jugar antes de preguntarte. Debajo, **Próximo paso**: una cosa por vez, con su botón, **Ahora no** y **¿Por qué?**. El paso actual de un ciclo de actualización se hace ahí mismo; **Todos los pasos**, más abajo, muestra el resto.
- Los hallazgos vienen agrupados por qué hacer: **Hacelo ahora**, **Lo decidís vos** (una pre-release es uno de estos), **Para saber** y **Ya resuelto**. En Simple, Lo decidís vos es un número con **Mostrar las opcionales**; en Dev se abren todos los grupos y muestran sus ids de regla.
- **¿Funcionó?** pregunta por cada arreglo después de que jugaste, y por cada paso del Doctor. Un **No** a un arreglo de un error aprendido en esta PC o conocido por el índice, o al último paso del Doctor para un cierre, hace que Próximo paso te ofrezca la búsqueda por mitades, diciendo más o menos cuántos arranques cuesta. Un hallazgo que sigue ahí dice por qué cuando la app lo sabe: el juego estaba abierto cuando se arregló, o la partida que jugaste después carga su propia lista de mods.
- Lo que aprendió esta PC aparece en una línea, con las últimas 3 entradas del diario y un botón **Diario** para el resto. Mientras el juego o un servidor corren, una línea discreta para cada uno dice cómo están; clic para entrar a esa parte.
- Después, **el Doctor**: te pregunta qué te pasa (**El juego se cierra o no arranca**, **Un mod no anda**, **Va lento**, **Otra cosa**) y te lleva paso a paso con lo que la app ya sabe: lo que encontró la revisión de mods, los errores del Centro de monitoreo y las veces que el juego se quedó sin memoria. Si un paso te manda a otro lado, al volver sigue en el mismo paso. **Empezar de nuevo** vuelve a la pregunta.
- El botón [Diagnóstico](ui:shell.diagnostics) de arriba de todo abre esta portada desde cualquier pantalla. Con un mod seleccionado (Lista de mods) o abierto (su ventana o su página del Workshop) dice "Diagnóstico del mod" y abre el diagnóstico de ese mod en una ventana.

## Diagnóstico del mod

Todo lo que el Studio sabe y aprendió de un mod, en una ventana: si está prendido en tu perfil y su lugar en el orden de carga, los hallazgos de Diagnóstico sobre él, lo que esta PC aprendió de tus partidas, el índice del Studio, multijugador, el chequeo de la API de Lua, la pre-release y sus versiones guardadas. Cada parte lleva a su lugar completo (**Lista de mods**, **Diagnóstico**, **Página del Workshop**, **Chequeo de pre-release**).

- Abrilo con el botón [Diagnóstico](ui:shell.diagnostics) mientras hay un mod seleccionado o abierto (ahí dice **Diagnóstico del mod**), o con clic derecho en un mod de la Lista de mods o en una tarjeta del Workshop en Explorar > **Diagnóstico**.
- Para un mod del Workshop que no tenés, responde **¿Me puede funcionar en (perfil)?** punto por punto, cada uno marcado **Sabido** (leído directo de los datos), **Probable** (lo que indican los datos, no una prueba) o **Desconocido** (no hay datos ni para un lado ni para el otro). Nunca un sí a secas.

## Qué build revisa

Al lado del título, Diagnóstico nombra la build que revisa. Con la estable y la pre-release en esta PC (mirá [Estable y pre-release](help:play-builds)), dice **Revisando para 42.xx** con un selector para elegir la build: por defecto, la que tu carpeta Zomboid juega de verdad. Una build que tu carpeta Zomboid no juega es una vista previa: no se hacen ni se quitan copias arregladas para ella, y una línea lo dice. Mientras Steam está en la pre-release, otra línea nombra los archivos que quedaron en la carpeta del juego y que Steam no puso.

## Para tener en cuenta

- Los arreglos de **Mods** se guardan en la lista de mods del perfil activo.
- Los archivos fusionados y los parches del shim se aplican la próxima vez que arranca el juego.
- "Llena la consola" se mide con el `console.txt` de la última sesión, así que se actualiza después de jugar.
- Hacer clic en la etiqueta de un problema en la Lista de mods abre esta pantalla en esa fila.

## Ver también

- [Revisar tus mods](help:health-mods): la parte **Mods**: pestañas, botones de arreglo, seguridad y tiempo por mod.
- [Qué significa cada problema](help:health-problems): los códigos de las filas.
- [El Doctor y lo que aprende esta PC](help:health-doctor): el chat, el cerebro y la tarjeta de Studio Link.
- [El juego y el servidor](help:health-game): memoria, arranque, frames, disco y el servidor.
- [Centro de monitoreo](help:monitor): el registro del juego mientras corre.
- [Copias arregladas](help:fixed-copies): lo que hace **Crear copia arreglada**.
