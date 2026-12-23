---
id: studio-link
version: 1
aliases: link, mod link, Z_StudioLink, pantalla de mods, en el juego, registro de errores, aviso de errores, líneas de servidor
---
# El mod Studio Link

PZ Mod Studio Link (`Z_StudioLink`) es un mod chico para la Build 42 que el Studio instala y deja prendido en todos los perfiles. Es la parte de la app dentro del juego: una parte funciona sola, el resto necesita la app.

## Su propia pantalla de Mods

El botón **MODS** del menú principal abre la pantalla de Mods del Link en vez de la del juego. Por sí sola ofrece:

- todos los mods instalados con un buscador (nombre, ID del mod, ID del Workshop, autor) y filtros (**Todos**, **Activos**, **Desactivados**, **Favoritos**, **Actualizados**, **Problemas**, **Mapas**);
- los datos de cada mod: qué requiere y qué lo necesita, sus builds, su página del Workshop;
- prender y apagar mods junto con lo que requieren, varios a la vez con Ctrl o Shift;
- el orden de carga: ordenado por él, subiendo y bajando, o arrastrando, nunca por encima de lo que un mod requiere;
- grupos por autor o categoría, las opciones de cada mod (**Opciones del mod**), el **Orden de mapas**, y **Deshacer** / **Rehacer**;
- **Aceptar** guarda en la lista que lee el juego, igual que la pantalla original. **Pantalla del juego** abre la original.

## Archivos compartidos

Cuando dos mods prendidos traen el mismo archivo Lua, el juego corre una sola copia, la del mod que carga después. El mod cuya copia se usa se marca **Reemplaza**, el mod cuya copia no se usa **Reemplazado**. El botón del resumen **N comparten archivos** los muestra (su ayuda explica las marcas) y la ficha de cada mod nombra los archivos y el otro mod. Se revisa con los mods que el juego cargó, unos segundos después de que aparece el menú principal, y solo se miran archivos Lua.

## Recargar y líneas de servidor

- **Recargar mods** hace que el juego vuelva a leer sus carpetas de mods, así un objeto del Workshop al que te suscribiste (o que se actualizó) con el juego abierto aparece sin reiniciar; el juego recarga su Lua, como después de **Aceptar**.
- **Líneas de servidor** copia los mods prendidos como las líneas `Mods=`, `WorkshopItems=` y `Map=` de un servidor dedicado, en orden de carga, para pegarlas sobre esas líneas del `.ini` del servidor en `Zomboid/Server`. Los mods sin objeto del Workshop se nombran en una línea de comentario, para copiarlos a la carpeta de mods del servidor.

## La pantalla de Mods con la app

Con la app, la misma pantalla además muestra solo los mods del perfil (**Mods del perfil** / **Todos los instalados**), los avisos de Diagnóstico en cada mod, los mods actualizados desde tu última sesión (en su ficha, las últimas notas de cambios de su autor y si la actualización puede romper una partida), tus notas y grupos, y un botón para agregar al perfil los mods nuevos que no están en ninguno. **Sincronizar con PZ Mod Studio** trae lo que cambió la app, y **Abrir PZ Mod Studio** pone la app al frente.

Si está prendido otro administrador de mods que maneja la pantalla de Mods, el Link te pregunta cuál pantalla querés, y si elegís la otra se la deja.

## La tarjeta del menú principal

Si la app ya se ejecutó en esta PC, una tarjeta en el menú principal muestra si la app está abierta o cerrada, el perfil activo y su cantidad de mods, los errores y avisos de Diagnóstico, y **Continuar: (partida)** con lo que cambió en sus mods desde su última sesión. Si la app nunca se instaló, la tarjeta en cambio invita a conseguirla, con **Descargar** (copia la dirección de la página de descarga) y **Ocultar**.

## El aviso de errores

Cuando el juego registra un error de Lua, un aviso nombra el mod del que vino (y qué mod lo llamó), con el último mensaje. **Copiar reporte** pone el error en el portapapeles para mandárselo al autor del mod, **Ver en Mods** abre la pantalla de Mods en ese mod, y **Ver en el Studio** abre el Centro de monitoreo en su tarjeta. El aviso no aparece si está prendido otro mod que ya muestra estos errores.

