---
id: mod-kinds
version: 2
aliases: types de mods, où sont les mods, où vivent les mods, dossier workshop, dossier mods, mods locaux
---
# Où vivent les mods

Le jeu lit les mods à deux endroits : le dossier Workshop de Steam et `Zomboid/mods`. Le type de chaque mod décide où il se trouve, qui le tient à jour et si le jeu le charge. [Montre-moi](show:open.modKinds)

![La carte des dossiers, avec les données du Studio, le dossier Zomboid et le dossier Workshop](img:folder-map)
*Où le jeu et le Studio gardent leurs affaires sur un PC, comme la carte des dossiers du Studio les dessine.*

## Types et lieux

| Type | Lieu | Qui le met à jour | Le jeu le charge |
| --- | --- | --- | --- |
| Workshop (Steam) | Le dossier Workshop de Steam | Steam, tout seul | Oui |
| Dossier mods | `Zomboid/mods` | Personne : ils restent comme on les a mis | Oui |
| Tes propres mods, liés | Un lien dans `Zomboid/mods` vers ton dossier | Toi | Oui |
| Les mods du Studio | `Zomboid/mods` | Le Studio | Oui |
| [Copies de mods du Workshop](wiki:fixed-copies) | `Zomboid/mods` | Personne : elles restent vieilles quand Steam met à jour | Oui |
| [Versions gardées](wiki:kept-versions) | `Zomboid/PZModStudio_Versions` | Le Studio | Non |

> Un lien ressemble à un dossier, mais ses fichiers sont ailleurs. Supprimer un lien ne supprime que le lien.

## Si un dossier bouge

- **Le dossier d'un mod est renommé ou déplacé ?** Le jeu trouve un mod par l'id qu'il contient, pas par le nom du dossier : renommer ne change rien. Le sortir de `Zomboid/mods` le cache au jeu et au Studio. Ne touche pas aux dossiers du Workshop : ils sont à Steam.
- **Le dossier Zomboid bouge ?** Indique au Studio le nouvel endroit dans les Paramètres : il adopte les données qu'il y garde. Si une jonction reste à l'ancien endroit, les deux la suivent. Voir [la carte des dossiers](wiki:folders).

## Si quelque chose disparaît

- **Tu te désabonnes d'un mod du Workshop ?** Steam supprime son dossier et le mod quitte tes listes à la prochaine vérification. Une sauvegarde qui l'utilisait peut perdre ses éléments. Une version que le Studio a gardée reste.
- **Une copie est supprimée ?** Le jeu rejoue l'original du Workshop, si tu y es encore abonné. Rien d'autre ne change.
- **Une version gardée est retirée ?** Le mod et ta partie actuelle restent tels quels. C'est définitif : tu ne peux plus revenir à cette version.
