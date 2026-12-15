---
id: hub
version: 1
aliases: 
---
# Der Hub

Im Hub öffnet sich das Studio: eine Tafel aus Karten mit deinen Mods, Profilen, Ordnern, dem Platz, den sie belegen, und den News des Spiels, mit oder ohne Profil. In der Modulspalte heißt er **Start** (Alt+Pos1 von überall). Er zeigt und misst nur: Nichts darauf ändert deine Mods, bis du einen Knopf drückst.

## Was du siehst

- Oben **Dein Zomboid heute**: das aktive Profil, wie viele Mods es an hat und wie viele Befunde dich brauchen (oder „nichts, was dich braucht“).
- Darunter [Erste Schritte](ui:hub.firstSteps), solange noch etwas fehlt.
- Dann [die Tafel](ui:hub.screen): eine Karte pro Thema.

In Einfach behält der Hub oben **Spielen**, **Fortsetzen** und die Prüfung, wie der alte Startbildschirm, mit einer kleineren Tafel darunter. Vollständig zeigt die ganze Tafel. Mit dem Schalter **Dev** an (unten in der Seitenleiste, in Vollständig) kommen der MCP-Server und die letzten Konsolenzeilen dazu.

## Noch kein Profil

Ohne Profil zeigt der Hub trotzdem, was er auf deinem PC gefunden hat: die Mods auf der Festplatte und ihren Platz, deine Ordner, Steam. Eine Karte, **Zum Start fehlt ein Profil**, erstellt eins: **Die Liste des Spiels nehmen** (die Mods, die das Spiel jetzt an hat), **Aus einer Workshop-Kollektion** (füge den Link der Kollektion ein; das Profil bekommt die Mods daraus, die du schon hast, den Rest kannst du in Mods finden abonnieren) oder **Von Grund auf**. Gibt es schon Profile, öffnet **Ein Profil wählen** die Profile. Karten, die ein Profil brauchen, liegen bis dahin verdeckt.

## Erste Schritte

Eine Checkliste dessen, was das Studio noch braucht, jeder Punkt aus dem echten Zustand gelesen, mit seinem eigenen Knopf:

- der Spielordner und dein Zomboid-Ordner;
- Steam offen und angemeldet (**Erneut prüfen** schaut noch einmal nach);
- ein aktives Profil;
- ein eigenes Aussehen (optional).

Sie zählt mit („3 von 5“). Sobald alles erledigt ist, verschwindet sie von selbst; ihr X blendet sie für immer aus.

## Die Karten

- **Deine Sammlung**: wie viele Mods auf deinem PC sind und in diesem Profil an sind, und was sie auf der Festplatte belegen, aufgeteilt in Workshop und `Zomboid/mods`. Ein Balken zeigt, was **In Gebrauch**, **Nur aus aufbewahrt**, **Von nichts genutzt** und **Frühere Versionen aufbewahrt** ist; „lassen sich freigeben“ führt zu Diagnose > Speicher. **Erneut messen** misst noch einmal.
- **Deine Ordner**: die eigenen Ordner des Studios (Backups, Cache, Logs) und der freie Platz jedes Laufwerks.
- **Konten**: ob Steam läuft.
- **Deine Woche mit dem Studio**: Spiele der letzten 7 Tage, die, die schiefgingen, neue Fehler, was der Doktor gelernt hat, angewendete Lösungen und ob sie gewirkt haben, Abstürze.
- **Profile**: jedes mit seinen aktiven Mods, seiner Größe und wie sein letztes Spiel auf diesem PC endete.
- **Favoriten**: die mit Stern markierten Mods des aktiven Profils, an oder aus.
- **Server**: deine Server, laufend oder aus.
- **Der Doktor**: was er zuletzt gelernt hat, und **Den Doktor fragen**.
- **Live**: während das Spiel läuft, sein Zustand, sein langsamster Frame und die Fehler der Sitzung.
- **Notizen**, **Kalender** und **Rechner**: kleine eigene Werkzeuge. Notizen bleiben auf diesem PC.
- **Spiel-News** und **Stabil und Pre-Release**: siehe unten.

## Karten verschieben und ändern

- Zieh eine Karte an ihrem Titel, um sie zu verschieben.
- **⋯** auf einer Karte ändert ihr Aussehen: **Rahmen** (Glas, einfaches Feld, Papier, Mappe, Klemmbrett, alter Monitor, Funkgerät oder **Wie das Design**), **Transparenz** und **Größe** (klein, mittel, breit, ganze Breite). **← Früher** und **Später →** verschieben sie um einen Platz; **Diese Karte entfernen** nimmt sie von der Tafel.
- **Karte hinzufügen** legt eine Karte auf die Tafel: eine, die du entfernt hast, oder eine, die anfangs fehlt (zum Beispiel den Rechner). Ein Rechtsklick auf den Hintergrund zwischen den Karten bietet dasselbe an, nach **Aussehen…** (Hintergrund und Felder des Hubs).
- Einfach, Vollständig und Vollständig mit den Entwickleroptionen merken sich jeweils ihre eigene Tafel.

## Spiel-News

Die Karte [Spiel-News](ui:hub.news) zeigt die offiziellen News von Project Zomboid aus Steam und die Builds, die erschienen sind:

- **Stabil** und **Pre-Release**, mit ihren Build-Nummern, wenn SteamCMD auf diesem PC ist (ohne es kommen die Versionen nur aus den Titeln der News, und das wird gesagt), und **Dein Spiel**: aktuell, oder Steam hat einen neueren Build dafür.
- **Im Webbrowser weiterlesen** öffnet eine Meldung. **Aktualisieren** fragt erneut; sonst wird Steam höchstens alle 3 Stunden gefragt. Offline zeigt die Karte die News, die sie aufbewahrt hat, mit ihrem Datum.
- Wenn etwas passiert (eine neue Pre-Release, ein Build wird stabil, dein Spiel aktualisiert sich), sagt die Karte das in einer Zeile mit der Zahl der erledigten Schritte, und **In Neuigkeiten öffnen** führt zu den geführten Schritten: siehe [Neuigkeiten](help:whats-new).

Die Karte **Stabil und Pre-Release** sagt, wenn eine Pre-Release erschienen ist, und öffnet das Fenster, in dem du beide Builds behältst: siehe [Stabil und Pre-Release](help:builds).

## Woanders öffnen

Einstellungen > Die App > [Was soll sich beim Start des Studios öffnen?](ui:settings.app.start) kann statt des Hubs einen Bildschirm eines Profils öffnen. Siehe [App-Einstellungen](help:settings).
