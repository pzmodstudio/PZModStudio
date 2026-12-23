---
id: field-mp
part: modding
version: 2
order: 14
aliases: multiplayer, client, server, sincronización, multijugador, dedicated, replication, Zwei Spieler, eine Aktion
related: servers-test, servers-host, field-menu
---
# Zwei Spieler, eine Aktion

Project Zomboid 42.23.0 · Testwelt

Die Menüübung ist für Einzelspieler. Im Netzwerk fragt der Client an. Der Server prüft Besitz, Entfernung und Zustand vor der Änderung.

## Ausprobieren

Verwende einen privaten Testserver mit gleichen Versionen und Dateien. Starte unter Server mit Dev den Test für zwei Spieler. A fertigt aus einem Blatt ein Etikett und gibt es B.

## Kontrolle

Verbinde beide erneut. Insgesamt nur ein Etikett, auch bei erneuter Anfrage. Vergleiche beide Clients und server-console.txt. Statische Prüfung allein belegt keine Synchronisierung.

Beide beginnen ohne Etikett. Stelle mit A an einer Arbeitsfläche ein Etikett her und biete es B an. Beide müssen das Angebot festsetzen und anschließend annehmen. Speichere und verbinde dieselben Konten erneut. Erwartet werden A = 0, B = 1. Die Einzelspielermarkierung ist online deaktiviert.

## Weiter

- [Mehrspieler-Test auf diesem PC](help:servers-test)
- [Server hosten](help:servers-host)
- [Kontextmenü und Speicherung](help:field-menu)
