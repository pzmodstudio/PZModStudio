---
id: health-doctor
version: 2
aliases: doctor, cerebro, preguntale al doctor, aprendido en esta pc, qué cambió, marcar este momento, buscar por mitades, informe de caída
---
# El Doctor y lo que aprende esta PC

Cada app aprende de su propia PC, y el Doctor responde preguntas con lo que aprendió, sin IA. Nada sale de tu PC. [Mostrame](show:module.HEALTH)

## Lo que aprende esta PC

Además del índice que trae, cada app aprende de su propia PC. En segundo plano lee los logs de las partidas y de los servidores que el juego guarda (`Zomboid/Logs`) y anota qué mods estaban activos, en qué versión, y qué errores les atribuyó el juego (los mismos que muestra el Monitor). Lo guarda en `Zomboid/PZModStudio_Learned.json` y no envía nada.

Cuando un mod da el mismo error en 3 partidas o más, con la misma versión y en la build instalada, aparece en Diagnóstico como **Aprendido en esta PC** (`learned_issue`), con la cuenta como prueba: "en 8 de 14 partidas tuyas". Si el índice de la app ya habla de ese problema, se muestra solo el del índice. Un parche de Java que el log atribuye a varios mods a la vez no se aprende, porque no se sabe de cuál es.

Si el mod se actualiza, la cuenta empieza de cero; si en sus últimas 5 partidas que podían mostrarlo no volvió a salir (porque se arregló o porque un arreglo funcionó), deja de mostrarse. Solo cuentan las partidas del mismo tipo que llegaron igual de lejos: un servidor, o un juego que se quedó en el menú, no dicen nada de un error que solo salió con una partida cargada. **Ya no pasa** lo saca a mano. La portada de Diagnóstico dice de cuántas partidas aprendió.

## Preguntale al Doctor

La portada de Diagnóstico tiene **Preguntale al Doctor**, un chat que responde sin IA: reconoce lo que preguntás por sus palabras y arma la respuesta con lo que aprendió esta PC y con las herramientas de la app (las mismas del servidor MCP). Cada respuesta dice de qué herramienta salió. Le podés preguntar qué sabe, por qué se cerró el juego, qué cambió cuando empezó un error, qué mods fallan, si la carga está más lenta, si funcionaron los arreglos, qué hizo la última actualización del juego, o nombrar un mod para ver su historial.

## Cómo te entiende

Entiende errores de tipeo y otras formas de decirlo ("se me crasheó", "se tildó", "qe canbio"), fechas ("¿qué cambió desde ayer?", "esta semana", "desde el 12/11"), "¿cuál tarda más en cargar?" o "¿qué mod da más errores?", y sigue la charla: después de hablar de un mod podés decir "¿y desde cuándo?", "apagalo", "anotalo" o "mostrámelo". Si duda, pregunta "¿cuál de estos?" con botones; si no entiende y le mostrás con un botón lo que querías, se acuerda de esa frase en esta PC.

Cada respuesta empieza por la conclusión, sigue con un consejo y su prueba (por ejemplo, que casi todas las caídas fueron por falta de memoria de la PC con juego y servidor abiertos), deja el detalle plegado y trae botones para ir a la Lista de mods o a la parte de Diagnóstico que corresponde.

## Qué más responde

- **¿Qué mod lo causa?** Compara las partidas con y sin cada mod: "con X salieron mal 3 de 7; sin él, 24 de 196", y dice qué tan seguro está (bastante seguro, probable o puede ser casualidad). Un mod que está en casi todas las partidas no se puede comparar y no lo nombra.
- **Buscarlo por mitades** desde el chat: apaga la mitad de tus mods (lo que necesitan los otros queda), te deja jugar la prueba y le contestás "sigue pasando" o "ya no pasa" hasta que queda uno. Tu lista se guarda y vuelve al terminar. El **Próximo paso** de Diagnóstico también te la ofrece cuando contestás **No** a un arreglo de un error aprendido o conocido, o al último paso del Doctor para un cierre, con más o menos cuántos arranques lleva.
- **El parte**: al abrir el chat después de jugar, cuenta cómo fue la última partida (cuánto jugaste, cómo terminó, errores nuevos, arreglos que funcionaron). "¿Qué pasó esta semana?" hace lo mismo para un período.
- **Preguntas sobre la app** ("¿cómo hago un perfil?", "¿qué es una copia arreglada?"): responde con el párrafo de esta guía y un botón a esa pantalla.
- **Grupos, perfiles y el Workshop**: "VP Base" cuenta cómo anda ese grupo, "perfil Survival" si sus últimas partidas salieron bien; "¿hay versión nueva de X?" y "¿qué dicen en los comentarios de X?" leen su página.
- **Varias preguntas juntas** ("¿qué cambió y qué mods fallan?"), **apodos** que aprende cuando elegís entre varios mods, **"deshacé eso"** para su último cambio, y **memoria**: la próxima vez te recuerda de qué mod hablaron y cómo está ahora.

