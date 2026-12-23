---
id: steam
version: 1
aliases: steam, zugriff verweigert, sperre, 403, 429, limit, warten
---
# Wie das Studio mit Steam spricht

Die Steam-Seite kann eine ganze Verbindung eine Weile sperren, wenn sie in kurzer Zeit zu viele Seitenabrufe bekommt. Sie antwortet „Access Denied“, und auch die Workshop-Seiten in deinem Browser schlagen fehl. Steams Datendienst (die Web API) ist nicht betroffen.

## Was das Studio tut, damit das nie passiert

- Eine Workshop-Seite nach der anderen, mindestens 0,7 Sekunden Abstand und höchstens 20 Seiten pro Minute.
- Antworten bleiben auf der Festplatte, dieselbe Seite wird also nicht zweimal abgefragt.
- Sagt Steam, dass es langsamer gehen soll, wartet das Studio so lange, wie Steam es verlangt.
- Sperrt Steam, fragt das Studio 1 Minute lang nicht mehr an, dann 2, 4 und so weiter bis zu 30 Minuten.
- App und MCP-Server teilen sich einen Takt, zusammen überschreiten sie ihn also nie.

## Was du siehst, wenn es wartet

Eine Meldung, dass das Studio seine Steam-Anfragen drosselt, dass Steam Anfragen begrenzt oder dass Steam diesem PC nicht antwortet, mit der Wartezeit. Du musst nichts tun: warte. Die Teile, die die Web API nutzen, laufen währenddessen weiter.

## Für KI-Werkzeuge und Skripte

Lies nie viele Workshop-Seiten parallel. Bevorzuge die Web API, und wenn ein Aufruf sagt, du sollst warten, warte.
