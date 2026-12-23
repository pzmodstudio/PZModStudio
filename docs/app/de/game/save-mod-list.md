---
id: save-mod-list
version: 2
aliases: Mods des Spielstands, mods.txt, default.txt, Liste des Spielstands, Mod fehlt im Spielstand, Profil oder Spielstand
---
# Profile und die eigene Liste eines Spielstands

Ein Profil ist deine Mod-Liste im Studio. Ein Spielstand behält seine eigene Mod-Liste, die von seiner Erstellung, und Build 42 lädt ihn mit dieser Liste, nicht mit dem Profil. Ein Server nutzt die Liste seiner Einstellungen auf dieselbe Weise. [Zeig es mir](show:module.SAVES)

## Welche Liste das Spiel liest

- Beim Start aus dem Hauptmenü liest das Spiel seine aktive Liste (`default.txt`).
- Beim Laden eines Spielstands liest es dessen eigene `mods.txt`.
- Ein dedizierter Server liest die Zeilen `Mods=`, `WorkshopItems=` und `Map=` der `.ini` seiner Einstellungen.

## Was das bedeutet

Eine Mod, die nach dem Erstellen des Spielstands eingeschaltet wurde, lädt dort erst, wenn sie der Liste des Spielstands hinzugefügt wird. Ein Spielstand behält auch die Kartenliste, mit der er erstellt wurde; eine später eingeschaltete Karten-Mod lädt also ohne ihre Karte.

## Wenn die Listen abweichen

Spielstände zeigt eine grüne Zeile, wenn das aktive Profil Mods an hat, die dem Spielstand fehlen, mit einem Chip pro Mod. **Diesem Spielstand hinzufügen** sichert bei geschlossenem Spiel den Spielstand und setzt die Mods nach einer Bestätigung dort in seine Liste, wo die Ladereihenfolge des Profils sie einordnet. Ihre Karten kommen hinzu. Spielstände eines anderen Profils bleiben unberührt.

## Im Spiel

Bei aktivem Profil markiert die Mod Studio Link jeden Spielstand auf dem Ladebildschirm danach, ob seine Mods zum Profil passen, und fragt, bevor sie einen Spielstand mit abweichender Liste lädt. Sie bietet an, stattdessen auf einer Kopie des Spielstands zu spielen.

## Siehe auch

- [Spielstände](help:saves): die Backups und der Knopf **Diesem Spielstand hinzufügen**.
- [Die Mod Studio Link](help:studio-link): was sie prüft, wenn ein Spielstand lädt.
- [Ladereihenfolge](help:load-order): wie das Spiel die Mods einer Liste ordnet.
- [Server](help:servers): die eigene Mod-Liste eines Servers.
