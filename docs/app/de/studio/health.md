---
id: health
version: 3
aliases: 
---
# Diagnose

Die Diagnose bündelt, was die App über deine Mods, das Spiel und den Server weiß. Oben vier Knöpfe: [Übersicht](ui:health.part.overview), [Mods](ui:health.part.mods), [Spiel](ui:health.part.game) und [Server](ui:health.part.server). Sie öffnet immer mit der Übersicht; jeder Teil merkt sich den Reiter, den du zuletzt angesehen hast.

![Diagnose im Reiter Übersicht, mit dem nächsten Schritt und den nach Handlung sortierten Funden](img:health)
*Der Reiter Übersicht: oben der nächste Schritt, darunter die Funde, gruppiert danach, was damit zu tun ist.*

## Übersicht und der Doktor

- Oben sagt eine Zeile, ob etwas in deinen Mods das Spiel stoppt, gezählt wie Spielen es zählt, bevor es nachfragt. Darunter **Nächster Schritt**: eine Sache nach der anderen, mit ihrem Knopf, **Nicht jetzt** und **Warum?**. Der aktuelle Schritt eines Update-Zyklus läuft direkt dort; **Alle Schritte** weiter unten zeigt den Rest.
- Die Befunde sind danach gruppiert, was zu tun ist: **Jetzt tun**, **Deine Wahl** (eine Vorabversion gehört dazu), **Gut zu wissen** und **Schon erledigt**. In Einfach ist Deine Wahl eine Zahl mit **Die optionalen zeigen**; in Dev öffnen sich alle Gruppen und zeigen ihre Regel-IDs.
- **Hat es geklappt?** fragt nach jeder Lösung, nachdem du gespielt hast, und nach jedem Schritt des Doktors. Ein **Nein** zu einer Lösung für einen auf diesem PC gelernten oder im Index bekannten Fehler oder zum letzten Absturz-Schritt des Doktors lässt Nächster Schritt die Suche durch Halbieren anbieten, mit der ungefähren Zahl an Starts. Ein Befund, der noch da ist, sagt warum, wenn die App es weiß: Das Spiel war beim Beheben offen, oder der seitdem gespielte Spielstand lädt seine eigene Modliste.
- Was dieser PC gelernt hat, steht in einer Zeile, mit den letzten 3 Tagebucheinträgen und einem Knopf **Tagebuch** für den Rest. Solange das Spiel oder ein Server läuft, sagt je eine ruhige Zeile, wie es steht; ein Klick öffnet diesen Teil.
- Danach **der Doktor**: Er fragt, was los ist (**Das Spiel stürzt ab oder startet nicht**, **Eine Mod funktioniert nicht**, **Es ist langsam**, **Etwas anderes**), und führt dich Schritt für Schritt mit dem, was die App schon weiß: was die Mod-Prüfung gefunden hat, die Fehler des Monitors und die Male, als dem Spiel der Speicher ausging. Schickt dich ein Schritt woandershin, findest du beim Zurückkommen denselben Schritt. **Von vorn** geht zurück zur Frage.
- Der Knopf [Diagnose](ui:shell.diagnostics) ganz oben öffnet diese Seite von jedem Bildschirm aus. Ist ein Mod ausgewählt (Mod-Liste) oder offen (sein Fenster oder seine Workshop-Seite), heißt er „Mod-Diagnose“ und öffnet stattdessen die Diagnose dieses Mods in einem Fenster.

## Mod-Diagnose

Alles, was das Studio über eine Mod weiß und gelernt hat, in einem Fenster: ob sie in deinem Profil an ist und ihr Platz in der Ladereihenfolge, die Befunde der Diagnose zu ihr, was dieser PC aus deinen Spielen gelernt hat, der Index des Studios, Mehrspieler, die Prüfung der Lua-API, die Pre-Release und ihre gespeicherten Versionen. Jeder Teil verlinkt auf seinen vollständigen Ort (**Mod-Liste**, **Diagnose**, **Workshop-Seite**, **Pre-Release-Prüfung**).

- Öffne sie mit dem Knopf [Diagnose](ui:shell.diagnostics), während eine Mod ausgewählt oder offen ist (er heißt dann **Mod-Diagnose**), oder per Rechtsklick auf eine Mod in der Mod-Liste oder auf eine Workshop-Karte in Mods finden > **Diagnose**.
- Für eine Workshop-Mod, die du nicht hast, beantwortet sie **Kann er in (Profil) laufen?** Punkt für Punkt, jeder markiert als **Bekannt** (direkt aus den Daten gelesen), **Wahrscheinlich** (worauf die Daten hindeuten, kein Test) oder **Unbekannt** (keine Daten in die eine oder andere Richtung). Nie ein einfaches Ja.

## Welchen Build sie prüft

Neben dem Titel nennt die Diagnose den Build, den sie prüft. Mit der Stabilen und der Pre-Release auf diesem PC (siehe [Stabil und Pre-Release](help:play-builds)) steht dort **Geprüft für 42.xx** mit einem Schalter, um den Build zu wählen: standardmäßig den, den dein Zomboid-Ordner wirklich spielt. Ein Build, den dein Zomboid-Ordner nicht spielt, ist eine Vorschau: Für ihn werden keine reparierten Kopien angelegt oder entfernt, und eine Zeile sagt das. Solange Steam auf der Pre-Release ist, nennt eine weitere Zeile Dateien im Spielordner, die nicht Steam dort hingelegt hat.

## Gut zu wissen

- Lösungen unter **Mods** werden in der Mod-Liste des aktiven Profils gespeichert.
- Zusammengeführte Dateien und Shim-Patches wirken beim nächsten Spielstart.
- "Flutet die Konsole" wird aus der `console.txt` der letzten Sitzung gemessen, also aktualisiert es sich, nachdem du gespielt hast.
- Ein Klick auf ein Problem-Etikett in der Mod-Liste öffnet diesen Bildschirm bei dieser Zeile.

## Siehe auch

- [Deine Mods prüfen](help:health-mods): der Teil **Mods**: Reiter, Lösungsknöpfe, Sicherheit und Zeit pro Mod.
- [Was jedes Problem bedeutet](help:health-problems): die Codes der Zeilen.
- [Der Doktor und was dieser PC lernt](help:health-doctor): der Chat, das Gedächtnis und die Karte des Studio Link.
- [Das Spiel und der Server](help:health-game): Speicher, Start, Frames, Festplatte und der Server.
- [Monitor-Center](help:monitor): das Log des Spiels, während es läuft.
- [Reparierte Kopien](help:fixed-copies): was **Reparierte Kopie erstellen** macht.
