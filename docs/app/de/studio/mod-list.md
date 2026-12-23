---
id: mod-list
version: 2
aliases: 
---
# Mod-Liste

Deine installierten Mods: welche an sind und in welcher Reihenfolge das Spiel sie lädt. Jede Änderung hier wird sofort im aktiven Profil und in `Zomboid/mods/default.txt` gespeichert, der Liste, die das Spiel liest.

![Die Modliste in Ladereihenfolge, mit den Kästchen, den Etiketten und dem Detailbereich](img:mod-list)
*Die Liste in Ladereihenfolge: das Kästchen schaltet eine Mod ein oder aus, die Etiketten sagen, was sie ist, und der Bereich rechts öffnet ihre Details.*

## Was du siehst

- Die Kopfzeile zählt Workshop-Artikel, Mods, **aktive** Mods sowie Karten-, Bibliotheks- und Skript-Mods. Rote und gelbe Zähler (**Abhängigkeiten fehlen**, **Abhängigkeiten aus**, **Unverträglichkeit**, **Reihenfolge**) erscheinen, wenn es ein Problem gibt; klick auf einen, um durch diese Mods zu springen.
- Die Werkzeugleiste behält nur, was du immer benutzt: [Suche](ui:modlist.search), [Alle / An / Aus](ui:modlist.filters), die Sortierung, [Auto-Sortierung](ui:modlist.autosort), [Rückgängig](ui:modlist.undo) / [Wiederholen](ui:modlist.redo) und die Knöpfe [Alle aktivieren](ui:modlist.enableAll) / [Alle deaktivieren](ui:modlist.disableAll). Der Rest steht unter [Mehr Filter](ui:modlist.more). Einfach hat seine eigene kurze Werkzeugleiste.
- Die Liste. Der grüne Balken oben ([LÄDT ZUERST](ui:modlist.loadsFirst)) ist der Platz für Bibliotheken; der gelbe Balken unten ([LÄDT ZULETZT](ui:modlist.loadsLast)) ist der Platz, an dem eine Mod jede Datei gewinnt, die sich zwei Mods teilen.
- Rechts das [Feld der gewählten Mod](ui:modlist.panel) (leer, bis du auf eine klickst). Mehr dazu unten, unter **Das Feld rechts**.

## Das Feld rechts

Oben, immer im Blick: das Bild der Mod (klick darauf, um es in voller Größe zu sehen), ob sie eine Karten-, Bibliotheks- oder Skript-Mod ist, woher sie kommt (Steam, reparierte Kopie, lokal...), ihr Name, ihre ID, ihr Autor und ihre Version, und die Knöpfe **Den Autor unterstützen** mit den Links, die ihr Autor ins Changelog oder in den Workshop geschrieben hat (Ko-fi, Patreon...), geöffnet in deinem Browser. Darunter ein Knopf, der sie an- oder ausschaltet und sagt, wo sie lädt, und **In Mods finden ansehen**.

Dann drei Reiter (der gewählte bleibt, wenn du die Mod wechselst):

- **Studio**: was die App über diese Mod in deiner Liste weiß.
  - **Notizen**: deine ganze Notiz (**Notiz bearbeiten** oder **Notiz hinzufügen**), deine Gruppen und die Profile, in denen sie ist, das aktive hervorgehoben.
  - **Was zu tun ist**: jede Warnung der Prüfung mit allem, was sie sagt, ob du handeln musst, ob es sich lohnt oder ob es nur gut zu wissen ist, und ihr Lösungsknopf. Gibt es nichts zu tun, sagt es das in Grün.
  - **Letzte Sitzung**: die Fehler oder Warnungen, die das Spiel aufgezeichnet hat (mit der letzten Zeile), wie lange sie zum Laden gebraucht hat und ihr Anteil an der Zeit des Spiels.
  - **Abhängigkeiten**: was sie braucht und welche Mods sie brauchen; klick auf eine, um zu ihrer Zeile zu gehen.
  - **Mod-Metadaten** (was ihre `mod.info` sagt, mit **Neuestes aus dem Changelog**) und **Klassen, die ihr Java ändert**, eingeklappt am Ende.
  - **Was zu tun ist** und **Letzte Sitzung** klappen mit einem Klick auf ihren Titel ein und bleiben so, wie du sie gelassen hast.
