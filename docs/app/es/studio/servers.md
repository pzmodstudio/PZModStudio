---
id: servers
version: 1
aliases: multijugador, servidor, hostear, unirse
---
# Servidores

La pantalla Servidores tiene tres pestañas arriba: **Servidores públicos** y **Mis servidores**, para encontrar un servidor multijugador y unirte, y **Alojar un servidor**, para correr tu propio servidor dedicado desde esta PC. En **Alojar un servidor**, una barra dice si tu servidor está encendido, con **Ver cómo rinde** (abre Diagnóstico > Servidor: memoria, CPU, si ya arrancó y qué dice su registro), **Compartir invitación** y el botón para volver a leer los archivos de servidor.

## Unirse a un servidor: encontrar uno

En **Servidores públicos**, apretá **Buscar servidores**. El Studio le pide a Steam todos los servidores de Project Zomboid, como el buscador del propio juego, a través del cliente de Steam abierto en esta PC (no hace falta clave; mientras pregunta, Steam te muestra jugando a Project Zomboid). Los servidores aparecen a medida que responden; todos tardan alrededor de un minuto y medio. **Detener** corta la búsqueda, **Buscar de nuevo** empieza otra vez.

Achicá la lista con el cuadro (**Nombre o mapa**) y los filtros: **Solo mi versión**, **Con jugadores**, **No llenos**, **Sin contraseña**, **Con y sin mods** / **Con mods** / **Sin mods**, y ordená por **Más jugadores**, **Menor ping** o **Nombre**. Hacé clic derecho en un servidor para ver un menú: **Ver lo que dice**, **Entrar**, **Marcar con estrella**, **Copiar la dirección**, crear un perfil con sus mods y, para un servidor de **Mis servidores**, **Olvidar este servidor**.

**Mis servidores** guarda los servidores que marcaste con estrella (**Con estrella**) y aquellos a los que entraste desde acá (**Entraste desde acá**). Para agregar un servidor privado o de un amigo, escribí su dirección en **Agregar un servidor por su dirección** (`ip:puerto`; 16261 si no ponés el puerto), un nombre opcional y la contraseña, y apretá **Agregar**. La contraseña se guarda en el almacén de credenciales de Windows, nunca en un archivo.

## Unirse a un servidor: entrar

1. Hacé clic en un servidor. El panel de la derecha muestra su versión, si está abierto a todos o solo con lista blanca, su último reinicio y sus mods. Cada mod tiene un color: **Instalado y activo**, **Instalado** o **Lo descarga el juego**.
2. Si el servidor usa otra versión que la tuya, un aviso lo dice: el juego no te deja entrar hasta que coincidan (rama beta de Steam).
3. Escribí la contraseña del servidor si tiene, y marcá **Recordar la contraseña del servidor** para guardarla. Una guardada se muestra como una línea verde (**Contraseña del servidor guardada en Windows**) en vez del campo: el Studio la pone sola al entrar. **Cambiar** abre el campo para una nueva y **Olvidar** la borra. La contraseña de tu cuenta la escribís en la ventana de conexión del juego.
4. Cerrá el juego si está abierto y apretá **Entrar**.

El juego abre en la ventana de conexión de este servidor con la contraseña del servidor ya puesta, y tu usuario también si lo escribiste en **Tu usuario en este servidor** (el Studio lo guarda; el mod Studio Link lo completa). Ahí escribís la contraseña de tu cuenta y tocás **Conectar**, que no se activa sin usuario. Un usuario nuevo crea una cuenta nueva en ese servidor. El juego descarga los mods del servidor y los usa solo ahí: tu lista de mods queda como está; el perfil con el que entrás los recibe (abajo).

Con el mod Studio Link, el servidor también queda en los **Favoritos** del juego (pestaña Favorites de su pantalla Multijugador), con tu usuario debajo, igual que si lo hubieras agregado con **Add Server** y **Add New Account**. Así, si te desconectás, lo tenés ahí para volver a entrar sin cerrar el juego. No se agrega dos veces, y la contraseña de tu cuenta no se guarda; la del servidor sí, como la guarda el juego.

