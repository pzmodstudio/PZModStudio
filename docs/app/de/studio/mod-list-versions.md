---
id: mod-list-versions
version: 1
aliases: frühere version, versionen, gespeicherte versionen, zurückgehen, update rückgängig, voreinstellungen, frühere listen, pzpack
---
# Frühere Versionen, frühere Listen und Voreinstellungen

Wenn ein Update eine Mod kaputt macht oder eine Änderung an der Liste schiefgeht, gibt es einen Weg zurück: eine aufbewahrte Kopie der Mod oder die Liste, wie sie war. [Zeig es mir](show:module.MOD_LIST)

## Warum das Studio Versionen behält

Steam behält keine alten Versionen einer Workshop-Mod: Ein Update ersetzt ihre Dateien, und die vorherige lässt sich nicht herunterladen. Deshalb behält das Studio von selbst eine Kopie der installierten Version jeder Workshop-Mod, die ein Profil nutzt, bevor Steam sie ersetzt. Macht ein Update etwas kaputt, ist die Version von vorher schon auf diesem PC.

## Eine gespeicherte Version nutzen

- **Versionen…** (Rechtsklick; auch in Einfach) listet die gespeicherten Versionen der Mod: wann jede gespeichert wurde, ihre modversion, wann ihr Autor sie veröffentlicht hat, und Tags: **jetzt installiert** (dieselben Dateien, die Steam hat), **in Nutzung**, **vom Studio gespeichert** oder **von dir gespeichert**.
- **Diese Version nutzen** legt sie als lokale Kopie in `Zomboid/mods`, die das Spiel statt der Workshop-Version liest (wenn es aus dem Studio gestartet wird). Der Workshop-Ordner wird nicht angerührt, also macht Steam es nicht rückgängig. Abgelehnt, solange das Spiel läuft.
- **Zurück zur Workshop-Version** (im selben Fenster, oder die Lösung in der Diagnose, wo die Mod **Gespeicherte Version in Gebrauch** zeigt) verschiebt die Kopie in die Backups; das Spiel liest wieder die Workshop-Version.
- Das Feld der Mod sagt, wenn eine frühere Version gespeichert oder eine in Gebrauch ist, mit einem Knopf **Versionen…**.
- **Diese Version behalten** (Vollständig) speichert die Mod, wie sie heute ist, von Hand: Das Größenlimit wirft sie nie heraus.

## Wo die Kopien liegen

Die Kopien liegen in `Zomboid/PZModStudio_Versions` oder in dem Ordner, der unter Einstellungen, App gewählt wurde (**Ordner wählen…**, zum Beispiel ein anderes Laufwerk). Jede Datei wird einmal gespeichert, also kostet eine Version nach einem Update nur das, was das Update geändert hat. Das Limit (anfangs 10 GB; auf dem Laufwerk bleiben immer 15 % seiner Größe frei) und der Schalter sind unter Einstellungen, App; über dem Limit fallen zuerst die ältesten früheren Versionen weg, dann Kopien von Mods, die nicht im aktiven Profil sind. Früher gemachte Kopien (`Zomboid/PZModStudio_Snapshots`) werden weiter aufgelistet.

## Frühere Listen und Voreinstellungen

- **Frühere Listen** ist Rückgängig für die Liste. Jedes Mal, wenn das Studio sie geschrieben hat, wurde die vorherige aufbewahrt. Wähle eine und drück **Diese zurückholen**; deine aktuelle Liste wird auch aufbewahrt.
- Der Knopf **Voreinstellungen** speichert die Liste als benannte Voreinstellung, lädt eine oder exportiert und importiert `.pzpack`-Dateien. Ein importiertes Paket listet die Mods, die dir fehlen, mit **Alle abonnieren**.

## Siehe auch

- [Mod-Liste](help:mod-list): die Liste selbst.
- [Aufbewahrte Versionen](help:kept-versions): die Einstellungen und das Größenlimit.
- [Gruppen, Notizen und das Rechtsklick-Menü](help:mod-list-organize): wo **Versionen…** im Menü steht.
