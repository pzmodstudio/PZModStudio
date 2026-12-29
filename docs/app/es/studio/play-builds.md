---
id: play-builds
version: 1
aliases: congelar la estable, cambiar de rama, carpeta de la pre-release, listo para 42, build del juego
---
# Cambiar de build

Jugá la build estable y la pre-release en la misma PC sin que una le arruine nada a la otra. El Studio guarda una copia congelada de la build que querés conservar, la instalación de Steam se queda con la otra, y cada build tiene su propia carpeta de datos. Para saber qué es cada build, mirá [Estable y pre-release](help:builds).

Abrilo desde el [menú de Jugar](ui:shell.play) (la flecha al lado) > **Estable y pre-release…**, o desde la tarjeta **Estable y pre-release** del Hub. Cuando sale una pre-release nueva, [Novedades](help:whats-new) te lleva por los mismos pasos en orden.

## Qué ves

Arriba, lo que Steam tiene instalado ahora (la estable, o una rama y su versión). Después, en este orden:

- **Congelar mi estable**: una copia de la build de hoy.
- **Pasar Steam a (rama)**: los pasos para cambiar de rama en Steam.
- **La carpeta de datos propia de la pre-release**.
- **¿Listo para 42.xx?**: tus mods, uno por uno.

## Congelar mi estable

Una copia de la build que tiene Steam ahora, guardada por el Studio. La instalación de Steam solo se lee, nunca se cambia.

1. Tocá **Congelar mi estable (versión)…**.
2. El Studio muestra **Dónde** va (**Elegir otro lugar** elige otro), el tamaño medido y el espacio libre en ese disco, antes de copiar nada.
3. Elegí cómo: **Copiar todo** (la copia queda independiente) o **Compartir los archivos sin cambios con la instalación de Steam** (hardlinks: la copia en sí ocupa mucho menos; solo en el mismo disco que el juego; los archivos que editan el juego o los mods siempre son copias reales).
4. **Hacer la copia**. Cada archivo se verifica después de copiarlo. **Cancelar** la frena y borra la copia a medio hacer.

## Cuidar una copia congelada

Una copia congelada muestra su tamaño y su antigüedad: cuando la rama de Steam avanza, lo dice. **Actualizar** congela la más nueva, **Verificar la copia** la compara con cómo se congeló, **Borrar** la elimina para siempre (pregunta antes; la instalación de Steam y tus partidas no se tocan).

## Cambiar de rama en Steam

El Studio no puede cambiar la rama de Steam por vos: lo hacés en Steam, y la ventana te muestra los pasos.

1. **Abrir Steam**.
2. En la Biblioteca, clic derecho en Project Zomboid > **Propiedades** > **Betas** ("Versiones del juego y betas").
3. Elegí la rama que nombra la ventana (o **Ninguna** para volver a la estable).

El Studio mira el registro de Steam y muestra la descarga mientras avanza, hasta que dice **Listo**. Congelá tu estable primero: al cambiar, Steam baja la otra build encima.

## La carpeta de datos propia de la pre-release

La pre-release siempre corre con una carpeta aparte para partidas, opciones, registros y su lista de mods (`Zomboid_prerelease`). Una partida de 42.23 no abre en 42.22, y una partida de 42.22 abierta en 42.23 se convierte para siempre, así que las dos nunca comparten una.

- Se crea solo cuando lo pedís: **Crear la carpeta** (más adelante, **Ponerla al día**). Antes, la ventana dice dónde va, cuánto ocupa y el espacio libre.
- Su lista de mods es la de tu perfil activo, sin los mods que la pre-release no cargaría. Tus mods en desarrollo se enlazan; los demás mods locales se copian. Las copias arregladas hechas para la estable quedan afuera: la pre-release lee los originales del Workshop.
- Los mods del Workshop se leen de la carpeta de Steam como siempre. No se cambia nada en tu carpeta Zomboid.

## Jugar elige la build

El [menú de Jugar](ui:shell.play) tiene una parte **Build del juego**: **Estable (Steam)**, **Pre-release (Steam)** o **Estable (congelada)**, cada una diciendo qué carpeta de datos usa. La pre-release arranca solo en el menú principal: tus partidas y servidores son de la build estable. Si la build que corrió no es la elegida (Steam arrancó su propia instalación), el Studio lo dice después del inicio.

## ¿Listo para 42.xx?

Cada mod de tu perfil activo, leído con las reglas del propio juego para la pre-release (sus carpetas de versión y `versionMin` / `versionMax`). **Revisar** los separa en:

- **Traen carpeta para ella**: su autor ya hizo una.
- **Bloqueados**: la pre-release no lo carga.
- **Caen por un mod bloqueado**: requiere uno que está bloqueado.
- **Sin carpeta específica: cargan igual que ahora**: los mismos archivos; su código igual puede llamar algo que la build nueva cambió.
- **Sin saber**.

El menú de Jugar ofrece el mismo chequeo debajo de la lista de builds.

## Diagnóstico sigue la build que jugás

[Diagnóstico](ui:shell.diagnostics) revisa tus mods para la build que tu carpeta Zomboid juega de verdad, y dice cuál ("Revisando para 42.22.2 (congelada)"). Con dos builds en la PC, un selector arriba elige cuál revisa. Una build que tu carpeta Zomboid no juega es solo una vista previa: no se hacen ni se quitan copias arregladas para ella. El Monitor tiene su propia pestaña **Pre-release** mientras corre la pre-release, y lo que el Studio aprende de tus partidas se guarda aparte para cada build.

## Lo que hacés a mano

- Cambiar de rama en Steam (arriba).
- Cerrar el juego antes de congelar, cambiar o jugar otra build.
- Elegir la build en el menú de Jugar.
- Con el interruptor **Dev** prendido, la ventana también ofrece la pre-release por SteamCMD, en una carpeta propia mientras Steam sigue en la estable. SteamCMD se abre en su propia ventana y ahí escribís tu cuenta de Steam, tu contraseña y el código de Steam Guard; el Studio nunca los ve.

## Riesgos que conviene saber

- Una partida de la estable abierta en la pre-release se convierte y no vuelve a abrir en la estable. Tené la pre-release en su propia carpeta de datos (el Studio siempre lo hace).
- Sin una copia congelada, cambiar de rama reemplaza la estable en la instalación de Steam.
- Los archivos que Steam no pone en la carpeta del juego (ZombieBuddy, clases sueltas del juego que instalan algunos mods) quedan ahí cuando Steam pasa a la pre-release, y puede que no anden en ella. El Studio los nombra en una línea; una estable congelada tiene sus propias copias.
- Un mod que carga en la pre-release igual puede fallar jugando: "Listo" lee las carpetas y los límites, no el código.

## Ver también

- [Estable y pre-release](help:builds): qué es cada build y cómo trata el juego las partidas y los mods.
- [Novedades](help:whats-new): los mismos pasos, en orden, cuando llega una actualización.
- [Versiones guardadas](help:kept-versions): versiones anteriores de los mods del Workshop.
- Dónde está en el Studio: [Mostrame](show:spot.shell.play)
- [Permisos de Java · ZombieBuddy](help:java-permissions)
- [Sesiones Frozen y vuelta a la estable](help:frozen-workflow)
