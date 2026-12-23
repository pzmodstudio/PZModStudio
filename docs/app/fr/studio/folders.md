---
id: folders
version: 2
aliases: carte des dossiers, liens, jonction, pont
---
# La carte des dossiers

Une carte en lecture seule de l'endroit où le Studio et le jeu gardent leurs affaires sur ce PC, avec les tailles et qui s'occupe de chaque endroit. Rien dedans ne déplace quoi que ce soit. [Montre-moi](show:open.folderMap) l'ouvre avec les vrais emplacements.

![La fenêtre de la carte des dossiers avec les données du Studio, le dossier Zomboid avec ses mods et parties, et le dossier Workshop](img:folder-map)
*La carte des dossiers : chaque ligne donne la taille, qui gère l'endroit et si le jeu le charge.*

## Lire la carte

Elle s'ouvre depuis la carte du dossier du Studio dans les Paramètres, ou depuis la fenêtre **Types de mods** de la Liste des mods (voir [Où vivent les mods](wiki:mod-kinds)). Les tailles affichent « pas encore mesuré » jusqu'à ce que tu appuies sur **Mesurer à nouveau**, qui compte les fichiers et peut prendre du temps. **Détails**, sous une ligne, montre le chemin complet.

## Liens

Une entrée de `Zomboid/mods` peut être un lien : elle ressemble à un dossier, mais les fichiers sont ailleurs. Tes propres mods sont liés ainsi, depuis le dossier où tu travailles dessus. La carte les signale. Supprimer un lien ne supprime que le lien, pas le dossier vers lequel il pointe.

## Le pont

Quand le dossier Zomboid se trouve sur un autre disque, un pont (une jonction) à l'endroit habituel envoie le jeu et le Studio vers le vrai dossier. Rien d'autre ne change. La carte le signale, et il se met en place dans les Paramètres : [Montre-moi](show:spot.settings.app.bridge).

## Le dossier du Studio

Le Studio garde ses affaires (réglages, profils, notes, sauvegardes, versions gardées, cache) à part de ce que lit le jeu. L'endroit se choisit dans les Paramètres : [Montre-moi](show:spot.settings.app.studioHome). Le déplacer copie et vérifie chaque fichier avant que l'ancien dossier disparaisse.
