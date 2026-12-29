---
id: field-map
part: modding
version: 3
order: 17
aliases: mapping, TileZed, WorldEd, BuildingEd, cartografía, crear mapa, map.info, 创建测试地图
related: maps, developer, field-release
---
# 创建测试地图

Project Zomboid 42.23.0 · 测试世界

在开发者中打开地图。记录游戏版本、编辑器版本、图块目录及单元尺寸。分开保存源文件与导出文件。

## 从编辑器到游戏

在“开发者 → 地图”中分别选择两个程序所在的文件夹。如果有多个版本，请在启动前核对路径。Studio 负责启动编辑器。在 TileZed 中打开 BuildingEd。工具和图块应与游戏版本匹配。B41 的单元格大小为 300 × 300 格，B42 为 256 × 256 格。请勿靠缩放现有世界来转换版本。

分开存放 Buildings、TmxWorld 和 Output。在两个编辑器中选择同一图块目录。创建一间带外门的房间并保存为 .tbx。在 WorldEd 中新建一个单元格的世界，用 BMP to TMX 转换地形和植被图，再用 TileZed 打开 .tmx。使用编辑器提供的调色板。放置建筑并保存，运行 Generate Lots，输出到 Output。只将导出的地图文件复制到测试模组。

如果画面全红或缺少纹理，请检查图块目录和版本。如果导出后建筑消失，请核对坐标并重新生成该单元格。只发布原创或获准分发的资源。

如果日志提示缺少 objects.lua，请确认是否导出了地图区域。我们的测试世界在缺少此文件时仍能打开。请单独检查区域，再确认导出是否完整。

## 动手试试

在 BuildingEd 创建房间，使用 TileZed 检查门墙，在 WorldEd 放置到测试单元。导出至 common/media/maps/FieldLabTown，检查 map.info、spawnpoints.lua 和地块。

## 检查结果

检查地图重叠。在新世界找到房间，穿过门后重新加载。缺少图块时先核对图块集。

检查单元格 42,40 的 42_40.lotheader、world_42_40.lotpack 和 chunkdata_42_40.bin。B42 中局部点 15,28 的世界坐标是 10767,10268（42 × 256 + 15，40 × 256 + 28）。重新导出前先确认存档包含该地图文件夹。

识别 map.info 并不能证明世界已加载该单元格。检查存档的地图列表和首条错误。遇到 duplicate RoomDef.metaID 时，先排查重叠导出和重复房间，再调整出生点。

在 42.23.0 测试中，只放在版本目录时能读取地图信息，但继续游戏提示缺少地图。只在 common/media/maps/FieldLabTown 保留一份后通过了检查。重启并检查世界地图列表。请勿在唯一存档上忽略缺失地图警告。

## 继续阅读

- [地图](help:maps)
- [开发者](help:developer)
- [更新自己的模组](help:field-release)
