---
id: field-assets
part: modding
version: 3
order: 19
aliases: FMOD, Blender, animation, model, modelos, sonido, vehículos, textures, Modèles de véhicules, animations et sons
related: game-vehicles, monitor, field-release
---
# Modèles de véhicules, animations et sons

Project Zomboid 42.23.0 · Partie de test

Utilisez vos propres ressources dans un mod séparé. Suivez le script d’un véhicule vers son modèle, ses textures et sons. Notez axes et échelle.

Gardez le fichier Blender modifiable hors du mod. Exportez une forme simple avec un repère à l’avant et votre propre texture. Comparez l’échelle et l’orientation en jeu. Si le repère est inversé, vérifiez les axes d’export avant de déplacer les roues. Modifiez un seul réglage par essai et gardez le dernier export fonctionnel.

## À essayer

Testez le modèle immobile. Comparez roues et pivots de portes des deux côtés. Ajoutez une animation puis un son. Vérifiez chemin et casse.

## Points à vérifier

Entrez et sortez deux fois. Pour un son doublé vérifiez les événements. Pour une porte décalée vérifiez le pivot. Redémarrez et comparez la dernière version stable.

En 42.23 consultez media/scripts/generated/vehicles/vehicle_car_normal.txt. Distinguez le script Base.CarNormal du modèle Vehicles_CarNormal. Testez votre identifiant avec le modèle original avant de modifier la géométrie.

## Pour continuer

- [Véhicules et entretien](help:game-vehicles)
- [Centre de surveillance](help:monitor)
- [Mettre à jour son mod](help:field-release)
