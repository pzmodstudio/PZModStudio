---
id: settings
version: 1
aliases: opciones, preferencias, configuración, rutas, carpetas, idioma
---
# Configuración

En Configuración le decís al Studio dónde están tu juego y tus mods, y elegís cómo se comporta: idioma, ventana, avisos, cómo arranca y algunos extras opcionales. Cada cambio se guarda apenas lo hacés.

## Simple y Completo

La tarjeta de arriba, [Cuánto del Studio mostrar](ui:settings.mode), elige una de dos vistas. El mismo interruptor está siempre al pie de la barra izquierda, bajo [Vista](ui:shell.view). Cambiarlo nunca borra ni apaga nada: solo muestra u oculta pantallas, y podés ir y volver cuando quieras.

- [Simple](ui:settings.mode.simple) muestra lo que necesitás para jugar con mods:
  - **Inicio**, el [Hub](help:hub): arriba el perfil en uso, **Jugar**, **Continuar** (tu última partida con este perfil, cuando ya tengas una) y el chequeo en una línea: verde cuando no hay nada que hacer, rojo con **Ver qué hacer** cuando hay algo para arreglar antes. Abajo, un tablero de tarjetas más chico.
  - **Perfiles**, **Lista de mods**, **Explorar mods**, **Partidas** y **Diagnóstico**.
  - La **Lista de mods** deja prender y apagar, ordenar (a mano o con **Ordenar automáticamente**), buscar, y filtrar por prendidos, apagados y con problemas. Cada mod marca en rojo, con palabras simples, solo lo que hay que arreglar, con su botón al lado. Grupos, notas, presets, los demás filtros y los tiempos de carga quedan en Completo.
  - **Diagnóstico** abre directo en lo que tenés que arreglar, con un botón cada cosa. Las sugerencias opcionales (el juego anda sin ellas) y lo que es solo para saber o ya arregló el Studio se cuentan debajo de la lista, sin mostrarse; **Mostrar todo (Completo)** las muestra. **Arreglar N problema(s) automáticamente** cuenta y arregla solo los de la lista que ves: las sugerencias ocultas no se tocan.
  - Acá, Configuración deja las pestañas [Carpetas](ui:settings.tab.paths), [Avisos](ui:settings.tab.alerts), [La app](ui:settings.tab.app) y [Apariencia](ui:settings.tab.look).
- [Completo](ui:settings.mode.advanced) es el Studio entero: todas las pantallas en la barra (Centro de monitoreo, Novedades, Mapas, Fusionador de mods, Servidores, Desarrollador), todas las pestañas de Diagnóstico y todas las de Configuración.

Una instalación nueva arranca en **Simple**, con el recorrido de bienvenida (mirá [PZ Mod Studio](help:index)). Si el Studio ya se usó en esta PC, arranca en **Completo**, como se vio siempre, y la primera vez aparece una línea arriba que ofrece probar Simple: **Probar Simple** o **No, gracias**. Se muestra una sola vez, y nunca si ya elegiste una vista. La elección se recuerda en esta PC.

Un enlace desde otra pantalla igual puede abrir una pantalla que Simple oculta (por ejemplo, los pasos del Doctor); aparece en la barra mientras está abierta.

## Qué ves

La pantalla tiene pestañas arriba, una al lado de la otra:

- [Carpetas](ui:settings.tab.paths): dónde están el juego, el Workshop, tu carpeta Zomboid y la lista de mods.
- [Avisos](ui:settings.tab.alerts): qué avisos te muestra el Studio.
- [La app](ui:settings.tab.app): cómo arranca el Studio, su ventana y el botón de cerrar, el menú del clic derecho, el idioma, recordar el inicio del juego, la pantalla de Mods del juego, buscar versiones nuevas, la traducción, las versiones anteriores de los mods y los atajos de teclado.
- [Apariencia](ui:settings.tab.look): el tema, el fondo, los paneles, el texto, las disposiciones de trabajo y la barra de tareas.
- [Avanzado](ui:settings.tab.advanced): el diagnóstico de la app y, con el interruptor **Dev** prendido, los mods Java que permitiste en ZombieBuddy.
- [Arreglos para Build 42](ui:settings.tab.shim): qué cubre el shim de compatibilidad para Build 42, con un interruptor por cada mod que parchea.
- [Servidor MCP para agentes](ui:settings.tab.mcp): solo aparece con el interruptor **Dev** encendido.

## Carpetas

