---
id: field-map
part: modding
version: 3
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, Testkarte erstellen
related: maps, developer, field-release
---
# Testkarte erstellen

Project Zomboid 42.23.0 · Testwelt

Öffne Karten im Entwicklerbereich. Notiere Build, Editoren, Kachelordner und Zellgröße. Trenne Quellen und Export.

## Von den Editoren ins Spiel

Wähle unter Entwickler → Karten den Ordner jedes Programms. Prüfe bei mehreren Versionen beide Pfade vor dem Start. Studio startet die Editoren. Öffne BuildingEd in TileZed. Verwende passende Werkzeuge und Kacheln. Eine Zelle misst in B41 300 × 300 Felder und in B42 256 × 256. Eine bestehende Welt lässt sich durch Skalieren nicht konvertieren.

Trenne Buildings, TmxWorld und Output. Wähle in beiden Editoren denselben Kachelordner. Speichere einen Raum mit Außentür als .tbx. Erstelle in WorldEd eine Welt mit einer Zelle, wandle Gelände- und Vegetationsbilder mit BMP to TMX um und öffne die .tmx in TileZed. Nutze die Farbpalette des Editors. Platziere das Gebäude, speichere und führe Generate Lots mit dem Ziel Output aus. Kopiere nur die exportierten Kartendateien in die Testmod.

Bei roten Flächen oder fehlenden Texturen prüfe Pfad und Version der Kacheln. Fehlt das Gebäude nach dem Export, prüfe die Koordinaten und erzeuge die Zelle erneut. Veröffentliche nur eigene oder freigegebene Inhalte.

Fehlt laut Protokoll objects.lua, prüfe den Export der Kartenzonen. Unsere Testwelt ließ sich ohne diese Datei öffnen. Prüfe die Zonen gesondert, bevor du den Export abschließt.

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
