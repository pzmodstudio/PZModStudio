---
id: first-lua
version: 2
aliases: lua, código, evento, primer lua, imprimir, hola, consola
---
# Tu primer Lua

El código de un mod es Lua, en archivos bajo `media/lua/`. El mod que crea [Hacer un mod](help:make-a-mod) ya trae un archivo Lua que imprime el nombre del mod cuando el juego lo carga. Esta lección cambia esa línea y la vuelve a encontrar en el registro. [Mostrame](show:dev.check)

## Los pasos

1. Abrí el archivo Lua con el que vino el mod nuevo, bajo sus carpetas `42/media/lua/`.
2. Cambiá el texto que imprime y guardá el archivo.
3. En [Desarrollador](help:developer), apretá **Revisar todos los archivos**.
4. Apretá **Iniciar el juego solo con este mod** y abrí el [Centro de monitoreo](help:monitor): tu línea está en el registro.

## Cuándo corre el código

Un archivo corre cuando el juego carga los mods. El código que tiene que esperar a que el jugador esté en el mundo va en una función suscripta a un evento como `OnGameStart`. A `Events.*.Add` suscribí una función con nombre, nunca una anónima.

## Ver también

- [Probá tu mod](help:test-your-mod): las herramientas que te da Desarrollador para probarlo.
- [Orden de carga](help:load-order): cuándo corren los archivos de cada mod.
- [Cambiar un ítem](help:change-an-item): la otra mitad de la mayoría de los mods, en scripts.

## OnGameStart

```lua
local function onFieldStart()
    print("[FieldLab] OnGameStart")
end
Events.OnGameStart.Add(onFieldStart)
```

## Para seguir

- [Verificar el ítem y la receta en Lua](help:field-check)
- [Menú contextual y persistencia](help:field-menu)
- [Acciones temporizadas y cancelación](help:field-actions)
