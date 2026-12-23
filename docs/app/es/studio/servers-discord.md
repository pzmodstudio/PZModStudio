---
id: servers-discord
version: 1
aliases: discord, webhook, bot, chat con el juego, comandos desde discord, mensaje de estado, !reiniciar, !estado
---
# Discord y el bot del servidor

Discord puede llevar las novedades del servidor, el chat del juego y algunos comandos. Cada parte es opcional y está apagada hasta que la configurás. [Mostrame](show:module.SERVERS)

## El webhook

Un webhook de Discord deja que el servidor publique en un canal: cuando arranca, se detiene, se cae o vuelve después de reiniciarse, quién entra y quién sale, y cuando sus mods del Workshop se actualizaron y necesita reiniciarse. No menciona a nadie. Discord solo recibe mensajes mientras PZ Mod Studio está abierto y alojando el servidor.

1. En Discord, abrí la configuración del canal, Integraciones, Webhooks, Nuevo webhook, y copiá su URL.
2. Pegala en **Dirección del webhook** y apretá **Guardar**. Se guarda en el Administrador de credenciales de Windows y no se vuelve a mostrar.
3. Apretá **Mandar una prueba** y mirá el canal.
4. Marcá **Publicar las novedades de este servidor en el canal** y elegí los eventos: **Arranca, se detiene y se cae**, **Jugadores que entran y salen**, **Reinicios**, **Mods del Workshop que esperan un reinicio**.

**Olvidarlo** quita la dirección de esta PC. Cada servidor tiene su propio webhook.

## Chat con el juego: el bot propio del servidor

El servidor dedicado de Project Zomboid tiene un bot de Discord propio. El Studio lo configura en el `.ini` del servidor; vive dentro del servidor, así que funciona siempre que el servidor corre, aunque el Studio esté cerrado.

1. En el Developer Portal de Discord: **New Application**, después **Bot**: **Reset Token** y copialo, y activá **Message Content Intent**.
2. En **Chat con el juego**, pegá el **Token del bot**, escribí el **Canal del chat** (su nombre como está en Discord, sin `#`) y, si querés, el **Canal del registro**, marcá **Activar el bot** y apretá **Guardar en el .ini**.
3. Apretá **Invitar el bot a tu Discord**, elegí tu servidor de Discord, e iniciá (o reiniciá) el servidor del juego.

## Qué hace el bot

Desde ahí el chat general del juego va a ese canal, y lo que se escribe ahí entra al juego. El juego lee el token del `.ini`, así que se escribe ahí: quien tenga ese archivo puede usar el bot. Si el `.ini` tiene un canal de comandos, la pantalla te avisa: lo que cualquiera escriba ahí corre como un comando de la consola de admin; **Borrarlo** salvo que ese canal sea solo tuyo.

Un **mensaje de estado que se edita solo** (activado de entrada) deja un solo mensaje en el canal que dice si el servidor está en línea, desde cuándo y quién está, en vez de publicar uno nuevo cada vez.

## Comandos desde Discord

Apagados salvo que los actives, y solo funcionan con el Studio abierto. Con el bot de arriba configurado, escribí un **Canal de comandos** y el **Rol que puede usarlos** (los nombres como están en Discord) y marcá **Activar los comandos**. El Studio lee ese canal cada 5 segundos y contesta ahí; a quien no tiene el rol se le dice que no puede.

- `!estado` y `!jugadores`: si el servidor está en línea y quién está.
- `!reiniciar [minutos]` (de 1 a 60, 5 si no decís): el mismo reinicio con aviso que la pestaña **Reinicios**: los jugadores reciben en el juego los avisos configurados ahí (los que entran en ese tiempo), el canal también se entera y queda en el historial de Reinicios; después el servidor guarda, se detiene y vuelve a arrancar. `!reiniciar cancelar` cancela cualquier reinicio en cuenta regresiva, también uno programado.
- `!guardar` guarda el mundo; `!mensaje <texto>` le dice algo a todos en el juego.
- `!ayuda` los lista. También funcionan en inglés (`!status`, `!players`, `!restart`, `!save`, `!msg`).

Le hablan al servidor por RCON: un servidor que creó el juego no tiene contraseña RCON, así que el Studio le pone una al azar la próxima vez que lo inicia (antes guarda una copia del `.ini`); eso también hace que **Detener** guarde antes de cerrar. Nunca corren un comando de consola escrito a mano. Usá un canal que solo vean los admins: el canal del chat también entra al juego.

## Ver también

- [Reinicios y jugadores](help:servers-restarts): el reinicio que llaman estos comandos.
- [Alojar un servidor](help:servers-host): iniciar el servidor y editar su `.ini`.
- [Servidores](help:servers): la pantalla Servidores.
