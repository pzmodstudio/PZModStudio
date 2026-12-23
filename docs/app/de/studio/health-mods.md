---
id: health-mods
version: 1
aliases: mod-prüfung, probleme beheben, lösungsknöpfe, prüfliste, konflikte-reiter, sicherheits-reiter, zeit pro mod, profiler
---
# Deine Mods prüfen

Der Teil **Mods** der Diagnose prüft deine aktiven Mods so, wie das Spiel sie liest, und listet jedes gefundene Problem mit einem Knopf zum Beheben. Sie schaut darauf, was dein Build des Spiels laden kann, fehlende oder ausgeschaltete Voraussetzungen, die Ladereihenfolge, inkompatible Mods, Dateien, die zwei Mods beide ändern, und Mods, die beim letzten Spielen die Konsole vollgeschrieben haben. [Zeig es mir](show:module.HEALTH)

## Oben

- Dein **Spiel-Build** und wie viele Mods aktiv sind.
- **Studio-Hinweise** (zum Beispiel **Studio-Hinweise: 22 Mods**): die Laderegeln, inkompatiblen Paare und bekannten Probleme, die die App mitbringt. Hast du Warnungen mit **Passiert nicht mehr** markiert, sagt ein Knopf daneben wie viele und zeigt sie alle wieder.
- [Erneut prüfen](ui:health.recheck) führt die Prüfung noch einmal aus. Sie läuft auch von selbst, wenn sich deine Liste ändert.

Ist nichts falsch, siehst du **Keine Probleme in deinen N aktiven Mods gefunden.**

## Die fünf Reiter

Die ersten drei sagen, wie viele Zeilen nach etwas verlangen:

- [Was jetzt zu tun ist](ui:health.tab.problems): was das Spiel kaputt macht oder machen wird (fehlende oder ausgeschaltete Voraussetzungen, Ladereihenfolge, Mods, die dein Build nicht laden kann, inkompatible Paare). [N Problem(e) automatisch beheben](ui:health.fixAll) ist hier. Darunter eingeklappt: was das Studio schon behoben hat und was nur gut zu wissen ist.
- [Konflikte](ui:health.tab.conflicts): zwei Mods, die dieselbe Datei, denselben Gegenstand, dasselbe Rezept oder denselben Text liefern; das Spiel nutzt einen, und welchen, entscheidest du. **N Dateien automatisch zusammenführen** ist hier.
- [Sicherheit](ui:health.tab.security): was eine Mod über das Modden hinaus tun könnte (unten).
- [Prüfliste](ui:health.tab.audit): deine Liste Mod für Mod, jede unter einem Urteil: **Kaputt**, **Wählen**, **Unnötig**, **Prüfen** oder **Behalten**. Klick auf eine Mod, um zu sehen warum, und **Los**, um zur Warnung zu gehen.
- [Zeit pro Mod](ui:health.tab.modtime): welche Mods das Spiel beim Spielen bremsen (unten).

## Eine Zeile

Jede Zeile zeigt die Mod, was falsch ist, einen kurzen Code (wie `missing_dependency`; [was jeder Code bedeutet](help:health-problems)) und rechts ihre Lösungsknöpfe. **Für einen Assistenten kopieren** kopiert die Zeile mit einer Frage, zum Einfügen in einen beliebigen Chat-Assistenten; aus dem Studio wird nichts gesendet. Ein Problem-Etikett in der Mod-Liste öffnet den Reiter, der es enthält.

## Was mit jeder Zeile zu tun ist

Jede Zeile sagt eins von vier Dingen, genau wie in der Mod-Liste:

- **Du musst handeln**: Das Spiel geht kaputt oder lädt die Mod nicht, bis du etwas tust. Fang hier an.
- **Lohnt sich**: Es funktioniert, aber es lohnt sich, es zu beheben (falsche Reihenfolge, ein noch nicht heruntergeladenes Update, eine Mod, die die Konsole vollschreibt). Der Knopf sagt, was er ändert.
- **Gut zu wissen**: nichts zu tun, nur damit du es weißt (zwei Mods definieren dasselbe, Mods, die seit deinem letzten Spiel aktualisiert wurden).
- **Vom Studio schon behoben**: Lass es in Ruhe, so funktioniert es (eine reparierte Kopie, eine Datei in deinem Paket). Jedes lässt sich bei Bedarf rückgängig machen.

Jeder Abschnitt lässt sich mit einem Klick auf seinen Titel einklappen.

## Die Lösungsknöpfe