## Crear un perfil para un servidor

Un servidor solo anuncia sus primeros mods (Steam corta la lista). Después de entrar una vez desde acá, el Studio conoce la lista completa y el botón pasa a ser **Crear un perfil con estos N mods**. Antes de eso, **Crear un perfil con los N mods que anuncia** usa la lista parcial. El perfil se llama "Servidor: (nombre)" y respeta el orden del servidor. Antes de crearlo te avisa qué mods no están instalados ahora.

Para jugar con él, activalo en Perfiles antes de entrar. Cada vez que entrás desde acá, cuando el juego ya cargó los mods del servidor, se agregan al perfil activo con el que entraste: activos, en el orden del servidor, con los que el juego te hizo descargar. Sus otros mods quedan en él, apagados, salvo los que corren solo de tu lado (ZombieBuddy y sus mods de Java para el cliente, como Viewpoint): siguen como los tenías. El panel del servidor dice qué perfil es.

## Alojar un servidor: la lista de servidores

A la izquierda, **Configuraciones de servidor (.ini)** lista las configuraciones de servidor de `Zomboid/Server`, con la cantidad de mods y de ítems del Workshop, y **En marcha** para el que está arriba. Escribí un nombre y apretá **Crear** para hacer una nueva, o **⚡ Crear la configuración por defecto (servertest.ini)** cuando no hay ninguna. El tacho borra una configuración del disco (primero te pregunta). Elegí una para ver sus pestañas. El cartel de arriba muestra **EN LÍNEA** o **DESCONECTADO**, **Compartir invitación** (copia un texto de invitación con el nombre, el puerto, los jugadores máximos, la contraseña y la cantidad de mods; vos completás tu IP pública y abrís el puerto en el router) y un botón para recargar los archivos de servidor.

## Host y lanzador

- **Memoria (-Xmx)**: 4, 8, 12 o 16 GB para el servidor.
- **Contraseña de admin**: fija la contraseña de la cuenta `admin` cuando arranca el servidor. El Studio la guarda en el Administrador de credenciales de Windows (nunca en un archivo), así un asistente conectado al Studio puede volver a iniciar este servidor sin que se la den.
- **Autenticación y red**: **Steam activado** o **NoSteam (LAN)**.
- **Iniciar servidor dedicado (nombre)** lo arranca en su propia ventana de consola. Mientras corre, **Detener servidor dedicado** detiene el servidor que inició el Studio (nunca otros programas Java), y **Reiniciar** lo detiene y lo vuelve a arrancar en el momento (para avisar antes a los jugadores, usá la pestaña **Reinicios**).

**Programa del servidor.** Un servidor anda con los archivos del propio juego, salvo que elijas otra cosa. El recuadro **Programa del servidor** ofrece en cambio el **Project Zomboid Dedicated Server** oficial: un programa aparte que Steam da gratis (app 380870), que puede estar en otra rama que tu juego y se actualiza por separado.

1. Elegí una **Carpeta del servidor dedicado**: una carpeta vacía o nueva en un disco con lugar (no la del juego, no `Zomboid`). Si ya hay un servidor dedicado en esta PC (de la Biblioteca > Herramientas de Steam, o de un SteamCMD anterior), se encuentra y se ofrece.
2. Elegí la **Rama**: **Estable (public)** o **Inestable (beta)**. Tiene que coincidir con el juego de quien se conecte; el recuadro dice en qué rama está tu juego y arranca con esa. Una rama que Steam tiene con contraseña no se puede instalar: el recuadro lo dice.
3. Apretá **Instalar**. El Studio usa SteamCMD, el Steam de línea de comandos de Valve. Si no está en esta PC primero pregunta, después lo baja de la dirección de Valve (unos 3 MB), revisa que lo firmó Valve y lo deja actualizarse. Después SteamCMD baja el servidor de Steam (varios GB): el recuadro muestra cada paso con su porcentaje y los gigabytes (unos 7 GB para 42.22), y el tamaño de la carpeta cuando termina. **Detener** lo corta; si volvés a apretar Instalar sigue donde estaba.
4. Cuando está instalado, elegí **El servidor dedicado**. Desde ahí los servidores arrancan desde esa carpeta, con la misma carpeta Zomboid (tus configuraciones de servidor, partidas y `Zomboid/mods`). **Los archivos del juego** vuelve a lo de siempre. Cambialo con el servidor detenido.

