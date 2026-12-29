---
id: health-doctor
version: 3
aliases: docteur, cerveau, demander au docteur, appris sur ce pc, ce qui a changé, marquer ce moment, chercher par moitiés, rapport de plantage
---
# Le Docteur et ce que ce PC apprend

Les rapports utilisent les données de ce PC. ChatGPT est facultatif et envoie votre demande à OpenAI. Le Workshop et les mises à jour utilisent Internet. Seuls votre question et le résumé choisi sont transmis à Ollama sur ce PC. Aucun outil de Studio. [Montre-moi](show:module.HEALTH)

## Ce que ce PC apprend

En plus de l'index qu'elle contient, chaque app apprend de son propre PC. En arrière-plan, elle lit les journaux de session du jeu et du serveur que le jeu garde et note quels mods étaient activés, dans quelle version, et quelles erreurs le jeu leur a attribuées (les mêmes que celles du Centre de surveillance).

Quand un mod donne la même erreur dans 3 sessions ou plus, avec la même version et sur la build installée, il apparaît dans le Diagnostic comme **Appris sur ce PC** (`learned_issue`), avec le compte comme preuve : « dans 8 de vos 14 sessions ». Quand l'index de l'app parle déjà de ce problème, seule la ligne de l'index s'affiche. Un correctif Java que le journal attribue à plusieurs mods à la fois n'est pas appris, car on ne peut pas dire à qui il appartient.

Quand le mod se met à jour, le compte repart de zéro ; quand ses 5 dernières sessions qui pouvaient la montrer se sont passées sans l'erreur (corrigée, ou un correctif qui a marché), elle n'est plus affichée. Seules comptent les sessions du même genre allées aussi loin : un serveur, ou un jeu resté au menu, ne disent rien d'une erreur vue seulement avec une partie chargée. **N'arrive plus** la retire à la main. La première page du Diagnostic dit de combien de sessions il a appris.

## Demander au Docteur

Dans la barre supérieure, ouvrez **Demander au Docteur** et choisissez **Qu'est-ce qui ne va pas ?** pour décrire le problème. Choisissez un mod pour voir son historique ou saisissez un nom, un identifiant ou un thème. Consultez les dépendances, les mods touchés, les journaux et les sources du Wiki. Un mod cité dans une erreur constitue une piste. **Suggérez des groupes** permet de vérifier les membres avant de confirmer.

## Vérifier le plan

Commencez par la première étape. Le mode automatique peut regrouper plusieurs étapes compatibles consécutives pour activer des dépendances ou corriger l’ordre de chargement. Vérifiez le profil et les modifications avant de confirmer. Ouvrir un écran ne change rien. Studio crée une sauvegarde avant d’appliquer le plan. Vous pouvez annuler la modification depuis le même profil, même après avoir redémarré Studio.

## Tester le résultat

Répétez l’action dans le même profil avec une copie de la partie. Indiquez si cela fonctionne, si le problème persiste ou si le résultat reste incertain. Appliquer une modification ne suffit pas à confirmer son efficacité. Les [guides](help:doctor-guides) couvrent les plantages, les performances et le retour depuis Frozen.

## Avec le jeu (Studio Link)

- Sur le menu principal du jeu, la carte PZ Mod Studio (en haut à droite) montre ce que le Docteur dirait en premier : si les dernières sessions avec cette liste se sont mal passées, si la dernière a planté, quelles erreurs se répètent. L'app l'écrit à chaque vérification, donc la carte dit la dernière chose qu'elle savait même quand l'app est fermée.
- Le Link tient un journal de bord de la sauvegarde chargée et indique si vous êtes revenu au menu (plutôt que de fermer la fenêtre). Ainsi chaque session dit « sauvegarde X · revenu au menu », y compris celles jouées avec l'app fermée.
- Dans le menu de pause, **Marquer cet instant** enregistre l’heure du problème. Comparez-la au journal du Centre de surveillance.
- Si le diagnostic propose de tester la liste par moitiés, répétez la même action à chaque lancement. Gardez une copie de la partie.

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
