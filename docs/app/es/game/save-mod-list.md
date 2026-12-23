---
id: save-mod-list
version: 2
aliases: mods de la partida, mods.txt, default.txt, lista de la partida, falta un mod en la partida, perfil o partida
---
# Los perfiles y la lista propia de una partida

Un perfil es tu lista de mods en el Studio. Una partida guarda su propia lista de mods, la que tenía cuando la creaste, y Build 42 carga la partida con esa lista, no con el perfil. Un servidor usa la lista de sus ajustes de la misma forma. [Mostrame](show:module.SAVES)

## Qué lista lee el juego

- Al empezar desde el menú principal, el juego lee su lista activa (`default.txt`).
- Al cargar una partida, lee el `mods.txt` propio de esa partida.
- Un servidor dedicado lee las líneas `Mods=`, `WorkshopItems=` y `Map=` del `.ini` de sus ajustes.

## Qué significa

Un mod que prendés después de crear la partida no carga en esa partida hasta que lo agregás a su lista. Una partida también guarda la lista de mapas con la que se creó, así que un mod de mapa que prendés después carga sin su mapa.

## Cuando las listas difieren

Partidas muestra una línea verde cuando el perfil activo tiene mods prendidos que la partida no tiene, con una ficha por mod. **Agregarlos a esta partida**, con el juego cerrado, hace una copia de seguridad de la partida y, después de que confirmás, pone esos mods en la lista de la partida donde los ubica el orden de carga del perfil. También agrega los mapas que traen. Las partidas de otro perfil no se tocan.

## En el juego

Con un perfil activo, el Studio Link marca cada partida en la pantalla de carga según sus mods coincidan o no con el perfil, y pregunta antes de cargar una partida con otra lista. Ofrece jugar en una copia de la partida en su lugar.

## Ver también

- [Partidas](help:saves): las copias de seguridad y el botón **Agregarlos a esta partida**.
- [El mod Studio Link](help:studio-link): qué revisa cuando carga una partida.
- [Orden de carga](help:load-order): cómo ordena el juego los mods de una lista.
- [Servidores](help:servers): la lista de mods propia de un servidor.
