---
id: java-permissions
part: studio
version: 1
aliases: ZombieBuddy, Viewpoint, JAR, Java, Shift, Frozen, deny-new, Studio Guardian
related: play-builds, servers-host, health-problems
---
# Java-Berechtigungen · ZombieBuddy

## Studio Guardian

Über die Mod-Karte lässt sich installierter Code ohne Ausführung prüfen. Studio prüft erkannte neue Abos nach dem Download und zeigt Berichte in der Diagnose. Es vergleicht die letzten zwei vollständig geprüften Versionen auf diesem PC. Eine Domain im Code belegt keine Verbindung. Im Zweifel die Mod deaktiviert lassen.

Öffne Studio Guardian in der Diagnose des aktiven Profils. Prüfe Dateifingerabdrücke und Abhängigkeiten. Speichere eine Referenz für den normalen Start der Steam-Version über Studio. Eine Änderung ist kein Beweis für Schadsoftware. Entferne die Referenz, um den Vergleich zu beenden. Frozen, Vorabversionen und Server brauchen eigene Prüfungen.

Vergleiche Java- und native Dateien mit Freunden. Prüfe IDs, relative Dateinamen und Hashwerte vor dem Teilen. Eine Übereinstimmung garantiert weder Sicherheit noch identische Profile. Falls angeboten, erstelle ein inaktives Testprofil ohne die genannten Mods, davon abhängige Mods und Merge-Pakete. Nutze eine neue Welt. Installation und Launcher bleiben gemeinsam.

## Vor dem Spielen

Öffne das Spielen-Menü und wähle **Java-Berechtigungen**. Prüfe Profil und Version. Die Pre-Release liest die Liste aus ihrem eigenen Ordner. Ein lokaler Server verwendet seine eigene, möglicherweise abweichende Modliste.

## Die Liste verstehen

**Andere Datei** bedeutet, dass eine frühere Freigabe für dieselbe ID diesen Inhalt nicht abdeckt. **Keine Entscheidung** bedeutet, dass für diese Datei keine Freigabe gefunden wurde. **Abgelehnt** ist eine gespeicherte Entscheidung. Bei Lesefehlern prüfe Installation und Kompatibilität. Klappe die Abhängigkeiten auf, um betroffene Erweiterungen zu sehen.

## Nach dem Versionswechsel

Eine eingefrorene Kopie bewahrt die Spielversion. Der Workshop kann Mods weiterhin aktualisieren. Ein Zweigwechsel, das Wiederherstellen eines Mods oder der Wechsel zwischen lokaler Kopie und Workshop kann die gewählte JAR ändern. Die Rückkehr zur Stabilen stellt nicht unbedingt dieselben Dateien wieder her. Bei gleicher ID und gleichem Inhalt kann die Freigabe weiter gelten.

## Prüfen und testen

1. Schließe das Spiel. Starte den Client mit den gewählten Mods und halte beim Laden die Umschalttaste gedrückt. Prüfe in ZombieBuddy Autor und Herkunft jeder Datei. Erlaube sie nur bei Vertrauen. Speichere deine Entscheidung zur Wiederverwendung. Studio ändert diese Datei nie.
2. Schließe den Client, prüfe erneut und starte dann den Server. Jeder prüft die Berechtigungen am eigenen PC. Ein importiertes Profil oder Merger-Paket erteilt keine Freigaben. Suche bei Fehlern im Monitor nach `[ZB]` und der Mod-ID. Inkompatible Versionen oder ungültige Signaturen können auch freigegebene Dateien blockieren.
