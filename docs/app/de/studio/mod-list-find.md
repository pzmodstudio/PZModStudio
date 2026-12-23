---
id: mod-list-find
version: 1
aliases: suche, filter, filtern, sortieren, tags, tags in den zeilen, mehr filter, schraubenschlüssel
---
# Mods finden und die Tags lesen

Wie du eine lange Liste auf die gewünschten Mods eingrenzt und was die kleinen Tags in jeder Zeile dir sagen. [Zeig es mir](show:module.MOD_LIST)

## Die Suche und die Filterreihe

- Das Suchfeld findet den Namen, die Mod-ID, die Workshop-ID und deine Notizen.
- [Mehr Filter](ui:modlist.more) öffnet eine zweite Reihe mit den seltener genutzten Bedienelementen: den anderen Filter-Reitern, den Gruppen, der Herkunft, dem Tag, **Mods des Profils** / **Alle installierten**, den gespeicherten Listen, den früheren Listen und Aktualisieren. Sie merkt sich, ob du sie offen gelassen hast, und zählt die Filter, die darin gesetzt sind. Ein dort gesetzter Filter erscheint auch als Chip, mit × zum Zurücksetzen, solange die Reihe zu ist.
- [Wählen, welche Bedienelemente zu sehen sind](ui:modlist.controls) (der Knopf mit der Checkliste): Angehakte Bedienelemente bleiben in der Werkzeugleiste, die anderen kommen unter **Mehr Filter**. Nichts wird entfernt; **Zurück zum Standard** stellt sie zurück, wie sie anfangs waren.
- **Filter zurücksetzen** zeigt wieder jede Mod.

## Die Filter und die Sortierung

- Die Filterknöpfe: **Alle**, **An**, **Aus**, **Favoriten**, **Aktualisiert**, **Probleme**, **Karten**, **Bibliotheken**, **Lädt nicht**. Jeder zeigt seine Anzahl.
- **Sortieren: Ladereihenfolge**, **Sortieren: Name**, **Sortieren: neueste Installationen** oder **Sortieren: älteste Installationen** (danach, wann jede Mod installiert wurde: wann ihr Ordner erstellt wurde; bei einer Workshop-Mod der erste Download, den Updates nicht ändern; jede Zeile zeigt das Datum, und nicht installierte Mods kommen ans Ende).
- Ziehen funktioniert auch bei Sortierung nach Name: Die Mod geht an den Platz der Mod, auf der du sie loslässt.

## Gruppe, Quelle und Tag

- Das Menü **Gruppen** und eine deiner Gruppen, die Quelle (**Steam Workshop**, **Deine Workshop-Uploads**, **Von Hand installiert**, **Reparierte Kopien**...), ein Tag (Fehler oder Warnungen in der letzten Sitzung, langsam beim Laden, schwer für das Spiel, ein Problem der Diagnose) und **Mods des Profils** / **Alle installierten**.
- Der Mods-Bildschirm des Spiels (Mod Studio Link) hat dieselben Filter in derselben Reihenfolge. Aktualisiert, Bibliotheken, die Gruppe, die Quelle und das Tag brauchen PZ Mod Studio; ohne es sagt das Spiel das dort, wo sie wären.

## Tags in den Zeilen

Eine Zeile zeigt nur, was nach etwas verlangt, damit die Liste lesbar bleibt:

- Warnungen der Diagnose, bei denen du handeln musst oder bei denen es sich lohnt (wie **Braucht eine Mod, die aus ist** oder **Lädt zu früh**), mit dem Schraubenschlüssel-Knopf daneben, der die Lösung anwendet. Klick auf das Tag, um zur betroffenen Mod oder zur Diagnose zu gehen.
- Die, die nur gut zu wissen sind, werden in einem kleinen Tag mit einem **i** und ihrer Anzahl zusammengefasst; das Feld rechts zeigt sie alle.

## Was eine Zeile sonst noch zeigen kann

- Fehler oder Warnungen, die das Spiel beim letzten Mal für die Mod aufgezeichnet hat, Laden über 1 Sekunde und ihr Anteil an der Zeit des Spiels ab 5 % (gemessen unter Diagnose > Mods > Zeit pro Mod).
- Woher sie kommt, nur wenn nicht von Steam (**Lokal**, **Kompat. Kopie**...).
- Bei **Alle installierten** ein Profil-Symbol mit einer Zahl: **✓**, wenn sie im aktiven Profil ist (und **+N**, wenn auch in anderen), oder wie viele Profile sie enthalten. Fahr mit der Maus darüber für ihre Namen.

Kürzere Ladezeiten, die Herkunft Steam und alles andere stehen im Feld rechts.

## Siehe auch

- [Mod-Liste](help:mod-list): die Liste, das Feld rechts und die Ladereihenfolge.
- [Gruppen, Notizen und das Rechtsklick-Menü](help:mod-list-organize): ordne die Liste auf deine Art.
- [Diagnose](help:health): woher die Warn-Tags kommen.
