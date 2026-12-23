---
id: mod-list-find
version: 1
aliases: buscar, buscador, filtro, filtros, orden, etiquetas, etiquetas de las filas, más filtros, llave
---
# Encontrar mods y leer las etiquetas

Cómo acotar una lista larga a los mods que querés, y qué te dicen las etiquetas chicas de cada fila. [Mostrame](show:module.MOD_LIST)

## El buscador y la fila de filtros

- El buscador busca en el nombre, el ID del mod, el ID del Workshop y tus notas.
- [Más filtros](ui:modlist.more) abre una segunda fila con los controles que se usan menos: las otras pestañas de filtro, los grupos, el origen, la etiqueta, **Mods del perfil** / **Todos los instalados**, las listas guardadas, las listas anteriores y actualizar. Recuerda si la dejaste abierta, y cuenta los filtros puestos adentro. Un filtro puesto ahí también se muestra como una etiqueta, con × para quitarlo, mientras la fila está cerrada.
- [Elegir qué controles mostrar](ui:modlist.controls) (el botón de la lista con tildes): los controles tildados quedan en la barra de herramientas, los demás van a **Más filtros**. No se quita nada; **Volver a lo predeterminado** los deja como venían.
- **quitar filtros** vuelve a mostrar todos los mods.

## Los filtros y el orden

- Los botones de filtro: **Todos**, **Activos**, **Desactivados**, **Favoritos**, **Actualizados**, **Problemas**, **Mapas**, **Librerías**, **No cargan**. Cada uno muestra su cantidad.
- **Orden: de carga**, **Orden: nombre**, **Orden: instalados más nuevos** u **Orden: instalados más viejos** (por cuándo se instaló cada mod: cuando se creó su carpeta; para uno del Workshop, la primera descarga, que las actualizaciones no cambian; cada fila muestra la fecha y los que no están instalados van al final).
- Arrastrar funciona también ordenado por nombre: el mod va al lugar del mod sobre el que lo soltás.

## Grupo, origen y etiqueta

- El menú de **Grupos** y uno de tus grupos, el origen (**Steam Workshop**, **Tus subidas al Workshop**, **Instalados a mano**, **Copias arregladas**...), una etiqueta (errores o avisos de la última sesión, carga lenta, pesado para el juego, un problema de Diagnóstico) y **Mods del perfil** / **Todos los instalados**.
- La pantalla de Mods del juego (mod Studio Link) tiene los mismos filtros en el mismo orden. Actualizados, Librerías, el grupo, el origen y la etiqueta necesitan PZ Mod Studio; sin la app, el juego lo dice donde irían.

## Etiquetas de las filas

Una fila muestra solo lo que pide algo, para que la lista se pueda leer:

- Los avisos de Diagnóstico que piden hacer algo o conviene arreglar (como **Necesita un mod apagado** o **Carga demasiado temprano**), con el botón de la llave al lado que aplica el arreglo. Clic en la etiqueta para ir al mod relacionado o a Diagnóstico.
- Los que son solo para saber se juntan en una etiqueta chica con una **i** y cuántos son; el panel de la derecha los muestra todos.

## Qué más puede mostrar una fila

- Errores o avisos que el juego registró del mod la última vez, una carga de más de 1 segundo, y su parte del tiempo del juego desde el 5 % (medida en Diagnóstico > Mods > Tiempo por mod).
- El origen solo cuando no es Steam (**Local**, **Copia compat.**...).
- Con **Todos los instalados**, un ícono de perfiles con un número: **✓** si está en el perfil activo (y **+N** si está en otros), o en cuántos perfiles está. Pasá el mouse para ver los nombres.

Los tiempos de carga más cortos, el origen Steam y todo lo demás están en el panel de la derecha.

## Ver también

- [Lista de mods](help:mod-list): la lista, el panel de la derecha y el orden de carga.
- [Grupos, notas y el menú del clic derecho](help:mod-list-organize): ordená la lista a tu manera.
- [Diagnóstico](help:health): de dónde vienen las etiquetas de aviso.
