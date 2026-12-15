# Icons and where actions sit

Labels in the ring menu show only on hover, so the icon must say what an item does. One icon, one meaning,
everywhere.

## Every action has an icon

- Menu and ring items: give each item its own `icon`. An item without one gets its tone's icon
  (`app/code/src/components/common/menuIcons.ts`): danger Trash2, good Power, go AppWindow, look Palette, fav Star,
  neutral CircleDot; a group ChevronsRight.
- The tone of an icon is fixed in `menuTone.ts` (`BY_ICON`). Never use an icon of one tone for an action of
  another (no Trash2 for "hide", no Star for "pin to bar").
- Buttons with words carry an icon before the words when they start something (open, ask, load).
- A button that is only an icon has `aria-label` and `title`.

## Common verbs

| Action | Icon |
| :--- | :--- |
| remove, delete | Trash2 |
| switch on / off | Power / PowerOff |
| add | CirclePlus, ListPlus, FolderPlus |
| open a screen or window | AppWindow |
| open a folder | FolderOpen |
| open on the web | ExternalLink |
| search | Search |
| look, colours | Palette |
| favourite, pin | Star, Pin |
| copy | Copy |
| refresh, scan again | RefreshCw |
| undo / redo | Undo2 / Redo2 |
| move up / down, first / last | ArrowUp / ArrowDown, ChevronsUp / ChevronsDown |
| help | HelpCircle |
| more | MoreHorizontal |
| last session, history | History |
| the Doctor | Stethoscope |
| game builds | GitBranch |

## Fixed places

- Ring menu: Help NW, Look NE, the remove corner SE, More SW (`radialRules.ts`, `menuLook.ts`).
- A card or window: its ⋯ menu and its close X at the top right; its title and icon at the top left.
- A dialog: the main step at the right end of its button row, Cancel just left of it, anything that
  removes at the far left.
- A row of a list: its switch (the torch in Survival) at the left after the number; move and remove at the
  right end, remove last.
- A tool bar: search first at the left, then filters; undo/redo, select all and "More filters" at the right.
- Back or previous at the left, next at the right.
