---
id: field-map
part: modding
version: 3
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, Créer une carte de test
related: maps, developer, field-release
---
# Créer une carte de test

Project Zomboid 42.23.0 · Partie de test

Ouvrez Cartes dans Développeur. Notez version, éditeurs, dossier de tuiles et taille des cellules. Séparez sources et export.

## Des éditeurs au jeu

Dans Développeur → Cartes, sélectionnez le dossier de chaque programme. Si vous avez deux versions, vérifiez les chemins avant le lancement. Studio lance les éditeurs. Ouvrez BuildingEd depuis TileZed. Utilisez les outils et les tuiles de la bonne version. Une cellule mesure 300 × 300 cases en B41 et 256 × 256 en B42. Ne redimensionnez pas un monde existant pour le convertir.

Séparez Buildings, TmxWorld et Output. Indiquez le même dossier de tuiles aux deux éditeurs. Enregistrez une pièce avec une porte extérieure au format .tbx. Dans WorldEd, créez un monde d’une cellule, convertissez les images du terrain et de la végétation avec BMP to TMX et ouvrez le .tmx dans TileZed. Utilisez la palette de l’éditeur. Placez le bâtiment, enregistrez et lancez Generate Lots vers Output. Copiez uniquement les fichiers de carte exportés dans le mod de test.

Si tout est rouge ou si des textures manquent, vérifiez le chemin et la version des tuiles. Si le bâtiment disparaît après l’export, vérifiez les coordonnées et régénérez la cellule. Ne diffusez que vos créations ou les ressources autorisées.

Si le journal signale l’absence de objects.lua, vérifiez l’export des zones de la carte. Notre monde de test s’est ouvert sans ce fichier. Contrôlez les zones séparément avant de valider l’export.

## À essayer

Créez une pièce dans BuildingEd, vérifiez portes et murs dans TileZed et placez-la dans WorldEd. Exportez sous common/media/maps/FieldLabTown. Vérifiez map.info, spawnpoints.lua et lots.

## Points à vérifier

Vérifiez les chevauchements. Traversez la porte dans un monde neuf puis rechargez. Vérifiez les tuiles avant de déplacer la carte.

Pour la cellule 42,40 cherchez 42_40.lotheader, world_42_40.lotpack et chunkdata_42_40.bin. En B42 le point local 15,28 se trouve en 10767,10268 (42 × 256 + 15, 40 × 256 + 28). Vérifiez le dossier de carte dans la sauvegarde avant de réexporter.

La détection de map.info ne garantit pas le chargement de la cellule. Vérifiez les cartes de la sauvegarde et la première erreur. Si duplicate RoomDef.metaID apparaît, cherchez les exports superposés et les pièces en double avant de déplacer le départ.

Lors du test en 42.23.0, le dossier de version seul permettait de lire les données mais Continuer signalait une carte absente. Une seule copie dans common/media/maps/FieldLabTown a réussi la vérification. Relancez et contrôlez la liste du monde. Ne validez pas cet avertissement sur votre seule sauvegarde.

## Pour continuer

- [Cartes](help:maps)
- [Développeur](help:developer)
- [Mettre à jour son mod](help:field-release)
