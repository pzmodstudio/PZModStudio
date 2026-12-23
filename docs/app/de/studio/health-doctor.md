---
id: health-doctor
version: 2
aliases: doktor, gedächtnis, frag den doktor, auf diesem pc gelernt, was sich geändert hat, moment markieren, per halbierung suchen, absturzbericht
---
# Der Doktor und was dieser PC lernt

Jede App lernt von ihrem eigenen PC, und der Doktor beantwortet Fragen mit dem, was sie gelernt hat, ohne KI. Nichts verlässt deinen PC. [Zeig es mir](show:module.HEALTH)

## Was dieser PC lernt

Neben dem mitgelieferten Index lernt jede App von ihrem eigenen PC. Im Hintergrund liest sie die Sitzungslogs von Spiel und Server, die das Spiel aufbewahrt (`Zomboid/Logs`), und notiert, welche Mods an waren, in welcher Version, und welche Fehler das Spiel ihnen zugeschrieben hat (dieselben, die der Monitor zeigt). Sie speichert das in `Zomboid/PZModStudio_Learned.json` und sendet nichts.

Hat eine Mod denselben Fehler in 3 oder mehr Sitzungen, mit derselben Version und auf dem installierten Build, erscheint er in der Diagnose als **Auf diesem PC gelernt** (`learned_issue`), mit der Anzahl als Beleg: "in 8 von 14 deiner Sitzungen". Spricht der Index der App schon von diesem Problem, erscheint nur die Zeile des Index. Ein Java-Patch, den das Log mehreren Mods gleichzeitig zuschreibt, wird nicht gelernt, weil nicht klar ist, wessen er ist.

Wird die Mod aktualisiert, fängt die Zählung bei null an; liefen ihre letzten 5 Sitzungen, die ihn zeigen konnten, ohne ihn (behoben, oder eine Lösung, die gewirkt hat), wird er nicht mehr gezeigt. Es zählen nur Sitzungen derselben Art, die genauso weit kamen: ein Server oder ein Spiel, das im Menü blieb, sagt nichts über einen Fehler, der nur mit geladenem Spielstand kam. **Passiert nicht mehr** nimmt ihn von Hand heraus. Die Startseite der Diagnose sagt, aus wie vielen Sitzungen sie gelernt hat.

## Frag den Doktor

Die Startseite der Diagnose hat **Frag den Doktor**, einen Chat, der ohne KI antwortet: Er erkennt an deinen Worten, was du fragst, und baut die Antwort aus dem, was dieser PC gelernt hat, und aus den Werkzeugen der App (dieselben wie die des MCP-Servers). Jede Antwort sagt, von welchem Werkzeug sie kommt. Frag ihn, was er weiß, warum sich das Spiel geschlossen hat, was sich geändert hat, als ein Fehler anfing, welche Mods scheitern, ob das Laden langsamer ist, ob Lösungen gewirkt haben, was das letzte Update des Spiels bewirkt hat, oder nenn eine Mod, um ihre Geschichte zu sehen.

## Wie er dich versteht

Er verzeiht Tippfehler und andere Formulierungen ("es ist abgestürzt", "es hängt", "was hat sich geändret"), liest Daten ("was hat sich seit gestern geändert?", "diese Woche", "seit 12.11."), "welche lädt am längsten?" oder "welche Mod macht die meisten Fehler?" und folgt dem Gespräch: Nach einer Mod kannst du "und seit wann?", "schalt sie aus", "notier es" oder "zeig sie" sagen. Ist er unsicher, fragt er "welche davon?" mit Knöpfen; versteht er etwas nicht und zeigst du ihm mit einem Knopf, was du meintest, merkt er sich diese Formulierung auf diesem PC.

Jede Antwort beginnt mit dem Fazit, dann ein Rat mit seinem Beleg (zum Beispiel, dass fast alle Abstürze daher kamen, dass dem PC mit Spiel und offenem Server der Speicher ausging), die Details eingeklappt, und Knöpfe, um zur Mod-Liste oder zum betroffenen Teil der Diagnose zu gehen.

## Was er sonst noch beantwortet

