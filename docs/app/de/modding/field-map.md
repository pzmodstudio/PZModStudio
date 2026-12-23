---
id: field-map
part: modding
version: 2
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, Testkarte erstellen
related: maps, developer, field-release
---
# Testkarte erstellen

Project Zomboid 42.23.0 · Testwelt

Öffne Karten im Entwicklerbereich. Notiere Build, Editoren, Kachelordner und Zellgröße. Trenne Quellen und Export.

## Ausprobieren

Erstelle einen Raum in BuildingEd, prüfe Türen und Wände in TileZed und platziere ihn in WorldEd. Exportiere nach common/media/maps/FieldLabTown. Prüfe map.info, spawnpoints.lua und Lots.

## Kontrolle

Prüfe Überschneidungen. Durchquere die Tür in einer neuen Welt und lade neu. Prüfe bei Lücken zuerst die Kacheln.

Prüfe für Zelle 42,40 die Dateien 42_40.lotheader, world_42_40.lotpack und chunkdata_42_40.bin. In B42 liegt der lokale Punkt 15,28 bei 10767,10268 (42 × 256 + 15, 40 × 256 + 28). Prüfe vor dem erneuten Export den Kartenordner im Spielstand.

Ein erkanntes map.info beweist noch nicht, dass die Zelle geladen wurde. Prüfe Kartenliste und ersten Logfehler. Bei duplicate RoomDef.metaID prüfe überlappende Exporte und doppelte Räume, bevor du Startpunkte änderst.

Im Test mit 42.23.0 waren die Daten im Versionsordner lesbar, doch beim Fortsetzen fehlte die Karte. Eine einzelne Kopie in common/media/maps/FieldLabTown bestand die Prüfung. Starte neu und prüfe die Kartenliste. Bestätige die Warnung nie beim einzigen Spielstand.

## Weiter

- [Karten](help:maps)
- [Entwickler](help:developer)
- [Eigene Mod aktualisieren](help:field-release)
