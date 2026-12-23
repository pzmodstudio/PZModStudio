---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, Zeitaktionen und Abbruch
related: field-recipe, field-mp, first-lua
---
# Zeitaktionen und Abbruch

Project Zomboid 42.23.0 · Testwelt

Beobachte Start, Fortschritt, Abbruch und Abschluss der Rezeptaktion getrennt.

## Ausprobieren

Starte an der Arbeitsfläche mit einem Blatt, brich ab und wiederhole bis zum Ende. Prüfe bei eigenen Aktionen die Bedingungen direkt vor dem Verbrauch erneut.

## Kontrolle

Abbruch behält das Blatt, Abschluss verbraucht es einmal. Suche ISHandcraftAction im installierten Lua. Trenne Fortschrittsanzeige und Inventaränderung.

Bei AnySurfaceCraft kann nil als Arbeitsfläche ein gültiges Rezept blockieren. Prüfe ISEntityUI.FindCraftSurface(player, 2) und die Warteschlange in ISEntityUI.HandcraftStart. Eine eingereihte Aktion ist noch nicht abgeschlossen.

## Weiter

- [Rezept erstellen](help:field-recipe)
- [Zwei Spieler, eine Aktion](help:field-mp)
- [Dein erstes Lua](help:first-lua)
