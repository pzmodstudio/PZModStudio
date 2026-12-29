---
id: profiles
version: 1
aliases: perfil, preset, conjunto de mods, pack de mods
---
# Perfiles

Un perfil es una lista de mods con nombre: qué mods le pertenecen, cuáles están prendidos y en qué orden cargan. Acá creás perfiles, cambiás entre ellos con un clic, los compartís y los borrás. La mayoría de las otras pantallas quedan bloqueadas hasta que haya un perfil activo.

## Qué ves

- Arriba, cuántos perfiles tenés guardados y el botón **Nuevo perfil**, que abre una ventana que te guía en tres pasos para crear uno.
- Una tarjeta por cada perfil guardado, el activo primero. El activo tiene un marco verde, la etiqueta **Activo** y el botón **Ver sus mods**, que abre la Lista de mods; los demás dicen **Inactivo** y tienen **Activar (1 clic)**.
- Cada tarjeta muestra su descripción, cuántos mods están prendidos (**mods activos**), el **Total** de mods de su orden y la build: **Build 41/42** si la fijaste a mano, o **Jugado en ...** con la build en la que se jugó por última vez desde el Studio.

## Crear un perfil

Tocá **Nuevo perfil**: se abre una ventana con tres pasos (**Nombre**, **Qué mods**, **Revisar**), cada uno con una explicación arriba. **Siguiente** y **Atrás** pasan de uno a otro; Esc o la X la cierran sin crear nada.

1. Escribí un **Nombre del perfil** (obligatorio) y, si querés, una **Descripción (opcional)**.
2. En **Qué mods**, elegí con qué arranca el perfil:
   - **Los que están activos ahora**: los mods prendidos en este momento.
   - **Todo lo instalado**: todos los mods que encontró el Studio.
   - **Elegirlos**: una lista con buscador y botones **Todos** / **Ninguno**; marcá los mods que quieras.
   - **Ninguno todavía**: un perfil vacío. El Studio te pide confirmar, porque cambiar a él apaga todos los mods. Mientras hay un perfil activo, un botón **Buscar mods en Explorar mods** te lleva ahí para suscribirte antes.
3. En **Revisar** ves el nombre y cuántos mods arrancan prendidos. Tocá **Crear y activar**.

El perfil nuevo se crea y se activa en el momento, y conserva el orden de carga que ya tiene tu lista. Si el Studio todavía no encontró ningún mod (carpeta del juego o de Zomboid sin fijar en Configuración), no lo deja crear, para que un perfil no apague todos tus mods por error.

## Cambiar de perfil

Tocá **Activar (1 clic)** en una tarjeta. El Studio entonces:

- escribe los mods de ese perfil en la lista que lee el juego (`Zomboid/mods/default.txt`);
- lo marca como activo y abre la Lista de mods con su orden;
- instala el mod PZ Mod Studio Link y lo deja prendido en todos los perfiles, para que la pantalla de Mods del juego muestre el perfil.

Si un mod del perfil necesita un agente Java en el archivo de inicio del juego (Zombie Buddy, por ejemplo), primero aparece una ventana con lo que sale o vuelve a ese archivo. Tocá **Activar ...** para seguir. Si el juego está abierto, esa parte espera a que se cierre. Antes se guarda una copia del archivo de inicio.

Mientras corre una búsqueda del mod culpable (Centro de monitoreo, **Encontrar el mod que lo causa**), no se puede activar otro perfil: detené la búsqueda primero. Se cambia de a un perfil por vez: mientras uno se activa, los botones **Activar (1 clic)** esperan con un indicador girando.

## Independiente · Partidas y ajustes compartidos

Cada perfil nuevo tiene sus propias partidas individuales, opciones, controles, ajustes de mods y límite de memoria. Los perfiles anteriores conservan los datos compartidos hasta que los migres.

- **Duplicar perfil**. El juego puede volver a mostrar la bienvenida inicial. Para empezar con una configuración existente, duplicá un perfil con sus mods, orden y ajustes. Elegí qué partidas copiar y activá el duplicado cuando quieras usarlo.
- **Copiar desde otro perfil**. Para copiar ajustes o partidas a un perfil independiente, activá primero otro perfil. En la tarjeta de destino elegí el origen. Studio respalda los ajustes antes de reemplazarlos y conserva por separado las partidas con nombres iguales.
- **Respaldar y migrar…** Elegí qué partidas compartidas pasar a este perfil. Las demás seguirán compartidas. Antes de mover las partidas elegidas, Studio respalda el perfil, los ajustes compartidos y todas las partidas individuales compartidas en `Zomboid/PZModStudio_Backups/ProfileSettings`.

