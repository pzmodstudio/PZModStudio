---
id: health-doctor
version: 3
aliases: doktor, gedächtnis, frag den doktor, auf diesem pc gelernt, was sich geändert hat, moment markieren, per halbierung suchen, absturzbericht
---
# Der Doktor und was dieser PC lernt

Berichte verwenden Daten dieses PCs. ChatGPT ist optional und sendet die Anfrage an OpenAI. Workshop und Updates nutzen das Internet. Nur deine Frage und die gewählte Zusammenfassung gehen an Ollama auf diesem PC. Keine Studio-Werkzeuge. [Zeig es mir](show:module.HEALTH)

## Was dieser PC lernt

Neben dem mitgelieferten Index lernt jede App von ihrem eigenen PC. Im Hintergrund liest sie die Sitzungslogs von Spiel und Server, die das Spiel aufbewahrt, und notiert, welche Mods an waren, in welcher Version, und welche Fehler das Spiel ihnen zugeschrieben hat (dieselben, die der Monitor zeigt).

Hat eine Mod denselben Fehler in 3 oder mehr Sitzungen, mit derselben Version und auf dem installierten Build, erscheint er in der Diagnose als **Auf diesem PC gelernt** (`learned_issue`), mit der Anzahl als Beleg: "in 8 von 14 deiner Sitzungen". Spricht der Index der App schon von diesem Problem, erscheint nur die Zeile des Index. Ein Java-Patch, den das Log mehreren Mods gleichzeitig zuschreibt, wird nicht gelernt, weil nicht klar ist, wessen er ist.

Wird die Mod aktualisiert, fängt die Zählung bei null an; liefen ihre letzten 5 Sitzungen, die ihn zeigen konnten, ohne ihn (behoben, oder eine Lösung, die gewirkt hat), wird er nicht mehr gezeigt. Es zählen nur Sitzungen derselben Art, die genauso weit kamen: ein Server oder ein Spiel, das im Menü blieb, sagt nichts über einen Fehler, der nur mit geladenem Spielstand kam. **Passiert nicht mehr** nimmt ihn von Hand heraus. Die Startseite der Diagnose sagt, aus wie vielen Sitzungen sie gelernt hat.

## Frag den Doktor

Öffne oben **Frag den Doktor** und wähle **Was ist los?**, um das Problem zu beschreiben. Wähle eine Mod für ihren Verlauf oder gib einen Namen, eine ID oder ein Thema ein. Prüfe Abhängigkeiten, betroffene Mods, Logeinträge und Wiki-Quellen. Eine Mod im Fehlerprotokoll ist nur ein Hinweis. Unter **Gruppen vorschlagen** kannst du die Mitglieder vor der Bestätigung prüfen.

## Plan prüfen

Beginne mit dem ersten Schritt. Der automatische Modus kann mehrere passende Schritte nacheinander einbeziehen, um Abhängigkeiten zu aktivieren oder die Ladereihenfolge zu korrigieren. Prüfe Profil und Änderungen vor der Bestätigung. Das Öffnen einer Ansicht ändert nichts. Studio sichert die Dateien vor der Ausführung. Auch nach einem Neustart kannst du die Änderung im selben Profil rückgängig machen.

## Ergebnis testen

Wiederhole die Aktion im selben Profil mit einer Kopie des Spielstands. Gib an, ob es funktioniert hat, der Fehler weiterhin auftritt oder das Ergebnis unklar ist. Die Änderung allein belegt noch keinen Erfolg. Die [Anleitungen](help:doctor-guides) helfen bei Abstürzen, Leistungsproblemen und der Rückkehr von Frozen.

## Mit dem Spiel (Studio Link)

- Im Hauptmenü des Spiels zeigt die Karte von PZ Mod Studio (oben rechts), was der Doktor zuerst sagen würde: ob die letzten Sitzungen mit dieser Liste schlecht liefen, ob die letzte abgestürzt ist, welche Fehler sich wiederholen. Die App schreibt das bei jeder Prüfung, also sagt die Karte das Letzte, was sie wusste, auch wenn die App geschlossen ist.
- Der Link führt ein Tagebuch darüber, welchen Spielstand du geladen hast und ob du ins Menü zurückgegangen bist (statt das Fenster zu schließen). So sagt jede Sitzung "Spielstand X · ins Menü zurückgegangen", auch die, die bei geschlossener App gespielt wurden.
- Im Pausenmenü hält **Diesen Moment markieren** den Zeitpunkt des Problems fest. Vergleiche ihn mit dem Log im Monitor-Center.
- Wenn die Diagnose einen Test in Hälften vorschlägt, wiederhole dieselbe Aktion bei jedem Start. Behalte eine Kopie des Spielstands.

## Was das Gedächtnis aus den Sitzungen erzählt

- **Was sich geändert hat**: Wiederholt sich ein Fehler, wann er anfing und was anders war als in der letzten Sitzung ohne ihn (Mods hinzugefügt, entfernt oder aktualisiert, ihr Platz in der Reihenfolge, der Build des Spiels). Es sagt das als das, was sich damals geändert hat, nicht als Ursache. Es erscheint in der Zeile der Diagnose und in der Geschichte der Mod.
- **Gemerkte Lösungen**: Jede Lösung, die du anwendest (aus der Diagnose, **N Probleme automatisch beheben**, der Mod-Liste oder dem Monitor), wird notiert, sobald sie erledigt ist: eine abgebrochene oder fehlgeschlagene nicht. Dieselbe Lösung innerhalb von 10 Minuten erneut gedrückt zählt einmal. Die Sitzungen danach, die den Fehler zeigen konnten, sagen, ob er aufgehört hat.
- **Vor dem Spielen**: Haben es die letzten Sitzungen mit fast derselben Liste nicht einmal ins Menü geschafft oder ging ihnen der Speicher aus, sagt die App das, wenn du Spielen drückst, mit dem, was sich von der letzten unterscheidet, die in einen Spielstand kam, und fragt, ob du trotzdem spielen willst.
- **Die Geschichte einer Mod**: in der Mod-Liste der Abschnitt **Auf diesem PC** im rechten Feld.
- **Langsameres Laden** und ein **Update des Spiels**, das mehrere Mods auf einmal scheitern ließ.
- **Echte Abstürze**: Fällt Java um, hinterlässt es einen Bericht (`hs_err_pid…log`) im Ordner des Spiels; das Gedächtnis liest ihn und ordnet ihn seiner Sitzung zu ("es ist umgefallen: dem PC ging der Speicher aus" oder "ein fataler Java-Fehler in dieser Bibliothek"). Das Spiel mit X oder Alt+F4 zu schließen hinterlässt keinen, also zählt das nie als Absturz.

## Siehe auch

- [Diagnose](help:health): die Übersicht, wo der Doktor wohnt.
- [Was jedes Problem bedeutet](help:health-problems): auch `learned_issue`.
- [Monitor-Center](help:monitor): die Fehler, die der Doktor liest.
- [Mod-Liste](help:mod-list): die Geschichte einer Mod im rechten Feld.
