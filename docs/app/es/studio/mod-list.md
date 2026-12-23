---
id: mod-list
version: 2
aliases: orden de carga, activar, desactivar, ordenar, prender mods
---
# Lista de mods

Tus mods instalados: cuáles están prendidos y en qué orden los carga el juego. Cada cambio que hacés acá se guarda al instante en el perfil activo y en `Zomboid/mods/default.txt`, la lista que lee el juego.

![La lista de mods en orden de carga, con las casillas, las etiquetas y el panel de detalles](img:mod-list)
*La lista en orden de carga: la casilla prende o apaga un mod, las etiquetas dicen qué es y el panel de la derecha abre sus detalles.*

## Qué ves

- El encabezado cuenta ítems del Workshop, mods, mods **activos**, y mods de mapa, librerías y mods de script. Cuando hay un problema aparecen contadores rojos y ámbar (**Dependencias faltantes**, **Dependencias apagadas**, **Incompatibilidad**, **Orden de la lista**); hacé clic en uno para recorrer esos mods.
- La barra de herramientas deja solo lo que usás siempre: el [buscador](ui:modlist.search), [Todos / Activos / Desactivados](ui:modlist.filters), el orden, [Ordenar dependencias](ui:modlist.autosort), [deshacer](ui:modlist.undo) / [rehacer](ui:modlist.redo) y los botones [Activar todo](ui:modlist.enableAll) / [Apagar todo](ui:modlist.disableAll). El resto está en [Más filtros](ui:modlist.more). Simple tiene su propia barra corta.
- La lista. La barra verde de arriba ([CARGA PRIMERO](ui:modlist.loadsFirst)) es donde van las librerías; la barra ámbar de abajo ([CARGA ÚLTIMO](ui:modlist.loadsLast)) es donde un mod gana cualquier archivo que compartan dos mods.
- A la derecha, el [panel del mod que elegiste](ui:modlist.panel) (vacío hasta que hacés clic en uno). Más abajo, en **El panel de la derecha**.

## El panel de la derecha

Arriba, siempre a la vista: la imagen del mod (clic para verla grande), si es de mapa, librería o de script, de dónde viene (Steam, copia arreglada, local...), el nombre, el ID, el autor y la versión, y los botones **Apoyar al autor** con los links que su autor puso en el changelog o en el Workshop (Ko-fi, Patreon...), que se abren en tu navegador. Debajo, un botón para prenderlo o apagarlo que dice en qué lugar carga, y **Ver en Explorar mods**.

Después, tres pestañas (la que elijas queda puesta al cambiar de mod):

- **Studio**: lo que la app sabe de este mod en tu lista.
  - **Notas**: tu nota completa (**Editar nota**, o **Agregar una nota**), tus grupos y en qué perfiles está, con el activo resaltado.
  - **Qué hacer**: cada aviso de la revisión con todo lo que dice, si hay que hacer algo, conviene o es solo para saber, y su botón de arreglo. Si no hay nada, lo dice en verde.
  - **Última sesión**: los errores o avisos que registró el juego (con la última línea), cuánto tardó en cargar y su parte del tiempo del juego.
  - **Dependencias**: qué necesita y qué mods lo necesitan; clic en uno para ir a su fila.
  - **Datos del mod** (lo que dice su `mod.info`, con **Lo último de su changelog**) y **Clases que cambia su Java**, plegados al final.
  - **Qué hacer** y **Última sesión** se pliegan con un clic en su título, y quedan como los dejaste.
- **Página del Workshop**: la página del mod sin salir de la app: imágenes y videos, suscriptores, favoritos, tamaño, fechas, autor, categorías, los ítems que requiere (verde si lo tenés: clic para ir a su fila; ámbar si no: se abre en Explorar mods) y la descripción completa con **Traducir**. Un mod que no está en el Workshop muestra acá su descripción.
- **Comentarios**: los comentarios de su página del Workshop, los más nuevos primero, con **Cargar más**. Si el perfil del autor es privado, Steam no los muestra y el panel lo dice.

## La columna #

El número de cada fila es el lugar del mod entre los mods **prendidos**: el orden de carga que lee el juego, y el mismo número que muestra el juego. Un mod apagado muestra **—** y se ve en gris, porque no tiene lugar en el orden de carga. Los mods apagados conservan su lugar en la lista, así que al prenderlos normalmente vuelven a donde estaban.

## Prender y apagar mods

- Hacé clic en el cuadrado de la fila, o clic derecho y elegí **Activar** / **Desactivar**.
- Cuando un mod necesita otros, una ventana muestra lo que se prende con él (y lo que se apaga con él). Elegí **Prender los N**, o **Solo ...** para ese mod solo.
- **Activar todo** y **Apagar todo** actúan solo sobre las filas que se ven ahora (después del buscador y los filtros), y preguntan antes.
- [Deshacer](ui:modlist.undo) / [Rehacer](ui:modlist.redo) (las flechas al lado, o Ctrl+Z / Ctrl+Y) van para atrás y para adelante por los cambios hechos acá: movimientos, arrastres, activar o apagar, ordenar. Cada perfil tiene los suyos, también después de cerrar la app.
- Ctrl+clic elige varios mods, Shift+clic elige un rango, Esc los suelta. Clic derecho sobre los elegidos: activarlos o apagarlos, sacarlos del perfil, o desuscribirte de sus ítems del Workshop.
- Un paquete abierto en borrador en el Fusionador no se puede prender hasta empaquetarlo.

## Cambiar el orden de carga

- Arrastrá una fila desde su número y soltala arriba o abajo de otra. Las filas ocultas en el medio se respetan.
- Los botones de flechas a la derecha: mover al principio, subir uno, bajar uno, mover al final. Subir y bajar intercambian con el mod de al lado en la lista completa, que puede ser uno apagado.
- **Pos #**: escribí un número y tocá **Ir** o Enter. El mod va a ese lugar entre los mods prendidos.
- [Ordenar dependencias](ui:modlist.autosort): pone cada mod después de lo que requiere y de sus `loadModAfter`, antes de sus `loadModBefore`, y después de los mods que digan tus propias reglas. Todo lo demás conserva tu orden; los paquetes de PZ Mod Studio van al final. Una ventana dice cuántos mods se movieron, con **Deshacer**.

## Bueno saber

- **Actualizar** vuelve a leer las carpetas de mods después de suscribirte o desuscribirte.
- El mod PZ Mod Studio Link queda prendido en todos los perfiles y no aparece en la lista mientras hay un perfil activo.
- Con el juego abierto, lo que cambiás acá llega al juego en el menú principal (a través del mod Studio Link), o con **Sincronizar con PZ Mod Studio** en su pantalla de Mods.

## Ver también

- [Encontrar mods y leer las etiquetas](help:mod-list-find): buscador, filtros, orden y las etiquetas de cada fila.
- [Grupos, notas y el menú del clic derecho](help:mod-list-organize): ordená la lista a tu manera.
- [Versiones anteriores, listas anteriores y presets](help:mod-list-versions): volver atrás después de una actualización o un cambio.
- [Orden de carga](help:load-order): cómo lee el juego la lista.
