---
id: servers-host
version: 1
aliases: alojar, servidor dedicado, iniciar servidor, programa del servidor, steamcmd, ini, configuración del servidor, opciones de sandbox, contraseña de admin, zombiebuddy
---
# Alojar un servidor

En **Alojar un servidor** corrés tu propio servidor dedicado desde esta PC. Una barra arriba dice si tu servidor está encendido, con **Ver cómo rinde** (abre Diagnóstico > Servidor: memoria, CPU, si ya arrancó y qué dice su registro), **Compartir invitación** y el botón para volver a leer los archivos de servidor. [Mostrame](show:module.SERVERS)

## La lista de servidores

A la izquierda, **Configuraciones de servidor (.ini)** lista las configuraciones de servidor de `Zomboid/Server`, con la cantidad de mods y de ítems del Workshop, y **En marcha** para el que está arriba. Escribí un nombre y apretá **Crear** para hacer una nueva, o **⚡ Crear la configuración por defecto (servertest.ini)** cuando no hay ninguna. El tacho borra una configuración del disco (primero te pregunta). Elegí una para ver sus pestañas. El cartel de arriba muestra **EN LÍNEA** o **DESCONECTADO**, **Compartir invitación** (copia un texto de invitación con el nombre, el puerto, los jugadores máximos, la contraseña y la cantidad de mods; vos completás tu IP pública y abrís el puerto en el router) y un botón para recargar los archivos de servidor.

## Host y lanzador

- **Memoria (-Xmx)**: 4, 8, 12 o 16 GB para el servidor.
- **Contraseña de admin**: fija la contraseña de la cuenta `admin` cuando arranca el servidor. El Studio la guarda en el Administrador de credenciales de Windows (nunca en un archivo), así un asistente conectado al Studio puede volver a iniciar este servidor sin que se la den.
- **Autenticación y red**: **Steam activado** o **NoSteam (LAN)**.
- **Iniciar servidor dedicado (nombre)** lo arranca en su propia ventana de consola. Mientras corre, **Detener servidor dedicado** detiene el servidor que inició el Studio (nunca otros programas Java), y **Reiniciar** lo detiene y lo vuelve a arrancar en el momento (para avisar antes a los jugadores, usá la pestaña **Reinicios**).

## El programa del servidor

Un servidor anda con los archivos del propio juego, salvo que elijas otra cosa. El recuadro **Programa del servidor** ofrece en cambio el **Project Zomboid Dedicated Server** oficial: un programa aparte que Steam da gratis (app 380870), que puede estar en otra rama que tu juego y se actualiza por separado.

## Instalar el programa del servidor

1. Elegí una **Carpeta del servidor dedicado**: una carpeta vacía o nueva en un disco con lugar (no la del juego, no `Zomboid`). Si ya hay un servidor dedicado en esta PC (de la Biblioteca > Herramientas de Steam, o de un SteamCMD anterior), se encuentra y se ofrece.
2. Elegí la **Rama**: **Estable (public)** o **Inestable (beta)**. Tiene que coincidir con el juego de quien se conecte; el recuadro dice en qué rama está tu juego y arranca con esa. Una rama que Steam tiene con contraseña no se puede instalar: el recuadro lo dice.
3. Apretá **Instalar**. El Studio usa SteamCMD, el Steam de línea de comandos de Valve. Si no está en esta PC primero pregunta, después lo baja de la dirección de Valve (unos 3 MB), revisa que lo firmó Valve y lo deja actualizarse. Después SteamCMD baja el servidor de Steam (varios GB): el recuadro muestra cada paso con su porcentaje y los gigabytes (unos 7 GB para 42.22), y el tamaño de la carpeta cuando termina. **Detener** lo corta; si volvés a apretar Instalar sigue donde estaba.
4. Cuando está instalado, elegí **El servidor dedicado**. Desde ahí los servidores arrancan desde esa carpeta, con la misma carpeta Zomboid (tus configuraciones de servidor, partidas y `Zomboid/mods`). **Los archivos del juego** vuelve a lo de siempre. Cambialo con el servidor detenido.

