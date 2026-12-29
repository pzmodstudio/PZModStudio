---
id: servers-host
version: 1
aliases: hosten, dedizierter server, server starten, serverprogramm, steamcmd, ini, servereinstellungen, sandbox-optionen, admin-passwort, zombiebuddy
---
# Server hosten

Unter **Server hosten** lässt du deinen eigenen dedizierten Server auf diesem PC laufen. Eine Leiste oben sagt, ob dein Server an ist, mit **Sehen, wie er läuft** (öffnet Diagnose > Server: Arbeitsspeicher, CPU, ob er gestartet ist und was sein Log sagt), **Einladung teilen** und dem Knopf, der die Serverdateien neu einliest. [Zeig es mir](show:module.SERVERS)

## Die Serverliste

Links listet **Serverkonfigurationen (.ini)** die Serverkonfigurationen in `Zomboid/Server`, mit der Anzahl ihrer Mods und Workshop-Artikel und **Läuft** für die, die gerade an ist. Gib einen Namen ein und drück **Erstellen**, um eine neue zu machen, oder **⚡ Standardkonfiguration erstellen (servertest.ini)**, wenn es keine gibt. Der Papierkorb löscht eine Konfiguration von der Festplatte (du wirst vorher gefragt). Wähle eine, um ihre Reiter zu sehen. Das Banner oben zeigt **ONLINE** oder **OFFLINE**, **Einladung teilen** (kopiert einen Einladungstext mit Name, Port, maximalen Spielern, Passwort und Anzahl der Mods; du trägst deine öffentliche IP ein und leitest den Port weiter) und einen Knopf, um die Serverdateien neu zu laden.

## Hosten & Starten

- **Arbeitsspeicher (-Xmx)**: 4, 8, 12 oder 16 GB für den Server.
- **Admin-Passwort**: legt das Passwort des Kontos `admin` fest, wenn der Server startet. Das Studio speichert es in der Windows-Anmeldeinformationsverwaltung (nie in einer Datei), damit ein mit dem Studio verbundener Assistent diesen Server neu starten kann, ohne es zu bekommen.
- **Anmeldung & Netzwerk**: **Steam an** oder **NoSteam (LAN)**.
- **Dedizierten Server starten (Name)** startet ihn in seinem eigenen Konsolenfenster. Während er läuft, stoppt **Dedizierten Server stoppen** den Server, den das Studio gestartet hat (nie andere Java-Programme), und **Neu starten** stoppt und startet ihn sofort neu (um die Spieler vorher zu warnen, nimm den Reiter **Neustarts**).

## Das Serverprogramm

Ein Server läuft aus den eigenen Dateien des Spiels, außer du wählst etwas anderes. Das Feld **Serverprogramm** bietet stattdessen den offiziellen **Project Zomboid Dedicated Server** an: ein eigenes Programm, das Steam kostenlos anbietet (App 380870), das auf einem anderen Zweig als dein Spiel sein kann und getrennt davon aktualisiert wird.

## Das Serverprogramm installieren

1. Wähle einen **Ordner des dedizierten Servers**: einen leeren oder neuen Ordner auf einer Festplatte mit Platz (nicht der Ordner des Spiels, nicht `Zomboid`). Ein dedizierter Server, der schon auf diesem PC ist (aus Steams Bibliothek > Tools oder von einem früheren SteamCMD), wird gefunden und angeboten.
2. Wähle den **Zweig**: **Stabil (public)** oder **Instabil (Beta)**. Er muss zum Spiel derer passen, die beitreten; das Feld sagt, auf welchem Zweig dein Spiel ist, und startet auf diesem. Einen Zweig, den Steam hinter einem Passwort hält, kann man nicht installieren: Das Feld sagt das.
3. Drück **Installieren**. Das Studio nutzt SteamCMD, das Kommandozeilen-Steam von Valve. Ist es nicht auf diesem PC, fragt es zuerst, lädt es dann von Valves eigener Adresse herunter (etwa 3 MB), prüft, dass Valve es signiert hat, und lässt es sich selbst aktualisieren. Dann lädt SteamCMD den Server von Steam herunter (mehrere GB): Das Feld zeigt jeden Schritt mit Prozent und Gigabyte (etwa 7 GB für 42.22) und am Ende die Größe des Ordners. **Stopp** bricht ab; erneutes Drücken auf Installieren macht dort weiter, wo es war.
4. Ist er installiert, wähle **Der dedizierte Server**. Ab dann starten Server aus diesem Ordner, mit demselben Zomboid-Ordner (deine Serverkonfigurationen, Spielstände und `Zomboid/mods`). **Die Spieldateien** geht zurück zum üblichen Weg. Ändere das bei gestopptem Server.

