---
id: recover-world
part: game
version: 3
order: 12
aliases: partida perdida, save missing, apop, db, pre-release, recovery, restore, recuperar partida, 更新后找回存档
related: play-builds, save-mod-list, backups, saves
---
# 更新后找回存档

Project Zomboid 42.23.0 · 测试世界

关闭游戏。保留原件并核对副本。记录版本、分支和当前数据目录，区分安装目录与用户数据。

如果打开的地图不对，请先退出，不要继续探索。查看存档副本中的 map_ver.bin，对比记录的地图目录与已启用的模组。不要修改该二进制文件，也不要为了消除警告而移除地图。

## 动手试试

选择包含 Saves 的根目录，如 Saves/Sandbox/世界名/mods.txt。如果 apop 或 db 被当成存档，请返回根目录。将完整世界复制到独立测试目录对应模式下。

## 检查结果

比较存档列表、配置与版本。仅打开副本，检查角色、背包和地图。降级需使用未转换的旧备份。

没有“继续”时请打开“载入”，按名称选择世界。恢复的世界可能并非该数据目录上次游玩的世界，但仍会出现在列表中。如果列表为空，请检查目录层级和 map_ver.bin。

## 继续阅读

- [切换版本](help:play-builds)
- [配置方案和存档自己的列表](help:save-mod-list)
- [备份](help:backups)
- [存档](help:saves)
