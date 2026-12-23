---
id: health-problems
version: 1
aliases: codes des problèmes, missing_dependency, file_conflict, function_overridden, floods_console, règles de la communauté, problèmes connus
---
# Ce que signifie chaque problème

Chaque ligne du Diagnostic porte un code court. Cette page dit ce que chacun signifie, regroupés par sujet.

## Prérequis, ordre et versions

- `missing_mod` (Non installé) : un mod de votre liste n'est pas sur le disque. Si un mod installé a presque le même id, il propose de l'activer à la place.
- `not_for_build`, `outside_version_range`, `invalid_mod_info` : le jeu ne chargera pas ce mod sur votre build, ou son `mod.info` est cassé.
- `missing_dependency` : le mod nécessite un autre mod qui n'est pas installé.
- `dependency_not_enabled` : le mod requis est installé mais désactivé.
- `dependency_after`, `load_after_order`, `load_before_order` : deux mods sont dans le mauvais ordre.
- `dependency_unavailable` : un mod requis ne peut pas lui-même se charger.
- `incompatible` : le mod dit qu'il ne fonctionne pas avec un autre mod que vous avez activé.
- `duplicate_entry` : le même mod est deux fois dans la liste.
- `two_mod_managers` : un autre gestionnaire de mods qui dessine l'écran Mods du jeu est activé à côté de Studio Link.
- `workshop_update_pending` : Steam a une version plus récente pas encore téléchargée. Les serveurs refusent les joueurs dont les versions de mods diffèrent.

## Fichiers que deux mods fournissent

- `file_conflict` : deux mods contiennent le même fichier et le jeu n'utilise que le dernier.
- `file_conflict_on_purpose` (**Remplace un fichier de son mod de base**) : le mod dont le jeu utilise la copie requiert l'autre (un patch de son mod de base), il remplace donc ce fichier exprès. Rien à faire ni à fusionner : une fusion ramènerait ce que le patch a retiré.
- `file_conflict_on_purpose_stale` (**Fusion devenue inutile**) : votre paquet contient encore une fusion d'un fichier qu'un patch remplace exprès, et un mod a changé ce fichier depuis, donc le jeu lit une copie périmée. Retirez le fichier du paquet (**Retirer du paquet**) : le jeu utilise alors la copie du patch lui-même.

Les lignes sur une même définition peuvent s'ouvrir avec **Par fichier** pour voir le fichier de chaque mod. Cliquez sur une définition pour l'ouvrir dans la Fusion.

## Fonctions et définitions que deux mods modifient

- `function_overridden` (**Écrase un autre mod**) : un mod remplace une fonction du jeu, ou d'un autre mod, après qu'un autre mod l'a modifiée, si bien que cette modification ne s'exécute jamais. Quand beaucoup de fonctions d'un mod sont coupées par un autre (deux versions du même mod activées en même temps), cela fait une seule ligne. Avec Studio Link activé, c'est vérifié dans le jeu en cours : la ligne dit **Vu dans le jeu en cours**, ou `function_seen_other` (**Une autre version dans le jeu**) apparaît quand le jeu a la version d'un autre mod. Quand le mod qui gagne requiert le mod qu'il écrase (un patch de son mod de base), c'est voulu : la ligne dit qu'il n'y a rien à faire et ne propose aucun déplacement, car le jeu charge toujours d'abord ce qu'un mod requiert.
- `tiledef_clash` : deux mods rangent leurs tuiles sous le même numéro `tiledef` avec des planches différentes, si bien que certaines tuiles s'affichent comme celles de l'autre mod ou disparaissent. Gardez-en un seul activé, ou demandez à un auteur de changer le numéro. Les lignes `file_conflict` disent aussi si le journal de la dernière session (avec cette même liste) confirme quelle copie le jeu a utilisée.
- `script_definition_conflict` et `translation_conflict` : deux mods définissent différemment le même objet, la même recette ou le même nom ; celui qui se charge en dernier l'emporte. Les lignes finissant par `_stale` veulent dire que vous l'avez déjà fusionné, mais qu'un mod a changé depuis ; `_settled` veut dire que votre paquet le règle déjà.

