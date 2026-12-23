---
id: health-mods
version: 1
aliases: vérification des mods, corriger les problèmes, boutons de correction, bilan, onglet conflits, onglet sécurité, temps par mod, profileur
---
# Vérifier vos mods

La partie **Mods** du Diagnostic vérifie vos mods actifs comme le jeu les lit, et liste chaque problème trouvé avec un bouton pour le corriger. Elle regarde ce que votre build peut charger, les prérequis manquants ou désactivés, l'ordre de chargement, les mods incompatibles, les fichiers que deux mods modifient tous les deux, et les mods qui ont rempli la console lors de votre dernière partie. [Montre-moi](show:module.HEALTH)

## En haut

- Votre **Build du jeu** et le nombre de mods actifs.
- **Notes du Studio** (par exemple **Notes du Studio : 22 mods**) : les règles d'ordre de chargement, les paires incompatibles et les problèmes connus que l'app contient. Quand vous avez marqué des avertissements avec **N'arrive plus**, un bouton à côté dit combien et les réaffiche tous.
- [Revérifier](ui:health.recheck) relance la vérification. Elle se lance aussi d'elle-même quand votre liste change.

Si rien ne va mal, vous voyez **Aucun problème trouvé dans vos N mods actifs.**

## Les cinq onglets

Les trois premiers disent combien de lignes demandent quelque chose :

- [À faire maintenant](ui:health.tab.problems) : ce qui casse le jeu ou le cassera (prérequis manquants ou désactivés, ordre de chargement, mods que votre build ne peut pas charger, paires incompatibles). [Corriger N problème(s) automatiquement](ui:health.fixAll) se trouve ici. Replié en dessous : ce que le Studio a déjà corrigé et ce qui est seulement bon à savoir.
- [Conflits](ui:health.tab.conflicts) : deux mods qui fournissent le même fichier, objet, recette ou texte ; le jeu en utilise un, et lequel, c'est à vous de choisir. **Fusionner N fichiers automatiquement** se trouve ici.
- [Sécurité](ui:health.tab.security) : ce qu'un mod pourrait faire au-delà du modding (voir plus bas).
- [Bilan](ui:health.tab.audit) : votre liste mod par mod, chacun sous un verdict : **Cassé**, **À choisir**, **Inutile**, **À vérifier** ou **À garder**. Cliquez sur un mod pour voir pourquoi, et sur **Aller** pour aller à l'avertissement.
- [Temps par mod](ui:health.tab.modtime) : quels mods ralentissent le jeu pendant que vous jouez (voir plus bas).

## Une ligne

Chaque ligne montre le mod, ce qui ne va pas, un code court (comme `missing_dependency` ; [ce que signifie chaque code](help:health-problems)) et ses boutons de correction à droite. **Copier pour un assistant** copie la ligne avec une question, à coller dans n'importe quel assistant de discussion ; rien n'est envoyé depuis le Studio. Une pastille de problème dans la Liste des mods ouvre l'onglet qui la contient.

## Que faire de chaque ligne

Chaque ligne dit l'une de quatre choses, comme dans la Liste des mods :

- **Vous devez agir** : le jeu casse ou ne charge pas le mod tant que vous ne faites rien. Commencez ici.
- **À faire** : ça marche, mais ça vaut la peine d'être corrigé (mauvais ordre, une mise à jour pas encore téléchargée, un mod qui remplit la console). Le bouton dit ce qu'il change.
- **Bon à savoir** : rien à faire, juste pour info (deux mods définissent la même chose, des mods mis à jour depuis votre dernière partie).
- **Déjà corrigé par le Studio** : n'y touchez pas, c'est ainsi que ça fonctionne (une copie corrigée, un fichier dans votre paquet). Chacun peut être annulé si besoin.

Chaque section se replie en cliquant sur son titre.

## Les boutons de correction

