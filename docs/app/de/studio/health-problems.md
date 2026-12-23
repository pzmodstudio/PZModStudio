---
id: health-problems
version: 1
aliases: problemcodes, missing_dependency, file_conflict, function_overridden, floods_console, community-regeln, bekannte probleme
---
# Was jedes Problem bedeutet

Jede Zeile der Diagnose trägt einen kurzen Code. Diese Seite sagt, was jeder bedeutet, gruppiert danach, worum es geht.

## Voraussetzungen, Reihenfolge und Versionen

- `missing_mod` (Nicht installiert): Eine Mod deiner Liste ist nicht auf der Festplatte. Hat eine installierte Mod fast dieselbe ID, bietet sie an, stattdessen diese anzuschalten.
- `not_for_build`, `outside_version_range`, `invalid_mod_info`: Das Spiel lädt diese Mod auf deinem Build nicht, oder ihre `mod.info` ist kaputt.
- `missing_dependency`: Die Mod benötigt eine andere, die nicht installiert ist.
- `dependency_not_enabled`: Die benötigte Mod ist installiert, aber aus.
- `dependency_after`, `load_after_order`, `load_before_order`: Zwei Mods stehen in der falschen Reihenfolge.
- `dependency_unavailable`: Eine benötigte Mod kann selbst nicht laden.
- `incompatible`: Die Mod sagt, dass sie nicht mit einer anderen Mod funktioniert, die du an hast.
- `duplicate_entry`: Dieselbe Mod steht zweimal in der Liste.
- `two_mod_managers`: Ein anderer Mod-Manager, der den Mods-Bildschirm des Spiels zeichnet, ist neben Studio Link an.
- `workshop_update_pending`: Steam hat eine neuere Version, die noch nicht heruntergeladen ist. Server lehnen Spieler ab, deren Mod-Versionen abweichen.

## Dateien, die zwei Mods mitbringen

- `file_conflict`: Zwei Mods bringen dieselbe Datei mit, und das Spiel nutzt nur die letzte.
- `file_conflict_on_purpose` (**Ersetzt eine Datei ihrer Basis-Mod**): Die Mod, deren Kopie das Spiel nutzt, setzt die andere voraus (ein Patch ihrer Basis-Mod), ersetzt diese Datei also mit Absicht. Nichts zu tun und nichts zusammenzuführen: Eine Zusammenführung brächte zurück, was der Patch entfernt hat.
- `file_conflict_on_purpose_stale` (**Merge nicht mehr nötig**): Dein Paket enthält noch einen Merge einer Datei, die ein Patch mit Absicht ersetzt, und eine Mod hat diese Datei seitdem geändert, also liest das Spiel eine veraltete Kopie. Nimm die Datei aus dem Paket (**Aus dem Paket nehmen**): Das Spiel nutzt dann die eigene Kopie des Patches.

Zeilen zur selben Definition lassen sich mit **Nach Datei** öffnen, um die Datei jeder Mod zu sehen. Klick dort auf eine Definition, um sie im Merger zu öffnen.

## Funktionen und Definitionen, die zwei Mods ändern

- `function_overridden` (**Schneidet eine andere Mod ab**): Eine Mod ersetzt eine Funktion des Spiels oder einer anderen Mod, nachdem eine andere Mod sie geändert hat, also läuft diese Änderung nie. Werden viele Funktionen einer Mod von einer anderen abgeschnitten (zwei Versionen derselben Mod gleichzeitig an), ist es eine Zeile. Mit Studio Link an wird das im laufenden Spiel geprüft: Die Zeile sagt **Im laufenden Spiel gesehen**, oder `function_seen_other` (**Andere Version im Spiel**) erscheint, wenn das Spiel die Version einer anderen Mod hat. Setzt die gewinnende Mod die Mod voraus, die sie abschneidet (ein Patch ihrer Basis-Mod), geschieht das mit Absicht: Die Zeile sagt, dass nichts zu tun ist, und bietet kein Verschieben an, denn das Spiel lädt Vorausgesetztes immer zuerst.
- `tiledef_clash`: Zwei Mods legen ihre Tiles unter derselben `tiledef`-Nummer mit verschiedenen Sheets ab, sodass manche Tiles als die der anderen Mod erscheinen oder fehlen. Lass eine an oder bitte einen Autor, die Nummer zu ändern. Zeilen `file_conflict` sagen außerdem, ob das Log der letzten Sitzung (mit genau dieser Liste) bestätigt, welche Kopie das Spiel genutzt hat.
- `script_definition_conflict` und `translation_conflict`: Zwei Mods definieren denselben Gegenstand, dasselbe Rezept oder denselben Namen unterschiedlich; die zuletzt ladende gewinnt. Zeilen, die auf `_stale` enden, bedeuten, dass du es schon zusammengeführt hast, aber eine Mod sich seitdem geändert hat; `_settled` bedeutet, dass dein Paket es schon regelt.

