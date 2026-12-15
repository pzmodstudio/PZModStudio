---
id: mod-kinds
version: 1
aliases: 
---
# Arten von Mods

Wo jede Art von Mod auf diesem PC liegt, wer sie aktuell hält und ob das Spiel sie lädt. [Zeig es mir](show:open.modKinds)

## Workshop (Steam)

Mods, die du abonniert hast. Steam lädt und aktualisiert sie von selbst.

- **Art und Ort**: Steams Workshop-Ordner (steamapps/workshop/content/108600)
- **Wer aktualisiert**: Steam, von selbst
- **Spiel lädt sie**: Ja

## Mods-Ordner

Mods, die von Hand oder mit einem anderen Tool in Zomboid/mods liegen. Nichts aktualisiert sie.

- **Art und Ort**: Zomboid/mods
- **Wer aktualisiert**: Niemand: Sie bleiben, wie sie abgelegt wurden
- **Spiel lädt sie**: Ja

## Deine eigenen Mods, verlinkt

Mods, an denen du arbeitest. Der Eintrag in Zomboid/mods zeigt nur auf den Ort, wo sie wirklich liegen.

- **Art und Ort**: Ein Link in Zomboid/mods auf einen anderen Ordner
- **Wer aktualisiert**: Du: Der echte Ordner gehört dir
- **Spiel lädt sie**: Ja

## Mods des Studios

Kleine Mods, die das Studio hinzufügt und aktualisiert, damit Spiel und Studio miteinander reden können.

- **Art und Ort**: Zomboid/mods
- **Wer aktualisiert**: Das Studio
- **Spiel lädt sie**: Ja

## Kopien von Workshop-Mods

Eine Kopie einer Workshop-Mod. Sie wird nicht aktualisiert: Wenn Steam das Original aktualisiert, bleibt die Kopie alt.

- **Art und Ort**: Zomboid/mods
- **Wer aktualisiert**: Niemand: Wenn Steam das Original aktualisiert, bleibt die Kopie zurück
- **Spiel lädt sie**: Ja

## Gespeicherte Versionen

Ältere Versionen deiner Workshop-Mods, vom Studio gespeichert. Das Spiel lädt sie nicht.

- **Art und Ort**: Der Versionen-Ordner des Studios (Zomboid/PZModStudio_Versions)
- **Wer aktualisiert**: Das Studio, von selbst
- **Spiel lädt sie**: Nein

## Was passiert, wenn …

- **Ein Mod-Ordner umbenannt oder verschoben wird?** Das Spiel findet eine Mod über die ID darin, nicht über den Ordnernamen. Einen Ordner in Zomboid/mods umzubenennen ändert also nichts. Wenn du ihn aus Zomboid/mods herausschiebst, sehen ihn Spiel und Studio nicht mehr. Lass Workshop-Ordner in Ruhe: Sie gehören Steam, und Steam lädt sie eventuell neu.
- **Der Zomboid-Ordner umzieht?** Sag dem Studio in den Einstellungen den neuen Ort: Es übernimmt die Daten, die es dort aufbewahrt (Profile, Notizen, gespeicherte Versionen). Bleibt am alten Ort eine Junction zurück, folgen Spiel und Studio ihr zum echten Ordner.
- **Eine Workshop-Mod deabonniert wird?** Steam löscht ihren Ordner, und die Mod verschwindet bei der nächsten Prüfung aus deinen Listen. Ein Spielstand, der sie nutzte, kann ihre Sachen vermissen. Eine vom Studio gespeicherte Version von ihr bleibt erhalten.
- **Eine Kopie gelöscht wird?** Das Spiel nutzt wieder das Workshop-Original, wenn du es noch abonniert hast. Sonst ändert sich nichts.
- **Eine gespeicherte Version entfernt wird?** Die Mod und dein aktuelles Spiel bleiben, wie sie sind. Es ist endgültig: Du kannst nicht mehr zu dieser Version zurück.
