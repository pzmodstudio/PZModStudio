---
id: doctor-guides
part: studio
version: 1
order: 34
aliases: Return from Frozen to stable, Share a multiplayer profile, Crash after an update, Investigate FPS drops, Clean up mods safely, Refresh the Doctor after an update, Read a diagnosis
help:
related: health-doctor, frozen-workflow, monitor, servers, whats-new
---
# Guided checks

## Return from Frozen to stable

1. Keep the frozen game and saves intact. Select the stable Steam build for Diagnostics and compare local copies with Workshop.
2. Check stable for missing requirements and obsolete fixes. Update only the working copy after backing it up.
3. Load a duplicate save on stable. Verify the character, map and interactions before switching back permanently.

## Share a multiplayer profile

1. Compare the client and server builds, mod IDs, order and maps. Identify any local patches.
2. Check the client profile. Resolve dependencies before exporting. A clean client check does not test the server.
3. Export the profile with Workshop IDs and its optional personal merge package. Test import in a separate profile and confirm a friend can join. Keep the merge off Workshop.

## Crash after an update

1. Find the first error in the latest failed session. Compare the last working build and changed mods. A stack frame alone does not identify the cause.
2. Check for blockers and outdated local copies. If Java is missing, review ZombieBuddy before changing the list.
3. Reproduce on a copy, changing one variable at a time. Confirm the same action now works twice. If it fails, restore and compare logs.

## Investigate FPS drops

1. Measure FPS and Lua time on a repeatable route after warm-up. Record the scene, zoom and active mods.
2. Check for repeated errors before blaming a slow mod. Compare only sessions on the same build.
3. On a copy, repeat the route with one reversible change. Confirm only a repeatable gain and restore the original settings otherwise.

## Clean up mods safely

1. Back up the profile and saves. Check which saves, servers and dependent mods use each candidate.
2. Disable one candidate in a duplicate profile before deleting anything. Check that test profile for missing dependencies.
3. Load a copy of the save. Confirm the map and items are intact. Restore the required mods if anything is missing.

## Refresh the Doctor after an update

1. Check the installed build in What’s New. Run Update the Doctor when offered to compare game APIs. Rules and known issues ship with Studio releases.
2. Run a full check for this build. Older findings may no longer apply after the game or a mod changes.
3. Compare current evidence with the new report. Confirm that the expected build and mods were checked. Treat untested calls as uncertain.

## Read a diagnosis

1. Select the affected profile and build. Compare the save’s mod list with the profile.
2. Run the full check. Review blocking cases first, then optional actions. Back up before applying a change.
3. Repeat the original action on a copy. Confirm only what you observed. If unclear, leave the step pending and keep the log.