## Con el juego (Studio Link)

- En el menú principal del juego, la tarjeta de PZ Mod Studio (arriba a la derecha) muestra lo primero que diría el Doctor: si las últimas partidas con esta lista salieron mal, si la última se cayó, qué errores se repiten. La escribe la app cada vez que revisa, así que la tarjeta dice lo último que sabía aunque la app esté cerrada.
- El Link anota en un diario qué partida cargaste y si volviste al menú (en vez de cerrar la ventana). Así cada partida dice "partida X · volvió al menú", también las que jugaste con la app cerrada.
- En el menú de pausa (Esc) hay **Marcar este momento**: si pasa algo raro, tocalo. Después preguntale al Doctor "¿qué pasó cuando marqué?" y te dice qué escribió el log del juego en ese minuto (de un minuto y medio antes a medio minuto después).

## Qué puede cambiar

También puede cambiar cosas, siempre con tu **Hacerlo**: crear, renombrar o borrar grupos del perfil activo y meter o sacar mods ("agrupá A, B en Mapas", "sacá A del grupo Mapas", "renombrá el grupo Mapas a Mundo", "borrá el grupo Mapas"), sugerir grupos para tus mods activos sin grupo (los que comparten nombre o lo que requieren), y escribir o borrar **notas del Studio** ("nota en A: texto", "borrá la nota del Studio de A", "anotá lo aprendido"). Las notas del Studio se guardan aparte de las tuyas y se ven en violeta con su propio botón para quitarlas; tus notas nunca las escribe, cambia ni borra.

## Lo que el cerebro saca de las partidas

- **Qué cambió**: cuando un error se repite, cuándo empezó y qué era distinto respecto de la última partida que anduvo sin él (mods agregados, sacados o actualizados, su lugar en el orden, la build del juego). Lo dice como lo que cambió entonces, no como la causa. Aparece en la fila de Diagnóstico y en el historial del mod.
- **Arreglos recordados**: cada arreglo que aplicás (desde Diagnóstico, **Arreglar N problemas automáticamente**, la Lista de mods o el Monitor) queda anotado cuando está hecho: uno que cancelás o que falla, no. Apretar el mismo arreglo otra vez en 10 minutos cuenta una vez. Las partidas siguientes que podían mostrar el error dicen si dejó de salir.
- **Antes de jugar**: si las últimas partidas con casi la misma lista no llegaron ni al menú o se quedaron sin memoria, la app lo avisa al apretar Jugar, con lo que es distinto desde la última que llegó a jugar, y pregunta si jugar igual.
- **Historial por mod**: en la Lista de mods, la sección **En esta PC** del panel derecho.
- **Carga más lenta** y **actualización del juego** que hizo fallar a varios mods a la vez.
- **Caídas de verdad**: cuando Java se cae deja un informe (`hs_err_pid…log`) en la carpeta del juego; el cerebro lo lee y lo une a su partida ("se cayó: la PC se quedó sin memoria" o "error fatal de Java en tal biblioteca"). Cerrar el juego con la X o Alt+F4 no deja ninguno, así que eso nunca cuenta como caída.

## Ver también

- [Diagnóstico](help:health): el resumen, donde vive el Doctor.
- [Qué significa cada problema](help:health-problems): incluido `learned_issue`.
- [Centro de monitoreo](help:monitor): los errores que lee el Doctor.
- [Lista de mods](help:mod-list): el historial de un mod en el panel derecho.
