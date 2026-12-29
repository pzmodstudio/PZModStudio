---
id: test-your-mod
version: 2
aliases: probar, depurar, pruebas, revisar archivos, recarga en vivo, errores, consola, F7, F8, F9, F10, F11, Seam Editor, World Map Editor, Animation Viewer
---
# Probá tu mod

## Editores de depuración en la Build 42

Iniciá en modo Debug y entrá en una partida individual descartable. Los atajos dependen de la versión y de qué control tenga el foco. Cerrá el chat y los campos de texto.

- **F7** · Editor de vehículos. Revisá la posición de las ruedas y la geometría.
- **Ctrl + F7** · Visor de animaciones. Comprobá poses y transiciones.
- **Shift + F7** · Editor de anclajes. Revisá cómo queda un objeto en la mano o sobre el cuerpo.
- **F8** · Editor del mapa mundial. Inspeccioná elementos del mapa y sus coordenadas.
- **F9** · Editor de uniones. Revisá los encuentros entre baldosas.
- **F10** · Captura de pantalla por defecto. F11 alterna el depurador de Lua.

Evitá guardar cambios en archivos originales. Compará tu mod en un perfil limpio y revisá el registro en Studio.

## Preparar la prueba

Probá con una configuración chica, así una falla apunta a tu mod. La pantalla Desarrollador tiene las herramientas para eso. [Mostrame](show:dev.check)

## Los pasos

1. Apretá **Revisar todos los archivos**: lee cada archivo Lua y de script antes que el juego.
2. Apretá **Iniciar el juego solo con este mod**. Tu lista queda guardada aparte y vuelve cuando el juego se cierra.
3. Abrí el [Centro de monitoreo](help:monitor): cada error es una tarjeta con el mod del que vino.
4. Con el juego en marcha, la pestaña **Recarga en vivo** muestra los cambios de Lua sin reiniciar.

## Una partida tiene su propia lista

Una partida hecha antes carga con su propia lista de mods, así que un mod que prendés después no está en ella. Empezá una partida nueva, o agregá el mod a la partida: mirá [Los perfiles y la lista propia de una partida](help:save-mod-list).

## Ver también

- [Desarrollador](help:developer): cada herramienta de la pantalla.
- [Centro de monitoreo](help:monitor): el registro y sus tarjetas de error.
- [Compartí tu mod](help:share-your-mod): cuando esté listo.

## Para seguir

- [Verificar el ítem y la receta en Lua](help:field-check)
- [Dos jugadores, una acción](help:field-mp)
