---
id: mod-kinds
version: 2
aliases: Arten von Mods, wo Mods liegen, wo Mods leben, Workshop-Ordner, Mods-Ordner, lokale Mods
---
# Wo Mods liegen

Das Spiel liest Mods an zwei Orten: im Workshop-Ordner von Steam und in `Zomboid/mods`. Die Art eines Mods entscheidet, wo er liegt, wer ihn aktuell hält und ob das Spiel ihn lädt. [Zeig es mir](show:open.modKinds)

![Die Ordnerkarte mit den Daten des Studios, dem Zomboid-Ordner und dem Workshop-Ordner](img:folder-map)
*Wo Spiel und Studio auf einem PC ihre Dinge ablegen, wie die Ordnerkarte des Studios es zeichnet.*

## Arten und Orte

| Art | Ort | Wer aktualisiert | Spiel lädt sie |
| --- | --- | --- | --- |
| Workshop (Steam) | Steams Workshop-Ordner | Steam, von selbst | Ja |
| Mods-Ordner | `Zomboid/mods` | Niemand: Sie bleiben, wie sie abgelegt wurden | Ja |
| Deine eigenen Mods, verlinkt | Ein Link in `Zomboid/mods` auf deinen Ordner | Du | Ja |
| Mods des Studios | `Zomboid/mods` | Das Studio | Ja |
| [Kopien von Workshop-Mods](wiki:fixed-copies) | `Zomboid/mods` | Niemand: Sie bleiben alt, wenn Steam aktualisiert | Ja |
| [Gespeicherte Versionen](wiki:kept-versions) | `Zomboid/PZModStudio_Versions` | Das Studio | Nein |

> Ein Link sieht aus wie ein Ordner, aber seine Dateien liegen woanders. Einen Link zu löschen entfernt nur den Link.

## Wenn ein Ordner umzieht

- **Der Ordner eines Mods wird umbenannt oder verschoben?** Das Spiel findet einen Mod an der ID in seinem Inneren, nicht am Ordnernamen, Umbenennen ändert also nichts. Ihn aus `Zomboid/mods` zu nehmen versteckt ihn vor Spiel und Studio. Lass die Workshop-Ordner in Ruhe: Sie gehören Steam.
- **Der Zomboid-Ordner zieht um?** Sag dem Studio den neuen Ort in den Einstellungen: Es übernimmt die Daten, die es dort hält. Bleibt am alten Ort eine Verknüpfung (Junction), folgen beide ihr. Siehe [die Ordnerkarte](wiki:folders).

## Wenn etwas verschwindet

- **Du deabonnierst einen Workshop-Mod?** Steam löscht seinen Ordner, und der Mod verschwindet bei der nächsten Prüfung aus deinen Listen. Einem Spielstand, der ihn nutzte, können seine Dinge fehlen. Eine vom Studio gespeicherte Version bleibt.
- **Eine Kopie wird gelöscht?** Das Spiel spielt wieder das Workshop-Original, wenn du es noch abonniert hast. Sonst ändert sich nichts.
- **Eine gespeicherte Version wird entfernt?** Der Mod und dein aktuelles Spiel bleiben, wie sie sind. Das ist endgültig: Zu dieser Version kannst du nicht mehr zurück.
