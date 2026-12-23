---
id: health-game
version: 1
aliases: memoria del juego, xmx, tiempo de arranque, frames, fps, tirones, disco, liberar espacio, mods sin uso, salud del servidor
---
# El juego y el servidor

La parte **Juego** de Diagnóstico es lo que la app sabe del juego en sí, aparte de los mods. Cinco pestañas: [En vivo](ui:health.tab.live), [Memoria](ui:health.tab.memory), [Arranque](ui:health.tab.boot), [Frames](ui:health.tab.frames) y [Disco](ui:health.tab.disk). La parte **Servidor** está al final. [Mostrame](show:module.HEALTH)

## En vivo

Lo que usa el juego ahora: arriba, la memoria libre de la PC (el medidor de la [barra de arriba](ui:shell.topbar) trae a esta pestaña). Debajo, una tarjeta por cada juego abierto: memoria contra su límite de Java, CPU, en qué pantalla está (menú, conectando, en partida), la última línea de su registro, cuántos errores tiene, y botones para abrir su carpeta y su registro. Con el juego cerrado muestra lo de la última vez: el último arranque, el límite de memoria, las sesiones que se quedaron sin memoria y las veces que Windows se quedó sin memoria.

## Memoria

En **Juego** > **Memoria**: cuánta memoria puede usar el Java del juego (`-Xmx` en `ProjectZomboid64.json`), de la que tiene la PC, con una recomendación para tus mods activos y un aviso si en una sesión reciente se quedó sin memoria. Elegí un valor (de 2 GB hasta la mitad de la memoria de la PC) y **Aplicar** con el juego cerrado; se aplica en el próximo inicio, y una copia del archivo de antes del cambio queda en `PZModStudio_Backups`.

Cada perfil guarda su propio valor: al activar un perfil, el juego recibe su memoria. Un perfil sin valor propio usa el último elegido. Si una actualización del juego vuelve a poner su valor, el Studio pone el tuyo la próxima vez que abre el juego.

Si en los últimos 14 días Windows mismo se quedó sin memoria con el juego abierto, también aparece acá, con lo que ayuda (un archivo de paginación más grande, cerrar otros programas pesados). Eso no es la memoria del Java del juego, así que subir el valor de arriba no lo arregla.

## Arranque

En **Juego** > **Arranque**: cuánto tardó el juego en llegar al menú principal, etapa por etapa (archivos de los mods, scripts, Lua, modelos, etc.), según el log que deja cada inicio. Cada arranque se compara con tu arranque habitual con más o menos la misma cantidad de mods; una etapa en ámbar tardó mucho más que lo normal. Elegí un arranque anterior para verlo.

## Frames y tirones

En **Juego** > **Frames**: los tiempos de frame mientras jugás (fps, frames de más de 25, 50 y 100 ms), los chunks cargados y, por mod, los handlers que más tiempo trabaron un frame, con archivo y línea. Los cuenta el mismo medidor de **Mods** > **Tiempo por mod** ([mirá Revisar tus mods](help:health-mods)), así que tocá **Medir** ahí primero y jugá unos minutos. **Volver a leer** lee los números más nuevos.

## Liberar espacio

Arriba de **Disco**, **Liberar espacio**: **Vaciar caché** borra lo que el Studio guarda para no volver a leer o pedir lo mismo (las revisiones de cada mod, lo que dijo Steam, las imágenes de los mapas, las traducciones); lo vuelve a armar solo y nunca toca mods, partidas, perfiles ni notas. Si hiciste un test multiplayer, **Carpeta del jugador 2** manda a la Papelera la carpeta `Zomboid2` del segundo juego (con copias de los mods del servidor); los mods en desarrollo enlazados ahí no se tocan, y el próximo test la vuelve a armar. No se puede mientras el test corre.

## Cuánto ocupa cada mod

En **Juego** > **Disco**: cuánto ocupa cada mod instalado, contado por lo que se va junto (un ítem del Workshop con todos sus mods, una carpeta de `Zomboid/mods`). Medirlo tarda un par de segundos.

- **Nada lo usa** (ámbar): ningún perfil lo tiene, ni prendido ni apagado; ninguna partida lo nombra en su lista; ningún servidor guardado lo cargó; no está en la lista activa del juego.
- **Apagado en todos lados** (celeste): algún perfil lo guarda, pero apagado, y ninguna partida ni servidor lo usa.
- **Sobrante**: una carpeta del Workshop de un ítem al que ya no estás suscrito; Steam a veces las deja.
- **Tu subida**: un mod tuyo en `Zomboid/Workshop`. Se muestra, nunca se ofrece borrarlo.

Marcá los que quieras sacar. Un ítem del Workshop se va con **Desuscribirse de N ítems** (Steam tiene que estar abierto, y borra los archivos solo). Una carpeta local o un sobrante va con **Mandar N carpetas a la Papelera**: se puede recuperar desde la Papelera de reciclaje. Antes de cada una se pide confirmación con los nombres. Con el juego abierto no se manda nada a la Papelera.

## Carpetas del juego y del Studio

Abajo, **Carpetas del juego y del Studio**: cuánto ocupan el juego, los mods del Workshop, los mods locales, las partidas, las copias de partidas, las versiones guardadas de mods, las copias de la lista de mods, la caché, las descargas a medio instalar y los registros, con un botón para abrir cada carpeta. Desde ahí no se borra nada.

## Servidor

El servidor que corre en esta PC (el que arrancás desde Servidores, o el de un test multiplayer), con la misma tarjeta: memoria contra su límite, CPU, si ya arrancó, la última línea de su registro y cuántos errores tiene. Durante un test multiplayer aparecen también sus jugadores. Sin ningún servidor corriendo, un botón lleva a **Servidores** para arrancar uno.

Un servidor de otra PC al que te unís no se puede medir desde acá: solo el que corre en esta PC.

## Ver también

- [Diagnóstico](help:health): el resumen y la build que revisa.
- [Centro de monitoreo](help:monitor): el registro del juego mientras corre.
- [Servidores](help:servers): arrancá el servidor que mide esta parte.
