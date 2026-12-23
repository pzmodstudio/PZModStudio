---
id: mod-list-find
part: studio
version: 1
order: 11
aliases: search, filter, filters, sort, tags, row tags, more filters, wrench
help: 
related: mod-list, health
---
# Finding mods and reading the tags

How to narrow a long list down to the mods you want, and what the small tags on each row are telling you. [Show me](show:module.MOD_LIST)

## Search and the filter row

- The search box matches the name, the mod id, the Workshop id and your notes.
- [More filters](ui:modlist.more) opens a second row with the controls used less often: the other filter tabs, the groups, the source, the tag, **Profile's mods** / **All installed**, the list presets, the earlier lists and refresh. It remembers whether you left it open, and counts the filters set inside it. A filter set there also shows as a chip, with × to clear it, while the row is closed.
- [Choose which controls to show](ui:modlist.controls) (the checklist button): ticked controls stay in the toolbar, the others go under **More filters**. Nothing is removed; **Back to default** puts them as they came.
- **clear filters** shows every mod again.

## The filters and the sort

- The filter buttons: **All**, **On**, **Off**, **Favorites**, **Updated**, **Problems**, **Maps**, **Libraries**, **Can't load**. Each shows its count.
- **Sort: load order**, **Sort: name**, **Sort: newest installs** or **Sort: oldest installs** (by when each mod was installed: when its folder was made; for a Workshop one, the first download, which updates do not change; each row shows the date and mods not installed go last).
- Dragging works sorted by name too: the mod goes to the place of the one you drop it on.

## Group, source and tag

- The **Groups** menu and one of your groups, the source (**Steam Workshop**, **Your Workshop uploads**, **Installed by hand**, **Fixed copies**...), a tag (errors or warnings last session, slow to load, heavy on the game, a Diagnostics problem) and **Profile's mods** / **All installed**.
- The game's Mods screen (Studio Link mod) has the same filters in the same order. Updated, Libraries, the group, the source and the tag need PZ Mod Studio; without it the game says so where they would be.

## Row tags

A row shows only what asks for something, so the list stays readable:

- Diagnostics warnings you need to act on or that are worth doing (such as **Needs a mod that is off** or **Loads too early**), with the wrench button beside them that applies the fix. Click the tag to go to the related mod or to Diagnostics.
- The ones only good to know fold into one small tag with an **i** and how many; the panel on the right shows them all.

## What else a row can show

- Errors or warnings the game logged for the mod last time, loading that took over 1 second, and its share of the game's time from 5 % (measured in Diagnostics > Mods > Time per mod).
- Where it comes from, only when not Steam (**Local**, **Compat copy**...).
- With **All installed**, a profiles icon with a number: **✓** when it is in the active profile (and **+N** when in others too), or how many profiles hold it. Hover for their names.

Shorter loading times, the Steam origin and everything else are in the panel on the right.

## See also

- [Mod List](help:mod-list): the list, the panel on the right and the load order.
- [Groups, notes and the right-click menu](help:mod-list-organize): sort the list your own way.
- [Diagnostics](help:health): what the warning tags come from.
