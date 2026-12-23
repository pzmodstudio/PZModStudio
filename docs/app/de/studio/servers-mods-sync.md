---
id: servers-mods-sync
version: 1
aliases: mods und abgleich, mods abgleichen, meine liste schreiben, workshopitems, map-zeile, nosteam-mods, mehrspieler-prüfung, java-mods, zombiebuddy-erlaubnis
---
# Mods & Abgleich

Ein Server liest deine Mod-Liste nicht: Er braucht drei Zeilen in seiner `.ini`. Dieser Reiter vergleicht deine aktiven Mods mit ihnen und schreibt sie für dich. [Zeig es mir](show:module.SERVERS)

## Die drei Zeilen

Ein Server braucht `Mods=`, `WorkshopItems=` und `Map=` in seiner `.ini`, und alle drei müssen übereinstimmen, sonst spielt der Server still ohne die Mods. Das Studio prüft sie und listet, was falsch ist (eine nie heruntergeladene Mod, ein nie geladener Artikel, eine ignorierte Karte).

**Meine Liste in diesen Server schreiben (Mods, WorkshopItems und Map)** schreibt alle drei Zeilen aus deinen aktiven Mods, in Ladereihenfolge, und lässt jede andere Einstellung, wie sie war. Die vorherige Datei wird in `Zomboid/PZModStudio_Backups` gesichert.

Ein Paket von PZ Mod Studio (`Z_PZModStudio_*`), das an ist, kommt auch in `Mods=`, aber es ist eine lokale Mod, kein Workshop-Artikel: Der Server auf diesem PC hat es, Spieler bekommen es nicht per Download, und das Spiel lässt sie ohne es nicht beitreten. Teile das Paket mit ihnen oder schalte es aus, bevor du die Liste schreibst.

## Java-Mods

Dieselbe Prüfung liest, was der Server mit **Java-Mods** machen wird: Ein Jar, das ZombieBuddy auf diesem PC noch nicht erlaubt hat (neu oder seitdem geändert: ein Mod-Update oder ein Neubau ist ein neues Jar), wird vom Server abgelehnt. Starte das Spiel einmal mit dieser Mod an, erlaube sie im Fenster von ZombieBuddy, und starte dann den Server. Ein Jar, das ZombieBuddy auf deinen Wunsch ablehnen soll, und Java-Mods in einer Liste ohne ZombieBuddy (nur ihr Lua lädt) werden auch genannt.

## Ein Server ohne Steam

Ist unter **Hosten & Starten** **NoSteam (LAN)** gewählt, listet es auch die Mods, die nur im Workshop-Ordner von Steam sind. Ein ohne Steam gestarteter Server liest nur `Zomboid/mods`: Er meldet diese als "not found" und lässt auch jede Mod weg, die sie benötigt. **N Workshop-Mod(s) nach Zomboid/mods kopieren** kopiert den Workshop-Ordner jeder einzelnen dorthin.

Eine Kopie, kein Link: Mit einigen Workshop-Mods, die in `Zomboid/mods` verlinkt sind (eine Verzeichnisverbindung), stürzt ein NoSteam-Server beim Erstellen der Welt ab, also wird auch ein Link auf einen Workshop-Ordner markiert, und derselbe Knopf ersetzt ihn durch eine Kopie. Eine Kopie gewinnt auch in deinem eigenen Spiel gegen den Workshop-Artikel. Wird der Workshop-Artikel aktualisiert, nachdem das Studio ihn kopiert hat, wird die Kopie als veraltet markiert, und der Knopf kopiert sie erneut. Ein gleichnamiger Ordner, den nicht das Studio dort abgelegt hat (deine eigene Kopie), wird nie ersetzt.

## Funktioniert diese Liste im Mehrspieler?

**Funktioniert diese Liste im Mehrspieler?** (**Prüfen**) gibt ein Urteil für die Liste und eins pro Mod. Es liest, was die Beschreibung jeder Mod über Mehrspieler sagt, und listet Aufrufe, die der Client-Code einer Mod direkt macht, wo das Spiel sie über den Server leitet; im Mehrspieler ändern sie nur die Welt dieses Spielers oder werden abgelehnt.

## Siehe auch

- [Server hosten](help:servers-host): das Serverprogramm und die Dateien von ZombieBuddy.
- [Server](help:servers): einem Server beitreten und ein Profil mit seinen Mods erstellen.
- [Profile und die eigene Liste eines Spielstands](help:save-mod-list): welche Liste das Spiel liest.