**Actualizar** vuelve a correr SteamCMD en esa carpeta y rama (cambiando de rama si la cambiaste). Sobre una instalación completa solo baja lo que cambió y termina en segundos ("Ya estaba al día" si no cambió nada); después de una instalación cortada, o de una revisión de archivos que se detuvo, revisa cada archivo, y eso tarda muchos minutos. El recuadro también dice con qué versión del juego arranca el servidor y si es la de tu juego: un juego solo entra a un servidor de su misma versión.

Los mods con Java y ZombieBuddy necesitan también `zbNative.dll` y `ZombieBuddy.jar` de ZombieBuddy en esa carpeta: copialos de la carpeta del juego (lo hace el botón **Copiar los archivos de ZombieBuddy al servidor dedicado** de **Mods y sincronización**) (ZombieBuddy los pone ahí cuando el juego arranca con él). Mientras no estén, el servidor arranca sin su agente y **Mods y sincronización** lo dice.

**Mods con Java (ZombieBuddy).** Los mods de Build 42 con código Java necesitan ZombieBuddy, y ZombieBuddy necesita su agente en la línea de comandos del servidor. Cuando el `Mods=` del servidor tiene ZombieBuddy (también escrito `\ZombieBuddy`), el Studio lo inicia con `-agentlib:zbNative=policy=deny-new`, y una nota en esta pestaña lo dice. *deny-new* quiere decir que el servidor carga solo los jars que esta PC ya aprobó en la ventana de ZombieBuddy (quedan en `.zombie_buddy/mod_approvals.json` en tu carpeta de usuario) y rechaza los demás sin preguntar: un servidor no tiene ventana, y la pregunta lo dejaría parado para siempre. **Mods y sincronización** dice qué jars faltan aprobar.

## Reinicios

PZ Mod Studio puede reiniciar el servidor por vos, avisando antes a los jugadores en el juego. Un reinicio manda los avisos por RCON (`servermsg`), después `save`, después `quit` (el servidor guarda el mundo al cerrarse; solo se cierra a la fuerza si no se va en 90 segundos), y lo vuelve a arrancar igual que antes (misma memoria, con Steam o NoSteam, mismo programa).

- **Reinicios programados**: a ciertas horas (reloj de esta PC) y/o **Cada** 2 a 24 horas desde que arrancó el servidor. Una hora a menos de 30 minutos de que arrancó se saltea.
- **Avisar a los jugadores antes**: 60, 30, 15, 10, 5 y 1 minutos, los que marques (al principio 30, 15, 5 y 1). Los mensajes van en el idioma de la app.
- **Reiniciar cuando se actualiza un mod del Workshop de este servidor**: cada 15 minutos el Studio le pregunta a Steam (su API web pública) cuándo se actualizó cada ítem del `WorkshopItems=` del servidor. Uno actualizado después de que arrancó el servidor trae un reinicio con los mismos avisos, y el servidor baja la actualización al arrancar.
- **Volver a arrancarlo si se cierra solo** (prendido al principio): después de un cierre inesperado, si ya había arrancado (un servidor que falla mientras arranca fallaría de nuevo, así que no se vuelve a arrancar). Como mucho 3 veces en 10 minutos; después queda apagado y la pestaña lo dice en rojo. Arrancarlo a mano vuelve a contar desde cero. Una detención que pediste (Detener, Reiniciar, un asistente, Discord) o un `quit` de un admin en el juego nunca se toma como un cierre inesperado.

