---
id: health-problems
part: studio
version: 1
order: 32
aliases: problem codes, missing_dependency, file_conflict, function_overridden, floods_console, community rules, known issues
help:
related: health, health-mods, health-doctor, merger
---
# What each problem means

Each row in Diagnostics carries a short code. This page says what each one means, grouped by what it is about.

## Requirements, order and versions

- `missing_mod` (Not installed): a mod in your list is not on disk. If an installed mod has almost the same id, it offers to switch that one on instead.
- `not_for_build`, `outside_version_range`, `invalid_mod_info`: the game will not load this mod on your build, or its `mod.info` is broken.
- `missing_dependency`: the mod requires another that is not installed.
- `dependency_not_enabled`: the required mod is installed but off.
- `dependency_after`, `load_after_order`, `load_before_order`: two mods are in the wrong order.
- `dependency_unavailable`: a required mod cannot load itself.
- `incompatible`: the mod says it does not work with another mod you have on.
- `duplicate_entry`: the same mod is in the list twice.
- `two_mod_managers`: another mod manager that draws the game's Mods screen is on next to Studio Link.
- `workshop_update_pending`: Steam has a newer version that is not downloaded yet. Servers reject players whose mod versions differ.

## Files two mods ship

- `file_conflict`: two mods ship the same file and the game only uses the last one.
- `file_conflict_on_purpose` (**Replaces its base mod's file**): the mod whose copy the game uses requires the other (a patch of its base mod), so it replaces that file on purpose. Nothing to do, and nothing to merge: a merge would bring back what the patch took out.
- `file_conflict_on_purpose_stale` (**Merge no longer needed**): your package still carries a merge of a file that a patch replaces on purpose, and a mod changed that file since, so the game reads an outdated copy. Take the file out of the package (**Take out of the package**): the game then uses the patch's own copy.

Rows about the same definition can be opened with **By file** to see each mod's file. Click a definition there to open it in the Merger.

## Functions and definitions two mods change

- `function_overridden` (**Cuts another mod off**): a mod replaces a function of the game, or of another mod, after another mod changed it, so that change never runs. When many functions of one mod are cut off by another (two versions of the same mod on at once), it is one row. With Studio Link on it is checked in the running game: the row says **Seen in the running game**, or `function_seen_other` (**Another version in the game**) shows when the game has another mod's version. When the mod that wins requires the mod it cuts off (a patch of its base mod), it does so on purpose: the row says there is nothing to do and offers no move, since the game always loads a requirement first.
- `tiledef_clash`: two mods file their tiles under the same `tiledef` number with different sheets, so some tiles show as the other mod's or go missing. Keep one on, or ask an author to change the number. `file_conflict` rows also say whether the log of the last session (with this same list) confirms which copy the game used.
- `script_definition_conflict` and `translation_conflict`: two mods define the same item, recipe or name differently; the one that loads last wins. Rows ending in `_stale` mean you merged it before, but a mod changed since; `_settled` means your package already settles it.

## Java, the game's folder and the console

- `java_link_broken` (**Java older than this build**): the mod's Java uses classes, methods or fields the installed game no longer has (an update changed them). That code fails when it runs. If the Monitor shows it failing, look for an update of the mod or turn it off; if it works, the mod checks first.
- `game_folder_changed` (**The game's folder changed**): while the game ran, files of its own folder changed, where the game never writes. The app compares the game's folder, the Zomboid folder (without saves or logs) and ZombieBuddy's when the game opens and when it closes, only while the app is open.
- `floods_console` (shown in the Mod List as **Fills the console**): in your last session this mod wrote more than 1,000 lines of errors to the console. That slows the game and hides other mods' errors. Look at them in the Monitor Center, or switch the mod off.

## Rules and what this PC learned

- `user_rule_order`: one of your own load-order rules is broken.
- `community_rule_order`, `community_incompatible`, `community_known_issue`, `community_successor`: what the Studio's rules and mod index say about your mods. A known issue has **No longer happens**: it is not shown again on this PC.
- `learned_issue`: an error a mod gave in 3 or more of your sessions with the same version (see [what this PC learns](help:health-doctor)).

## Your patch package

- `package_built_for_other_list`: your Studio package was built with a different mod list than this profile.
- `package_file_stale`: your package carries an old copy of a mod's file, and the mod has changed that file since. The game reads the old copy.
- `package_file_differs`, `package_file_orphan`: your package carries a file that only one mod in the list ships, or that no mod in the list ships. Take it out if you no longer need it.

## Security and notes

- `security_executable`, `security_script`, `security_java`, `security_lua`: what a mod could do beyond modding, on the **Security** tab ([see Checking your mods](help:health-mods)).
- `security_java_unreadable` (**Java not checked**): a mod's jar could not be read (not a valid zip, or too big), so the security scan did not check it. Not checked is not the same as clean; nothing to do.
- `compatible_copy`, `shadowed_copy`, `updated_since_last_play`: notes about which copy of a mod is used and what changed.

## The Studio's rules and index

The Studio carries load-order rules, pairs of mods that do not go together, and an index of known issues with their fix. They come with each version of the app; nothing is downloaded, and nothing is sent. They show up as `community_*` rows. A known issue is left out by itself when the mod's own files show it is gone (an update fixed the file it was about), or when the mod changed after the issue was seen and its log line no longer appears in your session. **No longer happens** leaves one out by hand.

## See also

- [Checking your mods](help:health-mods): the tabs, the fix buttons and fixing many at once.
- [The Doctor and what this PC learns](help:health-doctor): where `learned_issue` comes from.
- [Merger](help:merger): settle file and definition conflicts.