- **Welche Mod ist schuld?** Er vergleicht die Sitzungen mit und ohne jede Mod: "mit X liefen 3 von 7 schlecht; ohne sie 24 von 196", und sagt, wie sicher er ist (ziemlich sicher, wahrscheinlich, könnte Zufall sein). Eine Mod, die in fast jeder Sitzung ist, lässt sich nicht vergleichen und wird nicht genannt.
- **Per Halbierung suchen** aus dem Chat: Er schaltet die Hälfte deiner Mods aus (was die anderen brauchen, bleibt an), lässt dich die Probe spielen, und du antwortest "passiert noch" oder "passiert nicht mehr", bis eine übrig ist. Deine Liste wird aufbewahrt und kommt am Ende zurück. Der **Nächste Schritt** der Diagnose bietet sie ebenfalls an, wenn du **Nein** zu einer Lösung für einen gelernten oder bekannten Fehler oder zum letzten Absturz-Schritt des Doktors sagst, mit der ungefähren Zahl an Starts.
- **Der Bericht**: Öffnest du den Chat nach dem Spielen, erzählt er, wie deine letzte Sitzung lief (gespielte Zeit, wie sie endete, neue Fehler, Lösungen, die gewirkt haben). "Was ist diese Woche passiert?" macht dasselbe für einen Zeitraum.
- **Fragen zur App** ("wie erstelle ich ein Profil?", "was ist eine reparierte Kopie?"): Er antwortet mit dem Absatz dieser Anleitung und einem Knopf zu diesem Bildschirm.
- **Gruppen, Profile und der Workshop**: "VP Base" sagt, wie es dieser Gruppe geht, "Profil Survival", ob seine letzten Sitzungen gut liefen; "gibt es eine neue Version von X?" und "was sagen die Kommentare zu X?" lesen ihre Seite.
- **Mehrere Fragen auf einmal** ("was hat sich geändert und welche Mods scheitern?"), **Spitznamen**, die er lernt, wenn du unter mehreren Mods wählst, **"mach das rückgängig"** für seine letzte Änderung, und **Gedächtnis**: Beim nächsten Mal erinnert er dich daran, über welche Mod ihr gesprochen habt und wie es ihr jetzt geht.

## Mit dem Spiel (Studio Link)

- Im Hauptmenü des Spiels zeigt die Karte von PZ Mod Studio (oben rechts), was der Doktor zuerst sagen würde: ob die letzten Sitzungen mit dieser Liste schlecht liefen, ob die letzte abgestürzt ist, welche Fehler sich wiederholen. Die App schreibt das bei jeder Prüfung, also sagt die Karte das Letzte, was sie wusste, auch wenn die App geschlossen ist.
- Der Link führt ein Tagebuch darüber, welchen Spielstand du geladen hast und ob du ins Menü zurückgegangen bist (statt das Fenster zu schließen). So sagt jede Sitzung "Spielstand X · ins Menü zurückgegangen", auch die, die bei geschlossener App gespielt wurden.
- Im Pausenmenü (Esc) gibt es **Moment markieren**: Passiert etwas Seltsames, drück es. Frag dann den Doktor "was ist passiert, als ich markiert habe?", und er sagt dir, was das Log des Spiels in dieser Minute geschrieben hat (anderthalb Minuten davor bis eine halbe Minute danach).

## Was er ändern kann

Er kann auch Dinge ändern, immer mit deinem **Machen**: Gruppen des aktiven Profils erstellen, umbenennen oder löschen und Mods hineinlegen oder herausnehmen ("Gruppe A, B in Karten", "nimm A aus der Gruppe Karten", "benenne Gruppe Karten in Welt um", "lösch Gruppe Karten"), Gruppen für deine aktiven Mods ohne Gruppe vorschlagen (die, die einen Namen teilen oder dasselbe benötigen), und **Studio-Notizen** schreiben oder entfernen ("Notiz zu A: Text", "entferne die Studio-Notiz von A", "notier, was du gelernt hast"). Studio-Notizen werden getrennt von deinen aufbewahrt und in Violett mit einem eigenen Knopf zum Entfernen gezeigt; deine Notizen schreibt, ändert oder entfernt er nie.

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