## Aktualisieren

**Aktualisieren** führt SteamCMD erneut für diesen Ordner und Zweig aus (und wechselt den Zweig, wenn du ihn geändert hast). Bei einer vollständigen Installation holt es nur, was sich geändert hat, und ist in Sekunden fertig ("Already up to date", wenn sich nichts geändert hat); nach einer abgebrochenen Installation oder einer gestoppten Dateiprüfung prüft es jede Datei, was viele Minuten dauert. Das Feld sagt auch, als welche Version des Spiels der Server startet und ob es die deines Spiels ist: Ein Spiel tritt nur einem Server seiner eigenen Version bei.

## Java-Mods (ZombieBuddy)

Java-Mods mit ZombieBuddy brauchen auch ZombieBuddys `zbNative.dll` und `ZombieBuddy.jar` in diesem Ordner: Kopiere sie aus dem Ordner des Spiels (das macht die Schaltfläche **ZombieBuddys Dateien zum dedizierten Server kopieren** unter **Mods & Abgleich**) (ZombieBuddy legt sie dort ab, wenn das Spiel damit startet). Bis sie da sind, startet der Server ohne seinen Agenten, und **Mods & Abgleich** sagt das.

Mods für Build 42 mit Java-Code brauchen ZombieBuddy, und ZombieBuddy braucht seinen Agenten in der Befehlszeile des Servers. Hat das `Mods=` des Servers ZombieBuddy (auch als `\ZombieBuddy` geschrieben), startet das Studio ihn mit `-agentlib:zbNative=policy=deny-new`, und ein Hinweis auf diesem Reiter sagt das. *deny-new* bedeutet, dass der Server nur die Jars lädt, die dieser PC im Fenster von ZombieBuddy schon erlaubt hat (sie stehen in `.zombie_buddy/mod_approvals.json` in deinem Benutzerordner), und den Rest ohne Nachfrage ablehnt: Ein Server hat kein Fenster, und die Frage würde ihn für immer anhalten. **Mods & Abgleich** sagt, welche Jars noch nicht erlaubt sind.

## Schnell-.ini

Bearbeite die wichtigsten Einstellungen und drück **Einstellungen in .ini speichern**: **Öffentlicher Servername**, **Server-Passwort (Beitritt)** (leer für einen offenen Server), **Admin-Passwort (-adminpassword)**, **Max. Spieler**, **Standard-Port**, **Öffentliche Beschreibung**, **PVP-Kampf** und **Pausieren, wenn leer**.

## Alle Optionen

Jede Server- und Sandbox-Option, so wie das Spiel sie zeigt: nach Seite, mit ihrer Hilfe, ihrem Standardwert und den Sandbox-Optionen deiner Mods. **Server** und **Sandbox** wechseln die Liste, die Suche findet eine Option nach Name oder Hilfe, und **Nur die nicht auf Standard** zeigt, was du geändert hast. Der Pfeil einer Option setzt sie auf ihren Standardwert zurück. **Speichern** schreibt nur, was du geändert hast, beide Dateien vorher gesichert (nach `PZModStudio_Backups/server_settings`), und lehnt ab, solange dieser Server läuft. Der Studio Link merkt sich die Liste der Optionen, wenn du das Spiel zum ersten Mal bis ins Hauptmenü öffnest (und wieder, wenn sich der Build, die Sprache oder deine Mods ändern).

## Gut zu wissen

- Zum Starten eines Servers muss der Spielordner in den **App-Einstellungen** gesetzt sein.
- Mit dem Studio verbundene Assistenten (MCP) können dasselbe: `server_start`, `server_status`, `server_stop`, `server_join`, `server_schedule`, `server_restart` und `dedicated_server`.

## Siehe auch

- [Server](help:servers): einen Server finden, beitreten und ein Profil dafür erstellen.
- [Neustarts und Spieler](help:servers-restarts): geplante Neustarts, Kicken und Bannen.
- [Mods & Abgleich](help:servers-mods-sync): schreib deine Mod-Liste in die `.ini` des Servers.
- [Discord und der Bot des Servers](help:servers-discord): poste die Neuigkeiten des Servers in einen Kanal.
- [Java-Berechtigungen · ZombieBuddy](help:java-permissions)
