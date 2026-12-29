---
id: doctor-guides
part: studio
version: 1
order: 34
aliases: Zur stabilen Version zurückkehren, Mehrspielerprofil teilen, Absturz nach einem Update, FPS-Einbrüche untersuchen, Mods sicher aufräumen, Doktor nach Änderungen aktualisieren, Diagnose verstehen
help:
related: health-doctor, frozen-workflow, monitor, servers, whats-new
---
# Geführte Prüfungen

## Zur stabilen Version zurückkehren

1. Behalte eingefrorene Version und Spielstände. Wähle die stabile Steam-Version in der Diagnose und vergleiche lokale Kopien mit dem Workshop.
2. Prüfe fehlende Voraussetzungen und veraltete Korrekturen. Sichere die Daten und aktualisiere nur die Arbeitskopie.
3. Lade eine Spielstandkopie in der stabilen Version. Prüfe Figur, Karte und Interaktionen vor dem endgültigen Wechsel.

## Mehrspielerprofil teilen

1. Vergleiche Client- und Serverversion, Mod-IDs, Reihenfolge und Karten. Ermittle lokale Patches.
2. Prüfe das Clientprofil und kläre Abhängigkeiten vor dem Export. Der Server wird dabei nicht getestet.
3. Exportiere das Profil mit Workshop-IDs und optionalem persönlichem Merge-Paket. Importiere in ein anderes Profil und teste den Beitritt eines Freundes. Veröffentliche das Paket nicht im Workshop.

## Absturz nach einem Update

1. Suche den ersten Fehler der letzten fehlerhaften Sitzung. Vergleiche die letzte funktionierende Version und geänderte Mods. Der Aufrufstapel allein belegt keine Ursache.
2. Prüfe Blockaden und alte lokale Kopien. Fehlt Java, prüfe vor Listenänderungen ZombieBuddy.
3. Ändere in einer Kopie jeweils nur eine Variable. Teste dieselbe Aktion zweimal. Bei Fehlern wiederherstellen und Protokolle vergleichen.

## FPS-Einbrüche untersuchen

1. Miss FPS und Lua-Zeit nach dem Laden auf einer festen Strecke. Notiere Szene, Zoom und aktive Mods.
2. Suche wiederkehrende Fehler, bevor du einen Mod verantwortlich machst. Vergleiche nur dieselbe Version.
3. Wiederhole die Strecke in einer Kopie mit einer umkehrbaren Änderung. Bestätige nur wiederholbare Gewinne. Stelle sonst die Einstellungen wieder her.

## Mods sicher aufräumen

1. Sichere Profil und Spielstände. Prüfe, welche Spielstände, Server und Mods die Kandidaten benötigen.
2. Deaktiviere einen Kandidaten in einem duplizierten Profil, ohne etwas zu löschen. Prüfe dort fehlende Abhängigkeiten.
3. Lade eine Spielstandkopie. Prüfe Karte und Gegenstände. Stelle nötige Mods wieder her, falls etwas fehlt.

## Doktor nach Änderungen aktualisieren

1. Prüfe die installierte Version unter Neuigkeiten. Aktualisiere den Doktor, falls angeboten, um Spiel-APIs zu vergleichen. Regeln und bekannte Probleme kommen mit jeder Studio-Version.
2. Prüfe diese Version vollständig. Alte Meldungen können nach Änderungen am Spiel oder an Mods überholt sein.
3. Vergleiche aktuelle Belege mit dem Bericht. Bestätige Version und geprüfte Mods. Ungetestete Aufrufe bleiben unsicher.

## Diagnose verstehen

1. Wähle betroffenes Profil und Version. Vergleiche die Modlisten von Spielstand und Profil.
2. Starte die vollständige Prüfung. Prüfe Blockaden vor optionalen Aktionen. Sichere die Daten vor Änderungen.
3. Wiederhole die Aktion in einer Kopie. Bestätige nur Beobachtetes. Lass bei Unsicherheit den Schritt offen und behalte das Protokoll.