Apretá [Detectar carpetas](ui:settings.paths.autodetect) para que el Studio encuentre todo solo. Para fijar una carpeta a mano, apretá **Elegir...** al lado. Un aviso **Guardado.** confirma el cambio.

- **Carpeta de instalación de Project Zomboid**: la carpeta con `ProjectZomboid64.exe`. Muestra **Juego encontrado** cuando la carpeta es correcta, y **El Studio no encuentra el juego acá** cuando no. Sirve para Steam, GOG o instalaciones manuales.
- **Carpeta del Steam Workshop (opcional si no usás Steam)**: donde Steam descarga los mods del Workshop (`workshop/content/108600`). Dejala vacía si jugás en GOG o ponés los mods a mano en `Zomboid/mods`.
- **Carpeta Zomboid del usuario (datos y mods locales)**: tu carpeta `C:\Users\<Usuario>\Zomboid`, con registros, partidas, perfiles y mods locales. Es obligatoria.
- **Archivo de la lista de mods (Zomboid/mods/default.txt)**: el archivo que el juego lee para saber qué mods están activos y en qué orden. Se encuentra solo; **Elegir...** acá elige un archivo, no una carpeta.

Sin una carpeta del juego válida, pantallas como el Fusionador de mods te piden que primero vengas acá.

## Avisos

En [Avisos y notificaciones](ui:settings.alerts.notifications) podés silenciar o volver a mostrar tres mensajes:

- **Aviso al iniciar con mods en conflicto sin fusionar**: el aviso antes de iniciar cuando tus mods activos comparten archivos que ningún paquete de fusión activo resuelve (o los resuelve desde versiones viejas de los mods).
- **Aviso al iniciar con mods que definen lo mismo**: el aviso antes de iniciar cuando dos mods activos definen distinto el mismo objeto, receta o texto y ningún paquete decide cuál queda. No rompe nada: gana el que carga último.
- **Mensaje explicativo al ordenar dependencias**: la explicación que aparece al ordenar dependencias en la Lista de mods.

Cada uno tiene **Silenciar** / **Volver a mostrar**.

## Cómo arranca el Studio y su ventana

- [¿Qué se abre cuando arranca el Studio?](ui:settings.app.start):
  - **Volver al Hub (predeterminado)**: el [Hub](help:hub) se abre siempre, con o sin perfil.
  - **Un módulo de un perfil**: abre directo en una pantalla de un **Perfil** (**El activo**, o uno por nombre) y un **Módulo**. Si elegís un perfil por nombre, el Studio pasa la lista de mods de tu juego a ese perfil al abrir, como hace Activar en Perfiles. No lo cambia mientras el juego está abierto, ni cuando eso cambiaría el archivo de arranque del juego (eso espera tu OK en Perfiles). Cuando no puede abrir ahí (no hay perfil activo, el perfil ya no existe, el juego está abierto, esa pantalla está oculta en esta vista), se abre el Hub con una línea que dice por qué.
  - Las opciones viejas se pasaron solas: **Pantalla de perfiles** quedó como Perfiles con el perfil activo, y **Abrir el último perfil directamente** como la Lista de mods con el perfil activo.
- **Abrir la ventana como la dejé**: mismo tamaño, lugar y monitor, maximizada o en pantalla completa si lo estaba. Si ese monitor ya no está, abre en el principal.
- **El botón de cerrar (X)**: **Cierra el Studio** lo cierra (el juego sigue si está abierto). **Lo deja en la bandeja, al lado del reloj** oculta la ventana y el Studio sigue atento al juego (copias al salir, el perfil en la pantalla de Mods del juego). Hacé clic en el ícono de la bandeja para volver a abrirlo; su menú tiene **Salir**.

## Menú del clic derecho

[Menú del clic derecho](ui:settings.app.menuStyle): **Lista** (el menú de siempre, el predeterminado) o **Radial** (un anillo alrededor del puntero: mantené apretado el botón derecho, movete hacia una acción y soltá). Los dos ofrecen las mismas acciones; desde el teclado (Mayús+F10 o la tecla Menú) siempre se abre la lista. Más en [Tu espacio de trabajo](help:workspace).

## Idioma

Elegí el idioma de la app en [Idioma](ui:settings.app.language): English, Español, Português (Brasil), Français, Deutsch, Русский o 简体中文. Si a un idioma le falta una línea, se muestra en inglés. Los mensajes del propio juego (errores, avisos, las líneas del registro en el Monitor) quedan como el juego los escribe.

