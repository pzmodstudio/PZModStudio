---
id: servers-test
part: studio
version: 1
order: 25
aliases: multiplayer test, two players, player 2, zomboid2, test a server, login files
help: 
related: servers, servers-host, developer
---
# Multiplayer test on this PC

The **Multiplayer test** tab starts the selected server and opens a game joined to it, with Steam, like a real server. It is there for everyone. [Show me](show:module.SERVERS)

## Two players

**Two players** is a developer option (the **Dev** switch at the bottom of the sidebar, in Complete). Player 2 needs a Zomboid folder of its own, `Zomboid2` beside yours. Nothing is made until you press **Create player 2's folder**: before that the card says where it goes, what goes in (options.ini, the Studio Link, copies of the server's mods; mods in development are linked, about 0 B), the space it takes, measured from those mods, and the free space on that drive. **Remove player 2's folder** sends it to the Recycle Bin (refused while the test runs).

## Who is admin

Player 1 signs in as `admin` with the admin password typed in **Host & Launcher** the last time this server was started with one; the Studio keeps it in Windows Credential Manager and never shows it (an assistant over MCP may give a file instead). Without it, player 1 uses a test account. Player 2 signs in as `jugador2` with a password the Studio makes once and keeps in Credential Manager.

## Login files

Each game gets its account in `Lua/PZModStudio_MpLogin.txt` in its own folder; the Studio Link deletes it once connected, and the Studio deletes it when a game closes or the test ends.

## Where things live

**Where things live** lists the server's .ini, its log (`server-console.txt`) and, for two players, `Zomboid2` and its mods, each with its size and a button to open its folder.

## See also

- [Hosting a server](help:servers-host): the server this test starts.
- [Servers](help:servers): joining a real server.
- [Developer](help:developer): testing the mod you are building.
