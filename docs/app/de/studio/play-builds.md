---
id: play-builds
version: 1
aliases: Stabile einfrieren, Branch wechseln, Pre-Release-Ordner, bereit für 42, Spiel-Build
---
# Build wechseln

Spiel den stabilen Build und die Pre-Release auf demselben PC, ohne dass einer den anderen kaputt macht. Das Studio behält eine eingefrorene Kopie des Builds, den du behalten willst, die Steam-Installation nimmt den anderen, und jeder Build hat seinen eigenen Datenordner. Was die beiden Builds sind, steht unter [Stabil und Pre-Release](help:builds).

Öffne es über [das Menü von Spielen](ui:shell.play) (der Pfeil daneben) > **Stabil und Pre-Release…** oder über die Karte **Stabil und Pre-Release** im Hub. Wenn eine neue Pre-Release erscheint, führt dich [Neuigkeiten](help:whats-new) der Reihe nach durch dieselben Schritte.

## Was du siehst

Oben, was Steam gerade installiert hat (die Stabile, oder einen Branch und seine Version). Dann, in dieser Reihenfolge:

- **Meine Stabile einfrieren**: eine Kopie des heutigen Builds.
- **Steam auf (Branch) umstellen**: die Schritte, um in Steam den Branch zu wechseln.
- **Der eigene Datenordner der Pre-Release**.
- **Bereit für 42.xx?**: deine Mods, eine nach der anderen.

## Meine Stabile einfrieren

Eine Kopie des Builds, den Steam jetzt hat, vom Studio aufbewahrt. Die Steam-Installation wird nur gelesen, nie geändert.

1. Drück **Meine Stabile einfrieren (Version)…**.
2. Das Studio zeigt, **Wo** sie hinkommt (**Anderen Ort wählen** wählt einen anderen), die gemessene Größe und den freien Platz auf diesem Laufwerk, bevor irgendetwas kopiert wird.
3. Wähle, wie: **Alles kopieren** (die Kopie steht für sich) oder **Unveränderte Dateien mit der Steam-Installation teilen** (Hardlinks: Die Kopie selbst belegt viel weniger; nur auf demselben Laufwerk wie das Spiel; Dateien, die das Spiel oder Mods bearbeiten, sind immer echte Kopien).
4. **Kopie anlegen**. Jede Datei wird nach dem Kopieren geprüft. **Abbrechen** hält an und entfernt die halbfertige Kopie.

## Eine eingefrorene Kopie pflegen

Eine eingefrorene Kopie zeigt ihre Größe und ihr Alter: Wenn Steams Branch weitergeht, sagt sie das. **Aktualisieren** friert die neuere ein, **Kopie prüfen** vergleicht sie damit, wie sie eingefroren wurde, **Entfernen** löscht sie endgültig (es fragt vorher; die Steam-Installation und deine Spielstände werden nicht angerührt).

## Den Branch in Steam wechseln

Das Studio kann Steams Branch nicht für dich wechseln: Das machst du in Steam, und das Fenster zeigt die Schritte.

1. **Steam öffnen**.
2. In der Bibliothek Rechtsklick auf Project Zomboid > **Eigenschaften** > **Betas** („Spielversionen und Betas“).
3. Wähle den Branch, den das Fenster nennt (oder **Keine**, um zur Stabilen zurückzugehen).

Das Studio beobachtet Steams Eintrag und zeigt den Download, während er läuft, bis es **Fertig** sagt. Friere zuerst deine Stabile ein: Der Wechsel lässt Steam den anderen Build darüber herunterladen.

## Der eigene Datenordner der Pre-Release

Die Pre-Release läuft immer mit einem eigenen Ordner für Spielstände, Optionen, Logs und ihre Mod-Liste (`Zomboid_prerelease`). Ein Spielstand aus 42.23 lässt sich in 42.22 nicht öffnen, und ein Spielstand aus 42.22, der in 42.23 geöffnet wird, wird endgültig umgewandelt, also teilen sich die beiden nie einen.

- Er wird nur angelegt, wenn du darum bittest: **Ordner anlegen** (später **Auf den neuesten Stand bringen**). Vorher sagt das Fenster, wo er hinkommt, wie viel er belegt und wie viel Platz frei ist.
- Seine Mod-Liste ist die deines aktiven Profils, ohne die Mods, die die Pre-Release nicht laden würde. Deine Mods in Entwicklung werden verlinkt; andere lokale Mods werden kopiert. Reparierte Kopien, die für die Stabile gemacht wurden, bleiben weg: Die Pre-Release liest die Workshop-Originale.
- Workshop-Mods werden wie immer aus Steams Ordner gelesen. In deinem Zomboid-Ordner ändert sich nichts.

