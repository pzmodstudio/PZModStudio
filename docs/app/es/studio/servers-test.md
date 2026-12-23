---
id: servers-test
version: 1
aliases: prueba multijugador, dos jugadores, jugador 2, zomboid2, probar un servidor, archivos de inicio de sesión
---
# Prueba multijugador en esta PC

La pestaña **Prueba multijugador** inicia el servidor elegido y abre un juego conectado a él, con Steam, como un servidor real. Está para todos. [Mostrame](show:module.SERVERS)

## Dos jugadores

**Dos jugadores** es una opción de desarrollador (el interruptor **Dev** abajo de la barra lateral, en Completo). El jugador 2 necesita su propia carpeta Zomboid, `Zomboid2`, al lado de la tuya. No se crea nada hasta que apretás **Crear la carpeta del jugador 2**: antes la tarjeta te dice dónde va, qué va adentro (options.ini, el Studio Link, copias de los mods del servidor; los mods en desarrollo van enlazados, casi 0 B), el espacio que ocupa, medido de esos mods, y el espacio libre en esa unidad. **Quitar la carpeta del jugador 2** la manda a la Papelera de reciclaje (no se puede mientras corre la prueba).

## Quién es admin

El jugador 1 entra como `admin` con la contraseña de admin que escribiste en **Host y lanzador** la última vez que iniciaste este servidor con una; el Studio la guarda en el Administrador de credenciales de Windows y nunca la muestra (un asistente por MCP puede dar un archivo). Sin ella, el jugador 1 usa una cuenta de prueba. El jugador 2 entra como `jugador2` con una contraseña que el Studio crea una vez y guarda en el Administrador de credenciales.

## Archivos de inicio de sesión

Cada juego recibe su cuenta en `Lua/PZModStudio_MpLogin.txt` dentro de su propia carpeta; el Studio Link lo borra apenas se conecta, y el Studio lo borra cuando un juego se cierra o termina la prueba.

## Dónde está cada cosa

**Dónde está cada cosa** lista el .ini del servidor, su log (`server-console.txt`) y, con dos jugadores, `Zomboid2` y sus mods, cada uno con su tamaño y un botón para abrir su carpeta.

## Ver también

- [Alojar un servidor](help:servers-host): el servidor que inicia esta prueba.
- [Servidores](help:servers): entrar a un servidor real.
- [Desarrollo](help:developer): probar el mod que estás armando.
