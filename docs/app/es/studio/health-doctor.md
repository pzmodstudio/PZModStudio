---
id: health-doctor
version: 3
aliases: doctor, cerebro, preguntale al doctor, aprendido en esta pc, qué cambió, marcar este momento, buscar por mitades, informe de caída
---
# El Doctor y lo que aprende esta PC

Los informes usan datos de esta PC. ChatGPT es opcional y envía tu consulta a OpenAI. Workshop y las actualizaciones usan internet. Solo tu pregunta y el resumen que elijas van a Ollama en esta PC. Sin acceso a las herramientas de Studio. [Mostrame](show:module.HEALTH)

## Lo que aprende esta PC

Además del índice que trae, cada app aprende de su propia PC. En segundo plano lee los logs de las partidas y de los servidores que el juego guarda y anota qué mods estaban activos, en qué versión, y qué errores les atribuyó el juego (los mismos que muestra el Monitor).

Cuando un mod da el mismo error en 3 partidas o más, con la misma versión y en la build instalada, aparece en Diagnóstico como **Aprendido en esta PC** (`learned_issue`), con la cuenta como prueba: "en 8 de 14 partidas tuyas". Si el índice de la app ya habla de ese problema, se muestra solo el del índice. Un parche de Java que el log atribuye a varios mods a la vez no se aprende, porque no se sabe de cuál es.

Si el mod se actualiza, la cuenta empieza de cero; si en sus últimas 5 partidas que podían mostrarlo no volvió a salir (porque se arregló o porque un arreglo funcionó), deja de mostrarse. Solo cuentan las partidas del mismo tipo que llegaron igual de lejos: un servidor, o un juego que se quedó en el menú, no dicen nada de un error que solo salió con una partida cargada. **Ya no pasa** lo saca a mano. La portada de Diagnóstico dice de cuántas partidas aprendió.

## Preguntale al Doctor

En la barra superior, abrí **Preguntale al Doctor** y elegí **¿Qué te pasa?** para identificar el problema. Elegí un mod para ver su historial o escribí un nombre, ID o tema. Revisá dependencias, mods afectados, registros y fuentes de la Wiki. Que un mod aparezca en un error es solo una pista. Con **Sugerí grupos** podés revisar los integrantes antes de confirmar.

## Revisá el plan

Empezá por el primer paso. El modo automático puede incluir varios pasos compatibles seguidos para activar dependencias o corregir el orden de carga. Revisá el perfil activo y los cambios antes de confirmar. Abrir una pantalla deja tus archivos intactos. Studio guarda un respaldo antes de aplicar el plan. Podés deshacer el cambio desde el mismo perfil incluso después de reiniciar Studio.

## Probá el resultado

Repetí la acción en el mismo perfil con una copia de tu partida. Indicá si funcionó, si sigue fallando o si todavía no estás seguro. Aplicar un cambio por sí solo no confirma que se haya resuelto el problema. Consultá las [guías paso a paso](help:doctor-guides) para investigar cierres, revisar el rendimiento o volver de Frozen.

## Con el juego (Studio Link)

- En el menú principal del juego, la tarjeta de PZ Mod Studio (arriba a la derecha) muestra lo primero que diría el Doctor: si las últimas partidas con esta lista salieron mal, si la última se cayó, qué errores se repiten. La escribe la app cada vez que revisa, así que la tarjeta dice lo último que sabía aunque la app esté cerrada.
- El Link anota en un diario qué partida cargaste y si volviste al menú (en vez de cerrar la ventana). Así cada partida dice "partida X · volvió al menú", también las que jugaste con la app cerrada.
- En el menú de pausa, **Marcar este momento** registra cuándo notaste el problema. Compará la hora con el registro del Centro de monitoreo.
- Si Diagnóstico propone probar la lista por mitades, repetí la misma acción en cada arranque. Conservá una copia de la partida.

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
