---
id: servers-mods-sync
version: 1
aliases: mods y sincronización, sincronizar mods, escribir mi lista, workshopitems, línea map, mods nosteam, chequeo multijugador, mods con java, aprobación de zombiebuddy
---
# Mods y sincronización

Un servidor no lee tu lista de mods: necesita tres líneas en su `.ini`. Esta pestaña compara tus mods activos con ellas y las escribe por vos. [Mostrame](show:module.SERVERS)

## Las tres líneas

Un servidor necesita `Mods=`, `WorkshopItems=` y `Map=` en su `.ini`, y las tres tienen que coincidir o el servidor juega en silencio sin los mods. El Studio las revisa y lista lo que está mal (un mod que nunca se descarga, un ítem que nunca se carga, un mapa ignorado).

**Escribir mi lista en este servidor (Mods, WorkshopItems y Map)** escribe las tres líneas a partir de tus mods activos, en el orden de carga, y deja todo lo demás como estaba. El archivo anterior queda en `Zomboid/PZModStudio_Backups`.

Un paquete de PZ Mod Studio (`Z_PZModStudio_*`) activo también entra en `Mods=`, pero es un mod local, no un ítem del Workshop: el servidor en esta PC lo tiene, los jugadores no lo reciben al descargar, y el juego no los deja entrar sin él. Compartiles el paquete, o apagalo antes de escribir la lista.

## Mods con Java

El mismo chequeo lee qué va a hacer el servidor con los **mods con Java**: un jar que ZombieBuddy todavía no aprobó en esta PC (nuevo, o cambiado desde entonces: una actualización del mod o una recompilación es un jar nuevo) el servidor lo rechaza. Iniciá el juego una vez con ese mod activo, permitilo en la ventana de ZombieBuddy, y después iniciá el servidor. También se marcan un jar que le dijiste a ZombieBuddy que rechace, y mods con Java en una lista sin ZombieBuddy (solo carga su Lua).

## Un servidor sin Steam

Con **NoSteam (LAN)** elegido en **Host y lanzador**, además lista los mods que están solo en la carpeta del Workshop de Steam. Un servidor iniciado sin Steam lee solo `Zomboid/mods`: los reporta "not found", y descarta también cada mod que los requiere. **Copiar N mod(s) del Workshop en Zomboid/mods** copia ahí la carpeta del Workshop de cada uno.

Una copia, no un enlace: con algunos mods del Workshop enlazados en `Zomboid/mods` (un enlace de directorio o junction) un servidor NoSteam se cae mientras crea el mundo, así que un enlace a una carpeta del Workshop también se marca y el mismo botón lo reemplaza por una copia. Una copia además le gana al ítem del Workshop en tu propio juego. Cuando el ítem del Workshop se actualiza después de que el Studio lo copió, la copia se marca como desactualizada y el botón la vuelve a copiar. Una carpeta con el mismo nombre que no puso el Studio (tu propia copia) nunca se reemplaza.

## ¿Esta lista funciona en multijugador?

**¿Esta lista funciona en multijugador?** (**Chequear**) da un veredicto para la lista y uno por mod. Lee lo que la descripción de cada mod dice sobre multijugador, y lista llamadas que el código de cliente de un mod hace directamente donde el juego las pasa por el servidor; en multijugador cambian solo el mundo de ese jugador, o se rechazan.

## Ver también

- [Alojar un servidor](help:servers-host): el programa del servidor y los archivos de ZombieBuddy.
- [Servidores](help:servers): entrar a un servidor y crear un perfil con sus mods.
- [Perfiles y la lista propia de una partida](help:save-mod-list): qué lista lee el juego.
