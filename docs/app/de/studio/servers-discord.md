---
id: servers-discord
version: 1
aliases: discord, webhook, bot, mit dem spiel chatten, befehle aus discord, statusnachricht, !restart, !status
---
# Discord und der Bot des Servers

Discord kann die Neuigkeiten des Servers, den Chat des Spiels und ein paar Befehle tragen. Jeder Teil ist optional und aus, bis du ihn einrichtest. [Zeig es mir](show:module.SERVERS)

## Der Webhook

Ein Discord-Webhook lässt den Server in einen Kanal posten: wenn er hochgefahren, gestoppt, abgestürzt oder nach einem Neustart zurück ist, wer beitritt und geht, und wenn seine Workshop-Mods aktualisiert wurden und er einen Neustart braucht. Niemand wird angepingt. In Discord gepostet wird nur, solange PZ Mod Studio offen ist und den Server hostet.

1. Öffne in Discord die Einstellungen des Kanals, Integrationen, Webhooks, Neuer Webhook, und kopiere seine URL.
2. Füge sie unter **Webhook-Adresse** ein und drück **Speichern**. Sie wird in der Windows-Anmeldeinformationsverwaltung gespeichert und nie wieder angezeigt.
3. Drück **Test senden** und schau in den Kanal.
4. Hak **Neuigkeiten dieses Servers in den Kanal posten** an und wähle die Ereignisse: **Läuft, gestoppt und abgestürzt**, **Spieler kommen und gehen**, **Neustarts**, **Workshop-Mods, die auf einen Neustart warten**.

**Vergessen** entfernt die Adresse von diesem PC. Jeder Server hat seinen eigenen Webhook.

## Mit dem Spiel chatten: der eigene Bot des Servers

Der dedizierte Server von Project Zomboid hat einen eigenen Discord-Bot. Das Studio richtet ihn in der `.ini` des Servers ein; er lebt im Server, also funktioniert er immer, wenn der Server läuft, auch bei geschlossenem Studio.

1. Im Discord Developer Portal: **New Application**, dann **Bot**: **Reset Token** und kopieren, und **Message Content Intent** einschalten.
2. Füge unter **Mit dem Spiel chatten** das **Bot-Token** ein, schreib den **Chat-Kanal** (sein Name, wie er in Discord ist, ohne `#`) und, wenn du willst, den **Log-Kanal**, hak **Bot einschalten** an und drück **In der .ini speichern**.
3. Drück **Bot auf deinen Discord einladen**, wähle deinen Discord-Server und starte den Spielserver (neu).

## Was der Bot tut

Der allgemeine Chat im Spiel geht dann in diesen Kanal, und was dort geschrieben wird, kommt ins Spiel. Das Spiel liest das Token aus der `.ini`, also steht es dort: Wer diese Datei hat, kann den Bot benutzen. Hat die `.ini` einen Befehlskanal, warnt dich der Bildschirm: Was immer dort jemand schreibt, läuft als Admin-Konsolenbefehl; **Leeren**, außer dieser Kanal gehört nur dir.

Eine **Statusnachricht, die sich selbst bearbeitet** (standardmäßig an), hält eine Nachricht im Kanal, die sagt, ob der Server läuft, seit wann und wer drin ist, statt jedes Mal eine neue zu posten.

## Befehle aus Discord

Aus, bis du sie einschaltest, und sie funktionieren nur, solange das Studio offen ist. Mit dem oben eingerichteten Bot schreibst du einen **Befehlskanal** und die **Rolle, die sie nutzen darf** (Namen, wie sie in Discord sind), und hakst **Befehle einschalten** an. Das Studio liest diesen Kanal alle 5 Sekunden und antwortet dort; Mitgliedern ohne die Rolle wird gesagt, dass sie es nicht dürfen.

- `!status` und `!players`: ob der Server läuft und wer drin ist.
- `!restart [minutes]` (1 bis 60, 5 wenn nicht angegeben): derselbe angekündigte Neustart wie im Tab **Neustarts**: Die Spieler bekommen im Spiel die dort eingestellten Warnungen (die in die Zeit passen), der Kanal erfährt es auch, und es steht im Neustart-Verlauf; dann speichert der Server, stoppt und startet neu. `!restart cancel` sagt jeden laufenden Countdown ab, auch einen geplanten.
- `!save` speichert die Welt; `!msg <text>` sagt allen im Spiel etwas.
- `!help` listet sie auf. Sie funktionieren auch auf Spanisch (`!estado`, `!jugadores`, `!reiniciar`, `!guardar`, `!mensaje`).

Sie sprechen über RCON mit dem Server: Ein Server, den das Spiel erstellt hat, hat kein RCON-Passwort, also gibt ihm das Studio beim nächsten Start ein zufälliges (die `.ini` wird vorher gesichert); damit kann **Stoppen** auch vor dem Beenden speichern. Sie führen nie einen von Hand getippten Konsolenbefehl aus. Nimm einen Kanal, den nur Admins sehen: Der Chat-Kanal geht auch ins Spiel.

## Siehe auch

- [Neustarts und Spieler](help:servers-restarts): der Neustart, den diese Befehle aufrufen.
- [Server hosten](help:servers-host): den Server starten und seine `.ini` bearbeiten.
- [Server](help:servers): der Bildschirm Server.
