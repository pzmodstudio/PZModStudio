---
id: monitor
version: 1
aliases: registro, consola, errores, crasheo, se cerró el juego
---
# Centro de monitoreo

El Centro de monitoreo muestra el log del juego a medida que se escribe y convierte cada error en una tarjeta que dice a qué mod culpó el juego y qué podés hacer. Sigue `console.txt` tanto si abriste el juego desde el Studio como desde Steam.

![El Centro de monitoreo con el visor del registro a la izquierda y las tarjetas de error a la derecha](img:monitor)
*El Centro de monitoreo: el registro a la izquierda y, a la derecha, cada error como una tarjeta que nombra el mod del que vino.*

## Qué ves

- A la izquierda, el visor de logs, con una pestaña por log.
- A la derecha, **ERRORES Y AVISOS**: las tarjetas de error y, arriba de ellas, el panel **Encontrar el mod que lo causa**.
- Arriba, una línea dice qué está pasando ahora (**En vivo**, vista Completa: mirá más abajo), con dos botones: **Ver cómo rinde el juego** abre Diagnóstico > Juego > En vivo (la memoria, la CPU y en qué pantalla está el juego), y **📁 Carpeta de logs** abre en el Explorador de Windows la carpeta con `console.txt` y la subcarpeta `Logs`. Dejá el mouse sobre el título de la página para leer en una línea qué muestra.

Si todavía no configuraste la carpeta del juego, la pantalla solo muestra **Configurar las rutas en Configuración**.

## En vivo (con el juego abierto)

En la vista Completa, la línea de arriba de la página dice qué está pasando ahora: **juego cerrado**, o **juego abierto** con los FPS (cuando se saben), la memoria, la CPU y los errores de Lua de la sesión. Hacé clic en ella (o en **Detalles**) para desplegar los detalles debajo, y otra vez para plegarlos; el Studio recuerda tu elección. Cuando venís del aviso de error del juego (**Ver en el Studio**) los detalles se pliegan esa vez, para que la tarjeta tenga lugar. Los detalles se leen cada 2 segundos:

- **FPS, últimos minutos**: una línea de los últimos 10 minutos (pasá el mouse por encima para leer un momento); la línea punteada es 30 FPS. Debajo, el cuadro promedio y el cuadro más largo de los últimos 10 segundos, la memoria que usa Java contra su límite, la memoria del proceso entero con lo que la PC tiene libre, y la CPU. Una segunda línea sigue la memoria.
- **Tiempo de Lua ahora, por mod**: los 5 mods cuyo Lua tardó más en los últimos 10 segundos, en milisegundos por segundo de juego. Sale del perfilador del Studio. Mientras no tiene números, una línea dice lo que se sabe: la medición está apagada (con **Activar medición**: el perfilador va primero en la lista de mods, y en la partida que jugaste última, y mide desde la próxima vez que abras el juego); el perfilador cargó y espera una partida; corre en este juego y sus números están por llegar; este juego corre sin él aunque la lista lo tiene (el juego se abrió antes de activarlo, o la partida cargó su propia lista de mods sin él); o la lista lo tiene pero todavía nada lo muestra en este juego.
- **Errores de Lua en esta sesión**: cuántos, y a qué mods culpó el juego, como los cuenta el Studio Link en el juego; debajo, las tarjetas de error más nuevas, marcadas **nuevo** cuando llegaron mientras mirabas.
- Una última línea dice si el panel del Link se ve en el juego y cuánto cuesta su propio código.

Los FPS, la memoria de Java y los errores los da el Studio Link (versión 1.20 o más nueva), cuando estás en una partida; hasta entonces los detalles no los muestran. Cuando el juego se cierra la línea lo dice, y si la medición está activada.

### El panel en el juego

El Studio Link puede mostrar los mismos números sobre el juego: FPS y tiempo de cuadro, memoria de Java contra su límite, CPU, los 5 mods con más tiempo de Lua en los últimos 10 segundos (con el perfilador prendido) y los errores de Lua de la sesión con los mods culpados. Abrilo desde el menú de pausa con **Panel en vivo**, o dale una tecla en **Opciones > Mods > PZ Mod Studio Link** del juego (no tiene ninguna hasta que elijas una, así nunca le quita una tecla al juego). Arrastralo adonde quieras; queda ahí y vuelve en la próxima partida. Su última línea dice cuánto cuesta él mismo, en milisegundos por segundo. El límite de memoria y la CPU se saben solo con PZ Mod Studio abierto.

