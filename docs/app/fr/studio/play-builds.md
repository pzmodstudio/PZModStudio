---
id: play-builds
version: 1
aliases: figer la stable, changer de branche, dossier de la pré-version, prêt pour 42, build du jeu
---
# Changer de build

Jouez la build stable et la pré-version sur le même PC sans que l'une gâche l'autre. Le Studio garde une copie figée de la build que vous voulez garder, l'installation de Steam prend l'autre, et chaque build a son propre dossier de données. Pour savoir ce qu'est chaque build, voir [Stable et pré-version](help:builds).

Ouvrez-la depuis [le menu de Jouer](ui:shell.play) (la flèche à côté) > **Stable et pré-version…**, ou depuis la carte **Stable et pré-version** du Hub. Quand une nouvelle pré-version sort, [Nouveautés](help:whats-new) vous fait passer par les mêmes étapes, dans l'ordre.

## Ce que vous voyez

En haut, ce que Steam a installé maintenant (la stable, ou une branche et sa version). Puis, dans cet ordre :

- **Figer ma stable** : une copie de la build d'aujourd'hui.
- **Passer Steam sur (branche)** : les étapes pour changer de branche dans Steam.
- **Le dossier de données de la pré-version**.
- **Prêt pour la 42.xx ?** : vos mods, un par un.

## Figer ma stable

Une copie de la build que Steam a maintenant, gardée par le Studio. L'installation de Steam est seulement lue, jamais modifiée.

1. Appuyez sur **Figer ma stable (version)…**.
2. Le Studio montre **Où** elle va (**Choisir un autre endroit** en choisit un autre), la taille mesurée et l'espace libre sur ce disque, avant que quoi que ce soit ne soit copié.
3. Choisissez comment : **Tout copier** (la copie est autonome) ou **Partager les fichiers inchangés avec l'installation Steam** (liens physiques : la copie elle-même prend bien moins de place ; seulement sur le même disque que le jeu ; les fichiers que le jeu ou les mods modifient sont toujours de vraies copies).
4. **Faire la copie**. Chaque fichier est vérifié après la copie. **Annuler** l'arrête et supprime la copie à moitié faite.

## Entretenir une copie figée

Une copie figée montre sa taille et son âge : quand la branche de Steam avance, elle le dit. **Rafraîchir** fige la plus récente, **Vérifier la copie** la compare à ce qu'elle était au moment d'être figée, **Supprimer** l'efface pour de bon (il demande d'abord ; l'installation de Steam et vos sauvegardes ne sont pas touchées).

## Changer de branche dans Steam

Le Studio ne peut pas changer la branche de Steam à votre place : vous le faites dans Steam, et la fenêtre montre les étapes.

1. **Ouvrir Steam**.
2. Dans la Bibliothèque, clic droit sur Project Zomboid > **Propriétés** > **Bêtas** (« Versions du jeu et bêtas »).
3. Choisissez la branche nommée dans la fenêtre (ou **Aucune** pour revenir à la stable).

Le Studio surveille l'état de Steam et montre le téléchargement à mesure qu'il avance, jusqu'à ce qu'il dise **Terminé**. Figez d'abord votre stable : changer de branche fait télécharger l'autre build par Steam par-dessus.

## Le dossier de données de la pré-version

La pré-version tourne toujours avec un dossier à part pour les sauvegardes, les options, les journaux et sa liste de mods (`Zomboid_prerelease`). Une sauvegarde 42.23 ne s'ouvre pas en 42.22, et une sauvegarde 42.22 ouverte en 42.23 est convertie pour de bon : les deux n'en partagent donc jamais un.

- Il n'est créé que quand vous le demandez : **Créer le dossier** (plus tard, **Le mettre à jour**). Avant cela, la fenêtre dit où il va, combien il prend et l'espace libre.
- Sa liste de mods est celle de votre profil actif, sans les mods que la pré-version ne chargerait pas. Vos mods en développement sont liés ; les autres mods locaux sont copiés. Les copies corrigées faites pour la stable sont laissées de côté : la pré-version lit les originaux du Workshop.
- Les mods du Workshop sont lus dans le dossier de Steam comme toujours. Rien n'est modifié dans votre dossier Zomboid.