Arriba de la pestaña dice qué viene: el próximo reinicio programado, o el que está en cuenta regresiva con cuándo y por qué. **Reiniciar ahora (avisando)** empieza una cuenta regresiva de los minutos que elijas (**sin aviso (ahora)** reinicia en el momento); **Cancelarlo** la para y les avisa a los jugadores. **Últimos reinicios** lista qué pasó y por qué: Programado, Mod actualizado, Pedido, Después de un cierre inesperado, Quedó apagado: demasiados cierres, Se cerró solo, Se cerró con la app cerrada.

**Solo con la app abierta.** Los reinicios los hace PZ Mod Studio. Si cerrás la app el servidor sigue andando, pero nada lo reinicia, avisa ni lo vuelve a arrancar después de un cierre. La programación queda guardada (`Zomboid/PZModStudio_ServerSchedule.json`) y sigue cuando volvés a abrir la app; un servidor que se cerró con la app cerrada queda anotado, no se vuelve a arrancar.

## Mods y sincronización

Esto compara tus mods activos con lo que tiene el `.ini` del servidor. Un servidor no lee tu lista de mods: necesita tres líneas en su `.ini`, `Mods=`, `WorkshopItems=` y `Map=`, y las tres tienen que coincidir o el servidor juega en silencio sin los mods. El Studio las revisa y lista lo que está mal (un mod que nunca se descarga, un ítem que nunca se carga, un mapa ignorado).

**Escribir mi lista en este servidor (Mods, WorkshopItems y Map)** escribe las tres líneas a partir de tus mods activos, en el orden de carga, y deja todo lo demás como estaba. El archivo anterior queda en `Zomboid/PZModStudio_Backups`.

Un paquete de PZ Mod Studio (`Z_PZModStudio_*`) activo también entra en `Mods=`, pero es un mod local, no un ítem del Workshop: el servidor en esta PC lo tiene, los jugadores no lo reciben al descargar, y el juego no los deja entrar sin él. Compartiles el paquete, o apagalo antes de escribir la lista.

El mismo chequeo lee qué va a hacer el servidor con los **mods con Java**: un jar que ZombieBuddy todavía no aprobó en esta PC (nuevo, o cambiado desde entonces: una actualización del mod o una recompilación es un jar nuevo) el servidor lo rechaza. Iniciá el juego una vez con ese mod activo, permitilo en la ventana de ZombieBuddy, y después iniciá el servidor. También se marcan un jar que le dijiste a ZombieBuddy que rechace, y mods con Java en una lista sin ZombieBuddy (solo carga su Lua).

Con **NoSteam (LAN)** elegido en **Host y lanzador**, además lista los mods que están solo en la carpeta del Workshop de Steam. Un servidor iniciado sin Steam lee solo `Zomboid/mods`: los reporta "not found", y descarta también cada mod que los requiere. **Copiar N mod(s) del Workshop en Zomboid/mods** copia ahí la carpeta del Workshop de cada uno. Una copia, no un enlace: con algunos mods del Workshop enlazados en `Zomboid/mods` (un enlace de directorio o junction) un servidor NoSteam se cae mientras crea el mundo, así que un enlace a una carpeta del Workshop también se marca y el mismo botón lo reemplaza por una copia. Una copia además le gana al ítem del Workshop en tu propio juego. Cuando el ítem del Workshop se actualiza después de que el Studio lo copió, la copia se marca como desactualizada y el botón la vuelve a copiar. Una carpeta con el mismo nombre que no puso el Studio (tu propia copia) nunca se reemplaza.

**¿Esta lista funciona en multijugador?** (**Chequear**) da un veredicto para la lista y uno por mod. Lee lo que la descripción de cada mod dice sobre multijugador, y lista llamadas que el código de cliente de un mod hace directamente donde el juego las pasa por el servidor; en multijugador cambian solo el mundo de ese jugador, o se rechazan.

## Jugadores

**Jugadores conectados** lista quién está en línea, leído del log del propio servidor, con rol, Steam id, dónde entró y si murió (los logs del juego no traen ping ni salud). Mientras el servidor está en marcha, el Studio habla con él por RCON (el `RCONPassword` y el `RCONPort` de su `.ini`; un servidor que el Studio inicia sin contraseña recibe una):