- **X aktivieren** oder **X deaktivieren**: schaltet eine Mod an oder aus. Ausschalten fragt vorher; die Mod bleibt installiert.
- **X vor Y verschieben**: ändert die Ladereihenfolge. In einer Zeile, bei der du entscheidest (zwei Mods definieren dasselbe), heißt er **Stattdessen Version von Y nutzen**.
- **X aus der Liste entfernen**: nimmt einen Eintrag aus der Liste.
- **Im Workshop nach "X" suchen** und **Workshop-Seite öffnen**: öffnen den Steam Workshop in deinem Browser.
- **Reparierte Kopie erstellen**: erstellt in `Zomboid/mods` eine angepasste Kopie einer Workshop-Mod für deinen Build. Das Ergebnis zeigt, was geändert wurde und was noch kaputtgehen kann. Starte das Spiel aus dem Studio, damit es die Kopie nutzt. **Zurück zum Original** entfernt die Kopie.
- **Deine Version speichern**: speichert die Mod, wie sie heute ist, bevor ein Workshop-Update ankommt. Du kannst sie in der Mod-Liste zurückholen (Rechtsklick, Gespeicherte Versionen).
- **Automatisch zusammenführen** und **Im Merger öffnen**: regeln einen Datei- oder Definitionskonflikt in deinem Patch-Paket, das zuletzt lädt.
- **Aus dem Paket nehmen**: nimmt nach Rückfrage eine Datei aus deinem Patch-Paket; das Spiel liest beim nächsten Start wieder die eigene Datei der Mod.
- **X-Patch des Shims einschalten**: schaltet einen Patch des Build-42-Shims ein, den ein bekanntes Problem braucht.

Eine grüne Zeile bestätigt jede Änderung, mit **In deiner Mod-Liste gespeichert.**

## Viele auf einmal beheben

- **N Problem(e) automatisch beheben** schaltet fehlende Voraussetzungen an und verschiebt Mods nach vorn, wo nötig. Es schaltet nie etwas aus und überspringt die Zeilen, bei denen du entscheidest. Es fragt vorher, und die Mod-Liste kann es rückgängig machen.
- **N Dateien automatisch zusammenführen** führt jede kollidierende Datei ohne überlappende Änderungen in dein Patch-Paket zusammen. Dateien, in denen beide Mods dieselben Zeilen ändern, werden aufgelistet, damit du im Merger entscheidest.

## Sicherheit

Der Reiter **Sicherheit** listet, was eine Mod über das Modden hinaus tun könnte, aus ihren Dateien gelesen: Programmdateien oder Skripte, die sie mitbringt, Java, das Programme starten oder ins Internet gehen kann, und Lua, das aufruft, was die eigenen Skripte des Spiels nie aufrufen. Nichts davon ist ein Urteil: Viele Mods tun diese Dinge aus guten Gründen. Die meisten Zeilen sind Info; eine Warnung markiert ein Muster, für das keine Mod einen guten Grund hat. Die Zeile einer Workshop-Mod hat **Workshop-Seite öffnen**.

## Zeit pro Mod

Unter **Mods** > **Zeit pro Mod**: welche Mods das Spiel beim Spielen bremsen. **Messen** setzt eine kleine Studio-Mod (PZ Mod Studio Profiler) an die erste Stelle deiner Mod-Liste und des zuletzt gespielten Spielstands; starte das Spiel (neu, wenn es offen war) und spiel ein paar Minuten wie immer. Jeder Event-Handler jeder Mod wird vom Spiel gestoppt und pro Mod addiert: der Anteil an der echten Zeit, Millisekunden pro Sekunde und ihr längster einzelner Aufruf (ein langer ist ein Hänger, den du siehst). Öffne eine Zeile für die Handler, die am meisten kosten, mit Datei und Zeile. **Messen beenden** nimmt den Profiler wieder aus der Liste und dem Spielstand; die letzten Zahlen bleiben.

Die Fenster, Leisten und zeitgesteuerten Aktionen einer Mod zählen auch (als Class:render, Class:update); jede Funktion zählt nur ihre eigene Zeit. Der Profiler fügt jedem Handler etwas eigene Zeit hinzu, also stopp ihn, wenn du fertig bist.

## Siehe auch

- [Diagnose](help:health): die Übersicht, der Doktor und der Build, den sie prüft.
- [Was jedes Problem bedeutet](help:health-problems): die Codes der Zeilen.
- [Mod-Liste](help:mod-list): dieselben Zeilen als Etiketten und was mit jeder zu tun ist.
- [Merger](help:merger): einen Dateikonflikt in deinem Patch-Paket regeln.
