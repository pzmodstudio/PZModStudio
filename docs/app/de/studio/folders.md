---
id: folders
version: 2
aliases: Ordnerkarte, Links, Verknüpfung, Brücke
---
# Die Ordnerkarte

Eine schreibgeschützte Karte davon, wo Studio und Spiel auf diesem PC ihre Dinge ablegen, mit Größen und wer sich um jeden Ort kümmert. Nichts darin verschiebt etwas. [Zeig es mir](show:open.folderMap) öffnet sie mit den echten Orten.

![Der Dialog der Ordnerkarte mit den Daten des Studios, dem Zomboid-Ordner mit Mods und Spielständen und dem Workshop-Ordner](img:folder-map)
*Die Ordnerkarte: Jede Zeile nennt die Größe, wer den Ort verwaltet und ob das Spiel ihn lädt.*

## Die Karte lesen

Du öffnest sie über die Karte zum Studio-Ordner in den Einstellungen oder über das Fenster **Arten von Mods** in der Mod-Liste (siehe [Wo Mods liegen](wiki:mod-kinds)). Die Größen zeigen „noch nicht gemessen“, bis du **Neu messen** drückst; das zählt die Dateien und kann dauern. **Details** unter einer Zeile zeigt den vollen Pfad.

## Links

Ein Eintrag in `Zomboid/mods` kann ein Link sein: Er sieht aus wie ein Ordner, aber die Dateien liegen woanders. Deine eigenen Mods werden so eingebunden, von dem Ordner aus, in dem du an ihnen arbeitest. Die Karte markiert sie. Einen Link zu löschen entfernt nur den Link, nicht den Ordner, auf den er zeigt.

## Die Brücke

Liegt der Zomboid-Ordner auf einem anderen Laufwerk, führt eine Brücke (eine Junction) am üblichen Ort Spiel und Studio zum echten Ordner. Sonst ändert sich nichts. Die Karte markiert sie, und eingerichtet wird sie in den Einstellungen: [Zeig es mir](show:spot.settings.app.bridge).

## Der Ordner des Studios

Das Studio hält seine Dinge (Einstellungen, Profile, Notizen, Backups, gespeicherte Versionen, Cache) getrennt von dem, was das Spiel liest. Wo, wählst du in den Einstellungen: [Zeig es mir](show:spot.settings.app.studioHome). Beim Verschieben wird jede Datei kopiert und geprüft, bevor der alte Ordner verschwindet.