## Actualizarlo

**Actualizar** vuelve a correr SteamCMD en esa carpeta y rama (cambiando de rama si la cambiaste). Sobre una instalación completa solo baja lo que cambió y termina en segundos ("Ya estaba al día" si no cambió nada); después de una instalación cortada, o de una revisión de archivos que se detuvo, revisa cada archivo, y eso tarda muchos minutos. El recuadro también dice con qué versión del juego arranca el servidor y si es la de tu juego: un juego solo entra a un servidor de su misma versión.

## Mods con Java (ZombieBuddy)

Los mods con Java y ZombieBuddy necesitan también `zbNative.dll` y `ZombieBuddy.jar` de ZombieBuddy en esa carpeta: copialos de la carpeta del juego (lo hace el botón **Copiar los archivos de ZombieBuddy al servidor dedicado** de **Mods y sincronización**) (ZombieBuddy los pone ahí cuando el juego arranca con él). Mientras no estén, el servidor arranca sin su agente y **Mods y sincronización** lo dice.

Los mods de Build 42 con código Java necesitan ZombieBuddy, y ZombieBuddy necesita su agente en la línea de comandos del servidor. Cuando el `Mods=` del servidor tiene ZombieBuddy (también escrito `\ZombieBuddy`), el Studio lo inicia con `-agentlib:zbNative=policy=deny-new`, y una nota en esta pestaña lo dice. *deny-new* quiere decir que el servidor carga solo los jars que esta PC ya aprobó en la ventana de ZombieBuddy (quedan en `.zombie_buddy/mod_approvals.json` en tu carpeta de usuario) y rechaza los demás sin preguntar: un servidor no tiene ventana, y la pregunta lo dejaría parado para siempre. **Mods y sincronización** dice qué jars faltan aprobar.

## .ini rápido

Editá la configuración principal y apretá **Guardar la configuración en el .ini**: **Nombre público del servidor**, **Contraseña del servidor (para entrar)** (vacía para un servidor abierto), **Contraseña de admin (-adminpassword)**, **Jugadores máximos**, **Puerto por defecto**, **Descripción pública**, **Combate PVP** y **Pausar cuando está vacío**.

## Todas las opciones

Todas las opciones del servidor y del sandbox, como las muestra el juego: por páginas, con su ayuda, su valor por defecto y las opciones de sandbox de tus mods. **Servidor** y **Sandbox** cambian de lista, el buscador encuentra una opción por nombre o ayuda, y **Solo las que no están en su valor por defecto** muestra las que tocaste. La flecha de una opción la vuelve a su valor por defecto. **Guardar** escribe solo lo que cambiaste, con una copia de los dos archivos antes (en `PZModStudio_Backups/server_settings`), y no deja guardar con ese servidor andando. La lista de opciones la anota el Studio Link la primera vez que abrís el juego hasta el menú principal (y otra vez cuando cambia la versión, el idioma o tus mods).

## Bueno saber

- Para iniciar un servidor hace falta la carpeta del juego configurada en **Configuración**.
- Los asistentes conectados al Studio (MCP) pueden hacer lo mismo: `server_start`, `server_status`, `server_stop`, `server_join`, `server_schedule`, `server_restart` y `dedicated_server`.

## Ver también

- [Servidores](help:servers): encontrar un servidor, entrar y crear un perfil para él.
- [Reinicios y jugadores](help:servers-restarts): reinicios programados, expulsar y banear.
- [Mods y sincronización](help:servers-mods-sync): escribí tu lista de mods en el `.ini` del servidor.
- [Discord y el bot del servidor](help:servers-discord): publicá las novedades del servidor en un canal.
- [Permisos de Java · ZombieBuddy](help:java-permissions)
