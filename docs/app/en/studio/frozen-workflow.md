---
id: frozen-workflow
part: studio
version: 1
aliases: Frozen, Steam, ZombieBuddy, Merger, Workshop
related: play-builds, kept-versions, java-permissions
---
# Frozen sessions and stable return

Only the session button uses isolated mods and saves. The build selector alone picks the game files.

## 1. Preview session

[Game](help:play-builds) · [Frozen sessions and stable return](show:spot.shell.play)

Close the game. On stable Steam, freeze the game first. An independent copy protects against changes to shared files. Preview the active profile, dependencies, Merger packages, settings and solo saves. Check disk space and warnings before creating the session.

**Disk space → Measure folders**. Logical sizes can count shared files twice.

## 2. Create Frozen session

**Play Frozen**. Play from the session while Steam updates. Check Java permissions for each changed file in ZombieBuddy. Keep the same profile for comparison.

Different or unknown mod list. Each save keeps its own list. Check for missing mods.

Use a separate backup before updating. Sessions are for solo play, without Steam networking. They copy the installed files, including active local patches. A save can require extra mods. If one is missing, resolve it before loading. Studio checks permissions but never grants them. Rebuild outdated Merger packages before the trial. If you keep playing Frozen after making a trial, create a fresh trial before returning. Only the chosen world is copied back. Your normal settings stay in place.

[Java · ZombieBuddy](help:java-permissions)

## 3. Compare with stable

**Changed mods → Create stable trial → Test stable**

Compare with stable, create a trial and load your save. Check the world and logs, quit and copy the tested save back under a new name. Keep Frozen for rollback.

## 4. Copy to stable

In Load, choose the new save at `Saves/…/*_Studio_…`

Files changed. Preview again or create a new trial.

**Manage copies**. Move dependent sessions to the bin first. Move Frozen with its saves to the bin? Space is freed when emptied.
