---
id: health-game
version: 1
aliases: spielspeicher, xmx, startzeit, frames, fps, ruckler, festplatte, platz freigeben, ungenutzte mods, serverzustand
---
# Das Spiel und der Server

Der Teil **Spiel** der Diagnose ist, was die App über das Spiel selbst weiß, abgesehen von den Mods. Fünf Reiter: [Live](ui:health.tab.live), [Speicher](ui:health.tab.memory), [Start](ui:health.tab.boot), [Frames](ui:health.tab.frames) und [Festplatte](ui:health.tab.disk). Der Teil **Server** steht am Ende. [Zeig es mir](show:module.HEALTH)

## Live

Was das Spiel gerade nutzt: oben der freie Arbeitsspeicher des PCs (die Anzeige in der [oberen Leiste](ui:shell.topbar) führt zu diesem Reiter). Darunter eine Karte pro offenem Spiel: Speicher gegenüber seinem Java-Limit, CPU, auf welchem Bildschirm es ist (Menü, Verbinden, im Spiel), die letzte Zeile seines Logs, wie viele Fehler es hat, und Knöpfe, um seinen Ordner und sein Log zu öffnen. Bei geschlossenem Spiel zeigt sie, was vom letzten Mal bekannt ist: den letzten Start, das Speicherlimit, Sitzungen, denen der Speicher ausging, und die Male, als Windows der Speicher ausging.

## Speicher

Unter **Spiel** > **Speicher**: wie viel Arbeitsspeicher das Java des Spiels nutzen darf (`-Xmx` in `ProjectZomboid64.json`), vom Speicher des PCs, mit einem Vorschlag für deine aktiven Mods und einer Warnung, wenn einer neueren Sitzung der Speicher ausging. Wähle einen Wert (2 GB bis zur Hälfte des PC-Speichers) und **Übernehmen** bei geschlossenem Spiel; er gilt ab dem nächsten Start, und eine Kopie der Datei vor der Änderung kommt nach `PZModStudio_Backups`.

Jedes Profil hat seinen eigenen Wert: Ein Profil anzuschalten gibt dem Spiel seinen Speicher. Ein Profil ohne eigenen Wert nutzt den zuletzt gewählten. Setzt ein Update des Spiels seinen eigenen Wert zurück, stellt das Studio deinen beim nächsten Start des Spiels wieder her.

Ging Windows selbst in den letzten 14 Tagen bei offenem Spiel der Speicher aus, steht das hier auch, mit dem, was hilft (eine größere Auslagerungsdatei, andere große Programme schließen). Das ist nicht der Java-Speicher des Spiels, also behebt es ein höherer Wert oben nicht.

## Start

Unter **Spiel** > **Start**: wie lange das Spiel bis zum Hauptmenü gebraucht hat, Phase für Phase (Dateien der Mods, Skripte, Lua, Modelle und so weiter), aus dem Log, das jeder Start hinterlässt. Jeder Start steht neben deinem üblichen Start mit etwa gleich vielen Mods; eine gelbe Phase hat viel länger gedauert als sonst. Wähle einen früheren Start, um ihn zu sehen.

## Frames und Ruckler

Unter **Spiel** > **Frames**: Frame-Zeiten beim Spielen (FPS, Frames über 25, 50 und 100 ms), geladene Chunks und pro Mod die Handler, die einen Frame am längsten aufgehalten haben, mit Datei und Zeile. Derselbe Profiler wie unter **Mods** > **Zeit pro Mod** ([siehe Deine Mods prüfen](help:health-mods)) zählt sie, also drück dort zuerst **Messen** und spiel ein paar Minuten. **Neu lesen** liest die neuesten Zahlen.

## Platz freigeben

Oben in **Festplatte**, **Platz freigeben**: **Cache leeren** löscht, was das Studio aufbewahrt, um dasselbe nicht noch einmal zu lesen oder zu erfragen (die Prüfungen jeder Mod, was Steam gesagt hat, Kartenbilder, Übersetzungen); es baut das von selbst wieder auf und rührt nie Mods, Spielstände, Profile oder Notizen an. Nach einem Mehrspieler-Test schickt **Ordner von Spieler 2** den Ordner `Zomboid2` des zweiten Spiels (mit Kopien der Mods des Servers) in den Papierkorb; dort verlinkte Mods in Entwicklung werden nicht angerührt, und der nächste Test erstellt ihn neu. Nicht, solange der Test läuft.

## Was jede Mod belegt

Unter **Spiel** > **Festplatte**: wie viel Platz jede installierte Mod belegt, gezählt nach dem, was zusammengehört (ein Workshop-Artikel mit all seinen Mods, ein Ordner in `Zomboid/mods`). Das Messen dauert ein paar Sekunden.

- **Nichts nutzt sie** (gelb): Kein Profil hat sie, weder an noch aus; kein Spielstand nennt sie in seiner Liste; kein gespeicherter Server hat sie geladen; sie ist nicht in der aktiven Liste des Spiels.
- **Überall aus** (hellblau): Ein Profil behält sie, ausgeschaltet, und kein Spielstand oder Server nutzt sie.
- **Überrest**: ein Workshop-Ordner eines Artikels, den du nicht mehr abonniert hast; Steam lässt sie manchmal liegen.
- **Dein Upload**: eine Mod von dir in `Zomboid/Workshop`. Wird gezeigt, aber nie zum Entfernen angeboten.

Hak die an, die weg sollen. Ein Workshop-Artikel geht mit **N Artikel deabonnieren** (Steam muss laufen und löscht die Dateien selbst). Ein lokaler Ordner oder ein Überrest geht mit **N Ordner in den Papierkorb**: Er lässt sich aus dem Papierkorb wiederherstellen. Jedes fragt vorher, mit den Namen. Solange das Spiel offen ist, kommt nichts in den Papierkorb.

## Spiel- und Studio-Ordner

Darunter **Spiel- und Studio-Ordner**: wie viel Platz das Spiel, die Workshop-Mods, lokale Mods, Spielstände, Spielstand-Backups, gespeicherte Mod-Versionen, Backups der Mod-Liste, der Cache, halb installierte Downloads und die Logs belegen, mit einem Knopf, um jeden Ordner zu öffnen. Von dort wird nichts gelöscht.

## Server

Der Server, der auf diesem PC läuft (der, den du unter Server startest, oder der eines Mehrspieler-Tests), mit derselben Karte: Speicher gegenüber seinem Limit, CPU, ob er gestartet ist, die letzte Zeile seines Logs und wie viele Fehler er hat. Während eines Mehrspieler-Tests erscheinen auch seine Spieler. Läuft kein Server, führt ein Knopf zu **Server**, um einen zu starten.

Ein Server auf einem anderen PC, dem du beitrittst, lässt sich von hier nicht messen: nur der, der auf diesem PC läuft.

## Siehe auch

- [Diagnose](help:health): die Übersicht und der Build, den sie prüft.
- [Monitor-Center](help:monitor): das Log des Spiels, während es läuft.
- [Server](help:servers): starte den Server, den dieser Teil misst.
