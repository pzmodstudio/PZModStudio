---
id: health-doctor
part: studio
version: 3
order: 33
aliases: doctor, brain, ask the doctor, learned on this pc, what changed, mark this moment, hunt by halves, crash report
help:
related: doctor-guides, health, health-mods, health-problems, monitor
---
# The Doctor and what this PC learns

Local reports use this PC’s data. ChatGPT is optional and sends your request to OpenAI. Workshop and updates use the internet. Only your question and any summary you select go to Ollama on this PC. No Studio tools. [Show me](show:module.HEALTH)

## What this PC learns

Besides the index it ships with, each app learns from its own PC. In the background it reads the game and server session logs the game keeps and notes which mods were on, in which version, and which errors the game blamed on them (the same ones the Monitor shows).

When a mod gives the same error in 3 or more sessions, with the same version and on the installed build, it shows in Diagnostics as **Learned on this PC** (`learned_issue`), with the count as its evidence: "in 8 of 14 of your sessions". When the app's index already speaks of that problem, only the index's row shows. A Java patch the log blames on several mods at once is not learned, as it cannot tell whose it is.

When the mod updates, the count starts from zero; when its last 5 sessions that could have shown it went without it (fixed, or a fix that worked), it is no longer shown. Only sessions of the same kind and as far along count: a server, or a game that stopped at the menu, says nothing about an error seen only with a save loaded. **No longer happens** takes it out by hand. The Diagnostics front page says how many sessions it learned from.

## Ask the Doctor

In the top bar, open **Ask the Doctor** and select **What is wrong?** to describe a problem. Choose a mod for its history or enter a name, ID or topic. Check requirements, affected mods, log entries and Wiki sources. A mod appearing in a trace is a clue. **Suggest groups** lets you review the members before confirming.

## Review a plan

Start with the first step. Automatic mode can include consecutive eligible steps to enable dependencies or correct load order. Review the active profile and changes, then confirm. Opening a screen makes no changes. Studio saves a backup before applying the plan. Use Undo in the same profile, even after restarting Studio.

## Test the result

Repeat the action in the same profile on a copy of your save. Report whether it worked, still fails or remains unclear. Applying a change alone does not confirm a fix. Use [guided checks](help:doctor-guides) for crashes, performance or a return from Frozen.

## With the game (Studio Link)

- On the game's main menu, the PZ Mod Studio card (top right) shows what the Doctor would say first: whether the last sessions with this list went badly, whether the last one crashed, which errors repeat. The app writes it every time it checks, so the card says the last thing it knew even when the app is closed.
- The Link keeps a diary of which save you loaded and whether you went back to the menu (rather than closing the window). So each session says "save X · went back to the menu", also those played with the app closed.
- In the pause menu, **Mark this moment** records when you noticed the problem. Compare the time with the log in Monitor Center.
- If Diagnostics suggests testing half the list at a time, repeat the same action after each launch. Keep a copy of your save.

## What the brain tells from the sessions

- **What changed**: when an error repeats, when it began and what was different from the last session that went without it (mods added, taken out or updated, its place in the order, the game's build). It says it as what changed then, not as the cause. It shows on the Diagnostics row and in the mod's history.
- **Fixes remembered**: each fix you apply (from Diagnostics, **Fix N problems automatically**, the Mod List or the Monitor) is noted once it is done: a fix you cancel or that fails is not. Pressing the same fix again within 10 minutes counts once. The sessions after it that could have shown the error say whether it stopped.
- **Before playing**: when the last sessions with nearly the same list did not even reach the menu or ran out of memory, the app says so when you press Play, with what differs from the last one that got into a save, and asks whether to play anyway.
- **A mod's history**: in the Mod List, the **On this PC** section of the right panel.
- **Slower loading** and a **game update** that made several mods fail at once.
- **Real crashes**: when Java falls over it leaves a report (`hs_err_pid…log`) in the game's folder; the brain reads it and ties it to its session ("it fell over: the PC ran out of memory" or "a fatal Java error in that library"). Closing the game with X or Alt+F4 leaves none, so that never counts as a crash.

## See also

- [Diagnostics](help:health): the overview, where the Doctor lives.
- [What each problem means](help:health-problems): including `learned_issue`.
- [Monitor Center](help:monitor): the errors the Doctor reads.
- [Mod List](help:mod-list): a mod's history in the right panel.
