---
id: patch-another-mod
version: 2
aliases: Patch, eine andere Mod reparieren, zusammenführen, eine Datei ersetzen, Paket
---
# Eine andere Mod patchen

Wenn eine Mod einen Fehler hat oder zwei Mods dieselbe Datei ändern, kannst du das beheben, ohne das Original zu bearbeiten. Der Mod-Merger baut eine kleine eigene Mod, die zuletzt lädt, sodass das Spiel deine Version dieser Dateien liest. [Zeig es mir](show:module.MERGER)

## Die Schritte

1. Schalte beide Mods in der Mod-Liste ein.
2. Öffne den [Mod-Merger](help:merger) und wähle die Datei, um die sich die Mods streiten, oder die Datei mit dem Fehler.
3. Entscheide, was das Spiel für diese Datei liest, und erstelle das Paket.
4. Lass das Paket nach den Mods laden, die es patcht.

## Wenn du im Code patchst

Um nach dem Lua einer anderen Mod zu laufen, benötige diese Mod in der `mod.info`: Das ist die einzige Reihenfolge, die das Spiel durchsetzt, und ein Dateiname, der mit `Z_` beginnt, bewirkt zwischen Mods nichts.

## Siehe auch

- [Mod-Merger](help:merger): Pakete, eine Datei nach der anderen, und wie man sie teilt.
- [Ladereihenfolge](help:load-order): wer gewinnt, wenn zwei Mods dieselbe Datei mitbringen.
- [Diagnose](help:health): findet die Mods, die dieselben Dateien ändern.

## Weiter

- [Migration und Werkzeuge](help:field-port)
- [Eigene Mod aktualisieren](help:field-release)