## Todos los errores de la sesión

**Todos (N)**, y **Errores de Lua (N)** en el menú de pausa, abren todos los errores de la sesión, cada tipo una vez con cuántas veces pasó, su mod y archivo:línea. Un clic copia uno; **Copiar todos** los copia todos con la versión del juego, el modo y cuántos mods hay prendidos. Un reporte nombra cada mod con su ID, su versión y su objeto del Workshop.

El contador rojo **ERROR** propio del juego, abajo a la derecha, lo dibuja el Java del juego, que Lua no alcanza: el Link no puede ocultarlo.

## El registro de errores

Cada error se guarda también en `Zomboid/Lua/PZModStudio_LinkErrorLog.txt` al segundo de pasar, así un cierre inesperado, una desconexión o volver al menú no lo pierde. Cada tipo se guarda una vez completo (mod, archivo:línea, mensaje, pila) con sus repeticiones contadas, bajo un encabezado con la fecha, la versión y si era el menú o qué partida, y una línea donde el juego volvió al menú principal o el servidor lo desconectó. El archivo guarda más o menos las últimas 3000 líneas. **Registro de errores** en la lista abre su carpeta y copia su ruta.

## Para autores de mods

`PZModStudioLink.registerReport("TuModId", fn)` (o `PZModStudioLinkReports["TuModId"] = fn` desde Lua que corre antes que el del Link) agrega tu propia información a los reportes. `fn(err)` devuelve un texto, una lista de líneas o una tabla de nombre = valor; solo corre cuando se arma un reporte, dentro de `pcall`. Su texto va en **Copiar todos**, y en **Copiar reporte** y el registro de errores para un error de tu mod. Los reportes de depuración de otros mods, los que los mods ya registran para herramientas de errores, van a los mismos lugares con el nombre que les dio cada mod.

## Al unirse a un servidor

Si el juego corta la conexión porque un mod del Workshop no coincide con el del servidor, el Link nombra el mod (el juego solo da un número), explica qué hacer según el caso (el servidor se actualiza al reiniciarse, o Steam tiene que bajar la versión nueva) y ofrece **Copiar links del Workshop**. Si la versión del juego no es la del servidor, también lo dice con las dos versiones.

Al hostear (**HOST**, **Iniciar**), el juego carga la lista de mods de esa configuración de servidor, no la de la pantalla de Mods. Si esa lista no tiene mods que tenés prendidos, o nombra mods que esta PC no tiene, el Link pregunta antes: **Sí** hostea igual, **No** vuelve (en **Editar configuración** cambiás sus mods).

## Funciones que dos mods cambian

Cuando Diagnóstico ve que dos mods redefinen la misma función, el Link le pregunta al juego, unos segundos después del menú principal y de cargar una partida, de qué archivo es la función que quedó. Diagnóstico lo muestra como **Comprobado en el juego**.

## Sin la app

La pantalla de Mods del Link (con **Líneas de servidor**), el aviso de errores y su registro (sin **Ver en el Studio**) y la tarjeta de invitación.

## Con un perfil activo

Aun con la app cerrada, la pantalla de Mods muestra el perfil como lo dejó la app. En la pantalla de carga cada partida dice si sus mods coinciden con el perfil; una partida que usa mods fuera del perfil no carga, y una partida con la lista de mods vacía pregunta antes.

## Solo con la app abierta

Las copias de una partida antes de cargarla con mods cambiados y al salir de ella, jugar una partida en una copia, agregar mods nuevos al perfil, **Sincronizar**, **Abrir PZ Mod Studio** y **Ver en el Studio**. Las notas, los grupos, los perfiles y Diagnóstico se hacen en la app; el juego solo los muestra.

## Ver también

- [Centro de monitoreo](help:monitor): las tarjetas de error a las que apunta el Link.
- [Partidas](help:saves): copias de seguridad y la lista de mods propia de una partida.
- [Servidores](help:servers): alojar y entrar con tus mods.
- [Lista de mods](help:mod-list): los mismos interruptores y el mismo orden de carga, en la app.
