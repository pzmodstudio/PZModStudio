---
id: steam
version: 1
aliases: steam, accès refusé, blocage, 403, 429, limite, attendre
---
# Comment le Studio parle à Steam

Le site de Steam peut bloquer toute une connexion pendant un moment quand il reçoit trop de lectures de pages en peu de temps. Il répond « Accès refusé », et les pages du Workshop dans votre navigateur échouent aussi. Le service de données de Steam (la Web API) n'est pas touché.

## Ce que fait le Studio pour que cela n'arrive jamais

- Une page du Workshop à la fois, au moins 0,7 seconde entre deux, et au plus 20 pages par minute.
- Les réponses sont gardées sur le disque, donc la même page n'est pas demandée deux fois.
- Quand Steam demande de ralentir, le Studio attend aussi longtemps que Steam le demande.
- Quand Steam bloque, le Studio cesse de demander pendant 1 minute, puis 2, 4, et ainsi de suite jusqu'à 30 minutes.
- L'app et le serveur MCP partagent un seul rythme, donc ensemble ils ne le dépassent jamais.

## Ce que vous voyez quand il attend

Un message disant que le Studio espace ses requêtes vers Steam, que Steam limite les requêtes ou que Steam ne répond plus à ce PC, avec le temps d'attente. Rien à faire : attendez. Pendant ce temps, les parties qui utilisent la Web API continuent de fonctionner.

## Pour les outils d'IA et les scripts

Ne lisez jamais beaucoup de pages du Workshop en parallèle. Préférez la Web API et, quand un appel dit d'attendre, attendez.