- **Workshop-Seite**: die Seite der Mod, ohne die App zu verlassen: Bilder und Videos, Abonnenten, Favoriten, Größe, Daten, Autor, Kategorien, die Artikel, die sie benötigt (grün, wenn du ihn hast: klick, um zu seiner Zeile zu gehen; gelb, wenn nicht: er öffnet sich unter Mods finden), und die ganze Beschreibung mit **Übersetzen**. Eine Mod, die nicht im Workshop ist, zeigt hier ihre eigene Beschreibung.
- **Kommentare**: die Kommentare auf ihrer Workshop-Seite, die neuesten zuerst, mit **Mehr laden**. Ist das Profil des Autors privat, zeigt Steam sie nicht, und das Feld sagt das.

## Die Spalte #

Die Nummer in jeder Zeile ist der Platz der Mod unter den Mods, die **an** sind: die Ladereihenfolge, die das Spiel liest, und dieselbe Nummer, die das Spiel zeigt. Eine Mod, die aus ist, zeigt **—** und ist ausgegraut, weil sie keinen Platz in der Ladereihenfolge hat. Ausgeschaltete Mods behalten ihren Platz in der Liste, also kommt eine meist dorthin zurück, wo sie war, wenn du sie anschaltest.

## Mods an- und ausschalten

- Klick auf das Kästchen einer Zeile, oder Rechtsklick und **Einschalten** / **Ausschalten** wählen.
- Braucht eine Mod andere Mods, listet ein Fenster auf, was mit ihr angeht (und was mit ihr ausgeht). Wähle **Alle N aktivieren** oder **Nur ...** für diese eine Mod allein.
- **Alle aktivieren** und **Alle deaktivieren** wirken nur auf die gerade gezeigten Zeilen (nach Suche und Filtern) und fragen vorher.
- [Rückgängig](ui:modlist.undo) / [Wiederholen](ui:modlist.redo) (die Pfeile daneben, oder Strg+Z / Strg+Y) gehen durch die hier gemachten Änderungen zurück und vor: Verschieben, Ziehen, Schalten, Sortieren. Jedes Profil hat seine eigenen, auch nach dem Schließen der App.
- Strg+Klick wählt mehrere Mods, Umschalt+Klick einen Bereich, Esc lässt sie los. Rechtsklick auf die gewählten: anschalten oder ausschalten, aus dem Profil nehmen oder ihre Workshop-Artikel deabonnieren.
- Ein offenes Entwurfspaket aus dem Mod-Merger lässt sich erst anschalten, wenn es gepackt ist.

## Die Ladereihenfolge ändern

- Zieh eine Zeile an ihrer Nummer und lass sie über oder unter einer anderen Zeile los. Versteckte Zeilen dazwischen werden berücksichtigt.
- Die Pfeilknöpfe rechts: ganz nach oben, eins hoch, eins runter, ganz nach unten. Hoch und runter tauschen mit der nächsten Mod der vollen Liste, die auch eine ausgeschaltete Mod sein kann.
- **Pos. #**: Gib eine Nummer ein und drück **Los** oder Enter. Die Mod geht an diesen Platz unter den Mods, die an sind.
- [Abhängigkeiten auto-sortieren](ui:modlist.autosort): setzt jede Mod hinter das, was sie benötigt, und hinter ihre `loadModAfter`-Mods, vor ihre `loadModBefore`-Mods und hinter die Mods, die deine eigenen Regeln nennen. Alles andere behält deine Reihenfolge; Pakete von PZ Mod Studio kommen ans Ende. Ein Fenster sagt, wie viele Mods verschoben wurden, mit **Rückgängig**.

## Gut zu wissen

- **Aktualisieren** durchsucht die Mod-Ordner neu, nachdem du abonniert oder deabonniert hast.
- Die Mod PZ Mod Studio Link bleibt in jedem Profil an und ist in der Liste ausgeblendet, solange ein Profil aktiv ist.
- Während das Spiel läuft, erreichen Änderungen von hier es im Hauptmenü (über die Mod Studio Link) oder mit **Mit PZ Mod Studio abgleichen** auf seinem Mods-Bildschirm.

## Siehe auch

- [Mods finden und die Tags lesen](help:mod-list-find): Suche, Filter, Sortierung und die Tags jeder Zeile.
- [Gruppen, Notizen und das Rechtsklick-Menü](help:mod-list-organize): ordne die Liste auf deine Art.
- [Frühere Versionen, frühere Listen und Voreinstellungen](help:mod-list-versions): zurückgehen nach einem Update oder einer Änderung.
- [Ladereihenfolge](help:load-order): wie das Spiel die Liste liest.
