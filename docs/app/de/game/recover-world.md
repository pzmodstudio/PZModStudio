---
id: recover-world
part: game
version: 3
order: 12
aliases: partida perdida, save missing, apop, db, pre-release, recovery, restore, recuperar partida, Spielstand nach Update wiederfinden
related: play-builds, save-mod-list, backups, saves
---
# Spielstand nach Update wiederfinden

Project Zomboid 42.23.0 · Testwelt

Schließe das Spiel. Bewahre das Original auf und prüfe eine Kopie. Notiere Version, Zweig und Datenordner getrennt vom Spielverzeichnis.

Erscheint die falsche Karte, verlasse die Welt ohne Erkundung. Prüfe map_ver.bin in der Spielstandkopie und vergleiche die registrierten Kartenordner mit den aktiven Mods. Bearbeite die Binärdatei nicht und entferne keine Karte, um eine Warnung auszublenden.

## Ausprobieren

Wähle den Ordner mit Saves. Beispiel Saves/Sandbox/Welt/mods.txt. Erscheinen apop oder db als Spielstände, gehe zur Wurzel zurück. Kopiere die ganze Welt unter ihren Modus in ein Testverzeichnis.

## Kontrolle

Vergleiche Liste, Profil und Versionen. Öffne nur die Kopie. Prüfe Figur, Inventar und Karte. Nutze für ältere Versionen die unkonvertierte Sicherung.

Fehlt Fortsetzen, öffne Laden und wähle den Spielstand nach Namen. Ein wiederhergestellter Spielstand kann dort erscheinen, auch wenn er in diesem Ordner nicht zuletzt gespielt wurde. Bei leerer Liste prüfe die Verzeichnistiefe und map_ver.bin.

## Weiter

- [Build wechseln](help:play-builds)
- [Profile und die eigene Liste eines Spielstands](help:save-mod-list)
- [Sicherungen](help:backups)
- [Spielstände](help:saves)
