---
id: servers-host
part: studio
version: 1
order: 21
aliases: host, dedicated server, launch server, server program, steamcmd, ini, server settings, sandbox options, admin password, zombiebuddy
help: 
related: servers, servers-restarts, servers-mods-sync
---
# Hosting a server

Under **Host a server** you run your own dedicated server from this PC. A bar at the top says whether your server is on, with **See how it runs** (opens Diagnostics > Server: memory, CPU, whether it has started and what its log says), **Share Invite** and the button that reads the server files again. [Show me](show:module.SERVERS)

## The server list

On the left, **Server Configs (.ini)** lists the server configurations in `Zomboid/Server`, with their mod and Workshop counts and **Running** for the one that is up. Type a name and press **Create** to make a new one, or **⚡ Create default configuration (servertest.ini)** when there is none. The bin deletes a configuration from disk (you are asked first). Pick one to see its tabs. The top banner shows **ONLINE** or **OFFLINE**, **Share Invite** (copies an invite text with the name, port, max players, password and mod count; you fill in your public IP and forward the port) and a button to reload the server files.

## Host & Launcher

- **Memory (-Xmx)**: 4, 8, 12 or 16 GB for the server.
- **Admin Password**: sets the password of the `admin` account when the server starts. The Studio keeps it in Windows Credential Manager (never in a file), so an assistant connected to the Studio can start this server again without being given it.
- **Auth & Network**: **Steam Enabled** or **NoSteam (LAN)**.
- **Launch Dedicated Server (name)** starts it in its own console window. While it runs, **Stop Dedicated Server** stops the server the Studio started (never other Java programs), and **Restart** stops and starts it again at once (to warn the players first, use the **Restarts** tab).

## The server program

A server runs from the game's own files unless you choose otherwise. The **Server program** box offers the official **Project Zomboid Dedicated Server** instead: a separate program Steam gives for free (app 380870), which can be on another branch than your game and is updated apart from it.

## Installing the server program

1. Pick a **Dedicated server folder**: an empty or new folder on a disk with room (not the game's folder, not `Zomboid`). A dedicated server already on this PC (from Steam's Library > Tools, or an earlier SteamCMD) is found and offered.
2. Choose the **Branch**: **Stable (public)** or **Unstable (beta)**. It has to match the game of whoever joins; the box says which branch your game is on and starts on that one. A branch Steam keeps behind a password cannot be installed: the box says so.
3. Press **Install**. The Studio uses SteamCMD, Valve's command-line Steam. If it is not on this PC it asks first, then downloads it from Valve's own address (about 3 MB), checks that Valve signed it, and lets it update itself. Then SteamCMD downloads the server from Steam (several GB): the box shows each step with its percentage and gigabytes (about 7 GB for 42.22), and the folder's size once it ends. **Stop** ends it; pressing Install again carries on where it was.
4. Once it is installed, choose **The dedicated server**. Servers start from that folder from then on, with the same Zomboid folder (your server configs, saves and `Zomboid/mods`). **The game's files** goes back to the usual way. Change it with the server stopped.

## Updating it

**Update** runs SteamCMD again on that folder and branch (switching branch when you changed it). On a complete install it only fetches what changed and is done in seconds ("Already up to date" when nothing changed); after an install that was cut short, or a check of the files that was stopped, it checks every file, which takes many minutes. The box also says the game version the server starts as and whether it is your game's: a game only joins a server of its own version.

## Java mods (ZombieBuddy)

Java mods with ZombieBuddy need ZombieBuddy's `zbNative.dll` and `ZombieBuddy.jar` in that folder too: copy them from the game's folder (the **Copy ZombieBuddy's files to the dedicated server** button in **Mods & Sync** does it) (ZombieBuddy puts them there when the game starts with it). Until they are there, the server starts without its agent and **Mods & Sync** says so.

Build 42 mods with Java code need ZombieBuddy, and ZombieBuddy needs its agent on the server's command line. When the server's `Mods=` has ZombieBuddy (written `\ZombieBuddy` too), the Studio starts it with `-agentlib:zbNative=policy=deny-new`, and a note on this tab says so. *deny-new* means the server loads only the jars this PC already approved in ZombieBuddy's window (they are kept in `.zombie_buddy/mod_approvals.json` in your user folder) and refuses the rest without asking: a server has no window, and the question would stop it for good. **Mods & Sync** says which jars are not approved yet.

## Quick .ini

Edit the main settings and press **Save Settings to .ini**: **Public Server Name**, **Server Password (Join)** (blank for an open server), **Admin Password (-adminpassword)**, **Max Players**, **Default Port**, **Public Description**, **PVP Combat** and **Pause When Empty**.

## All options

Every server and sandbox option, as the game shows them: by page, with its help, its default and your mods' sandbox options. **Server** and **Sandbox** switch lists, the search finds an option by name or help, and **Only the ones not at their default** shows what you changed. An option's arrow puts it back to its default. **Save** writes only what you changed, both files backed up first (to `PZModStudio_Backups/server_settings`), and refuses while that server runs. The Studio Link notes the list of options the first time you open the game to the main menu (and again when the build, the language or your mods change).

## Good to know

- Launching a server needs the game folder set in **App Settings**.
- Assistants connected to the Studio (MCP) can do the same: `server_start`, `server_status`, `server_stop`, `server_join`, `server_schedule`, `server_restart` and `dedicated_server`.

## See also

- [Servers](help:servers): find and join a server, and make a profile for it.
- [Restarts and players](help:servers-restarts): scheduled restarts, kicking and banning.
- [Mods and sync](help:servers-mods-sync): write your mod list into the server's `.ini`.
- [Discord and the server's bot](help:servers-discord): post the server's news to a channel.
- [Java permissions · ZombieBuddy](help:java-permissions)
