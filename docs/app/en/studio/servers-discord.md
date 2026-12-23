---
id: servers-discord
part: studio
version: 1
order: 24
aliases: discord, webhook, bot, chat with the game, commands from discord, status message, !restart, !status
help: 
related: servers, servers-restarts, servers-host
---
# Discord and the server's bot

Discord can carry the server's news, the game's chat and a few commands. Each part is optional and off until you set it up. [Show me](show:module.SERVERS)

## The webhook

A Discord webhook lets the server post to one channel: when it is up, stopped, crashed or back after a restart, who joins and leaves, and when its Workshop mods were updated and it needs a restart. No one is pinged. Posting happens only while PZ Mod Studio is open and hosting the server.

1. In Discord, open the channel's settings, Integrations, Webhooks, New Webhook, and copy its URL.
2. Paste it under **Webhook address** and press **Save**. It is kept in Windows Credential Manager and never shown again.
3. Press **Send a test** and look at the channel.
4. Tick **Post this server's news to the channel** and choose the events: **Up, stopped and crashed**, **Players joining and leaving**, **Restarts**, **Workshop mods waiting for a restart**.

**Forget it** removes the address from this PC. Each server has its own webhook.

## Chat with the game: the server's own bot

Project Zomboid's dedicated server has a Discord bot of its own. The Studio sets it up in the server's `.ini`; it lives inside the server, so it works whenever the server runs, even with the Studio closed.

1. In the Discord Developer Portal: **New Application**, then **Bot**: **Reset Token** and copy it, and turn on **Message Content Intent**.
2. In **Chat with the game**, paste the **Bot token**, write the **Chat channel** (its name as it is in Discord, without `#`) and, if you want one, the **Log channel**, tick **Turn the bot on** and press **Save in the .ini**.
3. Press **Invite the bot to your Discord**, pick your Discord server, and start (or restart) the game server.

## What the bot does

The in-game general chat then goes to that channel, and what is written there goes into the game. The game reads the token from the `.ini`, so it is written there: whoever has that file can use the bot. If the `.ini` has a command channel, the screen warns you: whatever anyone writes there runs as an admin console command; **Clear it** unless that channel is only yours.

A **status message that edits itself** (on by default) keeps one message in the channel saying whether the server is up, since when, and who is in, instead of posting a new one each time.

## Commands from Discord

Off unless you turn them on, and they work only while the Studio is open. With the bot above set up, write a **Commands channel** and the **Role that may use them** (names as they are in Discord) and tick **Turn the commands on**. The Studio reads that channel every 5 seconds and answers there; members without the role are told they cannot.

- `!status` and `!players`: whether the server is up and who is in.
- `!restart [minutes]` (1 to 60, 5 if not said): the same warned restart as the **Restarts** tab: players are warned in the game with the warnings set there (those that fit in the time), the channel is told too, and it shows in the Restarts history; then the server saves, stops and starts again. `!restart cancel` calls off any restart counting down, a scheduled one too.
- `!save` saves the world; `!msg <text>` says something to everyone in the game.
- `!help` lists them. They also work in Spanish (`!estado`, `!jugadores`, `!reiniciar`, `!guardar`, `!mensaje`).

They talk to the server over RCON: a server the game made has no RCON password, so the Studio gives it a random one the next time it starts it (the `.ini` is backed up first); that also lets **Stop** save before quitting. They never run a console command typed by hand. Use a channel only admins see: the chat channel also goes into the game.

## See also

- [Restarts and players](help:servers-restarts): the restart these commands call.
- [Hosting a server](help:servers-host): start the server and edit its `.ini`.
- [Servers](help:servers): the Servers screen.