Cerrá el juego y los servidores locales antes de cambiar de perfil. Al activarlo, Studio escribe la lista de mods en Zomboid/mods/default.txt y recupera las partidas y los ajustes del perfil. Los mods instalados y las partidas multijugador siguen compartidos.

Los **mods en sí son los mismos para todos los perfiles**: no se copian ni se mueven, y no hay que instalar nada de nuevo. Que un mod (o una parte de un mod) esté prendido en un perfil y apagado en otro funciona como siempre. Tampoco se separan las partidas de servidores (`Saves/Multiplayer`), los registros del juego, los servidores, ni los archivos de la app y del Link.

Al aislar un perfil la app copia las opciones y la configuración de los mods, salvo un archivo de más de 20 MB o una carpeta de más de 50 MB que no sea una opción del juego: eso se usa igual en todos los perfiles. `Zomboid/PZModStudio_ProfileSavesShared.json`

Al cambiar de perfil la app pone cada cosa en su lugar con un renombre, sin copiar nada. Solo lo hace con Project Zomboid cerrado: el juego, y también cualquier servidor de Project Zomboid en esta PC (el servidor del Studio de la pantalla Servidores, o uno abierto a mano). Si hay uno abierto, la app dice cuál y te pide que lo cierres primero. Lo de los otros perfiles espera en `Zomboid/PZModStudio_ProfileSaves`. Si la PC se apaga a mitad de un cambio, la app lo termina la próxima vez que abre.

Cada partida y cada ajuste que la app mueve, copia o guarda en los respaldos queda anotado en el registro del Studio (`Zomboid/PZModStudio_Logs/studio.log`, las líneas con `[Profiles]`), de dónde a dónde, así que si parece faltar una partida podés ver adónde fue.

**Usar partidas y ajustes compartidos…** Las partidas individuales pasan al conjunto compartido y se recuperan los ajustes comunes. Studio respalda los ajustes anteriores. Si eliminás un perfil independiente, sus mundos también pasan al conjunto compartido.

## Editar, compartir y borrar

- El botón del lápiz (**Renombrar este perfil**) abre **Editar perfil**: cambiá el nombre, la descripción y la **Build del juego**. Dejá la build en **La última jugada** o fijá **Build 41** / **Build 42**. Con una build fijada, el Studio pregunta antes de iniciar este perfil en otra build, aun antes de haberlo jugado. Tocá **Guardar cambios**.
- Exportá un .pzpack con los mods activos en orden y sus ID de Workshop. Podés incluir paquetes activos de Merger del perfil, un ajuste de Sandbox y correcciones locales. Compartilo en privado con amigos. Ellos pueden suscribirse a los mods que les falten. No subas paquetes de Merger al Workshop.
- El botón de la papelera borra el perfil después de confirmar. Si algunos de sus ítems del Workshop no los usa ningún otro perfil, la confirmación es una ventana que los lista (**Solo los usa este perfil**), marcados, con **Marcar todos** / **Desmarcar todos**. **Borrar y desuscribir** borra el perfil y te desuscribe de los ítems marcados (Steam tiene que estar abierto); **Borrar solo el perfil** los conserva. Los ítems que usa otro perfil, y los mods locales, nunca se tocan. Si el perfil usa paquetes de parche del Fusionador (`Z_PZModStudio_...`), una segunda pregunta ofrece borrarlos también; **Cancelar** los conserva. Los borrados van a la papelera del Studio con sus archivos hechos a mano, y **Diagnóstico > Disco > Las copias del Studio** los devuelve.

## Bueno saber

- Un perfil borrado no se pierde: su archivo se mueve a `Zomboid/PZModStudio_Backups/profiles`.
- Si borrás el perfil activo, no queda ningún perfil activo y la pantalla de Mods del juego deja de mostrar un perfil.
- Lo que cambiás en la Lista de mods (prender mods, reordenar) se guarda en el perfil activo al instante.
- Lo que aceptás en la pantalla de Mods del juego también vuelve al perfil activo.
- Un mod que prendés pasa a ser uno de los mods del perfil. Los mods que no están en ningún perfil se ofrecen en la Lista de mods con **Agregar al perfil**.
- Las partidas nunca pasan de una build mayor a otra (41 y 42); por eso un perfil recuerda su build.