## El visor de logs

Siempre hay dos pestañas:

- **console.txt (Cliente)**: el log del juego en vivo. El Studio empieza a leer desde el final del archivo, así que ves lo que pasa desde que el Studio está abierto. Cuando empieza una sesión nueva del juego, el archivo arranca de cero y el Studio lo lee desde su primera línea. La pestaña guarda las últimas 1.500 líneas, también mientras estás en otra pantalla.
- **Servidor dedicado (en vivo)**: el log del servidor dedicado, mientras está corriendo uno que iniciaste en **Servidores**. Muestra sus últimas 1.500 líneas y se vuelve a leer cada 2 segundos.

Para leer otros logs, apretá **Cargar log**. El menú lista los logs que encuentra en tu carpeta Zomboid (con su tamaño); elegí uno para abrirlo en una pestaña nueva. **📂 Buscar otro archivo (.txt)...** abre cualquier archivo de texto. Un log cargado muestra sus últimas 2.000 líneas. Estas pestañas se cierran con su X; las dos pestañas en vivo no.

Debajo de las pestañas:

- El buscador deja solo las líneas que contienen lo que escribís.
- Los botones **Todo**, **🚨 Errores**, **🌙 Lua** y **☕ Java** dejan solo las líneas de ese tipo. **⚡ Puente** aparece solo con el interruptor **Dev** prendido.
- **Filtro de spam: ACTIVO** oculta las líneas de traducciones faltantes; apretalo para pasar a **Filtro: MOSTRAR TODO**. **Ocultar ZombieBuddy** oculta las líneas de rutina de ZombieBuddy (las que avisan de un problema quedan). Los dos valen para todas las pestañas.
- El pie muestra cuántas líneas se ven sobre el total.

Los botones chicos a la derecha de las pestañas:

- El del disquete guarda lo que tiene la pestaña como un archivo nuevo en `Zomboid/Logs/`.
- El de copiar copia al portapapeles las líneas que ves (después de los filtros).
- El del tacho vacía el visor de esta pestaña. No toca el archivo en el disco.

Las líneas de error se ven en rojo y los avisos en ámbar.

## Las tarjetas de error

Aparece una tarjeta cuando el juego lanza un error, o cuando escribe un aviso y nombra un mod. Todo lo demás queda en el log de la izquierda. Primero van las tarjetas de errores (rojas) y después los avisos (ámbar, marcados **aviso · el juego siguió**). El mismo problema aparece una sola vez, aunque el juego lo repita muchas veces; el número tipo **600×** dice cuántas veces está en el log, y los que se repiten son los que conviene arreglar primero.

Cuando venís del aviso de error del juego (**Ver en el Studio**), su tarjeta se ilumina y sube al principio de la lista, para que se vea entera.

Arriba de las tarjetas, una etiqueta cuenta las excepciones y otra los avisos (cada tarjeta dice si hay algo para hacer), con una línea que resume el log. Cuando el Studio recuerda sesiones anteriores, cada tarjeta dice **nuevo** o **visto en N sesiones desde** una fecha, y **Solo los nuevos** oculta el resto.

Una tarjeta puede mostrar:

- **El nombre del mod**, cuando el juego lo nombró en la línea del error o en el stack trace de abajo.
- **llamado desde ...**: los mods cuyo código llamó al que falló, leídos de la pila del propio juego. La falla puede estar en cualquiera de los dos.
- **Fragmento del log**: la línea en sí.
- Para un `require` que falló, dónde está ahora ese módulo, cuando el Studio lo encuentra.
- Qué hacer, o un aviso de que el shim de Build 42 ya lo cubre.
- Cuando el error está en una copia que tiene tu paquete del Studio: un aviso si el mod cambió ese archivo después de hacerse la copia, o si ningún mod de tu lista trae ya ese archivo.

Cuando empieza una sesión nueva del juego, se borran las tarjetas de la anterior. **Descartar** las borra a mano.

## Arreglar desde una tarjeta