## Jouer choisit la build

[Le menu de Jouer](ui:shell.play) a une partie **Version du jeu** : **Stable (Steam)**, **Pré-version (Steam)** ou **Stable (figée)**, chacune disant quel dossier de données elle utilise. La pré-version démarre seulement au menu principal : vos sauvegardes et vos serveurs appartiennent à la build stable. Si la build lancée n'est pas celle choisie (Steam a démarré sa propre installation), le Studio le dit après le lancement.

## Prêt pour la 42.xx ?

Chaque mod de votre profil actif, lu avec les propres règles du jeu pour la pré-version (ses dossiers de version et `versionMin` / `versionMax`). **Vérifier** les range dans :

- **Fournissent un dossier pour elle** : son auteur en a déjà fait un.
- **Bloqués** : la pré-version ne le charge pas.
- **Entraînés par un mod bloqué** : il requiert un mod bloqué.
- **Pas de dossier spécifique : chargent comme maintenant** : les mêmes fichiers ; son code peut quand même appeler quelque chose que la nouvelle build a changé.
- **Inconnus**.

Le menu de Jouer propose la même vérification sous la liste des builds.

## Le Diagnostic suit la build que vous jouez

[Diagnostic](ui:shell.diagnostics) vérifie vos mods pour la build que votre dossier Zomboid joue vraiment, et dit laquelle (« Vérifié pour 42.22.2 (figée) »). Avec deux builds sur le PC, un interrupteur en haut choisit celle qu'il vérifie. Une build que votre dossier Zomboid ne joue pas n'est qu'un aperçu : aucune copie corrigée n'est faite ni retirée pour elle. Le Moniteur a son propre onglet **Pré-version** pendant que la pré-version tourne, et ce que le Studio apprend de vos parties est gardé à part pour chaque build.

## Ce que vous faites à la main

- Changer de branche dans Steam (voir plus haut).
- Fermer le jeu avant de figer, de changer de branche ou de jouer une autre build.
- Choisir la build dans le menu de Jouer.
- Avec l'interrupteur **Dev** activé, la fenêtre propose aussi la pré-version par SteamCMD, dans un dossier à elle pendant que Steam reste sur la stable. SteamCMD s'ouvre dans sa propre fenêtre et vous y tapez votre compte Steam, votre mot de passe et votre code Steam Guard ; le Studio ne les voit jamais.

## Risques à connaître

- Une sauvegarde de la stable ouverte dans la pré-version est convertie et ne s'ouvrira plus dans la stable. Gardez la pré-version dans son propre dossier de données (le Studio le fait toujours).
- Sans copie figée, changer de branche remplace la stable dans l'installation de Steam.
- Les fichiers que Steam ne met pas dans le dossier du jeu (ZombieBuddy, des classes du jeu en vrac que certains mods installent) y restent quand Steam passe à la pré-version, et peuvent ne pas marcher dessus. Le Studio les nomme en une ligne ; une stable figée garde ses propres copies.
- Un mod qui se charge sur la pré-version peut quand même échouer en jeu : « Prêt » lit les dossiers et les limites, pas le code.

## Voir aussi

- [Stable et pré-version](help:builds) : ce qu'est chaque build et comment le jeu traite sauvegardes et mods.
- [Nouveautés](help:whats-new) : les mêmes étapes, dans l'ordre, quand une mise à jour arrive.
- [Versions gardées](help:kept-versions) : anciennes versions des mods du Workshop.
- Où c'est dans le Studio : [Montre-moi](show:spot.shell.play)
- [Autorisations Java · ZombieBuddy](help:java-permissions)
- [Sessions Frozen et retour à la version stable](help:frozen-workflow)