## Java, le dossier du jeu et la console

- `java_link_broken` (**Java plus ancien que cette build**) : le Java du mod utilise des classes, méthodes ou champs que le jeu installé n'a plus (une mise à jour les a changés). Ce code échoue quand il s'exécute. Si le Centre de surveillance le montre en échec, cherchez une mise à jour du mod ou désactivez-le ; s'il fonctionne, le mod vérifie d'abord.
- `game_folder_changed` (**Le dossier du jeu a changé**) : pendant que le jeu tournait, des fichiers de son propre dossier ont changé, là où le jeu n'écrit jamais. L'app compare le dossier du jeu, le dossier Zomboid (sans les sauvegardes ni les journaux) et celui de ZombieBuddy à l'ouverture et à la fermeture du jeu, seulement quand l'app est ouverte.
- `floods_console` (affiché dans la Liste des mods comme **Remplit la console**) : lors de votre dernière session, ce mod a écrit plus de 1 000 lignes d'erreurs dans la console. Cela ralentit le jeu et cache les erreurs des autres mods. Regardez-les dans le Centre de surveillance, ou désactivez le mod.

## Règles et ce que ce PC a appris

- `user_rule_order` : une de vos propres règles d'ordre de chargement n'est pas respectée.
- `community_rule_order`, `community_incompatible`, `community_known_issue`, `community_successor` : ce que les règles et l'index de mods du Studio disent de vos mods. Un problème connu a **N'arrive plus** : il n'est plus affiché sur ce PC.
- `learned_issue` : une erreur qu'un mod a donnée dans 3 de vos sessions ou plus avec la même version (voir [ce que ce PC apprend](help:health-doctor)).

## Votre paquet de correctifs

- `package_built_for_other_list` : votre paquet du Studio a été construit avec une autre liste de mods que ce profil.
- `package_file_stale` : votre paquet contient une ancienne copie d'un fichier d'un mod, et le mod a modifié ce fichier depuis. Le jeu lit l'ancienne copie.
- `package_file_differs`, `package_file_orphan` : votre paquet contient un fichier qu'un seul mod de la liste fournit, ou qu'aucun mod de la liste ne fournit. Retirez-le si vous n'en avez plus besoin.

## Sécurité et notes

- `security_executable`, `security_script`, `security_java`, `security_lua` : ce qu'un mod pourrait faire au-delà du modding, dans l'onglet **Sécurité** ([voir Vérifier vos mods](help:health-mods)).
- `security_java_unreadable` (**Java non vérifié**) : le jar d'un mod n'a pas pu être lu (pas un zip valide, ou trop gros), donc l'analyse de sécurité ne l'a pas vérifié. Non vérifié ne veut pas dire sain ; rien à faire.
- `compatible_copy`, `shadowed_copy`, `updated_since_last_play` : des notes sur la copie d'un mod utilisée et ce qui a changé.

## Les règles et l'index du Studio

Le Studio contient des règles d'ordre de chargement, des paires de mods qui ne vont pas ensemble, et un index de problèmes connus avec leur correctif. Ils viennent avec chaque version de l'app ; rien n'est téléchargé, et rien n'est envoyé. Ils apparaissent sous forme de lignes `community_*`. Un problème connu est mis de côté tout seul quand les fichiers du mod montrent qu'il a disparu (une mise à jour a corrigé le fichier concerné), ou quand le mod a changé après que le problème a été vu et que sa ligne de journal n'apparaît plus dans votre session. **N'arrive plus** en met un de côté à la main.

## Voir aussi

- [Vérifier vos mods](help:health-mods) : les onglets, les boutons de correction et en corriger plusieurs à la fois.
- [Le Docteur et ce que ce PC apprend](help:health-doctor) : d'où vient `learned_issue`.
- [Fusion](help:merger) : réglez les conflits de fichiers et de définitions.