- **Expulsar** en la fila de un jugador lo desconecta; puede volver a entrar. Podés dar un motivo, que el jugador ve.
- **Banear** lo banea de este servidor, con un motivo opcional. Para quitar un baneo, usá la consola del servidor: `unbanuser "nombre"`.
- El cuadro de arriba manda un mensaje a todos en el juego (**Enviar a todos**, o Enter); aparece en su pantalla.

La respuesta del servidor aparece debajo del cuadro.

## .ini rápido

Editá la configuración principal y apretá **Guardar la configuración en el .ini**: **Nombre público del servidor**, **Contraseña del servidor (para entrar)** (vacía para un servidor abierto), **Contraseña de admin (-adminpassword)**, **Jugadores máximos**, **Puerto por defecto**, **Descripción pública**, **Combate PVP** y **Pausar cuando está vacío**.

## Todas las opciones

Todas las opciones del servidor y del sandbox, como las muestra el juego: por páginas, con su ayuda, su valor por defecto y las opciones de sandbox de tus mods. **Servidor** y **Sandbox** cambian de lista, el buscador encuentra una opción por nombre o ayuda, y **Solo las que no están en su valor por defecto** muestra las que tocaste. La flecha de una opción la vuelve a su valor por defecto. **Guardar** escribe solo lo que cambiaste, con una copia de los dos archivos antes (en `PZModStudio_Backups/server_settings`), y no deja guardar con ese servidor andando. La lista de opciones la anota el Studio Link la primera vez que abrís el juego hasta el menú principal (y otra vez cuando cambia la versión, el idioma o tus mods).

## Discord

Un webhook de Discord deja que el servidor publique en un canal: cuando arranca, se detiene, se cae o vuelve después de reiniciarse, quién entra y quién sale, y cuando sus mods del Workshop se actualizaron y necesita reiniciarse. No menciona a nadie.

1. En Discord, abrí la configuración del canal, Integraciones, Webhooks, Nuevo webhook, y copiá su URL.
2. Pegala en **Dirección del webhook** y apretá **Guardar**. Se guarda en el Administrador de credenciales de Windows y no se vuelve a mostrar.
3. Apretá **Mandar una prueba** y mirá el canal.
4. Marcá **Publicar las novedades de este servidor en el canal** y elegí los eventos: **Arranca, se detiene y se cae**, **Jugadores que entran y salen**, **Reinicios**, **Mods del Workshop que esperan un reinicio**.

**Olvidarlo** quita la dirección de esta PC. Cada servidor tiene su propio webhook.

### Chat con el juego: el bot propio del servidor

El servidor dedicado de Project Zomboid tiene un bot de Discord propio. El Studio lo configura en el `.ini` del servidor; vive dentro del servidor, así que funciona siempre que el servidor corre, aunque el Studio esté cerrado.

1. En el Developer Portal de Discord: **New Application**, después **Bot**: **Reset Token** y copialo, y activá **Message Content Intent**.
2. En **Chat con el juego**, pegá el **Token del bot**, escribí el **Canal del chat** (su nombre como está en Discord, sin `#`) y, si querés, el **Canal del registro**, marcá **Activar el bot** y apretá **Guardar en el .ini**.
3. Apretá **Invitar el bot a tu Discord**, elegí tu servidor de Discord, e iniciá (o reiniciá) el servidor del juego.

Desde ahí el chat general del juego va a ese canal, y lo que se escribe ahí entra al juego. El juego lee el token del `.ini`, así que se escribe ahí: quien tenga ese archivo puede usar el bot. Si el `.ini` tiene un canal de comandos, la pantalla te avisa: lo que cualquiera escriba ahí corre como un comando de la consola de admin; **Borrarlo** salvo que ese canal sea solo tuyo.

Un **mensaje de estado que se edita solo** (activado de entrada) deja un solo mensaje en el canal que dice si el servidor está en línea, desde cuándo y quién está, en vez de publicar uno nuevo cada vez.

### Comandos desde Discord (con el Studio abierto)

