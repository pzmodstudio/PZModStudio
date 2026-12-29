---
id: field-assets
part: modding
version: 3
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, Modelos de vehículos, animación y sonido
related: game-vehicles, monitor, field-release
---
# Modelos de vehículos, animación y sonido

Project Zomboid 42.23.0 · Mundo de prueba

Usá recursos propios en otro mod de prueba. Seguí un vehículo instalado desde su script hasta los identificadores de modelo, textura y sonido. Anotá ejes y escala.

Guardá el archivo editable de Blender fuera del mod. Exportá una forma simple con una marca al frente y una textura propia. Compará la escala y la orientación en el juego. Si la marca está al revés, revisá los ejes de exportación antes de mover las ruedas. Cambiá un ajuste por prueba y conservá la última exportación que funcionó.

## Probalo

Probá primero el modelo detenido. Compará centros de ruedas y pivotes de puertas de ambos lados. Después probá una animación y finalmente un sonido. Comprobá ruta y mayúsculas.

## Qué comprobar

Entrá y salí dos veces. Si el sonido se duplica revisá suscripciones a eventos. Si la puerta se desplaza revisá el pivote. Reiniciá tras cambiar recursos y compará con la última revisión funcional.

En 42.23 seguí media/scripts/generated/vehicles/vehicle_car_normal.txt. Distinguí el nombre del script Base.CarNormal de la referencia al modelo Vehicles_CarNormal. Probá un ID propio con el modelo original antes de cambiar la geometría.

## Para seguir

- [Vehículos y mantenimiento](help:game-vehicles)
- [Centro de monitoreo](help:monitor)
- [Actualizar un mod propio](help:field-release)
