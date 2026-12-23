---
id: health
version: 3
aliases: 
---
# Diagnostic

Le Diagnostic rassemble ce que l'app sait de vos mods, du jeu et du serveur. Quatre boutons en haut : [Vue d'ensemble](ui:health.part.overview), [Mods](ui:health.part.mods), [Jeu](ui:health.part.game) et [Serveur](ui:health.part.server). Il s'ouvre toujours sur la Vue d'ensemble ; chaque partie se souvient du dernier onglet consulté.

![Diagnostic sur l'onglet Vue d'ensemble, avec la prochaine étape et les constats classés selon ce qu'il faut faire](img:health)
*L'onglet Vue d'ensemble : la prochaine étape en haut, puis les constats regroupés selon ce qu'il faut en faire.*

## Vue d'ensemble et le Docteur

- En haut, une ligne dit si quelque chose dans vos mods empêche le jeu de tourner, compté comme Jouer le compte avant de demander. En dessous, **Étape suivante** : une chose à la fois, avec son bouton, **Pas maintenant** et **Pourquoi ?**. L'étape en cours d'un cycle de mise à jour se fait là même ; **Toutes les étapes**, plus bas, montre le reste.
- Les constats sont regroupés selon ce qu'il faut faire : **À faire maintenant**, **À vous de choisir** (une pré-version en fait partie), **Bon à savoir** et **Déjà réglé**. En Simple, À vous de choisir est un nombre avec **Afficher les facultatifs** ; en Dev, tous les groupes s'ouvrent et montrent leurs identifiants de règle.
- **Ça a marché ?** demande pour chaque correction après que vous avez joué, et pour chaque étape du Docteur. Un **Non** à une correction d'une erreur apprise sur ce PC ou connue de l'index, ou à la dernière étape du Docteur pour un plantage, fait proposer par Étape suivante la recherche par moitiés, avec le nombre approximatif de lancements qu'elle coûte. Un constat toujours là dit pourquoi quand l'application le sait : le jeu était ouvert au moment de la correction, ou la sauvegarde jouée depuis charge sa propre liste de mods.
- Ce que ce PC a appris tient en une ligne, avec les 3 dernières entrées du journal et un bouton **Journal** pour le reste. Tant que le jeu ou un serveur tourne, une ligne discrète pour chacun dit comment il va ; cliquez pour ouvrir cette partie.
- Ensuite, **le Docteur** : il demande ce qui ne va pas (**Le jeu plante ou ne démarre pas**, **Un mod ne marche pas**, **C'est lent**, **Autre chose**) et vous guide pas à pas avec ce que l'app sait déjà : ce que la vérification des mods a trouvé, les erreurs du Centre de surveillance et les fois où le jeu a manqué de mémoire. Quand une étape vous envoie ailleurs, en revenant vous retrouvez la même étape. **Recommencer** revient à la question.
- Le bouton [Diagnostic](ui:shell.diagnostics), tout en haut, ouvre cette page depuis n'importe quel écran. Quand un mod est sélectionné (Liste des mods) ou ouvert (sa fenêtre ou sa page du Workshop), il devient « Diagnostic du mod » et ouvre le diagnostic de ce mod dans une fenêtre.

## Diagnostic du mod

Tout ce que le Studio sait et a appris sur un mod, dans une fenêtre : s'il est activé dans votre profil et sa place dans l'ordre de chargement, les constats du Diagnostic à son sujet, ce que ce PC a appris de vos parties, l'index du Studio, le multijoueur, la vérification de l'API Lua, la pré-version et ses versions conservées. Chaque partie mène à sa place complète (**Liste des mods**, **Diagnostic**, **Page du Workshop**, **Vérification de la pré-version**).

- Ouvrez-le avec le bouton [Diagnostic](ui:shell.diagnostics) quand un mod est sélectionné ou ouvert (il affiche alors **Diagnostic du mod**), ou par un clic droit sur un mod dans la Liste des mods ou sur une carte du Workshop dans Parcourir les mods > **Diagnostic**.
- Pour un mod du Workshop que vous n'avez pas, il répond à **Peut-il fonctionner dans (profil) ?** point par point, chacun marqué **Connu** (lu directement dans les données), **Probable** (ce que les données indiquent, pas un test) ou **Inconnu** (aucune donnée dans un sens ni dans l'autre). Jamais un simple oui.

## Quelle build il vérifie

À côté du titre, le Diagnostic nomme la build qu'il vérifie. Avec la stable et la pré-version sur ce PC (voir [Stable et pré-version](help:play-builds)), il affiche **Vérifié pour 42.xx** avec un interrupteur pour choisir la build : par défaut, celle que votre dossier Zomboid joue vraiment. Une build que votre dossier Zomboid ne joue pas est un aperçu : aucune copie corrigée n'est faite ni retirée pour elle, et une ligne le dit. Pendant que Steam est sur la pré-version, une ligne de plus nomme les fichiers laissés dans le dossier du jeu que Steam n'y a pas mis.

## Bon à savoir

- Les corrections dans **Mods** sont enregistrées dans la liste de mods du profil actif.
- Les fichiers fusionnés et les correctifs du shim prennent effet au prochain démarrage du jeu.
- « Remplit la console » se mesure sur le `console.txt` de la dernière session, donc cela se met à jour après que vous avez joué.
- Cliquer sur une pastille de problème dans la Liste des mods ouvre cet écran sur cette ligne.

## Voir aussi

- [Vérifier vos mods](help:health-mods) : la partie **Mods** : onglets, boutons de correction, sécurité et temps par mod.
- [Ce que signifie chaque problème](help:health-problems) : les codes des lignes.
- [Le Docteur et ce que ce PC apprend](help:health-doctor) : la discussion, le cerveau et la carte de Studio Link.
- [Le jeu et le serveur](help:health-game) : mémoire, démarrage, images, disque et le serveur.
- [Centre de surveillance](help:monitor) : le journal du jeu pendant qu'il tourne.
- [Copies corrigées](help:fixed-copies) : ce que fait **Faire une copie corrigée**.
