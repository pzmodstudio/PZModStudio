---
id: servers-test
version: 1
aliases: mehrspieler-test, zwei spieler, spieler 2, zomboid2, einen server testen, login-dateien
---
# Mehrspieler-Test auf diesem PC

Der Reiter **Mehrspieler-Test** startet den gewählten Server und öffnet ein damit verbundenes Spiel, mit Steam, wie ein echter Server. Er ist für alle da. [Zeig es mir](show:module.SERVERS)

## Zwei Spieler

**Zwei Spieler** ist eine Entwickleroption (der Schalter **Dev** unten in der Seitenleiste, in Vollständig). Spieler 2 braucht einen eigenen Zomboid-Ordner, `Zomboid2` neben deinem. Nichts wird angelegt, bevor du **Ordner von Spieler 2 anlegen** drückst: vorher sagt die Karte, wo er hinkommt, was hineinkommt (options.ini, der Studio Link, Kopien der Server-Mods; Mods in Entwicklung werden verknüpft, etwa 0 B), wie viel Platz er braucht, gemessen an diesen Mods, und den freien Platz auf dem Laufwerk. **Ordner von Spieler 2 entfernen** schickt ihn in den Papierkorb (nicht während der Test läuft).

## Wer Admin ist

Spieler 1 meldet sich als `admin` an, mit dem Admin-Passwort, das unter **Hosten & Starten** beim letzten Start dieses Servers mit einem eingegeben wurde; das Studio bewahrt es in der Windows-Anmeldeinformationsverwaltung auf und zeigt es nie (ein Assistent über MCP kann eine Datei angeben). Ohne es nutzt Spieler 1 ein Testkonto. Spieler 2 meldet sich als `jugador2` an, mit einem Passwort, das das Studio einmal erzeugt und dort aufbewahrt.

## Login-Dateien

Jedes Spiel bekommt sein Konto in `Lua/PZModStudio_MpLogin.txt` im eigenen Ordner; der Studio Link löscht sie nach dem Verbinden, und das Studio löscht sie, wenn ein Spiel schließt oder der Test endet.

## Wo die Dinge liegen

**Wo die Dinge liegen** listet die .ini des Servers, sein Log (`server-console.txt`) und bei zwei Spielern `Zomboid2` und seine Mods, jeweils mit Größe und einem Knopf zum Öffnen des Ordners.

## Siehe auch

- [Server hosten](help:servers-host): der Server, den dieser Test startet.
- [Server](help:servers): einem echten Server beitreten.
- [Entwickler](help:developer): die Mod testen, die du baust.
