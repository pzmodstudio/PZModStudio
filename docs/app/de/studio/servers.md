---
id: servers
version: 3
aliases: 
---
# Server

Der Bildschirm Server hat oben drei Reiter: **Öffentliche Server** und **Meine Server**, um einen Mehrspieler-Server zu finden und ihm beizutreten, und **Server hosten**, um deinen eigenen dedizierten Server auf diesem PC laufen zu lassen.

![Server im Reiter Öffentliche Server, mit der Schaltfläche Server suchen, den Filtern und der Liste](img:servers)
*Server: die drei Reiter und bei Öffentliche Server die Filter, die eingrenzen, was Steam auflistet.*

## Einem Server beitreten: einen finden

Drück unter **Öffentliche Server** auf **Server suchen**. Das Studio fragt Steam nach jedem Project-Zomboid-Server, so wie es der eigene Browser des Spiels tut, über den Steam-Client, der auf diesem PC läuft (kein Schlüssel nötig; Steam zeigt dich währenddessen als in Project Zomboid). Server erscheinen, sobald sie antworten; alle zusammen dauern etwa anderthalb Minuten. **Stopp** beendet die Suche, **Erneut suchen** fängt von vorn an.

Grenze die Liste mit dem Feld (**Name oder Karte**) und den Filtern ein: **Nur mein Build**, **Mit Spielern**, **Nicht voll**, **Ohne Passwort**, **Mit Mods und Vanilla** / **Mit Mods** / **Vanilla**, und sortiere nach **Meiste Spieler**, **Niedrigster Ping** oder **Name**. Rechtsklick auf einen Server öffnet ein Menü: **Details ansehen**, **Beitreten**, **Mit Stern markieren**, **Adresse kopieren**, ein Profil mit seinen Mods erstellen und, für einen Server unter **Meine Server**, **Server vergessen**.

**Meine Server** enthält die Server, die du markierst (**Mit Stern**), und die, denen du von hier aus beigetreten bist (**Von hier beigetreten**). Um einen privaten Server oder den eines Freundes hinzuzufügen, gib unter **Server per Adresse hinzufügen** seine Adresse ein (`ip:port`; Port 16261, wenn weggelassen), einen optionalen Namen und das Passwort, und drück **Hinzufügen**. Das Passwort wird im Anmeldeinformationsspeicher von Windows aufbewahrt, nie in einer Datei.

## Einem Server beitreten: beitreten

1. Klick auf einen Server. Das Feld rechts zeigt seinen Build, ob er offen oder nur per Whitelist ist, seinen letzten Wipe und seine Mods. Jede Mod ist eingefärbt: **Installiert und an**, **Installiert** oder **Das Spiel lädt sie herunter**.
2. Läuft der Server auf einem anderen Build als deinem, sagt das eine Warnung: Das Spiel lässt dich nicht hinein, bis beide übereinstimmen (Steam-Betazweig).
3. Gib das Serverpasswort ein, falls er eins hat, und hak **Server-Passwort merken** an, um es zu behalten. Ein gespeichertes erscheint als grüne Zeile (**Serverpasswort in Windows gespeichert**) statt des Feldes: Das Studio trägt es beim Beitreten ein. **Ändern** öffnet das Feld für ein neues und **Vergessen** löscht es. Dein Kontopasswort kommt ins Verbindungsfenster des Spiels.
4. Schließ das Spiel, wenn es offen ist, und drück **Beitreten**.

## Was beim Beitreten passiert

Studio Link trägt den Benutzernamen ein. Zum Speichern in den Spielfavoriten Passwort merken aktivieren und verbinden. Zum Vergessen deaktivieren und erneut verbinden. Studio verwaltet das Serverpasswort separat. Das Entfernen des Servers in Studio löscht den Favoriten nicht.

## Ein Profil für einen Server erstellen

Ein Server kündigt nur seine ersten paar Mods an (Steam kürzt die Liste). Nachdem du ihm einmal von hier aus beigetreten bist, kennt das Studio die volle Liste, und der Knopf wird zu **Profil mit diesen N Mods erstellen**. Vorher nutzt **Profil mit den N angekündigten Mods erstellen** die unvollständige Liste. Das Profil heißt "Server: (Name)" und behält die Reihenfolge des Servers. Mods, die gerade nicht installiert sind, werden genannt, bevor das Profil erstellt wird.

Um damit zu spielen, aktiviere es unter Profile, bevor du beitrittst. Jedes Mal, wenn du von hier aus beitrittst und das Spiel die Mods des Servers geladen hat, kommen sie in das Profil, das beim Beitreten aktiv war: an, in der Reihenfolge des Servers, mit denen, die das Spiel dich herunterladen ließ. Seine anderen Mods bleiben darin, ausgeschaltet, außer denen, die nur auf deiner Seite laufen (ZombieBuddy und seine reinen Client-Java-Mods, wie Viewpoint): Sie bleiben, wie du sie hattest. Das Feld des Servers sagt, welches Profil das ist.

## Gut zu wissen

- Beitreten startet das Spiel: Schließ es vorher.
- Um von diesem PC deinem eigenen Server beizutreten, nutze seine LAN-Adresse (zum Beispiel `192.168.0.10:16261`): Ein Steam-Client kann `127.0.0.1` oder der eigenen öffentlichen IP dieses PCs nicht beitreten. Ein mit **NoSteam (LAN)** gestarteter Server braucht ein mit `-nosteam` gestartetes Spiel (dort funktioniert `127.0.0.1`), und ein mit `-debug` gestartetes Spiel darf nur als Admin beitreten.

## Siehe auch

- [Server hosten](help:servers-host): der Reiter **Server hosten**, der Starter und die Servereinstellungen.
- [Neustarts und Spieler](help:servers-restarts): geplante Neustarts, Kicken und Bannen.
- [Mods & Abgleich](help:servers-mods-sync): die `.ini` des Servers mit deinen Mods in Einklang bringen.
- [Discord und der Bot des Servers](help:servers-discord): die Neuigkeiten und der Chat des Servers in einem Kanal.
- [Mehrspieler-Test auf diesem PC](help:servers-test): deine Mods an einem eigenen Server ausprobieren.
- [Profile und die eigene Liste eines Spielstands](help:save-mod-list): welche Liste das Spiel liest.