Apagados salvo que los actives. Con el bot de arriba configurado, escribí un **Canal de comandos** y el **Rol que puede usarlos** (los nombres como están en Discord) y marcá **Activar los comandos**. El Studio lee ese canal cada 5 segundos y contesta ahí; a quien no tiene el rol se le dice que no puede.

- `!estado` y `!jugadores`: si el servidor está en línea y quién está.
- `!reiniciar [minutos]` (de 1 a 60, 5 si no decís): el mismo reinicio con aviso que la pestaña **Reinicios**: los jugadores reciben en el juego los avisos configurados ahí (los que entran en ese tiempo), el canal también se entera y queda en el historial de Reinicios; después el servidor guarda, se detiene y vuelve a arrancar. `!reiniciar cancelar` cancela cualquier reinicio en cuenta regresiva, también uno programado.
- `!guardar` guarda el mundo; `!mensaje <texto>` le dice algo a todos en el juego.
- `!ayuda` los lista. También funcionan en inglés (`!status`, `!players`, `!restart`, `!save`, `!msg`).

Le hablan al servidor por RCON: un servidor que creó el juego no tiene contraseña RCON, así que el Studio le pone una al azar la próxima vez que lo inicia (antes guarda una copia del `.ini`); eso también hace que **Detener** guarde antes de cerrar. Solo funcionan mientras PZ Mod Studio está abierto, y nunca corren un comando de consola escrito a mano. Usá un canal que solo vean los admins: el canal del chat también entra al juego.

## Prueba multijugador en esta PC

La pestaña **Prueba multijugador** inicia el servidor elegido y abre un juego conectado a él, con Steam, como un servidor real. Está para todos.

- **Dos jugadores** es una opción de desarrollador (el interruptor **Dev** abajo de la barra lateral, en Completo). El jugador 2 necesita su propia carpeta Zomboid, `Zomboid2`, al lado de la tuya. No se crea nada hasta que apretás **Crear la carpeta del jugador 2**: antes la tarjeta te dice dónde va, qué va adentro (options.ini, el Studio Link, copias de los mods del servidor; los mods en desarrollo van enlazados, casi 0 B), el espacio que ocupa, medido de esos mods, y el espacio libre en esa unidad. **Quitar la carpeta del jugador 2** la manda a la Papelera de reciclaje (no se puede mientras corre la prueba).
- **Quién es admin.** El jugador 1 entra como `admin` con la contraseña de admin que escribiste en **Host y lanzador** la última vez que iniciaste este servidor con una; el Studio la guarda en el Administrador de credenciales de Windows y nunca la muestra (un asistente por MCP puede dar un archivo). Sin ella, el jugador 1 usa una cuenta de prueba. El jugador 2 entra como `jugador2` con una contraseña que el Studio crea una vez y guarda en el Administrador de credenciales.
- **Archivos de inicio de sesión.** Cada juego recibe su cuenta en `Lua/PZModStudio_MpLogin.txt` dentro de su propia carpeta; el Studio Link lo borra apenas se conecta, y el Studio lo borra cuando un juego se cierra o termina la prueba.
- **Dónde está cada cosa** lista el .ini del servidor, su log (`server-console.txt`) y, con dos jugadores, `Zomboid2` y sus mods, cada uno con su tamaño y un botón para abrir su carpeta.

## Bueno saber

- Discord solo recibe mensajes mientras PZ Mod Studio está abierto y alojando el servidor.
- Para iniciar un servidor hace falta la carpeta del juego configurada en **Configuración**.
- Entrar a un servidor abre el juego: cerralo antes.
- Para entrar a tu propio servidor desde esta PC, usá su dirección de la red local (por ejemplo `192.168.0.10:16261`): un cliente de Steam no puede entrar a `127.0.0.1` ni a la IP pública de esta misma PC. Un servidor iniciado con **NoSteam (LAN)** necesita un juego iniciado con `-nosteam` (ahí `127.0.0.1` sí funciona), y un juego iniciado con `-debug` solo puede entrar como admin.
- Los asistentes conectados al Studio (MCP) pueden hacer lo mismo: `server_start`, `server_status`, `server_stop`, `server_join`, `server_schedule`, `server_restart` y `dedicated_server`.