## Java, der Spielordner und die Konsole

- `java_link_broken` (**Java älter als dieser Build**): Das Java der Mod nutzt Klassen, Methoden oder Felder, die das installierte Spiel nicht mehr hat (ein Update hat sie geändert). Dieser Code schlägt fehl, wenn er läuft. Zeigt der Monitor, dass er fehlschlägt, such nach einem Update der Mod oder schalte sie aus; funktioniert es, prüft die Mod vorher selbst.
- `game_folder_changed` (**Spielordner hat sich geändert**): Während das Spiel lief, haben sich Dateien in seinem eigenen Ordner geändert, in den das Spiel nie schreibt. Die App vergleicht den Ordner des Spiels, den Zomboid-Ordner (ohne Spielstände oder Logs) und den von ZombieBuddy beim Öffnen und Schließen des Spiels, nur solange die App offen ist.
- `floods_console` (in der Mod-Liste als **Flutet die Konsole**): In deiner letzten Sitzung hat diese Mod mehr als 1.000 Fehlerzeilen in die Konsole geschrieben. Das bremst das Spiel und versteckt die Fehler anderer Mods. Sieh sie dir im Monitor an oder schalte die Mod aus.

## Regeln und was dieser PC gelernt hat

- `user_rule_order`: Eine deiner eigenen Laderegeln ist gebrochen.
- `community_rule_order`, `community_incompatible`, `community_known_issue`, `community_successor`: was die Regeln und der Mod-Index des Studios über deine Mods sagen. Ein bekanntes Problem hat **Passiert nicht mehr**: Es wird auf diesem PC nicht mehr gezeigt.
- `learned_issue`: ein Fehler, den eine Mod in 3 oder mehr deiner Sitzungen mit derselben Version hatte (siehe [was dieser PC lernt](help:health-doctor)).

## Dein Patch-Paket

- `package_built_for_other_list`: Dein Studio-Paket wurde mit einer anderen Mod-Liste als der dieses Profils gebaut.
- `package_file_stale`: Dein Paket trägt eine alte Kopie einer Datei einer Mod, und die Mod hat diese Datei seitdem geändert. Das Spiel liest die alte Kopie.
- `package_file_differs`, `package_file_orphan`: Dein Paket trägt eine Datei, die nur eine Mod der Liste mitbringt oder keine Mod der Liste mitbringt. Nimm sie heraus, wenn du sie nicht mehr brauchst.

## Sicherheit und Hinweise

- `security_executable`, `security_script`, `security_java`, `security_lua`: was eine Mod über das Modden hinaus tun könnte, im Reiter **Sicherheit** ([siehe Deine Mods prüfen](help:health-mods)).
- `security_java_unreadable` (**Java nicht geprüft**): Das Jar einer Mod konnte nicht gelesen werden (kein gültiges Zip oder zu groß), also hat die Sicherheitsprüfung es nicht geprüft. Nicht geprüft heißt nicht sauber; nichts zu tun.
- `compatible_copy`, `shadowed_copy`, `updated_since_last_play`: Hinweise dazu, welche Kopie einer Mod genutzt wird und was sich geändert hat.

## Die Regeln und der Index des Studios

Das Studio bringt Laderegeln mit, Paare von Mods, die nicht zusammenpassen, und einen Index bekannter Probleme mit ihrer Lösung. Sie kommen mit jeder Version der App; nichts wird heruntergeladen und nichts gesendet. Sie erscheinen als Zeilen `community_*`. Ein bekanntes Problem wird von selbst weggelassen, wenn die eigenen Dateien der Mod zeigen, dass es weg ist (ein Update hat die betroffene Datei repariert), oder wenn sich die Mod nach dem Auftreten des Problems geändert hat und seine Log-Zeile in deiner Sitzung nicht mehr erscheint. **Passiert nicht mehr** lässt eins von Hand weg.

## Siehe auch

- [Deine Mods prüfen](help:health-mods): die Reiter, die Lösungsknöpfe und viele auf einmal beheben.
- [Der Doktor und was dieser PC lernt](help:health-doctor): woher `learned_issue` kommt.
- [Merger](help:merger): Datei- und Definitionskonflikte regeln.
