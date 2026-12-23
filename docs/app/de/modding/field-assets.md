---
id: field-assets
part: modding
version: 2
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, Fahrzeugmodelle, Animation und Ton
related: game-vehicles, monitor, field-release
---
# Fahrzeugmodelle, Animation und Ton

Project Zomboid 42.23.0 · Testwelt

Verwende eigene Dateien in einer Test-Mod. Verfolge ein Fahrzeug vom Skript zum Modell, zur Textur und zum Ton. Notiere Achsen und Maßstab.

## Ausprobieren

Prüfe zuerst das unbewegte Modell. Vergleiche Radmitten und Türdrehpunkte beidseitig. Teste dann eine Animation und einen Ton. Prüfe Pfad und Schreibweise.

## Kontrolle

Steige zweimal ein und aus. Prüfe bei doppeltem Ton Ereignisse, bei versetzter Tür den Drehpunkt. Starte neu und vergleiche die letzte funktionierende Version.

Öffne in 42.23 media/scripts/generated/vehicles/vehicle_car_normal.txt. Unterscheide das Skript Base.CarNormal vom Modell Vehicles_CarNormal. Teste eine eigene ID mit dem ursprünglichen Modell, bevor du die Geometrie änderst.

## Weiter

- [Fahrzeuge und Wartung](help:game-vehicles)
- [Monitor](help:monitor)
- [Eigene Mod aktualisieren](help:field-release)
