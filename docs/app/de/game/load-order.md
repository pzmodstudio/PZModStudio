---
id: load-order
version: 3
aliases: Ladereihenfolge, welche Mod gewinnt, Reihenfolge, sortieren, Konflikte, require, loadModAfter
---
# Ladereihenfolge

Bei gleichem Pfad zählt die letzte Kopie. Zwei Handler desselben Ereignisses können beide laufen. Prüfe bei doppelter Objekt-ID die geladene Definition. [Zeig es mir](show:spot.modlist.autosort)

## Die Liste und was sie benötigt

Das Spiel liest die aktive Liste von oben nach unten. Für jede Mod lädt es zuerst alles, was diese Mod in `require=` nennt, und erst dann die Mod selbst. Eine benötigte Mod weiter unten in der Liste oder eine installierte, aber ausgeschaltete wird direkt vor der ersten Mod geladen, die sie braucht. Eine Voraussetzung, die nach ihrer Mod steht, ist also kein Problem.

## Was das Spiel nicht anwendet

`loadModAfter=` und `loadModBefore=` werden nicht angewendet, wenn das Spiel eine Liste lädt: Sie sind Hinweise für den, der sie sortiert, etwa der Mod-Bildschirm des Spiels oder ein Werkzeug. Muss eine Mod nach einer anderen laufen, die sie nicht benötigt, muss die Liste selbst das sagen. Benötigte IDs werden genau so gelesen, wie sie geschrieben sind: `require=A, B` verlangt eine Mod namens " B" mit dem Leerzeichen, die es nicht gibt.

## Eine Mod, die nicht laden kann

Eine Mod, die das Spiel nicht laden kann, bleibt draußen, zusammen mit allen Mods, die sie benötigen. Ursachen sind eine Version außerhalb ihres `versionMin` und `versionMax`, kein Ordner für den installierten Build oder eine Voraussetzung, die fehlt oder selbst nicht laden kann.

## Wenn zwei Mods dieselbe Datei mitbringen

Bringen mehrere Mods eine Datei am selben Pfad mit, bleibt die Kopie der letzten Mod in der Reihenfolge. Sie läuft an der Stelle der ersten Quelle, die diesen Pfad hat; die Kopie einer Spieldatei, die eine Mod mitbringt, läuft also in der Runde des Spiels, vor allen Mods. Innerhalb einer Mod laufen die Dateien nach Pfad sortiert, und ein Name, der mit `Z_` beginnt, bewirkt zwischen Mods nichts.

## Wenn deine Mod eine andere patcht

Um nach Mod A zu laufen, benötige Mod A: Das ist die einzige Reihenfolge, die das Spiel durchsetzt. Für Code, der braucht, dass die Dateien aller Mods gelaufen sind, nimm ein Ereignis wie `OnGameBoot`, das nach allen Shared- und Client-Dateien aller Mods ausgelöst wird.

## Siehe auch

- [Mod-Liste](help:mod-list): zeigt diese Reihenfolge, verschiebt Mods und sortiert sie für dich.
- [Profile und die eigene Liste eines Spielstands](help:save-mod-list): welche Liste das Spiel für einen Spielstand liest.
- [Eine Mod machen](help:make-a-mod): wo `require=` geschrieben wird.
