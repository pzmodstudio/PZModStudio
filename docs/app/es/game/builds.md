---
id: builds
version: 3
aliases: prerrelease, inestable, beta, rama, estable, versiones del juego
---
# Estable y pre-release

Project Zomboid viene en dos builds: la estable, que usa la mayoría, y una pre-release que Steam ofrece como rama beta opcional. La pre-release recibe las novedades primero y se rompe más seguido.

## Las dos builds

- **Estable**: lo que Steam instala por defecto, y para lo que están hechos la mayoría de los mods.
- **Pre-release**: una rama opcional, que se elige en las opciones de **Betas** del juego en Steam. Es más nueva, cambia entre actualizaciones y algunos mods no cargan en ella hasta que sus autores los actualizan.

Steam mantiene una sola instalación a la vez: al elegir una rama, descarga esa build encima de la otra.

## Qué hace el juego con tus partidas

Una partida abierta en una build más nueva se convierte para siempre: la build más vieja ya no puede abrirla. Una partida de la 42.23 no abre en la 42.22. Por eso la pre-release tiene que correr con su propia carpeta de datos, nunca con la de la estable.

## Mods y builds

B42 elige una carpeta compatible. Con 42 y 42.21, la 42.20 puede usar 42 y la 42.23 puede usar 42.21. Revisá versionMin y versionMax. Sin carpeta compatible el mod puede quedar afuera. Steam puede retirar ramas anteriores.

## Ver también

- [Cambiar de build](help:play-builds): congelá tu estable, cambiá la rama y dale a la pre-release su propia carpeta.
- [Versiones guardadas](help:kept-versions): versiones anteriores de los mods del Workshop.
- [Novedades](help:whats-new): los pasos a seguir cuando llega una actualización.
- Dónde está en el Studio: [Mostrame](show:spot.shell.play)

## Para seguir

- [Primer día y refugio](help:first-day)
- [Recuperar una partida tras actualizar](help:recover-world)
- [Entrar y volver a un servidor](help:join-world)