## Inicio del juego y la pantalla de Mods del juego

- **Recordar el inicio del juego**: encendido, el botón de inicio arranca en el modo que usaste la última vez (depuración, ventana, normal...). Apagado, siempre arranca en Modo depuración (pantalla completa), el recomendado.
- **La pantalla de Mods del juego, con otro administrador de mods activo**: solo un administrador de mods puede dibujar la pantalla de Mods del juego. Cuando hay otro activo, elegí **Preguntarme en el juego**, **La de PZ Mod Studio (vuelve a preguntar si activás el otro)** o **La del otro administrador**. Las copias de partidas y el aviso antes de cargar siguen siendo de PZ Mod Studio en los dos casos.

## Actualizaciones de la app

- **Buscar versiones nuevas de PZ Mod Studio**: al abrir y cada 6 horas mientras está abierto, el Studio le pregunta a GitHub cuál es la última versión publicada. Si hay una más nueva, una barra debajo del encabezado lo avisa. **Actualizar ahora** baja la versión nueva, comprueba que la firmó el proyecto (la firma de `SHA256SUMS.txt` y el SHA-256 del zip), la pone en lugar de la que tenés y reinicia el Studio; si algo no coincide, no cambia nada. **Descargar** abre la página de la versión en el navegador, y **Ahora no** oculta el aviso hasta la próxima versión. Si el Studio está instalado en una carpeta donde no puede escribir (Archivos de programa, para todos los usuarios), actualizalo con el instalador de la página. Nada se instala sin que lo pidas, y no se envía nada. **Buscar ahora** pregunta en el momento. Si GitHub no responde, el Studio le pregunta a su página de itch.io; entonces el aviso ofrece solo la página de descarga, sin **Actualizar ahora**. Apagado, no se consulta GitHub.

## Versiones anteriores de los mods

- **Guardar versiones anteriores de los mods** (la app pregunta la primera vez, diciendo cuánto ocuparía y en qué disco; antes de que respondas no se guarda nada): Steam no guarda versiones viejas de un mod del Workshop. El Studio guarda una copia de la versión instalada de cada mod del Workshop que usa un perfil, en `Zomboid/PZModStudio_Versions`, antes de que Steam la reemplace; **Versiones…** en la Lista de mods repone una. **Hasta** fija el espacio que puede ocupar (10 GB al principio; un límite que elegiste queda como lo elegiste); cada archivo se guarda una sola vez, así que una versión después de una actualización ocupa solo lo que cambió. Pasado el límite se van primero las versiones anteriores más viejas, después las copias de mods que no están en el perfil activo; las guardadas a mano quedan. Sea cual sea el límite, el Studio nunca llena el disco: una pasada siempre deja libre el 15% del tamaño del disco, y cuando eso es lo que frena las copias la tarjeta dice **Limitado por el espacio libre en D:** (con el límite que vale por ahora). **Carpeta** muestra dónde están las copias y cuánto ocupan; **Elegir carpeta…** las mueve, por ejemplo a otro disco: se copia cada archivo, se comprueba contra el original y recién después se borra la carpeta vieja (en el mismo disco solo se le cambia el nombre). Una carpeta que ya tiene otros archivos recibe una carpeta `PZModStudio_Versions` adentro. No se puede mover con el juego abierto ni durante una pasada, ni a la raíz de un disco, la carpeta del Workshop de Steam, la carpeta del juego, `Zomboid/mods` o `Zomboid/Saves`. La línea de abajo dice cuánto se usa y cuántos de tus mods del Workshop están cubiertos; los que quedaron sin copia por falta de lugar se nombran. **Guardar ahora** hace una pasada en el momento (también se hace sola un rato después de que arranca el Studio y cada vez que Steam actualiza algo). Con el juego abierto no se hace nada, y la carpeta del Workshop solo se lee.

## Atajos de teclado

[Atajos de teclado](ui:settings.app.shortcuts) lista todas las teclas a las que responde la app, solo para leer: la misma lista que la página de ayuda [Atajos de teclado](help:shortcuts).

## Apariencia

La pestaña [Apariencia](ui:settings.tab.look): el [tema](ui:settings.look.theme), el [texto](ui:settings.look.text), el [fondo](ui:settings.look.background), los [paneles](ui:settings.look.panels) y [menos efectos](ui:settings.look.effects), explicados en [Cómo se ve el Studio](help:look); las [disposiciones de trabajo](ui:settings.look.layouts) y la [barra de tareas](ui:settings.look.taskbar), explicadas en [Tu espacio de trabajo](help:workspace). Todo queda guardado solo en esta PC.

