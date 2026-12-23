---
id: field-actions
part: modding
version: 2
order: 15
aliases: timed action, acciones temporizadas, ISTimedActionQueue, ISHandcraftAction, cancel, Timed actions and cancellation
related: field-recipe, field-mp, first-lua
---
# Timed actions and cancellation

Project Zomboid 42.23.0 · Test world

Use the paper recipe as a minimal timed action. Observe starting, progress, cancellation and completion separately.

## Try it

Stand at the counter with one sheet. Start Craft and cancel during progress. Repeat without cancelling. When building your own action check requirements again just before consuming items.

## What to check

Cancellation keeps the sheet. Completion consumes it once. Look at ISHandcraftAction in the installed Lua files. Keep progress display separate from changes to inventory.

For AnySurfaceCraft, passing nil as the work surface can block a valid recipe. Check ISEntityUI.FindCraftSurface(player, 2) and the queue in ISEntityUI.HandcraftStart. A queued action has not necessarily finished.

## Continue

- [Create a crafting recipe](help:field-recipe)
- [Two players, one action](help:field-mp)
- [Your first Lua](help:first-lua)
