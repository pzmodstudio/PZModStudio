---
id: servers-restarts
part: studio
version: 1
order: 22
aliases: restart, scheduled restart, warn players, crash, kick, ban, rcon, connected players, mod update restart
help: 
related: servers, servers-host
---
# Restarts and players

PZ Mod Studio can restart your server and warn the players first, and it lists who is connected so you can kick or ban them. [Show me](show:module.SERVERS)

## Restarts

PZ Mod Studio can restart the server for you, warning the players in the game first. A restart sends the warnings over RCON (`servermsg`), then `save`, then `quit` (the server saves the world as it quits; it is closed by force only if it does not go within 90 seconds), and starts it again the same way it was started (same memory, Steam or NoSteam, program).

- **Scheduled restarts**: at times of day (this PC's clock) and/or **Every** 2 to 24 hours from when the server started. A time less than 30 minutes after the server started is skipped.
- **Warn the players before**: 60, 30, 15, 10, 5 and 1 minutes, the ones you tick (30, 15, 5 and 1 at first). The messages are in the app's language.
- **Restart when a Workshop mod of this server is updated**: every 15 minutes the Studio asks Steam (its public Web API) when each item of the server's `WorkshopItems=` was last updated. One updated after the server started gets a restart with the same warnings, and the server downloads the update as it starts.

## After a crash

**Start it again if it stops by itself** (on at first): after a crash, if it had come up (a server that fails while it starts would fail again, so it is not started again). At most 3 times in 10 minutes; after that it stays off and the tab says so in red. Starting it by hand counts again from zero. A stop you asked for (Stop, Restart, an assistant, Discord) or an admin's `quit` in the game is never taken for a crash.

## What the tab shows

The top of the tab says what is coming: the next scheduled restart, or the one counting down with when and why. **Restart now (warn players)** starts a countdown of the minutes you choose (**no warning (now)** restarts at once); **Call it off** stops it and tells the players. **Last restarts** lists what happened and why: Scheduled, Mod update, Asked for, After a crash, Left off: too many crashes, Stopped by itself, Stopped while the app was closed.

**Only while the app is open.** The restarts are done by PZ Mod Studio. The server keeps running if you close the app, but then nothing restarts it, warns anyone or starts it after a crash. The schedule is saved (`Zomboid/PZModStudio_ServerSchedule.json`) and goes on when you open the app again; a server that stopped while the app was closed is noted, not started again.

## Players

**Connected Players** lists who is online, read from the server's own log, with role, Steam id, where they entered and whether they died (the game's logs carry no ping or health). While the server runs, the Studio talks to it over RCON (the `RCONPassword` and `RCONPort` of its `.ini`; a server the Studio starts without a password gets one):

- **Kick** on a player's row disconnects them; they can join again. You can give a reason, which they see.
- **Ban** bans them from this server, with an optional reason. To take a ban back, use the server console: `unbanuser "name"`.
- The box at the top sends a message to everyone in the game (**Send to all**, or Enter); it shows on their screen.

The server's answer appears under the box.

## See also

- [Hosting a server](help:servers-host): start and stop the server, memory and the server program.
- [Servers](help:servers): finding and joining a server.
- [Discord and the server's bot](help:servers-discord): `!restart` and the other commands from Discord.
