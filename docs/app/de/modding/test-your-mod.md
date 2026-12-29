---
id: test-your-mod
version: 2
aliases: testen, debuggen, Tests, Dateien prüfen, Live-Reload, Fehler, Konsole, F7, F8, F9, F10, F11, Seam Editor, World Map Editor, Animation Viewer
---
# Deine Mod testen

## Debug-Editoren in Build 42

Starte im Debug-Modus einen entbehrlichen Einzelspielerspielstand. Tasten hängen von Version und Fokus ab. Schließe Chat und Eingabefelder.

- **F7** · Fahrzeugeditor. Prüfe Radposition und Geometrie.
- **Ctrl + F7** · Animationsansicht. Prüfe Posen und Übergänge.
- **Shift + F7** · Befestigungspunkte. Prüfe die Lage in der Hand oder am Körper.
- **F8** · Weltkarteneditor. Prüfe Objekte und Koordinaten.
- **F9** · Nahteditor. Prüfe die Übergänge zwischen Kacheln.
- **F10** · Standardmäßig Screenshot. F11 schaltet den Lua-Debugger um.

Überschreibe keine Originale. Vergleiche den Mod in einem leeren Profil und prüfe das Protokoll in Studio.

## Test vorbereiten

Teste in einem kleinen Aufbau, damit ein Fehler auf deine Mod zeigt. Der Bildschirm Entwickler hat die Werkzeuge dafür. [Zeig es mir](show:dev.check)

## Die Schritte

1. Drück **Alle Dateien prüfen**: Es liest jede Lua- und Skriptdatei vor dem Spiel.
2. Drück **Spiel nur mit dieser Mod starten**. Deine Liste wird beiseitegelegt und kommt zurück, wenn das Spiel schließt.
3. Öffne den [Monitor](help:monitor): Jeder Fehler ist eine Karte mit der Mod, von der er kam.
4. Während das Spiel läuft, zeigt der Reiter **Live-Reload** Lua-Änderungen ohne Neustart.

## Ein Spielstand hat seine eigene Liste

Ein früher erstellter Spielstand lädt mit seiner eigenen Mod-Liste, eine später eingeschaltete Mod ist also nicht darin. Beginne einen neuen Spielstand oder füge die Mod dem Spielstand hinzu: siehe [Profile und die eigene Liste eines Spielstands](help:save-mod-list).

## Siehe auch

- [Entwickler](help:developer): jedes Werkzeug des Bildschirms.
- [Monitor](help:monitor): das Log und seine Fehlerkarten.
- [Deine Mod teilen](help:share-your-mod): wenn sie fertig ist.

## Weiter

- [Gegenstand und Rezept mit Lua prüfen](help:field-check)
- [Zwei Spieler, eine Aktion](help:field-mp)
