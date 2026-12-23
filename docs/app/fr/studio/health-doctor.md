---
id: health-doctor
version: 2
aliases: docteur, cerveau, demander au docteur, appris sur ce pc, ce qui a changé, marquer ce moment, chercher par moitiés, rapport de plantage
---
# Le Docteur et ce que ce PC apprend

Chaque app apprend de son propre PC, et le Docteur répond aux questions avec ce qu'elle a appris, sans IA. Rien ne quitte votre PC. [Montre-moi](show:module.HEALTH)

## Ce que ce PC apprend

En plus de l'index qu'elle contient, chaque app apprend de son propre PC. En arrière-plan, elle lit les journaux de session du jeu et du serveur que le jeu garde (`Zomboid/Logs`) et note quels mods étaient activés, dans quelle version, et quelles erreurs le jeu leur a attribuées (les mêmes que celles du Centre de surveillance). Elle garde cela dans `Zomboid/PZModStudio_Learned.json` et n'envoie rien.

Quand un mod donne la même erreur dans 3 sessions ou plus, avec la même version et sur la build installée, il apparaît dans le Diagnostic comme **Appris sur ce PC** (`learned_issue`), avec le compte comme preuve : « dans 8 de vos 14 sessions ». Quand l'index de l'app parle déjà de ce problème, seule la ligne de l'index s'affiche. Un correctif Java que le journal attribue à plusieurs mods à la fois n'est pas appris, car on ne peut pas dire à qui il appartient.

Quand le mod se met à jour, le compte repart de zéro ; quand ses 5 dernières sessions qui pouvaient la montrer se sont passées sans l'erreur (corrigée, ou un correctif qui a marché), elle n'est plus affichée. Seules comptent les sessions du même genre allées aussi loin : un serveur, ou un jeu resté au menu, ne disent rien d'une erreur vue seulement avec une partie chargée. **N'arrive plus** la retire à la main. La première page du Diagnostic dit de combien de sessions il a appris.

## Demander au Docteur

La première page du Diagnostic a **Demander au Docteur**, une discussion qui répond sans IA : elle reconnaît ce que vous demandez à ses mots et construit la réponse à partir de ce que ce PC a appris et des outils de l'app (les mêmes que ceux du serveur MCP). Chaque réponse dit de quel outil elle vient. Demandez-lui ce qu'il sait, pourquoi le jeu s'est fermé, ce qui a changé quand une erreur a commencé, quels mods échouent, si le chargement est plus lent, si les correctifs ont marché, ce qu'a fait la dernière mise à jour du jeu, ou nommez un mod pour voir son historique.

## Comment il vous comprend

Il pardonne les fautes de frappe et les autres façons de le dire (« ça a planté », « ça a gelé », « qu'est-ce qui a chnagé »), lit les dates (« qu'est-ce qui a changé depuis hier ? », « cette semaine », « depuis le 12/11 »), « lequel met le plus de temps à charger ? » ou « quel mod donne le plus d'erreurs ? », et suit la conversation : après un mod, vous pouvez dire « et depuis quand ? », « désactive-le », « note-le » ou « montre-le ». En cas de doute, il demande « lequel de ceux-ci ? » avec des boutons ; quand il ne comprend pas et que vous lui montrez avec un bouton ce que vous vouliez dire, il retient cette phrase sur ce PC.

Chaque réponse commence par la conclusion, puis un conseil avec sa preuve (par exemple que presque tous les plantages venaient du PC à court de mémoire avec le jeu et un serveur ouverts), les détails repliés, et des boutons pour aller à la Liste des mods ou à la partie du Diagnostic concernée.

## Ce qu'il répond d'autre

