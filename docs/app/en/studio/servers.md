---
id: servers
part: studio
version: 3
aliases: multiplayer, host, dedicated server, join
help: servers.*
related: save-mod-list, profiles
---
# Servers

The Servers screen has three tabs at the top: **Public servers** and **My servers**, to find a multiplayer server and join it, and **Host a server**, to run your own dedicated server from this PC.

![Servers on the Public servers tab, with the Find servers button, the filters and the server list](img:servers)
*Servers: the three tabs, and on Public servers the filters that narrow what Steam lists.*

## Join a server: finding one

Under **Public servers**, press **Find servers**. The Studio asks Steam for every Project Zomboid server, the way the game's own browser does, through the Steam client running on this PC (no key needed; Steam shows you as in Project Zomboid while it asks). Servers appear as they answer; all of them take about a minute and a half. **Stop** ends the search, **Search again** starts over.

Narrow the list with the box (**Name or map**) and the filters: **Only my build**, **With players**, **Not full**, **No password**, **Modded and vanilla** / **Modded** / **Vanilla**, and sort by **Most players**, **Lowest ping** or **Name**. Right-click a server for a menu: **See what it says**, **Join**, **Star it**, **Copy the address**, making a profile with its mods and, for a server in **My servers**, **Forget this server**.

**My servers** holds the servers you star (**Starred**) and the ones you joined from here (**Joined from here**). To add a private or a friend's server, type its address under **Add a server by its address** (`ip:port`; port 16261 if left out), an optional name and the password, and press **Add**. The password is kept in the Windows credential store, never in a file.

## Join a server: joining

1. Click a server. The panel on the right shows its build, whether it is open or whitelist only, its last wipe and its mods. Each mod is coloured: **Installed and on**, **Installed**, or **The game downloads it**.
2. If the server runs another build than yours, a warning says so: the game will not let you in until both match (Steam beta branch).
3. Type the server password if it has one, and tick **Remember the server password** to keep it. A kept one shows as a green line (**Server password kept in Windows**) instead of the field: the Studio fills it in when you join. **Change** opens the field for a new one and **Forget** deletes it. Your account password goes in the game's connect window.
4. Close the game if it is open, and press **Join**.

## What happens when you join

Enter **Your username on this server** in the Studio. Studio Link fills it in when the game opens the connection window. Type your account password there and tick **Remember password** before pressing **Connect** to keep it in the game's Favorites. Clear the tick and connect to forget it. The game downloads the server's mods and uses them only there. Your own mod list stays as it is.

Studio Link uses the account for the same address, port and username in the game's **Favorites**. You can reconnect from the Multiplayer screen after a disconnect. Forgetting the server in the Studio leaves the game's Favorites intact.

## Making a profile for a server

A server only announces its first few mods (Steam cuts the list). After you join it once from here, the Studio knows the full list, and the button becomes **Make a profile with these N mods**. Before that, **Make a profile with the N mods it announces** uses the partial list. The profile is named "Server: (name)" and keeps the server's order. Mods not installed now are pointed out before the profile is made.

To play with it, activate it in Profiles before joining. Each time you join from here, once the game has loaded the server's mods, they go into the profile active when you joined: on, in the server's order, with the ones the game had you download. Its other mods stay in it, switched off, except those that run only on your side (ZombieBuddy and its client-only Java mods, such as Viewpoint): they stay as you had them. The server's pane says which profile that is.

## Good to know

- Joining starts the game: close it first.
- To join your own server from this PC, use its LAN address (for example `192.168.0.10:16261`): a Steam client cannot join `127.0.0.1` or this PC's own public IP. A server started with **NoSteam (LAN)** needs a game started with `-nosteam` (there `127.0.0.1` works), and a game started with `-debug` may only join as an admin.

## See also

- [Hosting a server](help:servers-host): the **Host a server** tab, the launcher and the server's settings.
- [Restarts and players](help:servers-restarts): scheduled restarts, kick and ban.
- [Mods and sync](help:servers-mods-sync): make the server's `.ini` agree with your mods.
- [Discord and the server's bot](help:servers-discord): the server's news and chat in a channel.
- [Multiplayer test on this PC](help:servers-test): try your mods against a server of your own.
- [Profiles and a save's own list](help:save-mod-list): which list the game reads.
