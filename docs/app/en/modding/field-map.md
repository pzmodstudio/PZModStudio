---
id: field-map
part: modding
version: 3
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, Create a test map
related: maps, developer, field-release
---
# Create a test map

Project Zomboid 42.23.0 · Test world

In Developer open Maps. Record the game build, editor versions, tiles folder and cell size. Keep sources separate from exported files.

## From the editors to the game

In Developer → Maps choose the folder containing each program. If you have two versions, check both detected paths before opening them. Studio launches the editors. BuildingEd opens from TileZed. Match the tools and tiles to your build. A B41 cell is 300 × 300 tiles and a B42 cell is 256 × 256. Never resize an existing world to convert it.

Keep Buildings, TmxWorld and Output separate. In both editors select the same tiles folder. Save a one-room building with an outside door as a .tbx. In WorldEd create a one-cell world, convert a base and vegetation image with BMP to TMX and open the .tmx in TileZed. Use your editor’s supplied colour palette. Place the building on the cell, save and run Generate Lots into Output. Copy only the exported map files into your test mod.

If everything is red or missing, check the tiles path and version. If the building disappears after export, check the cell coordinates and regenerate that cell. Use only assets you made or have permission to distribute.

If the log mentions a missing objects.lua, check whether you exported the zones for that map. Our test world opened without this file. Verify the zones separately before assuming the export is complete.

## Try it

Make one room in BuildingEd, check doors and walls in TileZed and place it in a test cell with WorldEd. Export under common/media/maps/FieldLabTown. Check map.info, spawnpoints.lua and generated lots.

## What to check

Use Maps to check overlaps. In a new world find the room, cross its doorway and reload. If tiles are missing check the tileset before moving the map.

For cell 42,40 look for 42_40.lotheader, world_42_40.lotpack and chunkdata_42_40.bin. In B42 the local point 15,28 is at 10767,10268 (42 × 256 + 15, 40 × 256 + 28). Check the map folder in the save before blaming the export.

Recognition of map.info alone does not prove the world loaded the cell. Compare the map list with the save and the first log error. If duplicate RoomDef.metaID appears, check overlapping exports and duplicate rooms before adjusting spawn points.

On 42.23.0 in our test, the version folder alone allowed metadata lookup but Continue reported a missing map. With one copy in common/media/maps/FieldLabTown the save check found it. Restart and verify the folder appears in the world list. Never accept a missing-map warning on your only save.

## Continue

- [Maps](help:maps)
- [Developer](help:developer)
- [Update a mod safely](help:field-release)