- **Quel mod en est la cause ?** Il compare les sessions avec et sans chaque mod : « avec X, 3 sur 7 se sont mal passées ; sans lui, 24 sur 196 », et dit à quel point il en est sûr (assez sûr, probable, peut-être le hasard). Un mod présent dans presque toutes les sessions ne peut pas être comparé et n'est pas nommé.
- **Chercher par moitiés** depuis la discussion : il désactive la moitié de vos mods (ce dont les autres ont besoin reste activé), vous laisse jouer l'essai et vous répondez « ça arrive encore » ou « ça n'arrive plus » jusqu'à ce qu'il en reste un. Votre liste est gardée et revient à la fin. L'**Étape suivante** de Diagnostic la propose aussi après un **Non** à une correction d'une erreur apprise ou connue, ou à la dernière étape du Docteur pour un plantage, avec le nombre approximatif de lancements qu'elle prend.
- **Le compte rendu** : quand vous ouvrez la discussion après avoir joué, il raconte comment s'est passée votre dernière session (temps joué, comment elle s'est terminée, nouvelles erreurs, correctifs qui ont marché). « Que s'est-il passé cette semaine ? » fait de même pour une période.
- **Questions sur l'app** (« comment je crée un profil ? », « c'est quoi une copie corrigée ? ») : il répond avec le paragraphe de ce guide et un bouton vers cet écran.
- **Groupes, profils et Workshop** : « VP Base » dit comment va ce groupe, « profil Survival » si ses dernières sessions se sont bien passées ; « y a-t-il une nouvelle version de X ? » et « que disent les commentaires de X ? » lisent sa page.
- **Plusieurs questions à la fois** (« qu'est-ce qui a changé et quels mods échouent ? »), des **surnoms** qu'il apprend quand vous choisissez parmi plusieurs mods, **« annule ça »** pour sa dernière modification, et la **mémoire** : la fois suivante, il vous rappelle de quel mod vous avez parlé et comment il va maintenant.

## Avec le jeu (Studio Link)

- Sur le menu principal du jeu, la carte PZ Mod Studio (en haut à droite) montre ce que le Docteur dirait en premier : si les dernières sessions avec cette liste se sont mal passées, si la dernière a planté, quelles erreurs se répètent. L'app l'écrit à chaque vérification, donc la carte dit la dernière chose qu'elle savait même quand l'app est fermée.
- Le Link tient un journal de bord de la sauvegarde chargée et indique si vous êtes revenu au menu (plutôt que de fermer la fenêtre). Ainsi chaque session dit « sauvegarde X · revenu au menu », y compris celles jouées avec l'app fermée.
- Dans le menu pause (Échap), il y a **Marquer ce moment** : quand quelque chose de bizarre arrive, appuyez dessus. Demandez ensuite au Docteur « que s'est-il passé quand j'ai marqué ? » et il vous dit ce que le journal du jeu a écrit dans cette minute (d'une minute et demie avant à une demi-minute après).

## Ce qu'il peut changer

Il peut aussi changer des choses, toujours avec votre **Le faire** : créer, renommer ou supprimer des groupes du profil actif et y mettre ou en retirer des mods (« groupe A, B dans Cartes », « retire A du groupe Cartes », « renomme le groupe Cartes en Monde », « supprime le groupe Cartes »), proposer des groupes pour vos mods actifs qui n'en ont pas (ceux qui partagent un nom ou ce qu'ils nécessitent), et écrire ou retirer des **notes du Studio** (« note sur A : texte », « retire la note du Studio de A », « note ce que tu as appris »). Les notes du Studio sont gardées à part des vôtres et affichées en violet avec leur propre bouton pour les retirer ; vos notes, il ne les écrit, ne les modifie ni ne les retire jamais.

## Ce que le cerveau tire des sessions

- **Ce qui a changé** : quand une erreur se répète, quand elle a commencé et ce qui était différent de la dernière session sans elle (mods ajoutés, retirés ou mis à jour, sa place dans l'ordre, la build du jeu). Il le dit comme ce qui a changé à ce moment-là, pas comme la cause. Cela s'affiche sur la ligne du Diagnostic et dans l'historique du mod.
- **Correctifs mémorisés** : chaque correctif appliqué (depuis le Diagnostic, **Corriger N problèmes automatiquement**, la Liste des mods ou le Moniteur) est noté une fois fait : un correctif annulé ou qui échoue ne l'est pas. Le même correctif pressé de nouveau dans les 10 minutes compte une fois. Les sessions suivantes qui pouvaient montrer l'erreur disent si elle a cessé.
- **Avant de jouer** : quand les dernières sessions avec presque la même liste n'ont même pas atteint le menu ou ont manqué de mémoire, l'app le dit quand vous appuyez sur Jouer, avec ce qui diffère de la dernière qui est arrivée dans une sauvegarde, et demande s'il faut jouer quand même.
- **L'historique d'un mod** : dans la Liste des mods, la section **Sur ce PC** du panneau de droite.
- **Chargement plus lent** et une **mise à jour du jeu** qui a fait échouer plusieurs mods d'un coup.
- **Vrais plantages** : quand Java tombe, il laisse un rapport (`hs_err_pid…log`) dans le dossier du jeu ; le cerveau le lit et le relie à sa session (« il est tombé : le PC a manqué de mémoire » ou « une erreur Java fatale dans cette bibliothèque »). Fermer le jeu avec X ou Alt+F4 n'en laisse aucun, donc cela ne compte jamais comme un plantage.

## Voir aussi

- [Diagnostic](help:health) : la vue d'ensemble, là où vit le Docteur.
- [Ce que signifie chaque problème](help:health-problems) : y compris `learned_issue`.
- [Centre de surveillance](help:monitor) : les erreurs que lit le Docteur.
- [Liste des mods](help:mod-list) : l'historique d'un mod dans le panneau de droite.
