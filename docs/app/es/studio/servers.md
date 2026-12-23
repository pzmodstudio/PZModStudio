---
id: servers
version: 3
aliases: multijugador, servidor, hostear, unirse
---
# Servidores

La pantalla Servidores tiene tres pestañas arriba: **Servidores públicos** y **Mis servidores**, para encontrar un servidor multijugador y unirte, y **Alojar un servidor**, para correr tu propio servidor dedicado desde esta PC.

![Servidores en la pestaña Servidores públicos, con el botón Buscar servidores, los filtros y la lista](img:servers)
*Servidores: las tres pestañas y, en Servidores públicos, los filtros que acotan lo que lista Steam.*

## Unirse a un servidor: encontrar uno

En **Servidores públicos**, apretá **Buscar servidores**. El Studio le pide a Steam todos los servidores de Project Zomboid, como el buscador del propio juego, a través del cliente de Steam abierto en esta PC (no hace falta clave; mientras pregunta, Steam te muestra jugando a Project Zomboid). Los servidores aparecen a medida que responden; todos tardan alrededor de un minuto y medio. **Detener** corta la búsqueda, **Buscar de nuevo** empieza otra vez.

Achicá la lista con el cuadro (**Nombre o mapa**) y los filtros: **Solo mi versión**, **Con jugadores**, **No llenos**, **Sin contraseña**, **Con y sin mods** / **Con mods** / **Sin mods**, y ordená por **Más jugadores**, **Menor ping** o **Nombre**. Hacé clic derecho en un servidor para ver un menú: **Ver lo que dice**, **Entrar**, **Marcar con estrella**, **Copiar la dirección**, crear un perfil con sus mods y, para un servidor de **Mis servidores**, **Olvidar este servidor**.

**Mis servidores** guarda los servidores que marcaste con estrella (**Con estrella**) y aquellos a los que entraste desde acá (**Entraste desde acá**). Para agregar un servidor privado o de un amigo, escribí su dirección en **Agregar un servidor por su dirección** (`ip:puerto`; 16261 si no ponés el puerto), un nombre opcional y la contraseña, y apretá **Agregar**. La contraseña se guarda en el almacén de credenciales de Windows, nunca en un archivo.

## Unirse a un servidor: entrar

1. Hacé clic en un servidor. El panel de la derecha muestra su versión, si está abierto a todos o solo con lista blanca, su último reinicio y sus mods. Cada mod tiene un color: **Instalado y activo**, **Instalado** o **Lo descarga el juego**.
2. Si el servidor usa otra versión que la tuya, un aviso lo dice: el juego no te deja entrar hasta que coincidan (rama beta de Steam).
3. Escribí la contraseña del servidor si tiene, y marcá **Recordar la contraseña del servidor** para guardarla. Una guardada se muestra como una línea verde (**Contraseña del servidor guardada en Windows**) en vez del campo: el Studio la pone sola al entrar. **Cambiar** abre el campo para una nueva y **Olvidar** la borra. La contraseña de tu cuenta la escribís en la ventana de conexión del juego.
4. Cerrá el juego si está abierto y apretá **Entrar**.

## Qué pasa cuando entrás

Studio Link completa el usuario. Para guardar la contraseña de cuenta en Favoritos del juego, marcá Recordar contraseña y conectate. Desmarcá y reconectá para olvidarla. Studio gestiona aparte la contraseña del servidor. Quitar el servidor de Studio no borra el favorito del juego.

## Crear un perfil para un servidor

Un servidor solo anuncia sus primeros mods (Steam corta la lista). Después de entrar una vez desde acá, el Studio conoce la lista completa y el botón pasa a ser **Crear un perfil con estos N mods**. Antes de eso, **Crear un perfil con los N mods que anuncia** usa la lista parcial. El perfil se llama "Servidor: (nombre)" y respeta el orden del servidor. Antes de crearlo te avisa qué mods no están instalados ahora.

Para jugar con él, activalo en Perfiles antes de entrar. Cada vez que entrás desde acá, cuando el juego ya cargó los mods del servidor, se agregan al perfil activo con el que entraste: activos, en el orden del servidor, con los que el juego te hizo descargar. Sus otros mods quedan en él, apagados, salvo los que corren solo de tu lado (ZombieBuddy y sus mods de Java para el cliente, como Viewpoint): siguen como los tenías. El panel del servidor dice qué perfil es.

## Bueno saber

- Entrar a un servidor abre el juego: cerralo antes.
- Para entrar a tu propio servidor desde esta PC, usá su dirección de la red local (por ejemplo `192.168.0.10:16261`): un cliente de Steam no puede entrar a `127.0.0.1` ni a la IP pública de esta misma PC. Un servidor iniciado con **NoSteam (LAN)** necesita un juego iniciado con `-nosteam` (ahí `127.0.0.1` sí funciona), y un juego iniciado con `-debug` solo puede entrar como admin.

## Ver también

- [Alojar un servidor](help:servers-host): la pestaña **Alojar un servidor**, el lanzador y la configuración del servidor.
- [Reinicios y jugadores](help:servers-restarts): reinicios programados, expulsar y banear.
- [Mods y sincronización](help:servers-mods-sync): hacé que el `.ini` del servidor coincida con tus mods.
- [Discord y el bot del servidor](help:servers-discord): las novedades y el chat del servidor en un canal.
- [Prueba multijugador en esta PC](help:servers-test): probá tus mods contra un servidor propio.
- [Perfiles y la lista propia de una partida](help:save-mod-list): qué lista lee el juego.
