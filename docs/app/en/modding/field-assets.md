---
id: field-assets
part: modding
version: 3
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, Vehicle models, animation and sound
related: game-vehicles, monitor, field-release
---
# Vehicle models, animation and sound

Project Zomboid 42.23.0 · Test world

Use original assets in a separate test mod. Trace one installed vehicle from the script to its model, texture and sound identifiers. Record axis orientation and scale.

Keep the editable Blender file outside the mod. Export a simple shape with a front marker and one original texture. Compare its scale and direction in the game. If the marker is reversed, check the export axes before moving the wheels. Change one setting per test and keep the last working export.

## Try it

Test a stationary model first. Compare wheel centers and door pivots from both sides. Then test a single animation and only then a sound. Check the exact resource path including case.

## What to check

Enter and exit twice. A repeated sound suggests duplicate event registration. A displaced door suggests checking the pivot. Restart after asset changes and compare with the last working revision.

In 42.23 follow media/scripts/generated/vehicles/vehicle_car_normal.txt. Distinguish the script name Base.CarNormal from the mesh reference Vehicles_CarNormal. Test a unique script ID with the original model before replacing any geometry.

## Continue

- [Vehicles and maintenance](help:game-vehicles)
- [Monitor Center](help:monitor)
- [Update a mod safely](help:field-release)