- **Arreglar la ruta** (o **Arreglar la ruta en Archivo.lua**): aparece cuando un mod pide un módulo con una ruta vieja y el Studio conoce la nueva. Reescribe el `require` en todos los archivos de los mods activos que lo piden y los publica en tu paquete del Studio. El mod no se modifica y sigue activo. Una línea verde dice qué se arregló; relanzá el juego.
- **Parchear Archivo.lua** o **Parchear un archivo suyo**: abre los archivos de ese mod en el Fusionador de mods para que corrijas uno. Tu copia va a un paquete que carga último, así que el juego la lee en lugar de la del mod. Los avisos sin un arreglo conocido no tienen este botón.
- **Quitar la copia de Archivo.lua**: aparece cuando el error está en un archivo que tu paquete del Studio ya parcheó. Saca esa copia del paquete (después de preguntarte) y el juego vuelve a leer el archivo propio del mod. Cualquier edición que hayas hecho en la copia se pierde.
- **Apagarlo**: pide confirmación, apaga el mod y te lleva a la Lista de mods.
- **Un paquete de merge puede arreglar esto — abrir el Merger**: para errores que resuelve el shim de Build 42. El shim viaja dentro de un paquete de merge publicado; la tarjeta te dice si el tuyo ya está activo o sigue como borrador.

## Informes

- **Guardar informe** escribe un archivo Markdown con el error, tu build del juego, el mod y su código, más las líneas del log de alrededor. Queda listo para pasárselo al autor del mod o a un asistente de IA.
- **Copiar informe** pone el mismo informe en el portapapeles.
- **🔍 Ver en los logs** pone el archivo o la palabra clave del error en el buscador de la izquierda.
- **Copiar la línea** copia solo la línea del error.

## Encontrar el mod que lo causa

Para problemas que el log no nombra: un congelamiento, una receta que nunca aparece, una partida que no abre.

1. Abrí el panel. Si el problema no pasa siempre, marcá **No pasa siempre**. Si el log muestra un texto del error, escribilo: después de cada partida de prueba la app mira el log y te sugiere la respuesta. Apretá **Empezar a partir la lista** y confirmá.
2. Queda activa una parte de los sospechosos; los que esta PC ya sospecha (por partidas que fallaron o errores que se repiten) se prueban primero. Los mods que otro mod requiere siguen activos en todas las rondas, así nada se rompe por ese motivo.
3. Apretá **Lanzar el juego**, jugá como cuando pasó y cerralo.
4. Respondé **Sigue pasando** o **Ya no pasa**. La lista se vuelve a partir. La etiqueta muestra la ronda y cuántos inicios quedan (unos 8 para cien mods).
5. Cuando queda un solo mod, jugá una vez más para confirmarlo.

Al final el panel nombra el mod, muestra las líneas que el log tenga sobre él (con **Parchear Archivo.lua** cuando una línea nombra un archivo, y **Mostrar sus líneas en la consola**) y ofrece **Parchear un archivo suyo**, **Apagarlo** o **Dejarlo activo**. Tu lista original se restaura termine como termine la búsqueda. **Parar y restaurar mi lista** la corta antes.

Si el último mod solo no lo provoca, la búsqueda sigue sola: lo deja prendido y busca el otro mod que lo provoca junto con él, y al final nombra el par. Si no encuentra ni un mod ni un par, el panel explica por qué: uno de los mods requeridos, más de dos mods, o algo que no es un mod.

Mientras la búsqueda corre, es dueña de la lista de mods: la Lista de mods no se puede cambiar, no se puede activar otro perfil y **Jugar** lanza la prueba tal como está. El perfil guarda tu propia lista todo el tiempo. Detené la búsqueda para cambiarlos.

## Para tener en cuenta

- La búsqueda escribe tu Lista de mods por su cuenta. No actives ni apagues mods en la Lista de mods mientras corre, o la siguiente respuesta no sirve.
- La búsqueda sobrevive a cerrar el Studio; se guarda en `Zomboid/PZModStudio_Bisect.json`.
- **Lanzar el juego** en la búsqueda abre el juego normal, sin modo debug.
- Los arreglos publicados en un paquete se aplican la próxima vez que arranca el juego.
