---
id: make-a-mod
version: 2
aliases: neue Mod, erste Mod, eine Mod erstellen, eine Mod machen, Mod-Ordner, mod.info
---
# Eine Mod machen

Der Entwickler-Bildschirm legt die Ordner und Dateien einer neuen Build-42-Mod in `Zomboid/mods` an, bereit zum Ausfüllen. [Zeig es mir](show:dev.new)

## Die Schritte

1. Öffne den Reiter **Neue Mod**.
2. Fülle **Name**, **ID** (der Ordner und der Listeneintrag: Buchstaben, Ziffern, `_` und `-`; sie folgt dem Namen, bis du sie änderst), **Autor** und **Beschreibung** aus.
3. Hak **Auch Build 41** an, wenn die Mod auch auf Build 41 funktionieren soll.
4. Drück **Anlegen**.

## Was es anlegt

Die Mod wird so angelegt, wie Build 42 sie liest: `42/mod.info`, die Ordner `42/media/lua/client`, `server` und `shared`, `42/media/scripts`, `common/media/lua`, ein Poster zum Ersetzen und eine Lua-Datei, die den Namen der Mod ausgibt, wenn das Spiel sie lädt. Es lehnt eine ID ab, die kein einfacher Name ist, oder einen Ordner, der schon existiert.

## Nach dem Anlegen

**Ordner öffnen** öffnet ihn im Windows Explorer, und die neue Mod wird in [Entwickler](wiki:developer) als die gewählt, an der du arbeitest. Schalte sie in der Mod-Liste an, wenn sie fertig ist.

## Weiter

- [Werkstatt · Papieretikett](help:field-lab)
- [Rezept erstellen](help:field-recipe)
