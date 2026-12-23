---
id: field-mp
part: modding
version: 2
order: 14
aliases: multiplayer, client, server, sincronización, multijugador, dedicated, replication, Dois jogadores, uma ação
related: servers-test, servers-host, field-menu
---
# Dois jogadores, uma ação

Project Zomboid 42.23.0 · Mundo de teste

O exercício do menu é solo. Em rede o cliente solicita. O servidor valida posse, distância e estado anterior antes de modificar o item.

## Experimente

Use servidor privado de teste com versões e arquivos iguais. Em Completo + Dev abra Servidores e o teste de dois jogadores. A fabrica com uma folha e entrega a etiqueta a B.

## O que conferir

Reconecte ambos. Deve existir só uma etiqueta. Repetir a solicitação não deve duplicá-la. Compare os clientes e server-console.txt. A análise estática não prova sincronização.

Comece sem etiquetas nos dois inventários. Com A junto à bancada crie uma e ofereça a B. Ambos devem fechar a oferta e depois aceitar. Salve e reconecte com as mesmas contas. Espere A = 0, B = 1. A marca individual fica desativada online.

## Continue

- [Teste multijogador neste PC](help:servers-test)
- [Hospedando um servidor](help:servers-host)
- [Menu de contexto e persistência](help:field-menu)