- **Activer X** ou **Désactiver X** : active ou désactive un mod. La désactivation demande d'abord ; le mod reste installé.
- **Placer X avant Y** : change l'ordre de chargement. Sur une ligne « à vous de choisir » (deux mods définissent la même chose), il devient **Utiliser plutôt la version de Y**.
- **Retirer X de la liste** : enlève une entrée de la liste.
- **Chercher « X » sur le Workshop** et **Ouvrir la page du Workshop** : ouvrent le Workshop de Steam dans votre navigateur.
- **Faire une copie corrigée** : fait une copie adaptée d'un mod du Workshop dans `Zomboid/mods` pour votre build. Le résultat montre ce qui a été changé et ce qui peut encore casser. Lancez le jeu depuis le Studio pour qu'il utilise la copie. **Revenir à l'original** retire la copie.
- **Garder votre version** : enregistre le mod tel qu'il est aujourd'hui, avant qu'une mise à jour du Workshop n'arrive. Vous pouvez la remettre depuis la Liste des mods (clic droit, Versions conservées).
- **Fusionner automatiquement** et **Ouvrir dans la Fusion** : règlent un conflit de fichier ou de définition dans votre paquet de correctifs, qui se charge en dernier.
- **Retirer du paquet** : retire un fichier de votre paquet de correctifs, après confirmation ; le jeu relit le fichier du mod lui-même au prochain lancement.
- **Activer le correctif X du shim** : active un correctif du shim Build 42 dont un problème connu a besoin.

Une ligne verte confirme chaque modification, avec **Enregistré dans votre liste de mods.**

## En corriger plusieurs à la fois

- **Corriger N problème(s) automatiquement** active les prérequis manquants et avance des mods là où il le faut. Il ne désactive jamais rien et saute les lignes « à vous de choisir ». Il demande d'abord, et la Liste des mods peut l'annuler.
- **Fusionner N fichiers automatiquement** fusionne dans votre paquet de correctifs chaque fichier en conflit qui n'a pas de modifications qui se chevauchent. Les fichiers où les deux mods modifient les mêmes lignes sont listés pour que vous décidiez dans la Fusion.

## Sécurité

L'onglet **Sécurité** liste ce qu'un mod pourrait faire au-delà du modding, d'après ses fichiers : programmes ou scripts qu'il contient, Java capable de lancer des programmes ou d'accéder à internet, et Lua qui appelle ce que les scripts du jeu lui-même n'appellent jamais. Rien de tout cela n'est un verdict : beaucoup de mods font ces choses pour de bonnes raisons. La plupart des lignes sont des Infos ; un Avertissement marque un motif qu'aucun mod n'a de bonne raison d'avoir. La ligne d'un mod du Workshop a **Ouvrir la page du Workshop**.

## Temps par mod

Dans **Mods** > **Temps par mod** : quels mods ralentissent le jeu pendant que vous jouez. **Mesurer** place un petit mod du Studio (PZ Mod Studio Profiler) en premier dans votre liste de mods et dans la dernière sauvegarde jouée ; lancez le jeu (redémarrez-le s'il était ouvert) et jouez quelques minutes comme d'habitude. Chaque gestionnaire d'événement de chaque mod est chronométré par le jeu et additionné par mod : la part du temps réel qu'il a prise, les millisecondes par seconde, et son plus long appel (un appel long, c'est un gel que vous voyez). Ouvrez une ligne pour voir les gestionnaires qui coûtent le plus, avec leur fichier et leur ligne. **Arrêter la mesure** retire le profileur de la liste et de la sauvegarde ; les derniers chiffres restent.

Les fenêtres, barres et actions chronométrées d'un mod comptent aussi (comme Class:render, Class:update) ; chaque fonction ne compte que son propre temps. Le profileur ajoute un peu de temps à chaque gestionnaire, alors arrêtez-le quand vous avez fini.

## Voir aussi

- [Diagnostic](help:health) : la vue d'ensemble, le Docteur et la build qu'il vérifie.
- [Ce que signifie chaque problème](help:health-problems) : les codes des lignes.
- [Liste des mods](help:mod-list) : les mêmes lignes en pastilles, et que faire de chacune.
- [Fusion](help:merger) : réglez un conflit de fichier dans votre paquet de correctifs.
