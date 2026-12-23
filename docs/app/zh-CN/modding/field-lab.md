---
id: field-lab
part: modding
version: 1
order: 8
aliases: StudioFieldLab, mod.info, editor, UTF-8, workshop id, 实践课 · 纸标签
related: make-a-mod, change-an-item, field-recipe, field-check
---
# 实践课 · 纸标签

Project Zomboid 42.23.0 · 测试世界

在测试配置和新单人世界中从零制作模组。编辑前保留副本。

## 动手试试

在开发者页面创建 StudioFieldLab，ID 与文件夹同名。在 Zomboid/mods/StudioFieldLab 下创建 common/media 和 42。下文路径均从此处开始。使用不带 BOM 的 UTF-8。

[打开开发工具](show:dev.new)

`42/mod.info`

```text
name=Studio Field Lab
id=StudioFieldLab
description=Paper label workshop
versionMin=42.23.0
```

## 检查结果

启用本地副本。Workshop 编号标识下载项，StudioFieldLab 是模组，FieldLab.PaperLabel 是物品。首次启动列表为空时先检查是否启用。

## 继续阅读

- [制作模组](help:make-a-mod)
- [修改物品](help:change-an-item)
- [制作配方](help:field-recipe)
- [用 Lua 检查物品与配方](help:field-check)

## 实践步骤

1. [修改物品](help:change-an-item)
2. [制作配方](help:field-recipe)
3. [用 Lua 检查物品与配方](help:field-check)
4. [书桌战利品](help:field-loot)
5. [翻译标签](help:field-translate)
6. [右键菜单与持久化](help:field-menu)
7. [计时动作与取消](help:field-actions)
8. [双人动作测试](help:field-mp)
