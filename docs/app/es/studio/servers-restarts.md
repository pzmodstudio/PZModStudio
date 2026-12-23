---
id: servers-restarts
version: 1
aliases: reinicio, reinicio programado, avisar a los jugadores, cierre inesperado, expulsar, banear, rcon, jugadores conectados, reinicio por actualización
---
# Reinicios y jugadores

PZ Mod Studio puede reiniciar tu servidor avisando antes a los jugadores, y lista quién está conectado para que puedas expulsar o banear. [Mostrame](show:module.SERVERS)

## Reinicios

PZ Mod Studio puede reiniciar el servidor por vos, avisando antes a los jugadores en el juego. Un reinicio manda los avisos por RCON (`servermsg`), después `save`, después `quit` (el servidor guarda el mundo al cerrarse; solo se cierra a la fuerza si no se va en 90 segundos), y lo vuelve a arrancar igual que antes (misma memoria, con Steam o NoSteam, mismo programa).

- **Reinicios programados**: a ciertas horas (reloj de esta PC) y/o **Cada** 2 a 24 horas desde que arrancó el servidor. Una hora a menos de 30 minutos de que arrancó se saltea.
- **Avisar a los jugadores antes**: 60, 30, 15, 10, 5 y 1 minutos, los que marques (al principio 30, 15, 5 y 1). Los mensajes van en el idioma de la app.
- **Reiniciar cuando se actualiza un mod del Workshop de este servidor**: cada 15 minutos el Studio le pregunta a Steam (su API web pública) cuándo se actualizó cada ítem del `WorkshopItems=` del servidor. Uno actualizado después de que arrancó el servidor trae un reinicio con los mismos avisos, y el servidor baja la actualización al arrancar.

## Después de un cierre inesperado

**Volver a arrancarlo si se cierra solo** (prendido al principio): después de un cierre inesperado, si ya había arrancado (un servidor que falla mientras arranca fallaría de nuevo, así que no se vuelve a arrancar). Como mucho 3 veces en 10 minutos; después queda apagado y la pestaña lo dice en rojo. Arrancarlo a mano vuelve a contar desde cero. Una detención que pediste (Detener, Reiniciar, un asistente, Discord) o un `quit` de un admin en el juego nunca se toma como un cierre inesperado.

## Lo que muestra la pestaña

Arriba de la pestaña dice qué viene: el próximo reinicio programado, o el que está en cuenta regresiva con cuándo y por qué. **Reiniciar ahora (avisando)** empieza una cuenta regresiva de los minutos que elijas (**sin aviso (ahora)** reinicia en el momento); **Cancelarlo** la para y les avisa a los jugadores. **Últimos reinicios** lista qué pasó y por qué: Programado, Mod actualizado, Pedido, Después de un cierre inesperado, Quedó apagado: demasiados cierres, Se cerró solo, Se cerró con la app cerrada.

**Solo con la app abierta.** Los reinicios los hace PZ Mod Studio. Si cerrás la app el servidor sigue andando, pero nada lo reinicia, avisa ni lo vuelve a arrancar después de un cierre. La programación queda guardada (`Zomboid/PZModStudio_ServerSchedule.json`) y sigue cuando volvés a abrir la app; un servidor que se cerró con la app cerrada queda anotado, no se vuelve a arrancar.

## Jugadores

**Jugadores conectados** lista quién está en línea, leído del log del propio servidor, con rol, Steam id, dónde entró y si murió (los logs del juego no traen ping ni salud). Mientras el servidor está en marcha, el Studio habla con él por RCON (el `RCONPassword` y el `RCONPort` de su `.ini`; un servidor que el Studio inicia sin contraseña recibe una):

- **Expulsar** en la fila de un jugador lo desconecta; puede volver a entrar. Podés dar un motivo, que el jugador ve.
- **Banear** lo banea de este servidor, con un motivo opcional. Para quitar un baneo, usá la consola del servidor: `unbanuser "nombre"`.
- El cuadro de arriba manda un mensaje a todos en el juego (**Enviar a todos**, o Enter); aparece en su pantalla.

La respuesta del servidor aparece debajo del cuadro.

## Ver también

- [Alojar un servidor](help:servers-host): iniciar y detener el servidor, memoria y el programa del servidor.
- [Servidores](help:servers): encontrar un servidor y entrar.
- [Discord y el bot del servidor](help:servers-discord): `!reiniciar` y los otros comandos desde Discord.
