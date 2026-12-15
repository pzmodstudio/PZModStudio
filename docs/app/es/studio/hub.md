---
id: hub
version: 1
aliases: inicio, pantalla de inicio, tarjetas, tablero
---
# El Hub

El Hub es donde abre el Studio: un tablero de tarjetas con tus mods, perfiles, carpetas, el espacio que ocupan y las novedades del juego, con o sin perfil. En la columna de módulos es **Inicio** (Alt+Inicio desde cualquier lado). Solo muestra y mide: nada de lo que hay ahí cambia tus mods hasta que tocás un botón.

## Qué ves

- Arriba, **Así está tu Zomboid hoy**: el perfil activo, cuántos mods tiene prendidos y cuántos hallazgos te necesitan (o "nada que te necesite").
- Debajo, [Primeros pasos](ui:hub.firstSteps) mientras falte algo.
- Después, [el tablero](ui:hub.screen): una tarjeta por tema.

En Simple, el Hub deja arriba **Jugar**, **Continuar** y el chequeo, como el Inicio de antes, con un tablero más chico abajo. Completo muestra el tablero entero. Con el interruptor **Dev** prendido (abajo de la barra lateral, en Completo) se suman el servidor MCP y las últimas líneas de la consola.

## Todavía sin perfil

Sin perfil, el Hub igual muestra lo que encontró en tu PC: los mods en el disco y su espacio, tus carpetas, Steam. Una tarjeta, **Falta un perfil para empezar**, arma uno: **Usar la lista del juego** (los mods que el juego tiene prendidos ahora), **Desde una colección del Workshop** (pegá el enlace de la colección; el perfil lleva los mods de ella que ya tenés, el resto se puede suscribir en Explorar) o **Desde cero**. Si ya tenés perfiles, **Elegir un perfil** abre Perfiles. Las tarjetas que necesitan un perfil quedan boca abajo hasta entonces.

## Primeros pasos

Una lista de lo que todavía le falta al Studio, cada punto leído del estado real y con su propio botón:

- la carpeta del juego y tu carpeta Zomboid;
- Steam abierto y con sesión iniciada (**Revisar de nuevo** vuelve a mirar);
- un perfil activo;
- un aspecto propio (opcional).

Va contando a medida que avanzás ("3 de 5"). Cuando está todo hecho se va sola; su X la oculta para siempre.

## Las tarjetas

- **Tu colección**: cuántos mods hay en tu PC y cuántos prendidos en este perfil, y lo que ocupan en disco, separado entre Workshop y `Zomboid/mods`. Una barra muestra lo que está **En uso**, **Solo guardados apagados**, **Sin uso** y **Versiones anteriores guardadas**; "se pueden liberar" lleva a Diagnóstico > Disco. **Medir de nuevo** vuelve a medir.
- **Tus carpetas**: las carpetas propias del Studio (copias de seguridad, caché, registros) y el espacio libre de cada disco.
- **Cuentas**: si Steam está abierto.
- **Tu semana con el Studio**: las partidas de los últimos 7 días, las que salieron mal, errores nuevos, lo que aprendió el Doctor, los arreglos aplicados y si funcionaron, los cierres de Java.
- **Perfiles**: cada uno con sus mods prendidos, su tamaño y cómo terminó su última partida en esta PC.
- **Favoritos**: los mods con estrella del perfil activo, prendidos o apagados.
- **Servidores**: tus servidores, prendidos o apagados.
- **El Doctor**: lo que aprendió últimamente, y **Preguntarle al Doctor**.
- **En vivo**: mientras el juego corre, su estado, su cuadro más lento y los errores de la sesión.
- **Notas**, **Calendario** y **Calculadora**: herramientas chicas para vos. Las notas quedan en esta PC.
- **Novedades del juego** y **Estable y pre-release**: más abajo.

## Mover y cambiar tarjetas

- Arrastrá una tarjeta por su título para moverla.
- **⋯** en una tarjeta cambia su aspecto: **Marco** (vidrio, panel simple, papel, carpeta, portapapeles, monitor viejo, radio, o **Como el tema**), **Transparencia** y **Tamaño** (chica, mediana, ancha, todo el ancho). **← Antes** y **Después →** la mueven un lugar; **Sacar esta tarjeta** la saca del tablero.
- **Agregar una tarjeta** pone una tarjeta en el tablero: una que sacaste, o una que arranca afuera (la Calculadora, por ejemplo). El clic derecho en el fondo, entre las tarjetas, ofrece lo mismo, después de **Aspecto…** (el fondo y los paneles del Hub).
- Simple, Completo y Completo con las opciones de desarrollador recuerdan cada uno su propio tablero.

## Novedades del juego

La tarjeta [Novedades del juego](ui:hub.news) muestra las noticias oficiales de Project Zomboid en Steam y las builds que salieron:

- **Estable** y **Pre-release**, con sus números de build cuando SteamCMD está en esta PC (sin él, las versiones salen solo de los títulos de las noticias, y lo dice), y **Tu juego**: al día, o Steam tiene una build más nueva.
- **Leé más en tu navegador** abre una noticia. **Actualizar** vuelve a preguntar; si no, a Steam se le pregunta como mucho cada 3 horas. Sin conexión, la tarjeta muestra las noticias que guardó, con su fecha.
- Cuando pasa algo (una pre-release nueva, una build que pasa a estable, tu juego que se actualiza), la tarjeta lo dice en una línea con cuántos de sus pasos están listos, y **Abrir en Novedades** lleva a los pasos guiados: mirá [Novedades](help:whats-new).

La tarjeta **Estable y pre-release** avisa cuando sale una pre-release y abre la ventana donde tenés las dos builds: mirá [Estable y pre-release](help:builds).

## Abrir en otro lado

Configuración > La app > [¿Qué se abre cuando arranca el Studio?](ui:settings.app.start) puede abrir una pantalla de un perfil en vez del Hub. Mirá [Configuración](help:settings).