## Spielen wählt den Build

[Das Menü von Spielen](ui:shell.play) hat einen Teil **Spiel-Build**: **Stabil (Steam)**, **Pre-Release (Steam)** oder **Stabil (eingefroren)**, und jeder sagt, welchen Datenordner er nutzt. Die Pre-Release startet nur im Hauptmenü: Deine Spielstände und Server gehören zum stabilen Build. Ist der Build, der lief, nicht der gewählte (Steam hat seine eigene Installation gestartet), sagt das Studio das nach dem Start.

## Bereit für 42.xx?

Jede Mod deines aktiven Profils, mit den eigenen Regeln des Spiels für die Pre-Release gelesen (ihre Versionsordner und `versionMin` / `versionMax`). **Prüfen** sortiert sie in:

- **Bringen einen Ordner dafür mit**: Ihr Autor hat schon einen gemacht.
- **Gesperrt**: Die Pre-Release lädt sie nicht.
- **Fallen wegen eines gesperrten Mods weg**: Sie benötigt einen, der gesperrt ist.
- **Kein eigener Ordner: laden wie jetzt**: dieselben Dateien; ihr Code kann trotzdem etwas aufrufen, das der neue Build geändert hat.
- **Unbekannt**.

Das Menü von Spielen bietet dieselbe Prüfung unter der Liste der Builds.

## Die Diagnose folgt dem Build, den du spielst

Die [Diagnose](ui:shell.diagnostics) prüft deine Mods für den Build, den dein Zomboid-Ordner wirklich spielt, und sagt, welcher es ist („Geprüft für 42.22.2 (eingefroren)“). Mit zwei Builds auf dem PC wählt ein Schalter oben, welchen sie prüft. Ein Build, den dein Zomboid-Ordner nicht spielt, ist nur eine Vorschau: Für ihn werden keine reparierten Kopien angelegt oder entfernt. Der Monitor hat einen eigenen Reiter **Pre-Release**, während die Pre-Release läuft, und was das Studio aus deinen Spielen lernt, wird für jeden Build getrennt aufbewahrt.

## Was du von Hand machst

- Den Branch in Steam wechseln (siehe oben).
- Das Spiel schließen, bevor du einfrierst, wechselst oder einen anderen Build spielst.
- Den Build im Menü von Spielen wählen.
- Mit dem Schalter **Dev** an bietet das Fenster die Pre-Release auch über SteamCMD an, in einem eigenen Ordner, während Steam auf der Stabilen bleibt. SteamCMD öffnet sich in einem eigenen Fenster, und dort gibst du dein Steam-Konto, dein Passwort und den Steam-Guard-Code ein; das Studio sieht sie nie.

## Risiken, die du kennen solltest

- Ein stabiler Spielstand, der in der Pre-Release geöffnet wird, wird umgewandelt und öffnet sich in der Stabilen nicht mehr. Halte die Pre-Release in ihrem eigenen Datenordner (das Studio macht das immer).
- Ohne eingefrorene Kopie ersetzt ein Branch-Wechsel die Stabile in Steams Installation.
- Dateien, die nicht Steam in den Spielordner gelegt hat (ZombieBuddy, lose Spielklassen, die manche Mods installieren), bleiben dort, wenn Steam auf die Pre-Release wechselt, und funktionieren darauf vielleicht nicht. Das Studio nennt sie in einer Zeile; eine eingefrorene Stabile behält ihre eigenen Kopien.
- Eine Mod, die in der Pre-Release lädt, kann im Spiel trotzdem scheitern: „Bereit“ liest die Ordner und Grenzen, nicht den Code.

## Siehe auch

- [Stabil und Pre-Release](help:builds): was die beiden Builds sind und wie das Spiel Spielstände und Mods behandelt.
- [Neuigkeiten](help:whats-new): dieselben Schritte, der Reihe nach, wenn ein Update kommt.
- [Aufbewahrte Versionen](help:kept-versions): ältere Versionen von Workshop-Mods.
- Wo es im Studio ist: [Zeig es mir](show:spot.shell.play)
- [Java-Berechtigungen · ZombieBuddy](help:java-permissions)
- [Frozen-Sitzungen und Rückkehr auf die Stabile](help:frozen-workflow)
