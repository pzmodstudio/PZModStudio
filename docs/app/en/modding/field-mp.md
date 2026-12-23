---
id: field-mp
part: modding
version: 2
order: 14
aliases: multiplayer, client, server, sincronización, multijugador, dedicated, replication, Two players, one action
related: servers-test, servers-host, field-menu
---
# Two players, one action

Project Zomboid 42.23.0 · Test world

The menu exercise is solo only. For multiplayer, the client requests an action. The server checks ownership, distance and previous state before changing the object.

## Try it

Use a disposable private server with matching builds and mod files. In Complete + Dev open Servers and the two-player test. Give A one sheet. Let B watch A craft and receive the label by trade.

## What to check

Reconnect both. Expect one label in total. A second request must not duplicate it. Compare both clients and server-console.txt. Static MP checks alone cannot demonstrate synchronization.

Start with zero labels on both sides. Place A next to a counter, craft once and offer the label to B. Both must seal the offer and then accept. Save and reconnect with the original accounts. Expect A = 0, B = 1. The solo mark is disabled online.

## Continue

- [Multiplayer test on this PC](help:servers-test)
- [Hosting a server](help:servers-host)
- [Context menu and persistent state](help:field-menu)
