---
id: java-permissions
part: studio
version: 1
aliases: ZombieBuddy, Viewpoint, JAR, Java, Shift, Frozen, deny-new, Studio Guardian
related: play-builds, servers-host, health-problems
---
# Autorisations Java · ZombieBuddy

## Studio Guardian

Depuis sa fiche, analysez un mod installé sans exécuter son code. Studio analyse les abonnements dont il détecte l’installation et affiche les rapports dans Diagnostics. Il compare les deux dernières versions entièrement analysées sur ce PC. Un domaine dans le code ne prouve pas une connexion. En cas de doute, laissez le mod désactivé.

Dans Diagnostics, ouvrez Studio Guardian pour le profil actif. Examinez les empreintes et les dépendances. Enregistrez une référence pour comparer au lancement normal de la version Steam via Studio. Un changement mérite un examen sans prouver la présence de logiciels malveillants. Oubliez la référence pour arrêter la comparaison. Les versions gelées, préversions et serveurs nécessitent des vérifications distinctes.

Comparez les fichiers Java et natifs avec un ami. Vérifiez les identifiants, noms relatifs et empreintes avant le partage. Une correspondance ne garantit ni la sécurité ni des profils identiques. Si proposé, créez un profil de test inactif sans les mods indiqués, leurs dépendants et les paquets de fusion. Utilisez un nouveau monde. L’installation et le lanceur restent partagés.

## Avant de jouer

Ouvrez le menu Jouer et choisissez **Autorisations Java**. Vérifiez le profil et la version. La pré-version lit la liste de son propre dossier. Un serveur local utilise sa propre liste de mods, qui peut être différente.

## Lire la liste

**Fichier différent** signifie qu’une autorisation antérieure du même identifiant ne couvre pas ce contenu. **Sans décision** indique qu’aucune autorisation n’a été trouvée pour ce fichier. **Refusé** correspond à une décision enregistrée. Si le fichier est illisible, vérifiez l’installation et la compatibilité. Dépliez les dépendances pour repérer les extensions concernées.

## Après un changement de version

Une copie figée conserve le jeu. Le Workshop peut toujours mettre à jour les mods. Changer de branche, restaurer un mod ou passer d’une copie locale à celle du Workshop peut changer le JAR choisi. Revenir à la version stable ne restaure pas forcément les mêmes fichiers. Une autorisation pour le même identifiant et le même contenu peut rester valable.

## Vérifier et tester

1. Fermez le jeu. Lancez le client avec les mods choisis et maintenez Maj pendant le chargement. Dans ZombieBuddy, vérifiez l’auteur et la provenance de chaque fichier. En cas de doute, ne l’autorisez pas. Enregistrez votre décision pour la réutiliser. Studio ne modifie jamais ce fichier.
2. Fermez le client, vérifiez à nouveau puis démarrez le serveur. Chaque ami vérifie les autorisations sur son PC. Importer un profil ou un paquet Merger ne donne aucune autorisation. En cas d’échec, cherchez `[ZB]` et l’identifiant du mod dans le moniteur. Une incompatibilité ou une signature invalide peut bloquer même un fichier autorisé.
