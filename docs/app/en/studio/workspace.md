---
id: workspace
part: studio
version: 1
aliases: layout, windows, taskbar, modules, columns, split screen
help: shell.modules, shell.taskbar, shell.topbar, shell.view, shell.search, settings.look.layouts, settings.look.taskbar
related: look, settings, hub
---
# Your workspace

How the Studio's window is laid out and how to move around it: the modules column, the taskbar, windows inside the app, work layouts, quick search and the right-click menu. Nothing here changes your mods; it only changes how the app is arranged, on this PC.

## The modules column

[The column on the left](ui:shell.modules) lists the screens.

- Drag a screen to put it elsewhere, or right-click it: **Move up**, **Move down**, **Look…**, **Hide (goes to More)**. Hidden screens wait under **More**, never gone. Right-clicking an empty part of a screen opens the same **Look…** for that screen (where the bar is on, also moving it between the column and the bar).
- The chevrons at its top fold it to icons and back. Drag its edge to make it wider or narrower; dragged to the left edge it keeps only the icons; double-click the edge for its first width. A narrow window shows icons only.
- Ctrl+1 to Ctrl+9 open the 1st to 9th screen in the order you gave them; each screen's tooltip says its number.

### Column views and module tiles

The **Customize the column** button (at the top of the column) or a right-click on the column picks the **Column view**:

- **List (icon and name)**, **Icons only**, **Grid, 2 per row**, **Grid, 3 per row** or **Banner**.

Right-click a screen > **Look…** gives it its own **Icon**, **Colour**, **Picture** (a copy goes into the app's folder, and the path is shown; the file you pick stays where it is), **Tile size** (offered only in the column's Grid and Banner views, the only ones that draw tiles; in List, Icons only and the bar the panel says so instead) and whether its count shows. **Back to default (this module)** undoes one; **Back to default (all modules: order, looks, pictures, view)** undoes them all.

## The taskbar

[A bar along the window's edge](ui:settings.look.taskbar), like Windows':

- **On the left**: the button of the work layouts, your pins and the active profile's favorites, then the windows you have open, one button per kind with the picture of the one in front (a mod's, a Workshop page's) or its kind's icon, and how many are open. What does not fit goes under "»".
- **On the right**, only what is going on: Steam's download with its progress (click: Downloads), the game with its build (click: Monitor > Live), your server (click: Servers) and the session's notices (click lists them).

### Pins

Right-click a mod, a profile, a save, a server, a Workshop page or collection, or a screen, and choose **Pin to the bar**. A click on a pin opens it where it lives. Drag a pin, or Alt+Left/Right, to move it; right-click to move or remove it. A pin whose target is gone stays greyed, "No longer here", until you remove it.

Settings > Appearance > **Taskbar** turns the bar off (the pins go back under the modules, as **Pin to the column**), puts it at the top, or hides it until the pointer reaches the edge.

## Windows inside the app

A mod's details, a Workshop page, a collection and a profile can open as windows over the screens, and stay open as you move from screen to screen:

- Mod List: double-click a row, or right-click > **Open in a window**. Explore and pins open Workshop pages and collections; a profile card has its own button.
- Drag a window by its title bar; resize it from its edges and corners. Double-click the title to maximise or restore.
- Snap: drag it to a side for half the screen, to a corner for a quarter, to the top to maximise. After a half, the Studio offers the other windows for the other half (**Fill the other half with:**).
- Minimise sends it to the taskbar: one button per kind with a count, a preview on hover, right above the bar (below it for a bar at the top), every window's thumbnail fitting without scrolling (smaller or in rows when there are many; past that, "+N" and Ctrl+Tab). Right-click there: **Close**, **Pin**, **Close all**.
- A click on the screen behind sends the windows to the taskbar (the help stays).
- A link inside a window opens in the same window, with **Back**.
- **⋯** in the title bar, or right-click on an empty part of the window (its first item is **Look…**, then the title bar's actions and pinning), changes the window's look: **Every profile window** (or mod, Workshop page…) or **Only this window**; then its frame, how see-through it is and a background picture. Each control says what it changes, every change shows at once on the window, and **Reset** puts it back.

Keys: **Ctrl+Tab** goes through the open windows (latest first, with Shift backwards; let go of Ctrl to pick one), **Ctrl+W** closes the one in front (**Esc** too, when the window itself has focus), **Ctrl+↑** maximises, **Ctrl+↓** restores and then minimises, **Ctrl+←** / **Ctrl+→** put it on a half.

The wiki is one of these windows too: [the book button](ui:shell.wiki) at the top or F1 opens and closes it; it floats, moves and resizes like the others and can be minimised to the taskbar. Back and forward (or Alt+Left and Alt+Right) keep the pages you read.

## Work layouts

Where the modules go and how the bar behaves, switched with one click:

- **Column**: modules in the column, pins and windows in the bar. As always.
- **Bar only**: no column; the modules sit at the start of the bar and the whole screen is for the content.
- **Compact**: a thin column of icons and a bar that hides until the pointer reaches the edge.
- Your own: Settings > Appearance > [Work layout](ui:settings.look.layouts) > **Save the screen as it is now as** a name. The same name replaces it; **Rename** and **Remove** are there too.

Switch with the button at the start of the taskbar or **Ctrl+Shift+L** (the next one). Under **Profiles**, **Each profile its own** keeps the layout you pick with the profile that is on.

## Quick search

**Ctrl+F**, or [the Search field](ui:shell.search) at the top, finds mods, profiles, saves, servers, your lists, screens, settings and help in one box. Type a name, an id or a word like "language" or "bigger text"; typos and missing accents are fine. Arrows move, **Enter** opens (a setting lights up where it is), **Tab** jumps to the next group, **Esc** closes. **/** goes to the search box of the screen in front. With the box empty it shows what you opened lately. Only safe things run at once (Play, Check again); anything that would change your list only opens its screen. In the code editors of the Merger and Developer, Ctrl+F is the editor's own find; in the Monitor's log it goes to the log's search box. More in [the help index](help:index).

## The right-click menu

Settings > The app > [Right-click menu](ui:settings.app.menuStyle):

- **List**: the usual menu. The default.
- **Radial**: a ring around the pointer. Hold the right button, move toward an action and let go, or click once and pick. Each direction means the same everywhere: up opens, down switches on or off, right goes to the folder or page, left organises, bottom right removes; a menu of eight actions or fewer shows them all; a longer one first fills every free direction (the most used actions first; the bottom right only gets something harmless in a menu with nothing to remove) and keeps the rest under **More…**, another ring in the same place (its centre, or Esc, goes back one ring), never a plain list. A few related actions come together under one entry (such as **Order…** and **Lists and profiles…** in the Mod List) that opens a ring of its own. An action you cannot use now is dashed; point at it for the reason. In the ring, the arrows point and 1 to 8 pick a direction. The centre shows what you clicked, its picture or icon and its name (on two lines, smaller, when it is long). Near the window's edge (the module column, the taskbar) the ring moves in; holding and dragging still goes the way you move. Each label sits outside the ring by its direction; near an edge it moves along the ring, so no label covers another or the ring, or leaves the window.

From the keyboard (Shift+F10 or the Menu key) the list always opens.

## Live while the game runs

While the game is open, a slim line under the top bar shows FPS, the longest frame, memory, CPU and Lua errors. A click opens the Monitor's Live panel.

## Keyboard shortcuts

Every key, grouped by where it works: [Keyboard shortcuts](help:shortcuts). The same list is in Settings > The app.
