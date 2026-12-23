---
id: field-mp
part: modding
version: 2
order: 14
aliases: multiplayer, client, server, sincronización, multijugador, dedicated, replication, Deux joueurs, une action
related: servers-test, servers-host, field-menu
---
# Deux joueurs, une action

Project Zomboid 42.23.0 · Partie de test

Le menu est conçu pour le solo. En réseau le client demande. Le serveur vérifie possession, distance et état avant modification.

## À essayer

Sur un serveur privé de test, vérifiez versions et fichiers. Dans Serveurs en vue complète avec Dev, lancez deux joueurs. A fabrique avec une feuille et donne l’étiquette à B.

## Points à vérifier

Reconnectez les deux. Une seule étiquette doit exister, même après une seconde demande. Comparez les clients et server-console.txt. Le contrôle statique ne prouve pas la synchronisation.

Commencez sans étiquette des deux côtés. Avec A près du plan de travail, fabriquez une étiquette et proposez-la à B. Les deux joueurs doivent verrouiller puis accepter l’offre. Sauvegardez et reconnectez les mêmes comptes. Résultat attendu A = 0, B = 1. Le marquage solo est désactivé en réseau.

## Pour continuer

- [Test multijoueur sur ce PC](help:servers-test)
- [Héberger un serveur](help:servers-host)
- [Menu contextuel et persistance](help:field-menu)
