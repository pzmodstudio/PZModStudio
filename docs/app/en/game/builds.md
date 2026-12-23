---
id: builds
part: game
version: 3
order: 4
aliases: pre-release, unstable, beta, branch, stable, game versions
help: 
related: play-builds, kept-versions, whats-new
---
# Stable and pre-release

Project Zomboid comes in two builds: the stable build most players use, and a pre-release that Steam offers as an opt-in beta branch. The pre-release gets new things first and breaks more often.

## The two builds

- **Stable**: what Steam installs by default, and what most mods are made for.
- **Pre-release**: an opt-in branch, chosen in the game's **Betas** options in Steam. It is newer, it changes between updates, and some mods do not load on it until their authors update them.

Steam keeps one install at a time: choosing a branch makes it download that build over the other.

## What the game does with your saves

A save opened in a newer build is converted for good: the older build cannot open it again. A 42.23 save does not open in 42.22. That is why a pre-release should run with its own data folder, never the stable's.

## Mods and builds

B42 chooses a compatible folder. With folders 42 and 42.21, build 42.20 can use 42 and 42.23 can use 42.21. Check versionMin and versionMax. Without a compatible folder the mod may not load. Steam may remove old branches.

## See also

- [Switch builds](help:play-builds): freeze your stable, switch the branch and give the pre-release its own folder.
- [Kept versions](help:kept-versions): older versions of Workshop mods.
- [What's new](help:whats-new): the steps to follow when an update arrives.
- Where in Studio: [Show me](show:spot.shell.play)

## Continue

- [First day and shelter](help:first-day)
- [A missing save after an update](help:recover-world)
- [Joining a server and reconnecting](help:join-world)
