---
id: mod-kinds
version: 1
aliases: 
---
# Types de mods

Où se trouve chaque type de mod sur ce PC, qui le tient à jour et si le jeu le charge. [Montre-moi](show:open.modKinds)

## Workshop (Steam)

Les mods auxquels tu es abonné. Steam les télécharge et les met à jour tout seul.

- **Type et lieu**: Le dossier Workshop de Steam (steamapps/workshop/content/108600)
- **Qui le met à jour**: Steam, tout seul
- **Le jeu le charge**: Oui

## Dossier mods

Les mods mis dans Zomboid/mods à la main ou par un autre outil. Rien ne les met à jour.

- **Type et lieu**: Zomboid/mods
- **Qui le met à jour**: Personne : ils restent comme on les a mis
- **Le jeu le charge**: Oui

## Tes propres mods, liés

Les mods que tu fabriques. L'entrée dans Zomboid/mods pointe seulement vers leur vrai emplacement.

- **Type et lieu**: Un lien dans Zomboid/mods vers un autre dossier
- **Qui le met à jour**: Toi : le vrai dossier est le tien
- **Le jeu le charge**: Oui

## Les mods du Studio

Des petits mods que le Studio ajoute et met à jour pour que le jeu et le Studio puissent se parler.

- **Type et lieu**: Zomboid/mods
- **Qui le met à jour**: Le Studio
- **Le jeu le charge**: Oui

## Copies de mods du Workshop

Une copie d'un mod du Workshop. Elle ne se met pas à jour : quand Steam met à jour l'original, la copie reste ancienne.

- **Type et lieu**: Zomboid/mods
- **Qui le met à jour**: Personne : quand Steam met à jour l'original, la copie reste en arrière
- **Le jeu le charge**: Oui

## Versions conservées

Des anciennes versions de tes mods du Workshop, conservées par le Studio. Le jeu ne les charge pas.

- **Type et lieu**: Le dossier de versions du Studio (Zomboid/PZModStudio_Versions)
- **Qui le met à jour**: Le Studio, tout seul
- **Le jeu le charge**: Non

## Que se passe-t-il si…

- **Un dossier de mod est renommé ou déplacé ?** Le jeu retrouve un mod grâce à l'id qu'il contient, pas grâce au nom de son dossier : renommer un dossier dans Zomboid/mods ne change donc rien. Le sortir de Zomboid/mods le cache au jeu et au Studio. Ne touche pas aux dossiers du Workshop : ils appartiennent à Steam, qui peut les retélécharger.
- **Le dossier Zomboid déménage ?** Indique au Studio le nouvel emplacement dans les Paramètres : il reprend les données qu'il y garde (profils, notes, versions conservées). Si une jonction reste à l'ancien emplacement, le jeu et le Studio la suivent jusqu'au vrai dossier.
- **Tu te désabonnes d'un mod du Workshop ?** Steam supprime son dossier, et le mod disparaît de tes listes à la prochaine vérification. Une sauvegarde qui l'utilisait peut perdre ses éléments. Une version que le Studio en a conservée reste.
- **Une copie est supprimée ?** Le jeu rejoue l'original du Workshop, si tu y es encore abonné. Rien d'autre ne change.
- **Une version conservée est supprimée ?** Le mod et ta partie actuelle ne changent pas. C'est définitif : tu ne peux plus revenir à cette version.
