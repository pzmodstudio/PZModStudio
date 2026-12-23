---
id: health-problems
version: 1
aliases: códigos de problemas, missing_dependency, file_conflict, function_overridden, floods_console, reglas de la comunidad, problemas conocidos
---
# Qué significa cada problema

Cada fila de Diagnóstico trae un código corto. Esta página dice qué significa cada uno, agrupados por de qué tratan.

## Requisitos, orden y versiones

- `missing_mod` (No instalado): un mod de tu lista no está en el disco. Si hay un mod instalado con un id casi igual, ofrece activar ese.
- `not_for_build`, `outside_version_range`, `invalid_mod_info`: el juego no va a cargar este mod en tu build, o su `mod.info` está roto.
- `missing_dependency`: el mod requiere otro que no está instalado.
- `dependency_not_enabled`: el mod requerido está instalado pero apagado.
- `dependency_after`, `load_after_order`, `load_before_order`: dos mods están en el orden equivocado.
- `dependency_unavailable`: un mod requerido no puede cargar él mismo.
- `incompatible`: el mod dice que no funciona con otro mod que tenés activo.
- `duplicate_entry`: el mismo mod está dos veces en la lista.
- `two_mod_managers`: otro administrador de mods que dibuja la pantalla Mods del juego está activo junto a Studio Link.
- `workshop_update_pending`: Steam tiene una versión más nueva que todavía no se descargó. Los servidores rechazan a jugadores con versiones de mods distintas.

## Archivos que traen dos mods

- `file_conflict`: dos mods traen el mismo archivo y el juego solo usa el último.
- `file_conflict_on_purpose` (**Reemplaza un archivo de su mod base**): el mod cuya copia usa el juego requiere al otro (un parche de su mod base), así que reemplaza ese archivo a propósito. No hay nada que hacer ni que fusionar: una fusión traería de vuelta lo que el parche sacó.
- `file_conflict_on_purpose_stale` (**Fusión que ya no hace falta**): tu paquete todavía trae una fusión de un archivo que un parche reemplaza a propósito, y un mod cambió ese archivo desde entonces, así que el juego lee una copia vieja. Sacá el archivo del paquete (**Quitar del paquete**): el juego usa entonces la copia del propio parche.

Las filas sobre la misma definición se pueden abrir con **Por archivo** para ver el archivo de cada mod. Hacé clic en una definición ahí para abrirla en el Fusionador.

## Funciones y definiciones que cambian dos mods

- `function_overridden` (**Anula a otro mod**): un mod reemplaza una función del juego, o de otro mod, después de que otro mod la cambió, así que ese cambio nunca corre. Cuando muchas funciones de un mismo mod quedan anuladas por otro (dos versiones del mismo mod prendidas a la vez), sale una sola fila. Si Studio Link está activo, se comprueba en el juego abierto: la fila dice **Comprobado en el juego**, o sale `function_seen_other` (**Otra versión en el juego**) cuando el juego tiene la versión de otro mod. Cuando el mod que gana requiere al mod que anula (un parche de su mod base), lo hace a propósito: la fila dice que no hay nada que hacer y no ofrece moverlo, porque el juego siempre carga primero lo que un mod requiere.
- `tiledef_clash`: dos mods guardan sus tiles bajo el mismo número de `tiledef` con hojas distintas, así que algunos tiles se ven como los del otro mod o faltan. Dejá prendido uno solo, o pedile a un autor que cambie el número. Los avisos de `file_conflict` dicen además si el log de la última partida (con esta misma lista) confirma qué copia usó el juego.
- `script_definition_conflict` y `translation_conflict`: dos mods definen el mismo ítem, receta o nombre de forma distinta; gana el que carga último. Las filas que terminan en `_stale` significan que ya lo fusionaste, pero un mod cambió después; `_settled` significa que tu paquete ya lo resuelve.

## Java, la carpeta del juego y la consola

- `java_link_broken` (**Java viejo para esta build**): el Java del mod usa clases, métodos o campos que el juego instalado ya no tiene (una actualización los cambió). Ese código falla cuando corre. Si el Monitor lo muestra fallando, buscá una actualización del mod o apagalo; si anda bien, el mod se fija antes.
- `game_folder_changed` (**Cambió la carpeta del juego**): mientras el juego estuvo abierto cambiaron archivos de su propia carpeta, donde el juego nunca escribe. La app compara la carpeta del juego, la de Zomboid (sin partidas ni logs) y la de ZombieBuddy al abrirse y al cerrarse el juego, solo mientras la app está abierta.
- `floods_console` (en la Lista de mods se ve como **Llena la consola**): en tu última sesión este mod escribió más de 1000 líneas de errores en la consola. Eso hace más lento el juego y esconde los errores de otros mods. Miralos en el Centro de monitoreo, o apagá el mod.

## Reglas y lo que aprendió esta PC

- `user_rule_order`: no se cumple una de tus propias reglas de orden de carga.
- `community_rule_order`, `community_incompatible`, `community_known_issue`, `community_successor`: lo que dicen las reglas y el índice del Studio sobre tus mods. Un problema conocido tiene **Ya no pasa**: deja de mostrarse en esta PC.
- `learned_issue`: un error que un mod dio en 3 o más de tus partidas con la misma versión (ver [lo que aprende esta PC](help:health-doctor)).

## Tu paquete de parche

- `package_built_for_other_list`: tu paquete del Studio se armó con una lista de mods distinta a la de este perfil.
- `package_file_stale`: tu paquete lleva una copia vieja de un archivo de un mod, y el mod cambió ese archivo después. El juego lee la copia vieja.
- `package_file_differs`, `package_file_orphan`: tu paquete lleva un archivo que trae un solo mod de la lista, o que no trae ningún mod de la lista. Sacalo si ya no lo necesitás.

## Seguridad y notas

- `security_executable`, `security_script`, `security_java`, `security_lua`: lo que un mod podría hacer más allá de modificar el juego, en la pestaña **Seguridad** ([mirá Revisar tus mods](help:health-mods)).
- `security_java_unreadable` (**Java sin revisar**): el jar de un mod no se pudo leer (no es un zip válido, o es demasiado grande), así que la revisión de seguridad no lo revisó. Sin revisar no es lo mismo que limpio; no hay nada que hacer.
- `compatible_copy`, `shadowed_copy`, `updated_since_last_play`: notas sobre qué copia de un mod se usa y qué cambió.

## Reglas e índice del Studio

El Studio trae reglas de orden de carga, pares de mods que no van juntos y un índice de problemas conocidos con su arreglo. Vienen con cada versión de la app; no se descarga nada y no se envía nada. Aparecen como filas `community_*`. Un problema conocido se deja de mostrar solo cuando los archivos del mod muestran que ya no está (una actualización arregló el archivo del que hablaba), o cuando el mod cambió después de que se vio y su línea del log ya no aparece en tu sesión. **Ya no pasa** lo saca a mano.

## Ver también

- [Revisar tus mods](help:health-mods): las pestañas, los botones de arreglo y arreglar muchos a la vez.
- [El Doctor y lo que aprende esta PC](help:health-doctor): de dónde sale `learned_issue`.
- [Fusionador](help:merger): resolvé conflictos de archivos y de definiciones.
