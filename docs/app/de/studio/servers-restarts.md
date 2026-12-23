---
id: servers-restarts
version: 1
aliases: neustart, geplanter neustart, spieler warnen, absturz, kicken, bannen, rcon, verbundene spieler, neustart nach update
---
# Neustarts und Spieler

PZ Mod Studio kann deinen Server neu starten und die Spieler vorher warnen, und es listet, wer verbunden ist, damit du kicken oder bannen kannst. [Zeig es mir](show:module.SERVERS)

## Neustarts

PZ Mod Studio kann den Server für dich neu starten und die Spieler vorher im Spiel warnen. Ein Neustart schickt die Warnungen über RCON (`servermsg`), dann `save`, dann `quit` (der Server speichert die Welt beim Beenden; er wird nur dann mit Gewalt geschlossen, wenn er nicht innerhalb von 90 Sekunden geht), und startet ihn auf dieselbe Weise neu, wie er gestartet wurde (gleicher Speicher, Steam oder NoSteam, Programm).

- **Geplante Neustarts**: zu Tageszeiten (Uhr dieses PCs) und/oder **Alle** 2 bis 24 Stunden ab dem Serverstart. Eine Zeit weniger als 30 Minuten nach dem Serverstart wird übersprungen.
- **Spieler vorher warnen**: 60, 30, 15, 10, 5 und 1 Minute, die, die du anhakst (anfangs 30, 15, 5 und 1). Die Nachrichten sind in der Sprache der App.
- **Neu starten, wenn eine Workshop-Mod dieses Servers aktualisiert wird**: Alle 15 Minuten fragt das Studio Steam (seine öffentliche Web-API), wann jeder Artikel aus `WorkshopItems=` des Servers zuletzt aktualisiert wurde. Ist einer nach dem Serverstart aktualisiert worden, gibt es einen Neustart mit denselben Warnungen, und der Server lädt das Update beim Start herunter.

## Nach einem Absturz

**Wieder starten, wenn er sich von selbst beendet** (anfangs an): nach einem Absturz, wenn er schon hochgefahren war (ein Server, der beim Starten scheitert, würde wieder scheitern, also wird er nicht neu gestartet). Höchstens 3-mal in 10 Minuten; danach bleibt er aus, und der Reiter sagt das in Rot. Ein Start von Hand zählt wieder ab null. Ein Stopp, den du angefordert hast (Stoppen, Neustart, ein Assistent, Discord), oder ein `quit` eines Admins im Spiel wird nie für einen Absturz gehalten.

## Was der Reiter zeigt

Oben im Reiter steht, was als Nächstes kommt: der nächste geplante Neustart oder der, der gerade herunterzählt, mit wann und warum. **Jetzt neu starten (Spieler warnen)** startet einen Countdown mit den Minuten, die du wählst (**keine Warnung (sofort)** startet sofort neu); **Abblasen** stoppt ihn und sagt es den Spielern. **Letzte Neustarts** listet, was passiert ist und warum: Geplant, Mod-Update, Angefordert, Nach einem Absturz, Aus gelassen: zu viele Abstürze, Von selbst gestoppt, Gestoppt, während die App geschlossen war.

**Nur solange die App offen ist.** Die Neustarts macht PZ Mod Studio. Der Server läuft weiter, wenn du die App schließt, aber dann startet ihn nichts neu, warnt niemanden und startet ihn nach einem Absturz nicht. Der Zeitplan wird gespeichert (`Zomboid/PZModStudio_ServerSchedule.json`) und geht weiter, wenn du die App wieder öffnest; ein Server, der bei geschlossener App gestoppt ist, wird vermerkt, nicht neu gestartet.

## Spieler

**Verbundene Spieler** listet, wer online ist, aus dem eigenen Log des Servers gelesen, mit Rolle, Steam-ID, wo er beigetreten ist und ob er gestorben ist (die Logs des Spiels enthalten weder Ping noch Gesundheit). Während der Server läuft, spricht das Studio über RCON mit ihm (`RCONPassword` und `RCONPort` seiner `.ini`; ein Server, den das Studio ohne Passwort startet, bekommt eins):

- **Kicken** in der Zeile eines Spielers trennt ihn; er kann wieder beitreten. Du kannst einen Grund angeben, den er sieht.
- **Bannen** sperrt ihn von diesem Server, mit optionalem Grund. Um einen Bann zurückzunehmen, nutze die Serverkonsole: `unbanuser "name"`.
- Das Feld oben schickt eine Nachricht an alle im Spiel (**An alle senden** oder Enter); sie erscheint auf ihrem Bildschirm.

Die Antwort des Servers erscheint unter dem Feld.

## Siehe auch

- [Server hosten](help:servers-host): den Server starten und stoppen, Arbeitsspeicher und das Serverprogramm.
- [Server](help:servers): einen Server finden und beitreten.
- [Discord und der Bot des Servers](help:servers-discord): `!restart` und die anderen Befehle aus Discord.
