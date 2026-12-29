---
id: play-builds
part: studio
version: 1
aliases: freeze stable, switch branch, pre-release folder, ready for 42, game build
help: builds.*
related: builds, whats-new, kept-versions
---
# Switch builds

Play the stable build and the pre-release on the same PC without one spoiling the other. The Studio keeps a frozen copy of the build you want to keep, Steam's install takes the other, and each build has its own data folder. For what the two builds are, see [Stable and pre-release](help:builds).

Open it from [Play's menu](ui:shell.play) (the arrow beside it) > **Stable and pre-release…**, or from the **Stable and pre-release** card on the Hub. When a new pre-release is out, [What's new](help:whats-new) walks you through the same steps in order.

## What you see

At the top, what Steam has installed now (the stable, or a branch and its version). Then, in this order:

- **Freeze my stable**: a copy of today's build.
- **Switch Steam to (branch)**: the steps to change branch in Steam.
- **The pre-release's own data folder**.
- **Ready for 42.xx?**: your mods, one by one.

## Freeze my stable

A copy of the build Steam has now, kept by the Studio. Steam's install is only read, never changed.

1. Press **Freeze my stable (version)…**.
2. The Studio shows **Where** it goes (**Choose another place** picks another), the measured size and the free space on that drive, before anything is copied.
3. Pick how: **Copy everything** (the copy stands on its own) or **Share the unchanged files with Steam's install** (hardlinks: the copy itself takes much less; only on the same drive as the game; files the game or mods edit are always real copies).
4. **Make the copy**. Each file is checked after copying. **Cancel** stops it and removes the half-made copy.

## Keeping a frozen copy

A frozen copy shows its size and its age: when Steam's branch moves on, it says so. **Refresh** freezes the newer one, **Check the copy** compares it with how it was frozen, **Remove** deletes it for good (it asks first; Steam's install and your saves are not touched).

## Switching branch in Steam

The Studio cannot switch Steam's branch for you: you do it in Steam, and the window shows the steps.

1. **Open Steam**.
2. In the Library, right-click Project Zomboid > **Properties** > **Betas** ("Game versions & betas").
3. Choose the branch named in the window (or **None** to go back to the stable).

The Studio watches Steam's record and shows the download as it goes, until it says **Done**. Freeze your stable first: switching makes Steam download the other build over it.

## The pre-release's own data folder

The pre-release always runs with a separate folder for saves, options, logs and its mod list (`Zomboid_prerelease`). A 42.23 save cannot open in 42.22, and a 42.22 save opened in 42.23 is converted for good, so the two never share one.

- It is made only when you ask: **Make the folder** (later, **Bring it up to date**). Before that the window says where it goes, how much it takes and the free space.
- Its mod list is your active profile's, without the mods the pre-release would not load. Your mods in development are linked; other local mods are copied. Fixed copies made for the stable are left out: the pre-release reads the Workshop originals.
- Workshop mods are read from Steam's folder as always. Nothing in your Zomboid folder is changed.

After preparing the folder, close the game, choose a single-player save and press **Copy to pre-release**. The Studio copies it under the same game mode and gives it a new name if needed. Start the pre-release and choose **Load** in the game. Changes to the copy stay there. A save without a readable world version is left out.

## Play picks the build

[Play's menu](ui:shell.play) has a **Game build** part: **Stable (Steam)**, **Pre-release (Steam)**, or **Stable (frozen version)**, each saying which data folder it uses. The pre-release starts at the main menu only: your saves and servers belong to the stable build. If the build that ran is not the one chosen (Steam started its own install), the Studio says so after the launch.

## Ready for 42.xx?

Each mod of your active profile, read with the game's own rules for the pre-release (its version folders and `versionMin` / `versionMax`). **Check** sorts them into:

- **Ship a folder for it**: its author already made one.
- **Blocked**: the pre-release does not load it.
- **Taken down by a blocked mod**: it requires one that is blocked.
- **No specific folder: load as now**: the same files; its code may still call something the new build changed.
- **Unknown**.

Play's menu offers the same check under the build list.

## Diagnostics follows the build you play

[Diagnostics](ui:shell.diagnostics) checks your mods for the build your Zomboid folder really plays, and says which one ("Checking for 42.22.2 (frozen)"). With two builds on the PC a switch at the top picks which one it checks. A build your Zomboid folder does not play is only a preview: no fixed copies are made or removed for it. The Monitor has its own **Pre-release** tab while the pre-release runs, and what the Studio learns from your games is kept apart for each build.

## What you do by hand

- Switch branch in Steam (above).
- Close the game before freezing, switching or playing another build.
- Pick the build in Play's menu.
- With the **Dev** switch on, the window also offers the pre-release through SteamCMD, in a folder of its own while Steam stays on the stable. SteamCMD opens in its own window and you type your Steam account, password and Steam Guard code there; the Studio never sees them.

## Risks to know

- A stable save opened in the pre-release is converted and will not open in the stable again. Keep the pre-release in its own data folder (the Studio always does).
- Without a frozen copy, switching branch replaces the stable in Steam's install.
- Files that Steam does not put in the game folder (ZombieBuddy, loose game classes some mods install) stay there when Steam moves to the pre-release, and may not work on it. The Studio names them in one line; a frozen stable keeps its own copies.
- A mod that loads on the pre-release can still fail in play: "Ready" reads the folders and limits, not the code.

## See also

- [Stable and pre-release](help:builds): what the two builds are and how the game treats saves and mods.
- [What's new](help:whats-new): the same steps, in order, when an update arrives.
- [Kept versions](help:kept-versions): older versions of Workshop mods.
- Where in Studio: [Show me](show:spot.shell.play)
- [Java permissions · ZombieBuddy](help:java-permissions)
- [Frozen sessions and stable return](help:frozen-workflow)
