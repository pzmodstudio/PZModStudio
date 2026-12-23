---
id: health-mods
version: 1
aliases: revisión de mods, arreglar problemas, botones de arreglo, auditoría, pestaña de conflictos, pestaña de seguridad, tiempo por mod, medidor
---
# Revisar tus mods

La parte **Mods** de Diagnóstico revisa tus mods activos como los lee el juego y lista cada problema que encuentra con un botón para arreglarlo. Mira qué puede cargar tu build del juego, requisitos que faltan o están apagados, el orden de carga, mods incompatibles, archivos que cambian dos mods y mods que llenaron la consola la última vez que jugaste. [Mostrame](show:module.HEALTH)

## Arriba

- Tu **Build del juego** y cuántos mods hay activos.
- **notas del Studio** (por ejemplo **notas del Studio: 22 mods**): las reglas de orden, los pares incompatibles y los problemas conocidos que la app trae adentro. Si marcaste avisos con **Ya no pasa**, un botón al lado dice cuántos y los vuelve a mostrar todos.
- [Revisar de nuevo](ui:health.recheck) vuelve a hacer la revisión. También se hace sola cuando cambia tu lista.

Si no hay nada mal, ves **No se encontraron problemas en tus N mods activos.**

## Las cinco pestañas

Las tres primeras muestran cuántas filas piden algo:

- [Qué hacer ahora](ui:health.tab.problems): lo que rompe el juego o lo va a romper (requisitos que faltan o están apagados, orden de carga, mods que tu versión no carga, pares incompatibles). Acá está [Arreglar N problema(s) automáticamente](ui:health.fixAll). Plegado abajo: lo que ya arregló el Studio y lo que es solo para saber.
- [Conflictos](ui:health.tab.conflicts): dos mods que traen el mismo archivo, ítem, receta o texto; el juego usa uno, y cuál es decisión tuya. Acá está **Fusionar N archivos automáticamente**.
- [Seguridad](ui:health.tab.security): lo que un mod podría hacer más allá de modificar el juego (más abajo).
- [Auditoría](ui:health.tab.audit): tu lista mod por mod, con un veredicto cada uno: **Roto**, **Elegir**, **Sobra**, **Revisar** o **Dejar**. Tocá un mod para ver por qué, e **Ir** para ir al aviso.
- [Tiempo por mod](ui:health.tab.modtime): qué mods frenan el juego mientras jugás (más abajo).

## Una fila

Cada fila muestra el mod, qué anda mal, un código corto (como `missing_dependency`; [qué significa cada código](help:health-problems)) y sus botones de arreglo a la derecha. **Copiar para un asistente** copia la fila con una pregunta, para pegarla en cualquier asistente de chat; desde el Studio no se manda nada. La etiqueta de un problema en la Lista de mods abre la pestaña que lo tiene.

## Qué tenés que hacer con cada fila

Cada fila dice una de estas cuatro cosas, las mismas que en la Lista de mods:

- **Hay que hacer algo**: el juego se rompe o no carga el mod hasta que hagas algo. Empezá por acá.
- **Te conviene**: funciona, pero conviene arreglarlo (orden equivocado, una actualización sin descargar, un mod que llena la consola). El botón dice qué cambia.
- **Para saber**: nada que hacer, es para que sepas (dos mods definen lo mismo, mods que se actualizaron desde que jugaste).
- **Ya lo arregló el Studio**: no toques nada, así funciona (una copia arreglada, un archivo en tu paquete). Cada uno se puede deshacer si lo necesitás.

Cada sección se puede plegar haciendo clic en su título.

## Los botones de arreglo

- **Activar X** o **Apagar X**: activa o apaga un mod. Apagar pregunta primero; el mod queda instalado.
- **Mover X antes de Y**: cambia el orden de carga. En una fila "a tu criterio" (dos mods definen lo mismo) dice **Usar la versión de Y**.
- **Quitar X de la lista**: saca una entrada de la lista.
- **Buscar "X" en el Workshop** y **Abrir página del Workshop**: abren el Workshop de Steam en tu navegador.
- **Crear copia arreglada**: hace en `Zomboid/mods` una copia adaptada de un mod del Workshop para tu build. El resultado muestra qué cambió y qué puede fallar igual. Iniciá el juego desde el Studio para que use la copia. **Volver al original** quita la copia.
- **Guardar la versión que tenés**: guarda el mod tal como está hoy, antes de que llegue una actualización del Workshop. Podés restaurarlo desde la Lista de mods (clic derecho, Versiones guardadas).
- **Fusionar automáticamente** y **Abrir en el Fusionador**: resuelven un conflicto de archivo o de definición en tu paquete de parche, que carga último.
- **Quitar del paquete**: saca un archivo de tu paquete de parche, después de preguntar; el juego vuelve a leer el archivo del propio mod en el próximo inicio.
- **Encender el parche X del shim**: activa un parche del shim de Build 42 que necesita un problema conocido.

Una línea verde confirma cada cambio, con **Guardado en tu lista de mods.**

## Arreglar muchos a la vez

- **Arreglar N problema(s) automáticamente** activa los requisitos que faltan y sube mods en el orden donde hace falta. Nunca apaga nada y se saltea las filas "a tu criterio". Pregunta primero, y la Lista de mods puede deshacerlo.
- **Fusionar N archivos automáticamente** fusiona en tu paquete de parche todos los archivos en conflicto que no tienen cambios superpuestos. Los archivos donde los dos mods cambian las mismas líneas quedan listados para que decidas en el Fusionador.

## Seguridad

La pestaña **Seguridad** lista lo que un mod podría hacer más allá de modificar el juego, leído de sus archivos: programas o scripts que trae, Java que puede ejecutar programas o conectarse a internet, y Lua que llama a cosas que los scripts del propio juego nunca llaman. Nada de esto es un veredicto: muchos mods hacen estas cosas por buenas razones. La mayoría de las filas son Información; un Aviso marca algo que ningún mod tiene buena razón para hacer. La fila de un mod del Workshop tiene **Abrir página del Workshop**.

## Tiempo por mod

En **Mods** > **Tiempo por mod**: qué mods frenan el juego mientras jugás. **Medir** pone un mod chico del Studio (PZ Mod Studio Profiler) primero en tu lista de mods y en la partida que jugaste por última vez; abrí el juego (reinicialo si estaba abierto) y jugá unos minutos como siempre. Cada handler de eventos de cada mod lo mide el propio juego y se suma por mod: la parte del tiempo real que se llevó, milisegundos por segundo y su llamada más larga (una larga es un congelamiento que se ve). Abrí una fila para ver los handlers que más cuestan, con su archivo y línea. **Dejar de medir** saca el medidor de la lista y de la partida; los últimos números quedan.

También cuentan las ventanas, barras y acciones con tiempo de un mod (como Clase:render, Clase:update); cada función cuenta solo su propio tiempo. El medidor le suma un poco de tiempo propio a cada handler, así que apagalo cuando termines.

## Ver también

- [Diagnóstico](help:health): el resumen, el Doctor y la build que revisa.
- [Qué significa cada problema](help:health-problems): los códigos de las filas.
- [Lista de mods](help:mod-list): las mismas filas como etiquetas, y qué hacer con cada una.
- [Fusionador](help:merger): resolvé un conflicto de archivo en tu paquete de parche.
