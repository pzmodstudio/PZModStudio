---
id: hub
part: studio
version: 1
aliases: home, start screen, dashboard, cards
help: hub.*
related: index, workspace, mod-kinds, folders, cache
---
# The Hub

The Hub is where the Studio opens: a board of cards with your mods, profiles, folders, the space they take and the game's news, with or without a profile. In the modules column it is **Home** (Alt+Home from anywhere). It only shows and measures: nothing on it changes your mods until you press a button.

## What you see

- At the top, **Your Zomboid today**: the active profile, how many mods it has on, and how many findings need you (or "nothing that needs you").
- Under it, [First steps](ui:hub.firstSteps) while something is still missing.
- Then [the board](ui:hub.screen): one card per subject.

In Simple, the Hub keeps **Play**, **Continue** and the check-up on top, as the old Home did, with a smaller board below. Complete shows the full board. With the **Dev** switch on (bottom of the sidebar, in Complete), the MCP server and the last console lines join it.

## No profile yet

Without a profile the Hub still shows what it found on your PC: the mods on disk and their space, your folders, Steam. A card, **A profile is missing to start**, makes one: **Use the game's list** (the mods the game has on now), **From a Workshop collection** (paste the collection's link; the profile gets the mods of it you already have, the rest can be subscribed in Explore) or **From scratch**. With profiles already made, **Choose a profile** opens Profiles. Cards that need a profile lie face down until then.

## First steps

A checklist of what the Studio still needs, each item read from the real state with its own button:

- the game folder and your Zomboid folder;
- Steam open and signed in (**Check again** looks again);
- a profile on;
- a look of your own (optional).

It counts as it goes ("3 of 5"). Once everything is done it goes away by itself; its X hides it for good.

## The cards

- **Your collection**: how many mods are on your PC and on in this profile, and what they take on disk, split into Workshop and `Zomboid/mods`. A bar shows what is **In use**, **Only kept off**, **Used by nothing** and **Earlier versions kept**; "could be freed" leads to Diagnostics > Disk. **Measure again** measures once more.
- **Your folders**: the Studio's own folders (backups, cache, logs) and the free space of each drive.
- **Accounts**: whether Steam is running.
- **Your week with the Studio**: games of the last 7 days, the ones that went badly, new errors, what the Doctor learned, fixes applied and whether they worked, crashes.
- **Profiles**: each one with its mods on, its size and how its last game on this PC ended.
- **Favorites**: the active profile's starred mods, on or off.
- **Servers**: your servers, running or off.
- **The Doctor**: what it learned lately, and **Ask the Doctor**.
- **Live**: while the game runs, its state, its slowest frame and the session's errors.
- **Notes**, **Calendar** and **Calculator**: small tools of your own. Notes stay on this PC.
- **Game news** and **Stable and pre-release**: below.

## Moving and changing cards

- Drag a card by its title to move it.
- **⋯** on a card changes its look: **Frame** (glass, plain panel, paper, folder, clipboard, old monitor, radio, or **As the theme**), **Transparency** and **Size** (small, medium, wide, full width). **← Earlier** and **Later →** move it one place; **Take this card off** removes it from the board.
- **Add a card** puts a card on the board: one you took off, or one that starts off (the Calculator, for example). Right-clicking the background between the cards offers the same, after **Look…** (the Hub's background and panels).
- Simple, Complete and Complete with the developer options each remember their own board.

## Game news

The [Game news](ui:hub.news) card shows Project Zomboid's official news from Steam and the builds that are out:

- **Stable** and **Pre-release**, with their build numbers when SteamCMD is on this PC (without it, the versions come from the news titles only, and it says so), and **Your game**: up to date, or Steam has a newer build for it.
- **Read more in your web browser** opens a news item. **Refresh** asks again; otherwise Steam is asked at most every 3 hours. Offline, the card shows the news it kept, with their date.
- When something happens (a new pre-release, a build going stable, your game updating), the card says it in one line with how many steps of it are done, and **Open in What's new** leads to the guided steps: see [What's new](help:whats-new).

The **Stable and pre-release** card says when a pre-release is out and opens the window where you keep both builds: see [Stable and pre-release](help:builds).

## Opening somewhere else

Settings > The app > [What should open when the Studio starts?](ui:settings.app.start) can open a profile's screen instead of the Hub. See [App Settings](help:settings).
