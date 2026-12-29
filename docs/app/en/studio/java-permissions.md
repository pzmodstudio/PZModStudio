---
id: java-permissions
part: studio
version: 1
aliases: ZombieBuddy, Viewpoint, JAR, Java, Shift, Frozen, deny-new, Studio Guardian
related: play-builds, servers-host, health-problems
---
# Java permissions · ZombieBuddy

## Studio Guardian

Scan an installed mod from its card without running its code. Studio scans subscriptions it sees arrive and shows reports in Diagnostics. It compares the last two fully scanned versions on this PC. A domain in code does not prove a connection occurred. If unsure, keep the mod off.

In Diagnostics, open Studio Guardian for your active profile. Inspect file fingerprints and dependency chains. Save a reference to compare at normal Steam launch. A change is a reason to review, not evidence of malware. Forget the reference to stop comparing. Frozen builds, pre-release and server sessions need their own checks.

You can compare a list of Java and native files with a friend. Review the IDs, relative filenames and hashes before sharing. A match cannot prove safety or identical profiles. Where offered, create an inactive test profile without the listed mods, dependents and merge packages. Start a new world. The game installation and launcher are still shared.

## Before playing

Open the Play menu and choose **Java permissions**. Check the profile and version. Pre-release uses the list in its own folder. A local server uses its own mod list, which can differ.

## Reading the list

**Different file** means a previous approval for the same ID does not cover this content. **No decision** means no approval was found for this file. **Declined** is a saved decision. If the file cannot be read, check installation and compatibility. Expand the dependencies to see which add-ons could fail.

## After switching builds

A frozen copy preserves the game. Workshop can still update mods. Switching branches, restoring a mod or switching between local and Workshop copies can change the selected JAR. Returning to stable may not restore the same files. An approval for the same ID and content may still apply.

## Review and test

1. Close the game. Start the client with the selected mods and hold Shift during loading. In ZombieBuddy check each file’s author and origin. Leave it unapproved if unsure. Save your decision to reuse it. Studio never edits this file.
2. Close the client, check again and then start the server. Each friend reviews permissions on their own PC. Importing a profile or Merger package grants no permissions. If something fails, look for `[ZB]` and the mod ID in Monitor. Even approved files can fail due to incompatibility or an invalid signature.