## Diagnóstico

**Diagnóstico** junta lo que necesita un reporte de problema: versiones del Studio y de Windows, las carpetas, la versión del juego, el perfil activo, el Studio Link, Zombie Buddy, si Steam está limitando los pedidos y el final del registro del Studio. **Copiar diagnóstico** lo copia; tu nombre de usuario de Windows y el nombre de la PC se reemplazan por `<user>` y `<pc>`. Revisalo antes de pegarlo en algún lado. **Abrir carpeta de registros** abre la carpeta con los registros propios del Studio.

## Traducción

Explorar mods tiene un botón Traducir en la página de cada mod y otro para los resúmenes de una página de resultados; los borradores de traducción de la pantalla Desarrollador usan el mismo servicio. Sin clave, se usa el servicio gratuito de Google Translate (no es oficial y puede dejar de andar algún día). Con una clave de la API de DeepL (gratis hasta 500.000 caracteres por mes), se usa DeepL primero: apretá **Conseguir una clave de DeepL**, pegala y apretá **Verificar y guardar**. La clave se guarda en el Administrador de credenciales de Windows, solo en esta PC; **Quitar** la borra. Las traducciones ya hechas quedan guardadas en esta PC, así un texto no se vuelve a mandar; **Borrarlas** las elimina.

## Funciones para desarrolladores

Ya no están en Configuración: son el interruptor **Dev** abajo de la barra lateral, debajo de **Vista: Simple | Completo**. Aparece solo en Completo; en Simple está oculto y las funciones para desarrolladores quedan apagadas, y tu elección vuelve cuando pasás a Completo. Sin barra lateral (el diseño de solo barra), el mismo interruptor está en el menú **⋯** de la barra, al lado de Simple / Completo. **Ctrl+F** también lo encuentra: escribí "desarrollador" o "dev".

Dev muestra la pantalla Desarrollador en la barra lateral, la pestaña **Servidor MCP para agentes** (que deja a un asistente de IA manejar el Studio) y el mod acompañante que ejecuta comandos dentro del juego. Un jugador no lo necesita; dejalo apagado salvo que estés desarrollando con eso. La elección se recuerda en esta PC.

## Arreglos para Build 42

Esta pestaña explica el shim de compatibilidad para Build 42: un archivo que el Studio escribe en cada paquete de fusión que arma, y que parchea las llamadas que hacen los mods de Build 41 a cosas que la Build 42 renombró o quitó. Las partes 1 a 6 se aplican siempre que haya un paquete de fusión activo. La parte 7 parchea mods concretos, cada uno con un interruptor **SÍ** / **NO**. Un interruptor se escribe de una vez en cada paquete del Studio en disco; no hace falta publicar, y el juego lo lee en el próximo inicio.

## Servidor MCP para agentes

Solo con el interruptor **Dev** encendido. Elegí tu cliente de IA, apretá **Copiar JSON de MCP** y pegalo en el archivo de configuración de ese cliente; abajo se muestran los pasos para cada cliente. No ejecutes `pz-mcp-server.exe` con doble clic: que quede una ventana negra en blanco es normal, y tu cliente de IA lo abre y lo cierra solo.

## Bueno saber

- Las carpetas, el idioma, la ventana y los avisos se aplican en el momento; nada necesita reiniciar salvo los interruptores del shim, que el juego lee en el próximo inicio.

## En Linux

La versión para Linux (AppImage o .deb) encuentra Steam en sus carpetas de siempre (`~/.local/share/Steam`, `~/.steam`, la de Flatpak) y la carpeta Zomboid en tu carpeta personal. Algunas cosas funcionan solo en Windows: actualizar la app en el lugar (en Linux **Descargar** abre la página de la versión), mover y capturar la ventana del juego para un asistente de IA (estacionar, capturas, clics, teclas), el registro de falta de memoria de Windows, suscribirse con el cliente de Steam y bajar SteamCMD (instalalo desde tu distribución). Las claves y contraseñas guardadas quedan en un archivo privado, `~/.config/PZModStudio/secrets.json`, en vez de un almacén de credenciales. Para un cliente de IA, el servidor de consola es `/usr/bin/pz-mcp-server` con el .deb; el AppImage sirve MCP por sí mismo con `--mcp`.
